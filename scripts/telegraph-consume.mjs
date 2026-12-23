#!/usr/bin/env node
// Generic Telegraph engine consumption client with escrow payment signing.
import { randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ethers } from 'ethers';

const ENGINE = 'https://devnode.telegraphprotocol.com/engine';

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i], value = argv[i + 1];
    if (!key.startsWith('--')) continue;
    if (!value || value.startsWith('--')) throw new Error(`${key} needs a value`);
    out[key.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
    i += 1;
  }
  return out;
}

function fillEscrowMessage(template, { from, nonce, validAfter, validBefore }) {
  return template
    .replaceAll('{from}', from.toLowerCase())
    .replaceAll('{nonce}', nonce)
    .replaceAll('{validAfter}', String(validAfter))
    .replaceAll('{validBefore}', String(validBefore));
}

function escrowAmount(template) {
  const line = template.split('\n').find((row) => row.startsWith('Amount:'));
  const amount = line?.split(':')[1]?.trim().split(/\s+/)[0];
  if (!amount || !/^\d+$/.test(amount)) throw new Error('no numeric Amount line');
  return amount;
}

function decodePaymentResponse(header) {
  if (!header) return null;
  try { return JSON.parse(Buffer.from(header, 'base64').toString('utf8')); } catch { return null; }
}

async function postJson(url, body, headers = {}) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { response, text, json };
}

async function main() {
  const args = parseArgs(process.argv);
  const keyMaterial = await readFile(args.keyFile, 'utf8');
  const privateKey = keyMaterial.match(/0x[0-9a-fA-F]{64}/)?.[0];
  if (!privateKey) throw new Error('no key in keyfile');
  const wallet = new ethers.Wallet(privateKey);

  const url = `${ENGINE}/v1/ask/${encodeURIComponent(args.miner)}`;
  const requestBody = {
    method: args.method || 'GET',
    endpoint: args.endpoint,
    payload: JSON.parse(args.payload),
  };
  const nonce = args.nonce || `cascade-${randomUUID()}`;

  const initial = await postJson(url, requestBody);
  if (initial.response.status !== 402) {
    throw new Error(`expected 402, got ${initial.response.status}: ${initial.text.slice(0, 300)}`);
  }
  const escrow = initial.json?.accepts?.find((e) => e.scheme === 'escrow');
  const template = escrow?.extra?.message;
  if (!template) throw new Error('no escrow template in challenge');

  const now = Math.floor(Date.now() / 1000);
  const validAfter = String(now - 5);
  const validBefore = String(now + 110);
  const authorization = {
    from: wallet.address.toLowerCase(),
    to: escrow.payTo.toLowerCase(),
    value: escrowAmount(template),
    validAfter, validBefore, nonce,
  };
  const message = fillEscrowMessage(template, { from: wallet.address, nonce, validAfter, validBefore });
  const signature = await wallet.signMessage(message);
  const envelope = { x402Version: 2, scheme: 'escrow', network: escrow.network, payload: { signature, authorization } };
  const xPayment = Buffer.from(JSON.stringify(envelope)).toString('base64');
  const paid = await postJson(url, requestBody, { 'X-PAYMENT': xPayment });
  const paymentReceipt = decodePaymentResponse(paid.response.headers.get?.('x-payment-response'));

  const evidence = {
    schema: 'cascade-assurance-consumption/v1',
    generated_at: new Date().toISOString(),
    miner_id: args.miner,
    label: args.label || null,
    request: { url, body: requestBody, nonce },
    telegraph: {
      status: paid.response.status,
      cost_usd: paid.json?.cost_usd ?? null,
      duration_ms: paid.json?.duration_ms ?? null,
      miner_name: paid.json?.miner_name ?? null,
      signal_hash: paid.json?.signal_hash ?? null,
      payment_receipt: paymentReceipt,
    },
    result: paid.json?.result || paid.json,
    http_error: paid.response.ok ? null : paid.text.slice(0, 400),
  };
  const output = JSON.stringify(evidence, null, 2) + '\n';
  if (args.out) {
    await mkdir(path.dirname(args.out), { recursive: true });
    await writeFile(args.out, output);
    console.log(`wrote ${args.out} | status ${paid.response.status}`);
  } else {
    process.stdout.write(output);
  }
}

main().catch((err) => { console.error(err.stack || err.message || err); process.exitCode = 1; });

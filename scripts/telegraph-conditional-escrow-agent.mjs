#!/usr/bin/env node
import { randomUUID } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ethers } from 'ethers';

const DEFAULT_ENGINE = 'https://devnode.telegraphprotocol.com/engine';
const DEFAULT_EVENT = 'Did Real Madrid win the 2024 UEFA Champions League final?';

function parseArgs(argv) {
  const out = {
    event: DEFAULT_EVENT,
    miner: '1',
    beneficiary: null,
    refundTo: null,
    out: null,
    engine: DEFAULT_ENGINE,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (!key.startsWith('--')) continue;
    if (!value || value.startsWith('--')) throw new Error(`${key} needs a value`);
    out[key.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
    i += 1;
  }
  return out;
}

function decodePaymentResponse(header) {
  if (!header) return null;
  try {
    return JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

export function fillEscrowMessage(template, { from, nonce, validAfter, validBefore }) {
  return template
    .replaceAll('{from}', from.toLowerCase())
    .replaceAll('{nonce}', nonce)
    .replaceAll('{validAfter}', String(validAfter))
    .replaceAll('{validBefore}', String(validBefore));
}

export function escrowAmount(template) {
  const line = template.split('\n').find((row) => row.startsWith('Amount:'));
  const amount = line?.split(':')[1]?.trim().split(/\s+/)[0];
  if (!amount || !/^\d+$/.test(amount)) throw new Error('escrow challenge did not expose a numeric Amount line');
  return amount;
}

export function decideEscrow(result, { beneficiary = null, refundTo = null } = {}) {
  const outcome = result?.outcome;
  const resolved = result?.resolved === true && result?.settlement_status === 'resolved';
  if (!resolved || !['yes', 'no'].includes(outcome)) {
    return {
      action: 'hold',
      reason: 'outcome unresolved or not final; no release condition is met',
      beneficiary: null,
    };
  }
  if (outcome === 'yes') {
    return {
      action: 'release_to_beneficiary',
      reason: 'affirmative release condition resolved true',
      beneficiary: beneficiary || null,
    };
  }
  return {
    action: 'refund',
    reason: 'affirmative release condition resolved false',
    beneficiary: refundTo || null,
  };
}

async function postJson(url, body, headers = {}, fetchImpl = fetch) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { response, text, json };
}

export async function runConditionalEscrowAgent({
  event = DEFAULT_EVENT,
  miner = '1',
  engine = DEFAULT_ENGINE,
  privateKey,
  beneficiary = null,
  refundTo = null,
  fetchImpl = fetch,
  now = () => Math.floor(Date.now() / 1000),
  nonce = `fourcast-conditional-${randomUUID()}`,
}) {
  if (!privateKey) throw new Error('a Telegraph agent private key is required');
  const wallet = new ethers.Wallet(privateKey);
  const url = `${engine.replace(/\/$/, '')}/v1/ask/${encodeURIComponent(miner)}`;
  const requestBody = {
    method: 'GET',
    endpoint: '/event-outcome',
    payload: { event },
  };

  const initial = await postJson(url, requestBody, {}, fetchImpl);
  if (initial.response.status !== 402) {
    throw new Error(`expected initial 402 payment challenge, got ${initial.response.status}: ${initial.text.slice(0, 240)}`);
  }
  const escrow = initial.json?.accepts?.find((entry) => entry.scheme === 'escrow');
  const template = escrow?.extra?.message;
  if (!template) throw new Error('402 challenge did not include the escrow message template');

  const validAfter = String(now() - 5);
  const validBefore = String(now() + 110);
  const authorization = {
    from: wallet.address.toLowerCase(),
    to: escrow.payTo.toLowerCase(),
    value: escrowAmount(template),
    validAfter,
    validBefore,
    nonce,
  };
  const message = fillEscrowMessage(template, {
    from: wallet.address,
    nonce,
    validAfter,
    validBefore,
  });
  const signature = await wallet.signMessage(message);
  const envelope = {
    x402Version: 2,
    scheme: 'escrow',
    network: escrow.network,
    payload: { signature, authorization },
  };
  const xPayment = Buffer.from(JSON.stringify(envelope)).toString('base64');
  const paid = await postJson(url, requestBody, { 'X-PAYMENT': xPayment }, fetchImpl);
  const paymentReceipt = decodePaymentResponse(paid.response.headers.get?.('x-payment-response'));

  if (!paid.response.ok) {
    const error = new Error(`paid Telegraph request failed with HTTP ${paid.response.status}: ${paid.text.slice(0, 400)}`);
    error.evidence = { status: paid.response.status, body: paid.json || paid.text, paymentReceipt };
    throw error;
  }

  const result = paid.json?.result || paid.json;
  const decision = decideEscrow(result, { beneficiary, refundTo });
  return {
    schema: 'fourcast-conditional-escrow-decision/v1',
    generated_at: new Date().toISOString(),
    network: 'ethereum-sepolia-testnet',
    engine_miner_id: miner,
    registration_id: paymentReceipt?.miner || '6309',
    agent_wallet: wallet.address,
    event,
    request: {
      url,
      body: requestBody,
      amount_uusdc: authorization.value,
      nonce,
    },
    telegraph: {
      status: paid.response.status,
      cost_usd: paid.json?.cost_usd ?? null,
      duration_ms: paid.json?.duration_ms ?? null,
      miner_id: paid.json?.miner_id ?? null,
      miner_name: paid.json?.miner_name ?? null,
      signal_hash: paid.json?.signal_hash ?? null,
      timestamp: paid.json?.timestamp ?? null,
      payment_receipt: paymentReceipt,
    },
    result,
    decision,
    limitations: [
      'Ethereum Sepolia testnet evidence only; no production funds are released.',
      'This CLI is the executable decision agent. A real escrow contract would consume the same outcome/receipt decision boundary.',
      'Public-record and venue evidence are evidentiary inputs, not cryptographic Merkle proofs.',
    ],
  };
}

async function main() {
  const args = parseArgs(process.argv);
  let privateKey = args.privateKey;
  if (!privateKey && args.keyFile) {
    const keyMaterial = await readFile(args.keyFile, 'utf8');
    privateKey = keyMaterial.match(/0x[0-9a-fA-F]{64}/)?.[0];
  }
  const evidence = await runConditionalEscrowAgent({
    ...args,
    privateKey,
  });
  const output = `${JSON.stringify(evidence, null, 2)}\n`;
  if (args.out) {
    await mkdir(path.dirname(args.out), { recursive: true });
    await writeFile(args.out, output);
    console.log(`wrote ${args.out}`);
  }
  process.stdout.write(output);
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) {
  main().catch((err) => {
    console.error(err.stack || err.message || err);
    process.exitCode = 1;
  });
}

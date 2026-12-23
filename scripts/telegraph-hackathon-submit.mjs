#!/usr/bin/env node
/**
 * Season II Part 2 hackathon submission executor.
 *
 * Signs the submission message with the wallet that registered the item and
 * POSTs it to the hackathon API. Usage:
 *
 *   node scripts/telegraph-hackathon-submit.mjs \
 *     --key-file <path-to-env-with-key> \
 *     --track MINER|WASM|EVAL \
 *     --item <registration-id-or-row-hash> \
 *     --account <anjoman-account-wallet> \
 *     --payload <json-file-with-answers> \
 *     [--action submit|edit|withdraw|list] [--entry-id <id>] [--dry-run]
 *
 * The payload file carries everything except message/signature:
 * contactName, contactEmail, discordUsername, projectName, githubUrl,
 * accessUrl, howToRun, evidence, publicSummary, missions, details, ...
 */
import { readFile } from 'node:fs/promises';
import { ethers } from 'ethers';

const API = 'https://backend.telegraphprotocol.com';

function parseArgs(argv) {
  const args = { action: 'submit' };
  for (let i = 2; i < argv.length; i += 2) {
    args[argv[i].replace(/^--/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = argv[i + 1];
  }
  return args;
}

const args = parseArgs(process.argv);
const keyMaterial = await readFile(args.keyFile, 'utf8');
const pk = keyMaterial.match(/0x[0-9a-fA-F]{64}/)?.[0];
if (!pk) throw new Error('no private key found in key file');
const wallet = new ethers.Wallet(pk);

const issued = new Date().toISOString();
let message;
if (args.action === 'list') {
  message = ['Telegraph Hackathon S2P2', 'Action: list', `Issued: ${issued}`].join('\n');
} else {
  message = [
    'Telegraph Hackathon S2P2',
    `Action: ${args.action}`,
    `Track: ${args.track}`,
    `Item: ${args.item}`,
    `Account: ${args.account}`,
    `Issued: ${issued}`,
  ].join('\n');
}
const signature = await wallet.signMessage(message);

let url;
let method = 'POST';
if (args.action === 'list') {
  url = `${API}/hackathon/signed/submissions/list`;
} else if (args.action === 'edit') {
  url = `${API}/hackathon/signed/submissions/${args.entryId}`;
  method = 'PATCH';
} else if (args.action === 'withdraw') {
  url = `${API}/hackathon/signed/submissions/${args.entryId}`;
  method = 'DELETE';
} else {
  url = args.track === 'EVAL'
    ? `${API}/hackathon/signed/eval-submissions`
    : `${API}/hackathon/signed/submissions`;
}

const payload = args.payload ? JSON.parse(await readFile(args.payload, 'utf8')) : {};
const body = JSON.stringify({ message, signature, ...payload });

console.error('wallet:', wallet.address);
console.error('action:', args.action, '| track:', args.track || '-', '| item:', args.item || '-');
console.error('endpoint:', method, url);
if (args.dryRun) {
  console.log(JSON.stringify({ message, signature, ...payload }, null, 1));
  process.exit(0);
}

const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body });
const text = await res.text();
console.log('status:', res.status);
console.log(text.slice(0, 2000));

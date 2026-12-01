import { describe, expect, it } from 'vitest';
import { ethers } from 'ethers';
import {
  decideEscrow,
  escrowAmount,
  fillEscrowMessage,
  runConditionalEscrowAgent,
} from '../scripts/telegraph-conditional-escrow-agent.mjs';

const template = 'Telegraph Escrow Payment\n\nWallet: {from}\nAmount: 10000 uUSDC\nNonce: {nonce}\nValid After: {validAfter}\nValid Before: {validBefore}';

describe('conditional escrow Telegraph agent', () => {
  it('fills the exact escrow template with lowercase wallet and time bounds', () => {
    const message = fillEscrowMessage(template, {
      from: '0xABCDEF000000000000000000000000000000000000',
      nonce: 'n1',
      validAfter: '10',
      validBefore: '120',
    });
    expect(message).toContain('Wallet: 0xabcdef000000000000000000000000000000000000');
    expect(message).toContain('Nonce: n1');
    expect(message).toContain('Valid Before: 120');
  });

  it('reads the exact uUSDC amount from the signed template', () => {
    expect(escrowAmount(template)).toBe('10000');
  });

  it('holds unresolved outcomes and releases/refunds only final yes/no outcomes', () => {
    expect(decideEscrow({ outcome: 'unresolved', resolved: false }).action).toBe('hold');
    expect(decideEscrow({ outcome: 'yes', resolved: true, settlement_status: 'resolved' }, { beneficiary: '0xb' })).toMatchObject({ action: 'release_to_beneficiary', beneficiary: '0xb' });
    expect(decideEscrow({ outcome: 'no', resolved: true, settlement_status: 'resolved' }, { refundTo: '0xr' })).toMatchObject({ action: 'refund', beneficiary: '0xr' });
  });


  it('signs the 402 escrow challenge locally and converts a paid yes outcome into a release decision', async () => {
    const wallet = ethers.Wallet.createRandom();
    const receipt = { receipt_hash: '0xabc', rail: 'escrow', payer: wallet.address.toLowerCase(), miner: '6309' };
    const encodedReceipt = Buffer.from(JSON.stringify(receipt)).toString('base64');
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response(JSON.stringify({
          accepts: [{
            scheme: 'escrow',
            network: 'eip155:11155111',
            payTo: '0x72a70e949362670Bf8bceAd24eFC5b8f950aa08b',
            extra: { message: template },
          }],
        }), { status: 402 });
      }
      return new Response(JSON.stringify({
        cost_usd: 0.01,
        duration_ms: 10,
        miner_id: '1',
        result: {
          outcome: 'yes',
          resolved: true,
          settlement_status: 'resolved',
          winner: 'Manchester City',
        },
      }), {
        status: 200,
        headers: { 'x-payment-response': encodedReceipt },
      });
    };

    const evidence = await runConditionalEscrowAgent({
      event: 'Did Manchester City win the 2023 UEFA Champions League final?',
      privateKey: wallet.privateKey,
      beneficiary: '0x00000000000000000000000000000000000000bb',
      fetchImpl,
      now: () => 100,
      nonce: 'test-nonce',
    });

    expect(calls).toBe(2);
    expect(evidence.agent_wallet).toBe(wallet.address);
    expect(evidence.decision).toMatchObject({
      action: 'release_to_beneficiary',
      beneficiary: '0x00000000000000000000000000000000000000bb',
    });
    expect(evidence.telegraph.payment_receipt).toMatchObject({ receipt_hash: '0xabc', miner: '6309' });
  });
});

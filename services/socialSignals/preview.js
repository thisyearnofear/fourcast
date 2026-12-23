/**
 * Preview fixture — a captured Social Edge payload committed to the repo so
 * the /edge board renders fully without any provider API key. This is the
 * "reviewer mode" from the Centaur post-mortem: judges and new users can try
 * the product in under a minute.
 *
 * Regenerate with: node scripts/capture-edge-fixture.mjs
 * (requires CENTAUR_API_KEY in env; strips nothing — payload is already
 * public market data).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let cached = null;

export function getPreviewPayload() {
  if (cached) return cached;
  try {
    const raw = readFileSync(
      join(process.cwd(), 'services', 'socialSignals', 'fixtures', 'edge-preview.json'),
      'utf8'
    );
    const payload = JSON.parse(raw);
    cached = {
      ...payload,
      configured: true,
      provider: 'preview',
      preview: true,
      generatedAt: payload.generatedAt || new Date().toISOString(),
    };
    return cached;
  } catch {
    return null;
  }
}

export default { getPreviewPayload };

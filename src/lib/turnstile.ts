// Server side of Cloudflare Turnstile: checks the token that the form sends
// (see turnstile-widget.ts for the browser side).
// https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MAX_TOKEN_LENGTH = 2048;
const TIMEOUT_MS = 5_000;

export interface TurnstileResult {
  passed: boolean;
  /** Cloudflare's error codes, such as `timeout-or-duplicate` or `invalid-input-secret`. */
  errors: string[];
}

/** Throws when Cloudflare can't be reached. */
export async function verifyTurnstile(secretKey: string, token: unknown): Promise<TurnstileResult> {
  if (typeof token !== 'string' || !token || token.length > MAX_TOKEN_LENGTH) {
    return { passed: false, errors: ['missing-input-response'] };
  }

  const response = await fetch(SITEVERIFY_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: secretKey, response: token }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const result = (await response.json()) as { success?: boolean; 'error-codes'?: string[] };

  return { passed: result.success === true, errors: result['error-codes'] ?? [] };
}

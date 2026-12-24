/**
 * The one place the app reads BETTER_AUTH_SECRET (#190).
 *
 * It signs sign-in cookies (Better Auth), the one-click confirm/cancel links in
 * emails, and the Google Calendar connect state. With a missing or short value
 * those could be forged: Better Auth falls back to a public default secret
 * outside production, and an empty HMAC key is no key at all. So we fail
 * closed: the server refuses to start (src/instrumentation.ts), and nothing
 * signs with a bad secret even if it did.
 */

export const MIN_AUTH_SECRET_LENGTH = 32;

/** The secret, or a clear error saying what's wrong and how to fix it. Pure. */
export function validateAuthSecret(value: string | undefined): string {
  const secret = value?.trim() ?? "";
  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET is not set. Grsshppr won't start without it, because sign-in cookies and email links " +
        "would be signed with a public or empty key. Generate one with: openssl rand -base64 32"
    );
  }
  if (secret.length < MIN_AUTH_SECRET_LENGTH) {
    throw new Error(
      `BETTER_AUTH_SECRET is too short (${secret.length} characters; at least ${MIN_AUTH_SECRET_LENGTH} needed). ` +
        "Generate one with: openssl rand -base64 32"
    );
  }
  return secret;
}

let cached: string | undefined;

/** The validated secret from the environment. Throws if it's missing or too short. */
export function getAuthSecret(): string {
  cached ??= validateAuthSecret(process.env.BETTER_AUTH_SECRET);
  return cached;
}

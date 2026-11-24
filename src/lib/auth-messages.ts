/**
 * Small helpers shared by the sign-in, sign-up, verify and welcome screens.
 * Client-safe: no server imports here.
 */

/** Only same-site paths are allowed: "/agents/abc" is fine, "//evil.com" and "/\evil.com" are not. */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  return value;
}

const FRIENDLY_ERRORS: Record<string, string> = {
  INVALID_OTP: "That code isn't right. Check the email and try again.",
  OTP_EXPIRED: "That code has expired. Send a new one.",
  TOO_MANY_ATTEMPTS: "Too many tries. Send a new code.",
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match. If you signed up with a code, use an email code instead.",
};

/** Turns a Better Auth client error into a sentence a person can act on. */
export function authErrorMessage(error: { code?: string; message?: string } | null | undefined, fallback: string) {
  if (!error) return fallback;
  return (error.code && FRIENDLY_ERRORS[error.code]) || error.message || fallback;
}

const OAUTH_ERRORS: Record<string, string> = {
  access_denied: "Sign-in was cancelled.",
  account_not_linked: "This email already has an account. Sign in with an email code first, then use Google or GitHub.",
  email_not_found: "That provider didn't share an email address, so we couldn't sign you in.",
};

/** Better Auth sends Google/GitHub failures back to the page as `?error=<code>`. */
export function oauthErrorMessage(code: string | null) {
  if (!code) return null;
  return OAUTH_ERRORS[code.toLowerCase()] ?? "Sign-in with that provider didn't finish. Try again.";
}

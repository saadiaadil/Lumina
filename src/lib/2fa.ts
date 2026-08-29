import {
  generateSecret,
  generateURI,
  verify,
} from "otplib";

/**
 * Generate a new TOTP secret.
 */
export function createTwoFactorSecret() {
  return generateSecret();
}

/**
 * Generate the otpauth:// URI used by authenticator apps.
 */
export function createTwoFactorUri(
  secret: string,
  email: string
) {
  return generateURI({
    issuer: "Lumina",
    label: email,
    secret,
  });
}

/**
 * Verify a 6-digit authenticator code.
 */
export async function verifyTwoFactorCode(
  secret: string,
  token: string
) {
  try {
    const result = await verify({
      secret,
      token,
    });

    return result.valid;
  } catch {
    return false;
  }
}
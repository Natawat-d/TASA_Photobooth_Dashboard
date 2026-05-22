export const AUTH_COOKIE = "tasa_auth";
export const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Deterministic session token derived from the configured credentials + secret.
 * The middleware and the login route both compute it, so no shared store is needed.
 */
export async function expectedToken(): Promise<string> {
  const user = process.env.DASHBOARD_USER ?? "";
  const pass = process.env.DASHBOARD_PASSWORD ?? "";
  const secret = process.env.AUTH_SECRET ?? "tasa-snap-fallback-secret";
  return sha256Hex(`${user}:${pass}:${secret}`);
}

export function credentialsValid(user: string, pass: string): boolean {
  return user === process.env.DASHBOARD_USER && pass === process.env.DASHBOARD_PASSWORD;
}

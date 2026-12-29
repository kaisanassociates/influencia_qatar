import { createHash } from "node:crypto";

/** Rate-limit keys for registration: one per network, one per network + contact. The contact is hashed in the limiter key. */
export function registrationLimitKeys(ip: string, email: unknown): { network: string; person: string } {
  const e = typeof email === "string" ? email.trim().toLowerCase() : "";
  const h = createHash("sha256").update(e).digest("hex").slice(0, 24);
  return { network: `register:${ip}`, person: `register-person:${ip}:${h}` };
}

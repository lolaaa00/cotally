import { buildAuthMessage, AUTH_TTL_SECONDS, type AuthAction } from "@cotally/shared";
import { getAddress, recoverMessageAddress, type Hex } from "viem";

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("") + Date.now().toString(36);
}

export type IssuedChallenge = { nonce: string; message: string; expiresAt: string };

export async function issueChallenge(
  db: D1Database,
  p: { address: string; chainId: number; action: AuthAction; subject: string; origin: string; now?: Date },
): Promise<IssuedChallenge> {
  const now = p.now ?? new Date();
  const issuedAt = new Date(Math.floor(now.getTime() / 1000) * 1000);
  const expiresAt = new Date(issuedAt.getTime() + AUTH_TTL_SECONDS * 1000);
  const url = new URL(p.origin);
  const nonce = randomNonce();
  const wallet = p.address.toLowerCase();
  const subject = p.subject.toLowerCase();
  await db
    .prepare(
      "INSERT INTO auth_nonces (nonce_hash, wallet, chain_id, action, subject, domain, uri, issued_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
    )
    .bind(await sha256Hex(nonce), wallet, p.chainId, p.action, subject, url.host, url.origin, issuedAt.toISOString(), expiresAt.toISOString())
    .run();
  const message = buildAuthMessage({
    domain: url.host,
    uri: url.origin,
    address: getAddress(wallet),
    chainId: p.chainId,
    nonce,
    action: p.action,
    subject,
    issuedAt,
    expiresAt,
  });
  return { nonce, message, expiresAt: expiresAt.toISOString() };
}

export type VerifyFailure = "AUTH_CHALLENGE_INVALID" | "SIGNER_MISMATCH";

/**
 * Verify a signed challenge and consume its nonce atomically. Binding checks: nonce exists, unexpired,
 * unconsumed, same wallet, chain, action, subject and origin domain; the exact message re-derived from the
 * stored row must recover to the expected wallet. Returns the verified lowercase wallet.
 */
export async function verifyAndConsume(
  db: D1Database,
  p: { nonce: string; signature: Hex; address: string; chainId: number; action: AuthAction; subject: string; origin: string; now?: Date },
): Promise<{ ok: true; wallet: string } | { ok: false; code: VerifyFailure; reason: string }> {
  const now = p.now ?? new Date();
  const nonceHash = await sha256Hex(p.nonce);
  const row = await db
    .prepare("SELECT * FROM auth_nonces WHERE nonce_hash = ?1")
    .bind(nonceHash)
    .first<{ wallet: string; chain_id: number; action: string; subject: string; domain: string; uri: string; issued_at: string; expires_at: string; consumed_at: string | null }>();
  if (!row) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "unknown nonce" };
  if (row.consumed_at) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "nonce already used" };
  if (new Date(row.expires_at).getTime() <= now.getTime()) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "challenge expired" };
  const origin = new URL(p.origin);
  if (row.wallet !== p.address.toLowerCase()) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "wallet does not match challenge" };
  if (row.chain_id !== p.chainId) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "chain does not match challenge" };
  if (row.action !== p.action) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "action does not match challenge" };
  if (row.subject !== p.subject.toLowerCase()) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "subject does not match challenge" };
  if (row.domain !== origin.host || row.uri !== origin.origin) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "origin does not match challenge" };

  const message = buildAuthMessage({
    domain: row.domain,
    uri: row.uri,
    address: getAddress(row.wallet),
    chainId: row.chain_id,
    nonce: p.nonce,
    action: row.action as AuthAction,
    subject: row.subject,
    issuedAt: new Date(row.issued_at),
    expiresAt: new Date(row.expires_at),
  });
  let recovered: string;
  try {
    recovered = (await recoverMessageAddress({ message, signature: p.signature })).toLowerCase();
  } catch {
    return { ok: false, code: "SIGNER_MISMATCH", reason: "signature could not be verified" };
  }
  if (recovered !== row.wallet) return { ok: false, code: "SIGNER_MISMATCH", reason: "signature was not produced by the challenged wallet" };

  // Atomic single-use consumption: concurrent requests with the same nonce — only one changes a row.
  const upd = await db
    .prepare("UPDATE auth_nonces SET consumed_at = ?2 WHERE nonce_hash = ?1 AND consumed_at IS NULL AND expires_at > ?2")
    .bind(nonceHash, now.toISOString())
    .run();
  if (upd.meta.changes !== 1) return { ok: false, code: "AUTH_CHALLENGE_INVALID", reason: "nonce already used" };
  return { ok: true, wallet: row.wallet };
}

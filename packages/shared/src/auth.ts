/**
 * Wallet-signed write authentication (EIP-4361 / Sign-In with Ethereum message format).
 * The server issues the exact message text; the client signs it with personal_sign; the server
 * re-creates the expected text from its stored nonce row, compares byte-for-byte and recovers
 * the signer. Nonces are single-use, short-lived and bound to domain, URI, chain, wallet, action
 * and subject.
 */
import { createSiweMessage } from "viem/siwe";
import { getAddress, type Address } from "viem";

export const AUTH_ACTIONS = ["offer.metadata.submit", "merchant.profile.update"] as const;
export type AuthAction = (typeof AUTH_ACTIONS)[number];
export const AUTH_TTL_SECONDS = 300;

export type ChallengeFields = {
  domain: string;
  uri: string;
  address: Address;
  chainId: number;
  nonce: string;
  action: AuthAction;
  subject: string; // e.g. offer hash or wallet address being updated
  issuedAt: Date;
  expiresAt: Date;
};

export function buildAuthMessage(f: ChallengeFields): string {
  return createSiweMessage({
    domain: f.domain,
    address: getAddress(f.address),
    statement: `COTALLY authorisation for ${f.action}. This signature does not move funds or approve tokens.`,
    uri: f.uri,
    version: "1",
    chainId: f.chainId,
    nonce: f.nonce,
    issuedAt: f.issuedAt,
    expirationTime: f.expiresAt,
    resources: [`urn:cotally:action:${f.action}`, `urn:cotally:subject:${f.subject.toLowerCase()}`],
  });
}

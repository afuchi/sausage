import { createHash, randomBytes } from "node:crypto";
import { config, assertRealConfig } from "./config";

// --- PKCE (RFC 7636) ---
const b64url = (b: Buffer) => b.toString("base64url");
export function makePkce() {
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge, state: b64url(randomBytes(16)) };
}

export function authorizeUrl(challenge: string, state: string) {
  assertRealConfig();
  const q = new URLSearchParams({
    client_id: config.clientId,
    response_type: "code",
    scope: config.scopes.join(" "),
    state,
    redirect_uri: config.redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });
  return `${config.authBase}/oauth/authorize?${q}`;
}

export interface TokenSet {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  username: string;
  sub: string;
  scope: string;
  obtainedAt: number;
}

// GGG requires an identifiable User-Agent on every API request.
const userAgent = () => `OAuth ${config.clientId || "exilecompanion"}/${config.version} (contact: ${config.contact || "unset"})`;

async function tokenRequest(params: Record<string, string>): Promise<TokenSet> {
  const res = await fetch(`${config.authBase}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": userAgent() },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...params }),
  });
  if (!res.ok) throw new Error(`Token endpoint ${res.status}: ${await res.text()}`);
  return { ...(await res.json()), obtainedAt: Date.now() } as TokenSet;
}

// Auth codes live only 30 seconds, so exchange immediately in the callback.
export const exchangeCode = (code: string, verifier: string) =>
  tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: config.redirectUri,
    scope: config.scopes.join(" "),
    code_verifier: verifier,
  });

// Refresh tokens are single-use: the response contains the replacement. Store it server-side only.
export const refresh = (refreshToken: string) => tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });

// --- API client with basic rate-limit respect ---
let blockedUntil = 0;

export class PoeApiError extends Error {
  constructor(public status: number, message: string, public retryAfter?: number) {
    super(message);
  }
}

export async function poeGet<T>(path: string, accessToken: string): Promise<T> {
  if (Date.now() < blockedUntil) {
    throw new PoeApiError(429, "Rate limited; backing off", Math.ceil((blockedUntil - Date.now()) / 1000));
  }
  const res = await fetch(`${config.apiBase}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}`, "User-Agent": userAgent() },
  });
  if (res.status === 429) {
    const wait = Number(res.headers.get("Retry-After") ?? "60");
    blockedUntil = Date.now() + wait * 1000; // repeated 4xx can get the app restricted, so stop calling
    throw new PoeApiError(429, "Rate limited by GGG", wait);
  }
  if (!res.ok) throw new PoeApiError(res.status, `GGG API ${res.status} for ${path}`);
  return (await res.json()) as T;
}

// --- Typed wrappers (paths from the official API reference) ---
export interface Profile { uuid: string; name: string; locale?: string }
export interface Character { id: string; name: string; class: string; league?: string; level: number; experience: number }

export const getProfile = (t: string) => poeGet<Profile>("/profile", t);
// realm "poe2" returns PoE2 characters; omit it for PoE1 PC.
export const getCharacters = (t: string, realm = "poe2") => poeGet<{ characters: Character[] }>(`/character/${realm}`, t);

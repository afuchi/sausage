const env = (k: string, d = "") => process.env[k] ?? d;

export const config = {
  port: Number(env("PORT", "8787")),
  webOrigin: env("WEB_ORIGIN", "http://localhost:5173"),
  mock: env("MOCK_POE", "1") === "1",
  clientId: env("POE_CLIENT_ID"),
  clientSecret: env("POE_CLIENT_SECRET"),
  redirectUri: env("POE_REDIRECT_URI"),
  contact: env("POE_CONTACT"),
  version: env("APP_VERSION", "0.1.0"),
  // Request only what the app needs; users see this on the consent screen.
  scopes: ["account:profile", "account:characters"],
  authBase: "https://www.pathofexile.com",
  apiBase: "https://api.pathofexile.com",
};

export function assertRealConfig() {
  const missing = ["clientId", "clientSecret", "redirectUri", "contact"].filter(
    (k) => !(config as Record<string, unknown>)[k],
  );
  if (missing.length) throw new Error(`Missing env for real OAuth: ${missing.join(", ")}. Or set MOCK_POE=1.`);
}

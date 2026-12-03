import express from "express";
import cookieParser from "cookie-parser";
import { randomBytes } from "node:crypto";
import { config } from "./config";
import * as poe from "./poe";
import { mockCharacters, mockProfile } from "./mock";

// In-memory stores: fine for a scaffold. Replace with Postgres/Redis before real users:
// refresh tokens must be stored server-side and must survive restarts.
interface Session { tokens?: poe.TokenSet }
const sessions = new Map<string, Session>();
const pending = new Map<string, { verifier: string; at: number }>(); // state -> PKCE verifier

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

const newSession = (res: express.Response) => {
  const id = randomBytes(24).toString("base64url");
  sessions.set(id, {});
  res.cookie("sid", id, { httpOnly: true, sameSite: "lax", secure: !config.mock, maxAge: 7 * 24 * 3600e3 });
  return id;
};
const getSession = (req: express.Request) => sessions.get(req.cookies?.sid as string);

app.get("/health", (_req, res) => res.json({ ok: true, mock: config.mock }));

app.get("/auth/login", (req, res) => {
  if (!getSession(req)) newSession(res);
  if (config.mock) {
    const id = req.cookies?.sid ?? [...sessions.keys()].pop()!;
    sessions.set(id, { tokens: { access_token: "mock", expires_in: 0, username: mockProfile.name, sub: mockProfile.uuid, scope: "", obtainedAt: Date.now() } });
    return res.redirect(config.webOrigin);
  }
  const { verifier, challenge, state } = poe.makePkce();
  pending.set(state, { verifier, at: Date.now() });
  res.redirect(poe.authorizeUrl(challenge, state));
});

app.get("/auth/callback", async (req, res) => {
  const { code, state, error } = req.query as Record<string, string | undefined>;
  const entry = state ? pending.get(state) : undefined;
  if (state) pending.delete(state);
  if (error || !code || !entry || Date.now() - entry.at > 10 * 60e3) return res.status(400).send("Login failed or expired. Please try again.");
  try {
    const tokens = await poe.exchangeCode(code, entry.verifier);
    const id = (req.cookies?.sid as string) && sessions.has(req.cookies.sid) ? req.cookies.sid : newSession(res);
    sessions.set(id, { tokens });
    res.redirect(config.webOrigin);
  } catch (e) {
    console.error(e);
    res.status(502).send("Could not complete login with Path of Exile.");
  }
});

app.post("/auth/logout", (req, res) => {
  sessions.delete(req.cookies?.sid as string);
  res.clearCookie("sid").json({ ok: true });
});

// Run an API call with the session's token, refreshing once if it has expired.
async function withToken<T>(req: express.Request, call: (token: string) => Promise<T>): Promise<T> {
  const s = getSession(req);
  if (!s?.tokens) throw new poe.PoeApiError(401, "Not signed in");
  try {
    return await call(s.tokens.access_token);
  } catch (e) {
    if (e instanceof poe.PoeApiError && e.status === 401 && s.tokens.refresh_token) {
      s.tokens = await poe.refresh(s.tokens.refresh_token);
      return call(s.tokens.access_token);
    }
    throw e;
  }
}

const handle = (fn: (req: express.Request) => Promise<unknown>): express.RequestHandler => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (e) {
    if (e instanceof poe.PoeApiError) {
      if (e.retryAfter) res.setHeader("Retry-After", String(e.retryAfter));
      return void res.status(e.status).json({ error: e.message });
    }
    console.error(e);
    res.status(500).json({ error: "Unexpected error" });
  }
};

app.get("/api/me", handle(async (req) => {
  if (!getSession(req)?.tokens) throw new poe.PoeApiError(401, "Not signed in");
  return config.mock ? mockProfile : withToken(req, poe.getProfile);
}));

app.get("/api/characters", handle(async (req) => {
  if (!getSession(req)?.tokens) throw new poe.PoeApiError(401, "Not signed in");
  return config.mock ? { characters: mockCharacters } : withToken(req, (t) => poe.getCharacters(t, "poe2"));
}));

app.listen(config.port, () => console.log(`server on :${config.port} (${config.mock ? "MOCK" : "live"} mode)`));

/* WHO IS ASKING. Cloudflare Access stands in front of /api/* and lets through only people Rob invited
 * (Rob, 2026-09-24: invite-only, Google sign-in). Every request it lets through carries a signed token in
 * Cf-Access-Jwt-Assertion, and the Worker checks it again rather than trusting that it was checked: the
 * signature against the team's published keys, the audience (this application and no other), the
 * issuer, the expiry, and that the token names a person. A misconfigured rule at the edge should fail
 * closed here, not open.
 *
 * Plain WebCrypto, no library: the Worker has none, and neither does the repository.
 */
import {groupsConfigured, ruleGroups} from "./access-groups.mjs";

const enc = new TextEncoder(), dec = new TextDecoder();
const bytes = (b64url) => {
  let s = b64url.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const json = (b64url) => JSON.parse(dec.decode(bytes(b64url)));

export class Unauthorized extends Error {
  constructor(why) {super(why); this.name = "Unauthorized";}
}

/* The team's signing keys, cached for ten minutes and refetched once when a token names a key the
   cache has not seen -- which is what a key rotation looks like from here.
   A KEY ADDRESS THAT IS SLOW OR DOWN HOLDS NO ONE FOR LONG (ROB-786). Every fetch has a time limit. Keys past their ten
   minutes are still used while a refresh is slow or failing, until they are KEEP_MS old and never longer: that is how long
   a key Access has withdrawn could go on being accepted here. One request in RETRY_MS tries the refresh and the rest use
   the keys in hand: they read a time, never that request's promise, which Workers forbids. With no keys young enough, or
   a key id they do not hold, a fetch that fails refuses the request. */
const FRESH_MS = 600_000, KEEP_MS = 1_200_000, RETRY_MS = 30_000;
const REFRESH_WAIT_MS = 1000, LOAD_WAIT_MS = 5000;   /* with older keys to fall back on, and without */
const noKeys = () => ({url: "", at: 0, retryAt: 0, keys: new Map()});
let cache = noKeys();
export const forgetKeys = () => {cache = noKeys();};
async function imported(listed) {
  const found = new Map();
  for (const jwk of listed || []) {
    if (jwk.kty !== "RSA" || !jwk.kid) continue;
    found.set(jwk.kid, await crypto.subtle.importKey("jwk", {kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true},
      {name: "RSASSA-PKCS1-v1_5", hash: "SHA-256"}, false, ["verify"]));
  }
  return found;
}
async function load(url, fetchImpl, now, waitMs) {
  const response = await fetchImpl(url, {signal: AbortSignal.timeout(waitMs)});
  if (!response.ok) throw new Unauthorized(`the Access signing keys did not load (${response.status})`);
  const found = await imported((await response.json()).keys);
  cache = {url, at: now, retryAt: 0, keys: found};
  return found;
}
/* `published` is ACCESS_JWKS: the keys given directly, for the local end-to-end run only
   (tests/uat/cloud-e2e.mjs passes it to `wrangler dev`). tools/release-pages.mjs refuses any release
   whose configuration sets it, so a deployed Worker only ever trusts the keys its Access team publishes. */
async function keys(team, {fetchImpl = fetch, now = Date.now(), refresh = false, published = ""}) {
  if (published) return imported(JSON.parse(published).keys);
  const url = `https://${team}/cdn-cgi/access/certs`, held = cache, age = now - held.at;
  if (refresh || held.url !== url || age >= KEEP_MS) return load(url, fetchImpl, now, LOAD_WAIT_MS);
  if (age < FRESH_MS || now < held.retryAt) return held.keys;
  held.retryAt = now + RETRY_MS;
  try {return await load(url, fetchImpl, now, REFRESH_WAIT_MS);}
  catch (error) {
    console.warn(`access: the signing keys could not be refreshed, so the last ones are used until they are ${KEEP_MS / 60_000} minutes old: ${error.message}`);
    return held.keys;
  }
}

/**
 * @returns {Promise<{email: string}>} the person the token names, lower-cased
 * @throws {Unauthorized} for anything short of a valid token for this application naming a person
 */
export async function verifyAccess(request, env, deps = {}) {
  /* `deps.audience` names another Access application on the same team, or a list of them: the AI door has its own
     (cloud/ai.mjs), and takes this one's too where it is open to everyone signed in. */
  const team = env.ACCESS_TEAM_DOMAIN, audiences = [].concat(deps.audience || env.ACCESS_AUD).filter(Boolean);
  if (!team || !audiences.length) throw new Error("ACCESS_TEAM_DOMAIN and ACCESS_AUD must be set; refusing every request until they are");
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) throw new Unauthorized("no Access token");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Unauthorized("a malformed token");
  let header, claims;
  try {header = json(parts[0]); claims = json(parts[1]);} catch {throw new Unauthorized("a malformed token");}
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Unauthorized("an unexpected signing algorithm");
  const now = deps.now ?? Date.now();
  const published = env.ACCESS_JWKS || "";
  let key = (await keys(team, {...deps, now, published})).get(header.kid);
  if (!key && !published) key = (await keys(team, {...deps, now, refresh: true})).get(header.kid);
  if (!key) throw new Unauthorized("a key Access has not published");
  let signed = false;
  try {signed = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytes(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`));} catch {}
  if (!signed) throw new Unauthorized("a bad signature");
  const seconds = Math.floor(now / 1000);
  const named = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.some((audience) => named.includes(audience))) throw new Unauthorized("a token for another application");
  if (claims.iss !== `https://${team}`) throw new Unauthorized("a token from another issuer");
  if (typeof claims.exp !== "number" || claims.exp < seconds - 30) throw new Unauthorized("an expired token");
  if (typeof claims.nbf === "number" && claims.nbf > seconds + 30) throw new Unauthorized("a token that is not valid yet");
  /* A service token has no email. Libraries belong to people, so a service token is not a person here -- except at a
     release that seats one (SERVICE_SEATS, the cloud-staging profile only: tools/release-pages.mjs refuses it anywhere
     else). There a token Access issued to a service token (its client id, `common_name`), checked like any other above,
     is a test identity of its own: a session's automated checks of staging (the review response's L6), or one of the
     agents that play it (M8, G-C), each token one, so four agents are four seats. It is named so it is no one's address
     -- the Worker keys a person by what it is handed here, and nothing else reads it as mail. Only a service token
     Access admits reaches here: staging's Service Auth policies. */
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  /* `deps.service` is a route that takes a service token as itself, for the one audience it named: the feedback loop's
     admin routes, read and written by the triage agent's token for its own Access application (cloud/feedback.mjs). */
  if (!email && (env.SERVICE_SEATS === "on" || deps.service === true) && typeof claims.common_name === "string" && claims.common_name.trim()) return {email: await serviceIdentity(claims.common_name.trim()), service: true};
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Unauthorized("a token that names no person");
  return {email};
}

/** Who a service token is, where a release seats one: `service:` and the first twelve hex of its client id's SHA-256 --
    the same token always the same identity, two tokens two, never a person's address, and the client id not repeated. */
/* THE THREE ACCESS GROUPS (Rob, 2026-10-26: "a user group authorized for everything in CrankHub ... Game Theory Insiders.
 * The second user group will be General Access. General Access will never be able to run or cause token costs ... The
 * third user group is me, and I would have access to absolutely everything, including all game logs"). Since 2026-11-03
 * (ROB-440) the Cloudflare Access rule groups are the only list of who is in each (cloud/access-groups.mjs):
 *
 *   owner     in the "Admin" rule group; or the one address in OWNER_EMAIL, a Worker variable set in the dashboard and never
 *             written in this repository, kept as the fallback that needs no API call
 *   insider   in the "Game Theory Insiders" rule group
 *   general   everyone else Access admits ("CrankMagic Invitees"): the library, decks, Play against the rules-only AI, never
 *             a cent spent
 *
 * Where this copy has no Access API configured (ACCESS_API_TOKEN and CLOUDFLARE_ACCOUNT_ID: a local run, or a release before
 * Rob installs the secret), the old roster table ai_allowlist still answers "insider". That is the migration path only: once
 * the groups are configured the table is never read, and nothing writes it any more. When the groups cannot be read, nobody
 * is an insider (fail closed); the owner by OWNER_EMAIL still is.
 *
 * The group is read here and nowhere else, so every spending route asks the same question (cloud/ai.mjs `allowed`), and
 * the browser is told its group (/api/me) only to hide what it may not press: the Worker is the gate.
 * `deps.fetchImpl` stands in for the network in a suite.
 */
export const GROUPS = Object.freeze(["owner", "insider", "general"]);
export async function groupOf(email, env, db, deps = {}) {
  const who = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!who.includes("@")) return "general";
  const owner = String(env?.OWNER_EMAIL || "").trim().toLowerCase();
  if (owner && who === owner) return "owner";
  if (groupsConfigured(env)) {
    let groups;
    try {groups = await ruleGroups(env, {fetchImpl: deps.fetchImpl || fetch});}
    catch (error) {console.warn(`groupOf: the Access groups could not be read, so no one is an insider until they can: ${error.message}`); return "general";}
    if (groups.admin?.members.has(who)) return "owner";
    if (groups.insiders?.members.has(who)) return "insider";
    return "general";
  }
  if (db && (await db.prepare("SELECT 1 AS yes FROM ai_allowlist WHERE email = ?").bind(who).first())) return "insider";
  return "general";
}

export async function serviceIdentity(clientId) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(clientId)));
  return "service:" + [...digest.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Firestore over REST with a Google service account. Works in Cloudflare Workers
// (Web Crypto for the RS256 token), no SDK needed.

const SCOPE = "https://www.googleapis.com/auth/datastore";
let cachedToken = null;

function b64url(bytes) {
  let s = typeof bytes === "string" ? btoa(bytes) : btoa(String.fromCharCode(...new Uint8Array(bytes)));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function accessToken(sa) {
  if (cachedToken && cachedToken.exp > Date.now() + 60000) return cachedToken.token;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: sa.token_uri || "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${header}.${claims}.${b64url(sig)}`,
  });
  const j = await res.json();
  if (!j.access_token) throw new Error("Couldn't get a Google access token: " + JSON.stringify(j));
  cachedToken = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

/* ---------- Value conversion ---------- */
export function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, toValue(x)])) } };
}

export function fromValue(v) {
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("stringValue" in v) return v.stringValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromValue);
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fromValue(x)]));
  return null;
}

const fromDoc = (d) => ({ id: d.name.split("/").pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fromValue(v)])) });

/** A small document API matching js/data/store.js. */
export function firestore(sa) {
  const base = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const call = async (method, url, body) => {
    const res = await fetch(url, { method, headers: { authorization: `Bearer ${await accessToken(sa)}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 404) return null;
    const j = await res.json();
    if (!res.ok) throw new Error(`Firestore ${method} failed: ${j.error?.message || res.status}`);
    return j;
  };
  return {
    async get(path, id) { const d = await call("GET", `${base}/${path}/${encodeURIComponent(id)}`); return d ? fromDoc(d) : null; },
    async list(path) {
      const out = [];
      let token = "";
      do {
        const j = await call("GET", `${base}/${path}?pageSize=300${token ? `&pageToken=${token}` : ""}`);
        (j?.documents || []).forEach((d) => out.push(fromDoc(d)));
        token = j?.nextPageToken || "";
      } while (token);
      return out;
    },
    async set(path, id, data) { await call("PATCH", `${base}/${path}/${encodeURIComponent(id)}`, { fields: toValue(data).mapValue.fields }); },
    async update(path, id, patch) {
      const mask = Object.keys(patch).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
      await call("PATCH", `${base}/${path}/${encodeURIComponent(id)}?${mask}`, { fields: toValue(patch).mapValue.fields });
    },
  };
}

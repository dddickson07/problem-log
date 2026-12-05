// Document store with two backends: Firestore (live) and an in-memory store kept in
// localStorage (preview mode). Pages and data modules only use these functions.
import { PREVIEW } from "../config.js";
import { firestore } from "../firebase.js";
import { sampleData } from "./sample.js";

/* ---------- Memory backend (preview) ---------- */
const MEM_KEY = "solvelog-preview-v1";
let mem = null;
function memLoad() {
  if (mem) return mem;
  try { mem = JSON.parse(localStorage.getItem(MEM_KEY)); } catch { mem = null; }
  if (!mem) { mem = sampleData(); memSave(); }
  return mem;
}
function memSave() { try { localStorage.setItem(MEM_KEY, JSON.stringify(mem)); } catch {} }
export function resetPreviewData() { mem = sampleData(); memSave(); }

function matches(docData, where) {
  if (!where) return true;
  return where.every(([f, op, v]) => {
    const x = docData[f];
    if (op === "==") return x === v;
    if (op === "!=") return x !== v;
    if (op === "in") return v.includes(x);
    if (op === ">=") return x >= v;
    if (op === "<=") return x <= v;
    return true;
  });
}
function sortLimit(rows, { orderBy, limit }) {
  if (orderBy) {
    const [f, dir = "asc"] = orderBy;
    rows.sort((a, b) => (a[f] < b[f] ? -1 : a[f] > b[f] ? 1 : 0) * (dir === "desc" ? -1 : 1));
  }
  return limit ? rows.slice(0, limit) : rows;
}

/* ---------- Helpers ---------- */
export const newId = (prefix = "") =>
  prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const nowIso = () => new Date().toISOString();

/* ---------- API ---------- */
/** path: "problems" or "attempts/abc/events" */
export async function getDoc(path, id) {
  if (PREVIEW) {
    const d = memLoad()[path]?.[id];
    return d ? { id, ...structuredClone(d) } : null;
  }
  const { db, fs } = firestore();
  const snap = await fs.getDoc(fs.doc(db, path, id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listDocs(path, opts = {}) {
  if (PREVIEW) {
    const col = memLoad()[path] || {};
    const rows = Object.entries(col).map(([id, d]) => ({ id, ...structuredClone(d) })).filter((d) => matches(d, opts.where));
    return sortLimit(rows, opts);
  }
  const { db, fs } = firestore();
  const parts = [fs.collection(db, path)];
  (opts.where || []).forEach(([f, op, v]) => parts.push(fs.where(f, op, v)));
  if (opts.orderBy) parts.push(fs.orderBy(opts.orderBy[0], opts.orderBy[1] || "asc"));
  if (opts.limit) parts.push(fs.limit(opts.limit));
  const snap = await fs.getDocs(fs.query(...parts));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function setDoc(path, id, data, { merge = false } = {}) {
  if (PREVIEW) {
    const db = memLoad();
    db[path] = db[path] || {};
    db[path][id] = merge ? { ...(db[path][id] || {}), ...structuredClone(data) } : structuredClone(data);
    memSave();
    return;
  }
  const { db, fs } = firestore();
  await fs.setDoc(fs.doc(db, path, id), data, { merge });
}

export async function updateDoc(path, id, patch) {
  return setDoc(path, id, patch, { merge: true });
}

export async function deleteDoc(path, id) {
  if (PREVIEW) {
    const db = memLoad();
    if (db[path]) delete db[path][id];
    Object.keys(db).filter((p) => p.startsWith(`${path}/${id}/`)).forEach((p) => delete db[p]);
    memSave();
    return;
  }
  const { db, fs } = firestore();
  await fs.deleteDoc(fs.doc(db, path, id));
}

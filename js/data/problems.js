// Problems and their private keys (hidden tests, answers, hints).
//
// problems/{id}: { title, section, kind?, difficulty, techniques[], source, createdBy, createdAt, updatedAt,
//   parts: [{ title, prompt (markdown), setup (python), examples: [{ call, expected }] }],
//   starter (python), compare: "exact" | "unordered", notes (markdown), methods: [{ title, body }] }
// problemKeys/{id}: { hiddenTests: { "0": [{ call, expected }] }, answer: { value, accepted[] }, solution, hints: { "0": [h1, h2, h3] } }
import { getDoc, listDocs, setDoc, updateDoc, deleteDoc, newId, nowIso } from "./store.js";

export function slugify(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "problem";
}

export async function listProblems() {
  return listDocs("problems", { orderBy: ["createdAt", "desc"] });
}

export async function getProblem(id) {
  return getDoc("problems", id);
}

export async function getKey(id) {
  return (await getDoc("problemKeys", id)) || { hiddenTests: {}, hints: {}, answer: null, solution: "" };
}

export async function createProblem(data, key = null) {
  const id = `${slugify(data.title)}-${newId().slice(-4)}`;
  const now = nowIso();
  await setDoc("problems", id, { createdBy: "me", notes: "", methods: [], compare: "exact", starter: "", ...data, createdAt: now, updatedAt: now });
  if (key) await setDoc("problemKeys", id, key);
  return id;
}

export async function updateProblem(id, patch) {
  await updateDoc("problems", id, { ...patch, updatedAt: nowIso() });
}

export async function setKey(id, key) {
  await setDoc("problemKeys", id, key, { merge: true });
}

export async function deleteProblem(id) {
  await deleteDoc("problemKeys", id);
  await deleteDoc("problems", id);
}

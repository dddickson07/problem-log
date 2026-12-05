// Attempts and their timelines.
//
// attempts/{id}: { problemId, problemTitle, section, kind, difficulty, mode, startedAt, endedAt, lastActiveAt,
//   status: "in_progress" | "finished" | "abandoned", partsTotal, partReached, eventChunks,
//   signals: { partsReached, testsPassed, testsTotal, answerCorrect, solved, seconds, targetSeconds, onPace,
//              partSeconds[], hintsOpened, talkShare, longestSilence },
//   review, reviewedAt, rubricVersion }
// attempts/{id}/events/{c000}: { events: [{ t, type, ... }] }
import { getDoc, listDocs, setDoc, updateDoc, deleteDoc, newId, nowIso } from "./store.js";

const ABANDON_MS = 2 * 60 * 60 * 1000;
const CHUNK_SIZE = 150;

export async function listAttempts({ problemId, limit } = {}) {
  // Filter in the browser: a personal log is small, and it avoids needing composite indexes.
  let rows = await listDocs("attempts", { orderBy: ["startedAt", "desc"] });
  if (problemId) rows = rows.filter((r) => r.problemId === problemId);
  rows = rows.map(markAbandoned);
  return limit ? rows.slice(0, limit) : rows;
}

export async function getAttempt(id) {
  const a = await getDoc("attempts", id);
  return a ? markAbandoned(a) : null;
}

function markAbandoned(a) {
  if (a.status === "in_progress" && Date.now() - new Date(a.lastActiveAt || a.startedAt) > ABANDON_MS) return { ...a, status: "abandoned" };
  return a;
}

export async function createAttempt(problem, mode) {
  const id = newId("a");
  const now = nowIso();
  await setDoc("attempts", id, {
    problemId: problem.id, problemTitle: problem.title, section: problem.section, kind: problem.kind || null,
    difficulty: problem.difficulty || null, mode, startedAt: now, lastActiveAt: now, endedAt: null,
    status: "in_progress", partsTotal: problem.parts?.length || 1, partReached: 0, eventChunks: 0, signals: null, review: null,
  });
  return id;
}

export async function updateAttempt(id, patch) {
  await updateDoc("attempts", id, patch);
}

export async function deleteAttempt(id, chunks = 0) {
  for (let i = 0; i < chunks; i++) await deleteDoc(`attempts/${id}/events`, chunkId(i));
  await deleteDoc("attempts", id);
}

const chunkId = (i) => "c" + String(i).padStart(3, "0");

/** Loads the whole timeline, oldest first. */
export async function getEvents(id) {
  const chunks = await listDocs(`attempts/${id}/events`);
  return chunks.sort((a, b) => a.id.localeCompare(b.id)).flatMap((c) => c.events || []);
}

/**
 * Buffers timeline events and writes them in chunks of 150. Call push() for each event,
 * flush() periodically and on end. Rewrites only the current chunk.
 */
export function eventWriter(attemptId, { startChunk = 0, startEvents = [] } = {}) {
  let chunk = startChunk;
  let current = startEvents.slice();
  let dirty = false;
  let writing = Promise.resolve();
  return {
    push(e) { current.push(e); dirty = true; },
    flush() {
      if (!dirty) return writing;
      dirty = false;
      const full = current.length >= CHUNK_SIZE;
      const snapshot = current.slice();
      const idx = chunk;
      if (full) { chunk++; current = []; }
      writing = writing.then(() => setDoc(`attempts/${attemptId}/events`, chunkId(idx), { events: snapshot }))
        .then(() => updateDoc("attempts", attemptId, { eventChunks: Math.max(idx + 1, chunk), lastActiveAt: nowIso() }));
      return writing;
    },
    get chunk() { return chunk; },
  };
}

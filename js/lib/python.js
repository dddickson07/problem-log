// Python runner: talks to the Pyodide worker and stops runs that take too long.
const TIMEOUT_MS = 10000;
const WORKER_URL = new URL("../workers/py-worker.js", import.meta.url);

export function createPython({ onStatus = () => {} } = {}) {
  let worker = null, seq = 0, status = "loading";
  const waiting = new Map();

  function boot() {
    worker = new Worker(WORKER_URL, { type: "module" });
    worker.onmessage = (e) => {
      if (e.data.ready) { status = e.data.ready; onStatus(e.data.ready, e.data.error); if (status === "failed") failAll(); return; }
      const w = waiting.get(e.data.id);
      if (w) { clearTimeout(w.timer); waiting.delete(e.data.id); w.resolve(e.data); }
    };
    worker.onerror = () => { status = "failed"; onStatus("failed", "The Python runner crashed."); failAll(); };
  }
  function failAll() {
    for (const [id, w] of waiting) { clearTimeout(w.timer); w.resolve({ ok: false, unavailable: true, error: "Python couldn't load, so the code wasn't run." }); waiting.delete(id); }
  }
  boot();

  return {
    /** Runs code plus setup, then evaluates each { call, expected }. */
    get status() { return status; },
    run({ code, setup = "", tests = [], unordered = false }) {
      if (status === "failed") return Promise.resolve({ ok: false, unavailable: true, error: "Python couldn't load, so the code wasn't run. Check your connection and reload." });
      const id = ++seq;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          waiting.delete(id);
          worker.terminate();
          onStatus("loading");
          boot();
          resolve({ ok: false, timedOut: true, error: `Stopped after ${TIMEOUT_MS / 1000} seconds. Check for an infinite loop.` });
        }, TIMEOUT_MS + 20000 * (seq === 1)); // the first run also waits for Python to load
        waiting.set(id, { resolve, timer });
        worker.postMessage({ id, code, setup, tests, unordered });
      });
    },
    dispose() { worker?.terminate(); },
  };
}

// Runs Python in a Web Worker with Pyodide, so a stuck loop can be stopped by
// terminating the worker. Each run uses a fresh namespace.
// Module worker: this Pyodide version loads through its ES module build.
import { loadPyodide } from "https://cdn.jsdelivr.net/npm/pyodide@314.0.8/pyodide.mjs";
const PYODIDE = "https://cdn.jsdelivr.net/npm/pyodide@314.0.8/";

let pyodideReady = loadPyodide({ indexURL: PYODIDE });

const HARNESS = `
import sys, io, traceback, json

def _norm(x, unordered):
    if unordered and isinstance(x, (list, tuple, set)):
        try:
            return sorted((_norm(v, False) for v in x), key=repr)
        except Exception:
            return list(x)
    if isinstance(x, tuple):
        return list(x)
    return x

def _run(user_code, setup, tests, unordered):
    out = io.StringIO()
    old = sys.stdout, sys.stderr
    sys.stdout = sys.stderr = out
    ns = {"__name__": "__main__"}
    results, error = [], None
    try:
        exec(compile(setup or "", "<setup>", "exec"), ns)
        exec(compile(user_code, "<your code>", "exec"), ns)
        for t in tests:
            try:
                got = eval(t["call"], ns)
                expected = eval(t["expected"], ns)
                ok = _norm(got, unordered) == _norm(expected, unordered)
                results.append({"call": t["call"], "expected": t["expected"], "got": repr(got), "passed": bool(ok)})
            except Exception as e:
                tb = traceback.format_exception_only(type(e), e)[-1].strip()
                results.append({"call": t["call"], "expected": t["expected"], "got": None, "error": tb, "passed": False})
    except Exception:
        lines = traceback.format_exc().strip().splitlines()
        keep = [l for l in lines if "<your code>" in l or not l.startswith("  File")]
        error = "\\n".join(l for l in keep if "_run" not in l and "exec(compile" not in l)
    finally:
        sys.stdout, sys.stderr = old
    return json.dumps({"stdout": out.getvalue()[-20000:], "results": results, "error": error})
`;

let harnessLoaded = false;

self.onmessage = async (e) => {
  const { id, code, setup, tests, unordered } = e.data;
  try {
    const py = await pyodideReady;
    if (!harnessLoaded) { py.runPython(HARNESS); harnessLoaded = true; }
    const run = py.globals.get("_run");
    const json = run(code, setup || "", py.toPy(tests || []), !!unordered);
    run.destroy();
    self.postMessage({ id, ok: true, ...JSON.parse(json) });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message || err) });
  }
};

self.postMessage({ ready: "loading" });
pyodideReady.then(() => self.postMessage({ ready: "ready" }), (err) => self.postMessage({ ready: "failed", error: String(err) }));

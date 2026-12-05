// Code editor: Monaco (the editor in VS Code, and in CoderPad interviews) loaded from a
// CDN, with a plain textarea fallback if it can't load.
const MONACO = "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min";
let monacoPromise = null;

function loadMonaco() {
  if (monacoPromise) return monacoPromise;
  monacoPromise = new Promise((resolve, reject) => {
    window.MonacoEnvironment = {
      getWorkerUrl: () => URL.createObjectURL(new Blob([`self.MonacoEnvironment={baseUrl:"${MONACO}/"};importScripts("${MONACO}/vs/base/worker/workerMain.js");`], { type: "text/javascript" })),
    };
    const s = document.createElement("script");
    s.src = `${MONACO}/vs/loader.js`;
    s.onload = () => {
      window.require.config({ paths: { vs: `${MONACO}/vs` } });
      window.require(["vs/editor/editor.main"], () => resolve(window.monaco), reject);
    };
    s.onerror = reject;
    document.head.appendChild(s);
    setTimeout(() => reject(new Error("timeout")), 15000);
  });
  return monacoPromise;
}

/** Returns { getValue, setValue, focus, onChange, onRun, dispose }. */
export async function createEditor(el, { value = "", readOnly = false } = {}) {
  const changeHandlers = [], runHandlers = [];
  try {
    const monaco = await loadMonaco();
    const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
    monaco.editor.defineTheme("solvelog", {
      base: "vs", inherit: true, rules: [],
      colors: { "editor.background": v("--slate-2"), "editorLineNumber.foreground": v("--slate-9"), "editorLineNumber.activeForeground": v("--slate-12"), "editor.lineHighlightBackground": v("--slate-3") },
    });
    const ed = monaco.editor.create(el, {
      value, language: "python", theme: "solvelog", readOnly, automaticLayout: true, minimap: { enabled: false },
      fontFamily: "IBM Plex Mono, ui-monospace, monospace", fontSize: 13, lineHeight: 20, tabSize: 4, insertSpaces: true,
      scrollBeyondLastLine: false, renderLineHighlight: "line", padding: { top: 12 }, quickSuggestions: false,
      suggestOnTriggerCharacters: false, wordBasedSuggestions: "off", parameterHints: { enabled: false }, // no autocomplete: interviews don't have it
    });
    ed.onDidChangeModelContent(() => changeHandlers.forEach((f) => f()));
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runHandlers.forEach((f) => f()));
    return {
      kind: "monaco",
      getValue: () => ed.getValue(),
      setValue: (v) => ed.setValue(v),
      focus: () => ed.focus(),
      onChange: (f) => changeHandlers.push(f),
      onRun: (f) => runHandlers.push(f),
      dispose: () => ed.dispose(),
    };
  } catch {
    el.innerHTML = "";
    const ta = document.createElement("textarea");
    ta.className = "code-fallback"; ta.spellcheck = false; ta.value = value; ta.readOnly = readOnly;
    ta.setAttribute("aria-label", "Code editor");
    el.appendChild(ta);
    ta.addEventListener("input", () => changeHandlers.forEach((f) => f()));
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab") { e.preventDefault(); ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end"); changeHandlers.forEach((f) => f()); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runHandlers.forEach((f) => f()); }
    });
    return {
      kind: "textarea",
      getValue: () => ta.value,
      setValue: (v) => { ta.value = v; },
      focus: () => ta.focus(),
      onChange: (f) => changeHandlers.push(f),
      onRun: (f) => runHandlers.push(f),
      dispose: () => {},
    };
  }
}

// Minimal, safe Markdown for problem prompts and notes. Everything is escaped first;
// only the formatting below is turned back into HTML. Math ($...$ inline, $$...$$ display)
// is typeset by MathJax, which pages load only when a problem contains math.
import { escapeHtml } from "../ui/dom.js";

// Inline math follows Pandoc's rule so prices like "$3 and $1" stay text: the opening $
// must be followed by a non-space, the closing $ preceded by one and not followed by a digit.
const INLINE_MATH = /\$(?=\S)([^$\n]*?\S)\$(?!\d)/g;

function inline(s) {
  return s
    .replace(INLINE_MATH, (_, m) => `\\(${m}\\)`)
    .replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`)
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}

export function markdown(src = "") {
  const lines = escapeHtml(src).replace(/\r/g, "").split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) {
      const body = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
      i++;
      out.push(`<pre class="code-block">${body.join("\n")}</pre>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) items.push(`<li>${inline(lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, ""))}</li>`);
      out.push(ordered ? `<ol class="md-list">${items.join("")}</ol>` : `<ul class="md-list">${items.join("")}</ul>`);
      continue;
    }
    if (/^#{1,3}\s/.test(line)) { out.push(`<h3 class="t-section">${inline(line.replace(/^#+\s/, ""))}</h3>`); i++; continue; }
    if (!line.trim()) { i++; continue; }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^```/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i]) && !/^#{1,3}\s/.test(lines[i])) para.push(lines[i++]);
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return out.join("");
}

export const hasMath = (s = "") => /\\\(|\$\$/.test(s);

let mathjax = null;
/** Loads MathJax once and typesets math inside el. */
export function typeset(el) {
  if (!hasMath(el.textContent)) return;
  if (!mathjax) {
    window.MathJax = { tex: { inlineMath: [["\\(", "\\)"]], displayMath: [["$$", "$$"]] }, svg: { fontCache: "global" }, startup: { typeset: false } };
    mathjax = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js";
      s.onload = () => window.MathJax.startup.promise.then(resolve);
      document.head.appendChild(s);
    });
  }
  mathjax.then(() => window.MathJax.typesetPromise([el]));
}

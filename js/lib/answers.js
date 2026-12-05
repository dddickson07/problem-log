// Checks probability answers. Equivalent forms count: "8/35", "0.2286", "1 - 27/35".
// A tiny arithmetic parser (numbers, + - * / ^, parentheses), never eval.

export function evaluate(expr) {
  const src = String(expr).replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\*\*/g, "^");
  let i = 0;
  const peek = () => src[i];
  const num = () => {
    const m = src.slice(i).match(/^(\d+\.?\d*|\.\d+)(%?)/);
    if (!m) throw new Error("number expected");
    i += m[0].length;
    return parseFloat(m[1]) / (m[2] ? 100 : 1);
  };
  const atom = () => {
    if (peek() === "(") { i++; const v = sum(); if (src[i++] !== ")") throw new Error(") expected"); return v; }
    if (peek() === "-") { i++; return -atom(); }
    return num();
  };
  const power = () => { let v = atom(); if (peek() === "^") { i++; v = Math.pow(v, power()); } return v; };
  const product = () => { let v = power(); while (peek() === "*" || peek() === "/") { const op = src[i++]; const r = power(); v = op === "*" ? v * r : v / r; } return v; };
  const sum = () => { let v = product(); while (peek() === "+" || peek() === "-") { const op = src[i++]; const r = product(); v = op === "+" ? v + r : v - r; } return v; };
  const v = sum();
  if (i !== src.length || !Number.isFinite(v)) throw new Error("unexpected input");
  return v;
}

/** true / false, or null if the answer can't be read as a number. */
export function checkAnswer(given, key) {
  if (!key?.value) return null;
  let g;
  try { g = evaluate(given); } catch { return null; }
  for (const form of [key.value, ...(key.accepted || [])]) {
    try { if (Math.abs(evaluate(form) - g) <= 1e-4) return true; } catch { /* ignore unreadable key forms */ }
  }
  return false;
}

// Small DOM helpers. `html` escapes every interpolated value unless it was made with
// `raw()` or is itself the result of `html`, so user text can never inject markup.

const RAW = Symbol("raw");

export function raw(str) {
  return { [RAW]: true, value: String(str) };
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function toHtml(value) {
  if (value == null || value === false) return "";
  if (Array.isArray(value)) return value.map(toHtml).join("");
  if (typeof value === "object" && value[RAW]) return value.value;
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => { out += toHtml(v) + strings[i + 1]; });
  return raw(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Replaces an element's contents with an `html` result and hydrates icons in it. */
export function render(el, content) {
  el.innerHTML = toHtml(content);
  if (window.hydrateIcons) window.hydrateIcons(el);
}

export function mmss(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

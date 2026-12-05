// Entry point: signs in, then renders the page for the current URL inside the app shell.
import { initFirebase, watchUser, signIn, signOut } from "./firebase.js";
import { route, parseHash, match } from "./router.js";
import { html, render, $ } from "./ui/dom.js";
import { icon } from "./ui/components.js";
import { toast } from "./ui/toast.js";
import { OWNER_EMAIL } from "./config.js";

route("/", () => import("./pages/home.js"), { nav: "home" });
route("/problems", () => import("./pages/problems.js"), { nav: "problems" });
route("/problems/new", () => import("./pages/problem-edit.js"), { nav: "problems" });
route("/problems/:id/edit", () => import("./pages/problem-edit.js"), { nav: "problems" });
route("/problems/:id", () => import("./pages/problem.js"), { nav: "problems" });
route("/problems/:id/solve", () => import("./pages/workspace.js"), { nav: "problems" });
route("/attempts", () => import("./pages/attempts.js"), { nav: "attempts" });
route("/attempts/:id", () => import("./pages/attempt.js"), { nav: "attempts" });
route("/profile", () => import("./pages/profile.js"), { nav: "profile" });
route("/connect", () => import("./pages/connect.js"), { nav: null });

const NAV = [
  { key: "home", href: "#/", label: "Home", icon: "house" },
  { key: "problems", href: "#/problems", label: "Problems", icon: "list-checks" },
  { key: "attempts", href: "#/attempts", label: "Attempts", icon: "history" },
  { key: "profile", href: "#/profile", label: "Profile", icon: "chart-line" },
];

const root = document.getElementById("app");
let current = { user: null, cleanup: null };
let menuCloser = null;
document.addEventListener("click", (e) => menuCloser && menuCloser(e));

function shell(activeNav) {
  return html`<div class="shell">
    <aside class="shell__side">
      <a class="shell__brand" href="#/">Solve Log</a>
      <nav class="nav" aria-label="Main">${NAV.map((n) => html`<a class="nav-item" href="${n.href}" ${n.key === activeNav ? html`aria-current="page"` : ""}>${icon(n.icon)}${n.label}</a>`)}</nav>
      <div class="shell__foot">
        <button class="btn btn--ghost shell__account" id="accountBtn" aria-haspopup="menu" aria-expanded="false">${icon("ellipsis")}<span>Settings</span></button>
        <div class="menu shell__menu" id="accountMenu" role="menu" hidden>
          <button class="menu__item" role="menuitem" data-act="connect">${icon("sparkles")}Connect Claude</button>
          <button class="menu__item" role="menuitem" data-act="mic">${icon("mic")}Test microphone</button>
          <div class="menu__sep"></div>
          <button class="menu__item" role="menuitem" data-act="signout">Sign out</button>
        </div>
      </div>
    </aside>
    <main class="shell__main" id="view" tabindex="-1"></main>
  </div>`;
}

function bindShell() {
  const btn = $("#accountBtn"), menu = $("#accountMenu");
  const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.onclick = (e) => { e.stopPropagation(); const open = menu.hidden; menu.hidden = !open; btn.setAttribute("aria-expanded", String(open)); if (open) menu.querySelector(".menu__item").focus(); };
  menuCloser = (e) => { if (!menu.hidden && !menu.contains(e.target)) close(); };
  menu.addEventListener("keydown", (e) => {
    const items = [...menu.querySelectorAll(".menu__item")], i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { close(); btn.focus(); }
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });
  menu.onclick = async (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return; close();
    if (act === "signout") { await signOut(); }
    if (act === "connect") location.hash = "/connect";
    if (act === "mic") testMic();
  };
}

async function testMic() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    toast("Microphone is working");
  } catch {
    toast("Microphone is blocked. Allow it from the address bar", { icon: "circle-alert" });
  }
}

async function showRoute() {
  const { path, query } = parseHash();
  const found = match(path);
  if (current.cleanup) { current.cleanup(); current.cleanup = null; }
  const page = found ? await found.route.load() : await import("./pages/not-found.js");
  const out = await page.render(found ? found.params : {}, query, current.user);
  document.title = out.title ? `${out.title} · Solve Log` : "Solve Log";

  if (out.layout === "full") {
    root.className = "app app--full";
    render(root, out.content);
  } else {
    root.className = "app";
    render(root, shell(found?.route.nav));
    bindShell();
    render($("#view"), out.content);
  }
  if (out.mount) current.cleanup = out.mount(root) || null;
  const focusTarget = $("#view") || root.querySelector("h1");
  focusTarget?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function showSignedOut() {
  document.title = "Sign in · Solve Log";
  root.className = "app app--full";
  render(root, html`<div class="gate"><div class="panel gate__panel">
    <div class="empty">
      <div class="empty__title">Sign in to Solve Log</div>
      <div class="empty__body">Your problems, attempts and reviews are private to your Google account.</div>
      <button class="btn btn--primary" id="signInBtn">Continue with Google</button>
      <div class="field__error" id="signInError" hidden></div>
    </div></div></div>`);
  $("#signInBtn").onclick = async () => {
    const b = $("#signInBtn"); b.setAttribute("aria-busy", "true");
    try { await signIn(); }
    catch (e) {
      b.removeAttribute("aria-busy");
      if (e.code !== "auth/popup-closed-by-user") { const err = $("#signInError"); err.hidden = false; err.textContent = "Couldn't sign in. Try again, and allow pop-ups for this site if Chrome blocked one."; }
    }
  };
}

function showWrongAccount(user) {
  document.title = "Wrong account · Solve Log";
  root.className = "app app--full";
  render(root, html`<div class="gate"><div class="panel gate__panel">
    <div class="empty">
      <div class="empty__title">This account can't open Solve Log</div>
      <div class="empty__body">You're signed in as ${user.email}. Sign out and continue with ${OWNER_EMAIL}.</div>
      <button class="btn btn--primary" id="switchBtn">Sign out</button>
    </div></div></div>`);
  $("#switchBtn").onclick = () => signOut();
}

async function boot() {
  try { await initFirebase(); }
  catch {
    root.className = "app app--full";
    render(root, html`<div class="gate"><div class="alert alert--cost">${icon("circle-alert")}<span>Couldn't load Solve Log. Check your connection and reload the page.</span></div></div>`);
    return;
  }
  watchUser(({ state, user }) => {
    current.user = user;
    if (state === "signed-out") showSignedOut();
    else if (state === "wrong-account") showWrongAccount(user);
    else { window.onhashchange = showRoute; showRoute(); }
  });
}

boot();

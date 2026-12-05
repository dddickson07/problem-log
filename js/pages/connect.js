// Connect Claude: where the connector link lives, plus the setup steps.
import { html, $ } from "../ui/dom.js";
import { pageHeader, icon } from "../ui/components.js";
import { getDoc, setDoc } from "../data/store.js";
import { toast } from "../ui/toast.js";

const GUIDE = "https://github.com/dddickson07/problem-log/blob/main/worker/SETUP.md";

export async function render() {
  const settings = (await getDoc("settings", "me")) || {};
  return {
    title: "Connect Claude",
    content: html`<div class="page page--narrow">
      ${pageHeader({ title: "Connect Claude" })}
      <p class="t-body t-secondary block">The connector lets Claude read your attempts, save reviews to them, and add problems to your log. It runs on Cloudflare's free plan and you set it up once.</p>
      <section class="panel panel__body block">
        <form id="linkForm" class="field" novalidate>
          <label class="field__label" for="link">Connector link</label>
          <div class="row-wrap"><input class="input mono" id="link" type="url" autocomplete="off" spellcheck="false" value="${settings.connectorUrl || ""}" placeholder="https://solve-log.you.workers.dev/mcp/your-secret" style="flex:1">
            <button type="button" class="btn" id="copyLink">${icon("copy")}Copy</button><button type="submit" class="btn btn--primary">Save</button></div>
          <span class="field__help">It contains your secret, so keep it private. It's stored only in your private database.</span>
          <span class="field__error" id="linkError" hidden></span>
        </form>
      </section>
      <section class="block">
        <h2 class="t-section" style="margin-bottom:var(--space-2)">Setting it up</h2>
        <ol class="prose steps">
          <li>In Firebase, create a key for the connector under Project settings, Service accounts.</li>
          <li>Create a free Cloudflare worker named solve-log and paste in the connector code.</li>
          <li>Add two secrets to the worker: a random <code>MCP_SECRET</code> and the Firebase key.</li>
          <li>In Claude, add a custom connector with the link, and save the same link above.</li>
        </ol>
        <p class="t-ui" style="margin-top:var(--space-3)"><a href="${GUIDE}" target="_blank" rel="noopener">Read the full setup guide ${icon("external-link")}</a></p>
      </section>
      <section>
        <h2 class="t-section" style="margin-bottom:var(--space-2)">Things to ask Claude</h2>
        <ul class="prose"><li>"Review my latest Solve Log attempt."</li><li>"Write me a Stripe-style practical problem about refunds and add it to Solve Log."</li><li>"Add hidden tests to my Merge intervals problem."</li><li>"Which habits should I work on this week?"</li></ul>
      </section>
    </div>`,
    mount(root) {
      const input = $("#link", root), err = $("#linkError", root);
      $("#linkForm", root).onsubmit = async (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (v && !/^https:\/\/[^/]+\/mcp\/[^/]{16,}$/.test(v)) { err.hidden = false; err.textContent = "That doesn't look like a connector link. It should end in /mcp/ and your secret."; input.setAttribute("aria-invalid", "true"); return; }
        err.hidden = true; input.removeAttribute("aria-invalid");
        await setDoc("settings", "me", { connectorUrl: v }, { merge: true });
        toast("Link saved");
      };
      $("#copyLink", root).onclick = async () => {
        if (!input.value.trim()) { toast("Save your connector link first", { icon: "info" }); return; }
        try { await navigator.clipboard.writeText(input.value.trim()); toast("Link copied"); } catch { toast("Couldn't copy. Select the link and copy it yourself.", { icon: "circle-alert" }); }
      };
    },
  };
}

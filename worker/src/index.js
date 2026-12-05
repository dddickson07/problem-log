// Solve Log MCP connector: a remote MCP server (Streamable HTTP, JSON responses) on
// Cloudflare Workers. Add https://<worker>/mcp/<MCP_SECRET> to Claude as a custom connector.
//
// Secrets (set in Cloudflare): MCP_SECRET (a long random string), FIREBASE_SERVICE_ACCOUNT (the JSON key).
import { firestore } from "./firestore.js";
import { TOOLS, PROMPTS } from "./tools.js";

const PROTOCOL = "2025-06-18";
const RUBRIC_URL = "https://raw.githubusercontent.com/dddickson07/problem-log/main/docs/rubric.md";
let rubricCache = null;

export async function handleRpc(msg, ctx) {
  const { id, method, params = {} } = msg;
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize":
      return ok({
        protocolVersion: params.protocolVersion || PROTOCOL,
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: "solve-log", version: "1.0.0" },
        instructions: "Solve Log is David's interview-practice log. To review an attempt, always call get_rubric first and follow it. Never reveal problem solutions, hidden tests or hints unless David asks.",
      });
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(-32602, `Unknown tool ${params.name}`);
      try {
        const out = await tool.run(params.arguments || {}, ctx);
        const isError = !!(out && (out.error || out.rejected));
        return ok({ content: [{ type: "text", text: JSON.stringify(out, null, 1) }], isError });
      } catch (e) {
        return ok({ content: [{ type: "text", text: `Error: ${e.message}` }], isError: true });
      }
    }
    case "prompts/list":
      return ok({ prompts: PROMPTS.map(({ name, description, arguments: args }) => ({ name, description, arguments: args })) });
    case "prompts/get": {
      const p = PROMPTS.find((x) => x.name === params.name);
      if (!p) return fail(-32602, `Unknown prompt ${params.name}`);
      return ok({ description: p.description, messages: p.messages(params.arguments || {}) });
    }
    default:
      return id === undefined ? null : fail(-32601, `Method not found: ${method}`);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, mcp-session-id, mcp-protocol-version", "access-control-allow-methods": "POST, GET, OPTIONS" };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (!env.MCP_SECRET || url.pathname !== `/mcp/${env.MCP_SECRET}`) return new Response("Not found", { status: 404 });
    if (request.method === "GET") return new Response("Method not allowed", { status: 405, headers: { ...cors, allow: "POST" } });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

    let sa;
    try { sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT); } catch { return new Response("FIREBASE_SERVICE_ACCOUNT isn't set or isn't valid JSON", { status: 500 }); }
    const ctx = {
      db: firestore(sa),
      rubric: async () => {
        if (rubricCache && rubricCache.at > Date.now() - 10 * 60 * 1000) return rubricCache.text;
        const res = await fetch(RUBRIC_URL);
        rubricCache = { text: await res.text(), at: Date.now() };
        return rubricCache.text;
      },
    };

    let body;
    try { body = await request.json(); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: cors }); }
    const batch = Array.isArray(body);
    const responses = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(m, ctx)))).filter(Boolean);
    if (!responses.length) return new Response(null, { status: 202, headers: cors });
    return Response.json(batch ? responses : responses[0], { headers: { ...cors, "mcp-protocol-version": PROTOCOL } });
  },
};

// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// Pont MCP local (stdio) → Tessera (Streamable HTTP signé HMAC).
//
// Usage :
//   TESSERA_MCP_URL="https://tessera.gwenaf.fr/api/mcp" \
//   TESSERA_KEY_ID="tessera_..." TESSERA_SECRET="..." \
//   npx tsx scripts/mcp-bridge.ts
//
// Déclarer ensuite dans le client MCP (ex. claude_desktop_config.json) :
//   { "mcpServers": { "tessera": { "command": "npx", "args": ["tsx", "/chemin/scripts/mcp-bridge.ts"],
//     "env": { "TESSERA_MCP_URL": "...", "TESSERA_KEY_ID": "...", "TESSERA_SECRET": "..." } } } }
import { createHash, createHmac } from "crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const URL_ = process.env.TESSERA_MCP_URL ?? "https://tessera.gwenaf.fr/api/mcp";
const KEY_ID = process.env.TESSERA_KEY_ID ?? "";
const SECRET = process.env.TESSERA_SECRET ?? "";

if (!KEY_ID || !SECRET) {
  console.error("TESSERA_KEY_ID et TESSERA_SECRET requis (credentials de l'agent, créés dans /admin/agents).");
  process.exit(1);
}

function sha256Hex(input: string | Buffer) {
  return createHash("sha256").update(input).digest("hex");
}

// fetch signé : ajoute x-tessera-key-id / x-tessera-timestamp / x-tessera-signature à chaque requête
async function signedFetch(input: string | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : input.toString();
  const method = (init?.method ?? "GET").toUpperCase();
  const path = new URL(url).pathname;
  const body = typeof init?.body === "string" ? init.body : init?.body ? String(init.body) : "";
  const ts = Date.now().toString();
  const sig = createHmac("sha256", SECRET)
    .update([ts, method, path, sha256Hex(body)].join("\n"))
    .digest("hex");
  const headers = new Headers(init?.headers);
  headers.set("x-tessera-key-id", KEY_ID);
  headers.set("x-tessera-timestamp", ts);
  headers.set("x-tessera-signature", sig);
  return fetch(url, { ...init, headers });
}

async function main() {
  const httpTransport = new StreamableHTTPClientTransport(new URL(URL_), { fetch: signedFetch });
  const client = new Client({ name: "tessera-bridge", version: "0.1.0" });
  await client.connect(httpTransport);

  const server = new Server({ name: "tessera", version: "0.1.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => client.listTools());
  server.setRequestHandler(CallToolRequestSchema, async (req) => client.callTool(req.params));

  await server.connect(new StdioServerTransport());
  console.error(`[tessera-bridge] connecté à ${URL_} — ${client.getServerCapabilities() ? "OK" : ""}`);
}

main().catch((err) => {
  console.error("[tessera-bridge] erreur:", err);
  process.exit(1);
});

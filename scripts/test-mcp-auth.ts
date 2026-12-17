// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { computeSignature, verifyMcpRequest, generateMcpCredentials, sha256Hex } from "../src/lib/mcp-auth";

const creds = generateMcpCredentials();
const secret = creds.secret;
const ts = Date.now().toString();
const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
const sig = computeSignature(secret, ts, "POST", "/api/mcp", sha256Hex(body));

const results: Record<string, boolean> = {};
results["valide"] = verifyMcpRequest({ secret, timestamp: ts, signature: sig, method: "POST", path: "/api/mcp", body }).ok;
results["mauvais secret"] = !verifyMcpRequest({ secret: "0".repeat(64), timestamp: ts, signature: sig, method: "POST", path: "/api/mcp", body }).ok;
results["body altéré"] = !verifyMcpRequest({ secret, timestamp: ts, signature: sig, method: "POST", path: "/api/mcp", body: body + " " }).ok;
results["mauvaise méthode"] = !verifyMcpRequest({ secret, timestamp: ts, signature: sig, method: "GET", path: "/api/mcp", body }).ok;
results["mauvais path"] = !verifyMcpRequest({ secret, timestamp: ts, signature: sig, method: "POST", path: "/api/other", body }).ok;
const oldTs = String(Date.now() - 10 * 60 * 1000);
results["timestamp périmé"] = !verifyMcpRequest({ secret, timestamp: oldTs, signature: computeSignature(secret, oldTs, "POST", "/api/mcp", sha256Hex(body)), method: "POST", path: "/api/mcp", body }).ok;
results["signature tronquée"] = !verifyMcpRequest({ secret, timestamp: ts, signature: sig.slice(0, 32), method: "POST", path: "/api/mcp", body }).ok;
results["timestamp non numérique"] = !verifyMcpRequest({ secret, timestamp: "abc", signature: sig, method: "POST", path: "/api/mcp", body }).ok;

console.log("keyId généré commence par:", creds.keyId.slice(0, 16) + "…");
let allOk = true;
for (const [k, v] of Object.entries(results)) {
  console.log((v ? "PASS" : "FAIL") + "  " + k);
  if (!v) allOk = false;
}
process.exit(allOk ? 0 : 1);

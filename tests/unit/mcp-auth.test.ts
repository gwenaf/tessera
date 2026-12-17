// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect } from "vitest";
import { computeSignature, verifyMcpRequest, generateMcpCredentials, sha256Hex } from "@/lib/mcp-auth";

describe("MCP auth HMAC", () => {
  const { secret } = generateMcpCredentials();
  const ts = Date.now().toString();
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" });
  const sig = computeSignature(secret, ts, "POST", "/api/mcp", sha256Hex(body));
  const base = { secret, timestamp: ts, signature: sig, method: "POST", path: "/api/mcp", body };

  it("accepte une requête correctement signée", () => {
    expect(verifyMcpRequest(base).ok).toBe(true);
  });

  it("refuse un mauvais secret", () => {
    expect(verifyMcpRequest({ ...base, secret: "0".repeat(64) }).ok).toBe(false);
  });

  it("refuse un body altéré", () => {
    expect(verifyMcpRequest({ ...base, body: body + " " }).ok).toBe(false);
  });

  it("refuse une méthode ou un path différents", () => {
    expect(verifyMcpRequest({ ...base, method: "GET" }).ok).toBe(false);
    expect(verifyMcpRequest({ ...base, path: "/api/other" }).ok).toBe(false);
  });

  it("refuse un timestamp périmé", () => {
    const old = String(Date.now() - 10 * 60 * 1000);
    expect(
      verifyMcpRequest({ ...base, timestamp: old, signature: computeSignature(secret, old, "POST", "/api/mcp", sha256Hex(body)) }).ok
    ).toBe(false);
  });

  it("refuse une signature tronquée ou un timestamp non numérique", () => {
    expect(verifyMcpRequest({ ...base, signature: sig.slice(0, 32) }).ok).toBe(false);
    expect(verifyMcpRequest({ ...base, timestamp: "abc" }).ok).toBe(false);
  });

  it("génère des credentials distincts", () => {
    const a = generateMcpCredentials();
    const b = generateMcpCredentials();
    expect(a.keyId).not.toBe(b.keyId);
    expect(a.keyId.startsWith("tessera_")).toBe(true);
  });
});

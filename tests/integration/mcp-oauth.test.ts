// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { createHash } from "crypto";
import { POST as TOKEN_POST } from "@/app/api/oauth/token/route";
import { POST as MCP_POST } from "@/app/api/mcp/route";
import { prisma } from "@/lib/db";
import { computeSignature, sha256Hex } from "@/lib/mcp-auth";
import { hashClientSecret, hashToken, newAccessToken } from "@/lib/oauth";

const CLIENT_ID = "tessera_itclient01";
const CLIENT_SECRET = "it-secret-value";
const REDIRECT = "https://client.example/callback";
const VERIFIER = "it-verifier-abcdef-123456";
const HMAC_KEY_ID = "tessera_ithmac01";
const HMAC_SECRET = "it-hmac-secret";

let agentId: string;

const initializeBody = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "it", version: "1" } },
});

beforeAll(async () => {
  await prisma.mcpAgent.deleteMany({ where: { OR: [{ clientId: CLIENT_ID }, { keyId: HMAC_KEY_ID }] } });
  const agent = await prisma.mcpAgent.create({
    data: {
      name: "it-agent",
      keyId: HMAC_KEY_ID,
      secret: HMAC_SECRET,
      clientId: CLIENT_ID,
      clientSecretHash: hashClientSecret(CLIENT_SECRET),
      redirectUris: [REDIRECT],
    },
  });
  agentId = agent.id;
  await prisma.mcpAuthCode.create({
    data: {
      code: "it-auth-code-1",
      agentId,
      redirectUri: REDIRECT,
      codeChallenge: createHash("sha256").update(VERIFIER).digest("base64url"),
      expiresAt: new Date(Date.now() + 5 * 60 * 1000),
    },
  });
});

afterAll(async () => {
  await prisma.mcpAccessToken.deleteMany({ where: { agentId } });
  await prisma.mcpAuthCode.deleteMany({ where: { agentId } });
  await prisma.mcpAgent.delete({ where: { id: agentId } });
  await prisma.$disconnect();
});

function tokenRequest(params: Record<string, string>) {
  return new NextRequest("http://localhost:3000/api/oauth/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
}

function mcpRequest(headers: Record<string, string>) {
  return new NextRequest("http://localhost:3000/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
    body: initializeBody,
  });
}

describe("OAuth token + MCP", () => {
  it("refuse un code_verifier invalide", async () => {
    const res = await TOKEN_POST(
      tokenRequest({
        grant_type: "authorization_code",
        code: "it-auth-code-1",
        redirect_uri: REDIRECT,
        code_verifier: "wrong-verifier",
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      })
    );
    expect(res.status).toBe(400);
  });

  it("refuse un client_secret invalide", async () => {
    const res = await TOKEN_POST(
      tokenRequest({
        grant_type: "authorization_code",
        code: "it-auth-code-1",
        redirect_uri: REDIRECT,
        code_verifier: VERIFIER,
        client_id: CLIENT_ID,
        client_secret: "bad",
      })
    );
    expect(res.status).toBe(401);
  });

  it("échange le code contre un access token", async () => {
    const res = await TOKEN_POST(
      tokenRequest({
        grant_type: "authorization_code",
        code: "it-auth-code-1",
        redirect_uri: REDIRECT,
        code_verifier: VERIFIER,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.token_type).toBe("Bearer");
    expect(typeof json.access_token).toBe("string");
    expect(await prisma.mcpAccessToken.findUnique({ where: { tokenHash: hashToken(json.access_token) } })).not.toBeNull();
  });

  it("refuse de réutiliser le code (one-time)", async () => {
    const res = await TOKEN_POST(
      tokenRequest({
        grant_type: "authorization_code",
        code: "it-auth-code-1",
        redirect_uri: REDIRECT,
        code_verifier: VERIFIER,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
      })
    );
    expect(res.status).toBe(400);
  });

  it("accepte /api/mcp en Bearer OAuth", async () => {
    const token = newAccessToken();
    await prisma.mcpAccessToken.create({
      data: { tokenHash: hashToken(token), agentId, expiresAt: new Date(Date.now() + 3600_000) },
    });
    const res = await MCP_POST(mcpRequest({ authorization: `Bearer ${token}` }));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("serverInfo");
  });

  it("accepte /api/mcp en signature HMAC", async () => {
    const ts = Date.now().toString();
    const sig = computeSignature(HMAC_SECRET, ts, "POST", "/api/mcp", sha256Hex(initializeBody));
    const res = await MCP_POST(
      mcpRequest({ "x-tessera-key-id": HMAC_KEY_ID, "x-tessera-timestamp": ts, "x-tessera-signature": sig })
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("serverInfo");
  });

  it("refuse /api/mcp sans authentification (401)", async () => {
    const res = await MCP_POST(mcpRequest({}));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("resource_metadata");
  });

  it("refuse un token expiré", async () => {
    const token = "expired-token-test";
    await prisma.mcpAccessToken.create({
      data: { tokenHash: hashToken(token), agentId, expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await MCP_POST(mcpRequest({ authorization: `Bearer ${token}` }));
    expect(res.status).toBe(401);
  });
});

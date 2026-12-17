// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashClientSecret, hashToken, newAccessToken, TOKEN_TTL_SECONDS, verifyPkce } from "@/lib/oauth";
import { timingSafeEqual } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// POST application/x-www-form-urlencoded — échange code + PKCE contre un access token (Bearer, 1 h)
export async function POST(req: NextRequest) {
  const params = await req.formData().catch(() => null);
  if (!params) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const grantType = String(params.get("grant_type") ?? "");
  const code = String(params.get("code") ?? "");
  const redirectUri = String(params.get("redirect_uri") ?? "");
  const verifier = String(params.get("code_verifier") ?? "");
  const clientId = String(params.get("client_id") ?? "");
  const clientSecret = String(params.get("client_secret") ?? "");

  if (grantType !== "authorization_code" || !code || !verifier || !clientId) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const agent = await prisma.mcpAgent.findUnique({ where: { clientId } });
  if (!agent?.active) return NextResponse.json({ error: "invalid_client" }, { status: 401 });

  // Secret client (confidentiel) : vérifié s'il est renseigné côté agent
  if (agent.clientSecretHash) {
    if (!clientSecret) return NextResponse.json({ error: "invalid_client" }, { status: 401 });
    const a = Buffer.from(hashClientSecret(clientSecret));
    const b = Buffer.from(agent.clientSecretHash);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "invalid_client" }, { status: 401 });
    }
  }

  const authCode = await prisma.mcpAuthCode.findUnique({ where: { code } });
  if (
    !authCode ||
    authCode.used ||
    authCode.agentId !== agent.id ||
    authCode.redirectUri !== redirectUri ||
    authCode.expiresAt < new Date() ||
    !verifyPkce(verifier, authCode.codeChallenge)
  ) {
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });
  }

  await prisma.mcpAuthCode.update({ where: { id: authCode.id }, data: { used: true } });

  const token = newAccessToken();
  await prisma.mcpAccessToken.create({
    data: {
      tokenHash: hashToken(token),
      agentId: agent.id,
      expiresAt: new Date(Date.now() + TOKEN_TTL_SECONDS * 1000),
    },
  });

  return NextResponse.json({
    access_token: token,
    token_type: "Bearer",
    expires_in: TOKEN_TTL_SECONDS,
  });
}

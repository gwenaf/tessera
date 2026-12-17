// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { NextResponse } from "next/server";
import { baseUrl } from "@/lib/oauth";

export const dynamic = "force-dynamic";

// RFC 9728 — métadonnées de la ressource protégée (le endpoint MCP)
export async function GET() {
  const issuer = baseUrl();
  return NextResponse.json({
    resource: `${issuer}/api/mcp`,
    authorization_servers: [issuer],
  });
}

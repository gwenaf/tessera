// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { createHmac, createHash, randomBytes, timingSafeEqual } from "crypto";

// Authentification des requêtes MCP par signature HMAC-SHA256.
// Le client signe : "<timestamp>\n<METHOD>\n<path>\n<sha256(body)>" avec son secret.
// Headers attendus : x-tessera-key-id, x-tessera-timestamp (ms), x-tessera-signature (hex).

export const MCP_HEADERS = {
  keyId: "x-tessera-key-id",
  timestamp: "x-tessera-timestamp",
  signature: "x-tessera-signature",
} as const;

export const MCP_MAX_CLOCK_SKEW_MS = 5 * 60 * 1000; // fenêtre ±5 min

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

export function computeSignature(
  secret: string,
  timestamp: string,
  method: string,
  path: string,
  bodyHash: string
): string {
  const payload = [timestamp, method.toUpperCase(), path, bodyHash].join("\n");
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function verifyMcpRequest(opts: {
  secret: string;
  timestamp: string;
  signature: string;
  method: string;
  path: string;
  body: string;
}): { ok: boolean; reason?: string } {
  const ts = Number(opts.timestamp);
  if (!Number.isFinite(ts) || String(ts) !== opts.timestamp.trim()) {
    return { ok: false, reason: "Timestamp invalide (entier en millisecondes attendu)." };
  }
  if (Math.abs(Date.now() - ts) > MCP_MAX_CLOCK_SKEW_MS) {
    return { ok: false, reason: "Timestamp hors de la fenêtre autorisée (±5 min)." };
  }
  const bodyHash = sha256Hex(opts.body ?? "");
  const expected = computeSignature(opts.secret, opts.timestamp.trim(), opts.method, opts.path, bodyHash);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from((opts.signature ?? "").trim(), "hex");
  if (a.length === 0 || a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, reason: "Signature invalide." };
  }
  return { ok: true };
}

export function generateMcpCredentials(): { keyId: string; secret: string } {
  return {
    keyId: "tessera_" + randomBytes(16).toString("hex"),
    secret: randomBytes(32).toString("hex"),
  };
}

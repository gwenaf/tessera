// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { createHash, randomBytes, timingSafeEqual } from "crypto";

export function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newAuthCode(): string {
  return randomBytes(24).toString("base64url");
}

export function newAccessToken(): string {
  return randomBytes(32).toString("base64url");
}

export function newClientId(): string {
  return "tessera_" + randomBytes(12).toString("hex");
}

export function newClientSecret(): string {
  return randomBytes(32).toString("base64url");
}

export function hashClientSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

/** PKCE S256 : base64url(sha256(verifier)) === challenge */
export function verifyPkce(verifier: string, challenge: string): boolean {
  const computed = base64url(createHash("sha256").update(verifier).digest());
  const a = Buffer.from(computed);
  const b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function baseUrl(): string {
  return (process.env.AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export const TOKEN_TTL_SECONDS = 3600; // 1 h
export const AUTH_CODE_TTL_MS = 10 * 60 * 1000; // 10 min

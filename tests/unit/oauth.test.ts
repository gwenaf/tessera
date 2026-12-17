// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { createHash } from "crypto";
import { describe, it, expect } from "vitest";
import { verifyPkce, hashToken, hashClientSecret, newClientId, newClientSecret, newAccessToken, newAuthCode } from "@/lib/oauth";

const b64url = /^[A-Za-z0-9_-]+$/;

describe("OAuth helpers", () => {
  it("valide un PKCE S256 correct", () => {
    const verifier = "test-verifier-123-abcdef";
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    expect(verifyPkce(verifier, challenge)).toBe(true);
  });

  it("refuse un mauvais code_verifier", () => {
    const challenge = createHash("sha256").update("good").digest("base64url");
    expect(verifyPkce("wrong", challenge)).toBe(false);
    expect(verifyPkce("", challenge)).toBe(false);
  });

  it("produit des hashes sha256 hex 64", () => {
    expect(hashToken("x")).toMatch(/^[0-9a-f]{64}$/);
    expect(hashClientSecret("x")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("génère des identifiants au bon format", () => {
    expect(newClientId()).toMatch(/^tessera_[0-9a-f]+$/);
    expect(newClientSecret()).toMatch(b64url);
    expect(newAccessToken()).toMatch(b64url);
    expect(newAuthCode()).toMatch(b64url);
  });

  it("génère des valeurs uniques", () => {
    expect(newClientId()).not.toBe(newClientId());
    expect(newAccessToken()).not.toBe(newAccessToken());
  });
});

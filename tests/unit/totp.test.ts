// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect } from "vitest";
import { newTotpSecret, totpSetup, verifyTotp } from "@/lib/totp";

// Vecteurs officiels RFC 6238 (secret ASCII "12345678901234567890" en base32)
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("TOTP (RFC 6238)", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ])("accepte le code à T=%is", (t, code) => {
    expect(verifyTotp(SECRET, code, 0, t * 1000)).toBe(true);
  });

  it("accepte un code du pas précédent avec window=1", () => {
    expect(verifyTotp(SECRET, "287082", 1, 59 * 1000 + 30 * 1000)).toBe(true);
  });

  it("refuse un mauvais code", () => {
    expect(verifyTotp(SECRET, "999999", 0, 59 * 1000)).toBe(false);
  });

  it("refuse les formats invalides", () => {
    expect(verifyTotp(SECRET, "abc", 1, 59 * 1000)).toBe(false);
    expect(verifyTotp(SECRET, "12345", 1, 59 * 1000)).toBe(false);
    expect(verifyTotp(SECRET, "1234567", 1, 59 * 1000)).toBe(false);
  });

  it("refuse un secret base32 invalide", () => {
    expect(verifyTotp("!!!not-base32!!!", "287082", 0, 59 * 1000)).toBe(false);
  });

  it("fournit l'URI otpauth et un QR code en image", async () => {
    const setup = await totpSetup(SECRET, "a b@example.test");
    expect(setup.uri).toBe(`otpauth://totp/Tessera:a%20b%40example.test?secret=${SECRET}&issuer=Tessera`);
    expect(setup.qr).toMatch(/^data:image\/png;base64,/);
  });

  it("génère des secrets base32 de 160 bits, tous différents", () => {
    const a = newTotpSecret();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(newTotpSecret()).not.toBe(a);
  });
});

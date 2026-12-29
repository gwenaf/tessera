// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// TOTP RFC 6238 (HMAC-SHA1, pas de 30 s, 6 chiffres) — implémentation autonome, zéro dépendance.
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import QRCode from "qrcode";

function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/\s/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) throw new Error("Caractère base32 invalide");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function hotp(secret: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", secret).update(buf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

/** Vérifie un code TOTP (fenêtre ±window pas de 30 s). */
export function verifyTotp(secretBase32: string, token: string, window = 1, nowMs: number = Date.now()): boolean {
  const clean = token.replace(/\s/g, "");
  if (!/^[0-9]{6}$/.test(clean)) return false;
  let secret: Buffer;
  try {
    secret = base32Decode(secretBase32);
  } catch {
    return false;
  }
  const counter = Math.floor(nowMs / 1000 / 30);
  for (let w = -window; w <= window; w++) {
    const expected = hotp(secret, counter + w);
    const a = Buffer.from(expected);
    const b = Buffer.from(clean);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

/** Nouveau secret TOTP : 160 bits aléatoires encodés en base32 (32 caractères). */
export function newTotpSecret(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const byte of randomBytes(20)) bits += byte.toString(2).padStart(8, "0");
  return bits.replace(/.{5}/g, (chunk) => alphabet[parseInt(chunk, 2)]);
}

/** URI à ouvrir (ou saisir) dans une application d'authentification. */
export function totpUri(secret: string, account: string): string {
  return `otpauth://totp/Tessera:${encodeURIComponent(account)}?secret=${secret}&issuer=Tessera`;
}

/** De quoi configurer l'application : clé pour saisie manuelle, URI, et QR code (image en data URL). */
export async function totpSetup(secret: string, account: string) {
  const uri = totpUri(secret, account);
  return { secret, uri, qr: await QRCode.toDataURL(uri, { margin: 1, width: 200 }) };
}

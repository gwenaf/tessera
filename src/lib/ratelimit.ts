// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// Rate limiter en mémoire (instance unique en auto-hébergé).
// Fenêtre glissante simple : max `limit` requêtes par `windowMs` pour une clé donnée.

type Entry = { count: number; resetAt: number };
const buckets = new Map<string, Entry>();

export function rateLimit(key: string, limit: number, windowMs: number): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now > entry.resetAt) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: limit - 1, resetAt };
  }
  entry.count += 1;
  const allowed = entry.count <= limit;
  return { allowed, remaining: Math.max(0, limit - entry.count), resetAt: entry.resetAt };
}

// Nettoyage périodique des entrées expirées (évite une fuite mémoire lente).
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (now > v.resetAt) buckets.delete(k);
}, 60_000).unref?.();

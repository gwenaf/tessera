// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Normalisation des origines autorisées d'un projet.
 *
 * L'en-tête `Origin` envoyé par un navigateur a toujours la forme `https://hote[:port]`.
 * Une saisie admin sans schéma (`app.client.fr`) ne correspondrait jamais : on normalise
 * donc les deux côtés, et on tolère une entrée réduite à un hôte.
 */

const SCHEME_RE = /^[a-z][a-z0-9+.-]*:\/\//;

/** `https://App.Client.fr/` -> `https://app.client.fr` ; `null` si invalide. */
export function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase().replace(/\/+$/, "");
  if (!trimmed || trimmed.endsWith(":")) return null;
  const withScheme = SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Forme « hôte[:port] » d'une origine, utilisée pour la tolérance des saisies sans schéma. */
function hostOf(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    return new URL(SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`).host;
  } catch {
    return null;
  }
}

/** Liste vide = toutes les origines acceptées. */
export function isOriginAllowed(allowedOrigins: string[], origin: string | null): boolean {
  if (allowedOrigins.length === 0) return true;
  if (!origin) return false;
  const target = normalizeOrigin(origin);
  const targetHost = hostOf(origin);
  return allowedOrigins.some((entry) => {
    const normalized = normalizeOrigin(entry);
    if (normalized && normalized === target) return true;
    const entryHost = hostOf(entry);
    return entryHost !== null && entryHost === targetHost;
  });
}

/** CSV admin -> liste normalisée, sans doublon ni entrée invalide. */
export function parseOrigins(csv?: string | null, limit = 50): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of (csv ?? "").split(",")) {
    const normalized = normalizeOrigin(raw);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
    if (out.length >= limit) break;
  }
  return out;
}

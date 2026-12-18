// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect } from "vitest";
import { normalizeOrigin, isOriginAllowed, parseOrigins } from "@/lib/origin";

describe("normalizeOrigin", () => {
  it("complète le schéma manquant", () => {
    expect(normalizeOrigin("app.client.fr")).toBe("https://app.client.fr");
  });

  it("minuscule et retire le slash final", () => {
    expect(normalizeOrigin("https://App.Client.FR/")).toBe("https://app.client.fr");
  });

  it("conserve le port et le sous-domaine", () => {
    expect(normalizeOrigin("http://localhost:3000/")).toBe("http://localhost:3000");
  });

  it("rejette le vide et les entrées non http(s)", () => {
    expect(normalizeOrigin("")).toBeNull();
    expect(normalizeOrigin("   ")).toBeNull();
    expect(normalizeOrigin("file:///etc/passwd")).toBeNull();
    expect(normalizeOrigin("https://")).toBeNull();
  });
});

describe("isOriginAllowed", () => {
  it("liste vide = toutes origines", () => {
    expect(isOriginAllowed([], "https://n-importe-quoi.test")).toBe(true);
    expect(isOriginAllowed([], null)).toBe(true);
  });

  it("accepte l'origine exacte", () => {
    expect(isOriginAllowed(["https://test.albacasas.com"], "https://test.albacasas.com")).toBe(true);
  });

  it("accepte une entrée saisie sans schéma (cas du bug d'origine)", () => {
    expect(isOriginAllowed(["test.albacasas.com"], "https://test.albacasas.com")).toBe(true);
  });

  it("accepte une entrée avec slash final ou casse différente", () => {
    expect(isOriginAllowed(["HTTPS://Test.AlbaCasas.com/"], "https://test.albacasas.com")).toBe(true);
  });

  it("refuse une autre origine, un autre port ou une requête sans Origin", () => {
    expect(isOriginAllowed(["https://albacasas.com"], "https://test.albacasas.com")).toBe(false);
    expect(isOriginAllowed(["http://localhost:3000"], "http://localhost:3001")).toBe(false);
    expect(isOriginAllowed(["https://albacasas.com"], null)).toBe(false);
  });

  it("refuse un suffixe trompeur", () => {
    expect(isOriginAllowed(["https://albacasas.com"], "https://albacasas.com.evil.test")).toBe(false);
  });
});

describe("parseOrigins", () => {
  it("nettoie une saisie CSV admin", () => {
    expect(parseOrigins(" test.albacasas.com , https://albacasas.com/ ,, ")).toEqual([
      "https://test.albacasas.com",
      "https://albacasas.com",
    ]);
  });

  it("supprime les doublons et respecte la limite", () => {
    expect(parseOrigins("a.test, https://a.test")).toEqual(["https://a.test"]);
    expect(parseOrigins("a.test,b.test,c.test", 2)).toEqual(["https://a.test", "https://b.test"]);
  });

  it("renvoie une liste vide pour une saisie absente", () => {
    expect(parseOrigins(undefined)).toEqual([]);
    expect(parseOrigins(null)).toEqual([]);
    expect(parseOrigins("")).toEqual([]);
  });
});

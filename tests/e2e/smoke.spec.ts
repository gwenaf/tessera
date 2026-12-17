// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { test, expect } from "@playwright/test";

test("la page de login expose la clé d'accès et le code A2F", async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveTitle(/Tessera/);
  await expect(page.getByRole("button", { name: "Clé d'accès" })).toBeVisible();
  await expect(page.getByLabel("Clé d'accès admin")).toBeVisible();
  await expect(page.getByLabel("Code A2F (6 chiffres)")).toBeVisible();
});

test("l'admin est protégé : redirection vers /login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("le widget est servi et expose TesseraWidget", async ({ request }) => {
  const res = await request.get("/widget.js");
  expect(res.status()).toBe(200);
  const body = await res.text();
  expect(body).toContain("TesseraWidget");
  expect(body).toContain("data-tessera-mask");
});

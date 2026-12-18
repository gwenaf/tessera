// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { mkdtempSync, rmSync, existsSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { POST } from "@/app/api/public/tickets/route";
import { prisma } from "@/lib/db";

let projectId: string;
let strictProjectId: string;
let bareProjectId: string;
let uploadDir: string;

function formRequest(fields: Record<string, string>, file?: File, headers: Record<string, string> = {}) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  if (file) fd.append("screenshot", file);
  return new NextRequest("http://localhost:3000/api/public/tickets", {
    method: "POST",
    headers,
    body: fd,
  });
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

beforeAll(async () => {
  uploadDir = mkdtempSync(join(tmpdir(), "tessera-it-"));
  process.env.UPLOAD_DIR = uploadDir;
  await prisma.ticket.deleteMany({ where: { project: { name: { startsWith: "it-" } } } });
  await prisma.project.deleteMany({ where: { name: { startsWith: "it-" } } });
  const p = await prisma.project.create({
    data: { name: "it-public", embedKey: "it-key-1", allowedTypes: ["BUG"], allowScreenshots: true },
  });
  projectId = p.id;
  const strict = await prisma.project.create({
    data: { name: "it-strict", embedKey: "it-key-2", allowedOrigins: ["https://allowed.example"], allowedTypes: ["BUG", "FEATURE"] },
  });
  strictProjectId = strict.id;
  // Entrée héritée saisie sans schéma : doit rester acceptée (bug « Failed to fetch »)
  const bare = await prisma.project.create({
    data: { name: "it-bare", embedKey: "it-key-3", allowedOrigins: ["bare.example"], allowedTypes: ["BUG"] },
  });
  bareProjectId = bare.id;
});

afterAll(async () => {
  const ids = [projectId, strictProjectId, bareProjectId];
  await prisma.ticket.deleteMany({ where: { projectId: { in: ids } } });
  await prisma.project.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
  rmSync(uploadDir, { recursive: true, force: true });
});

describe("POST /api/public/tickets", () => {
  it("refuse sans clé d'intégration (401)", async () => {
    const res = await POST(formRequest({ title: "t", description: "d" }));
    expect(res.status).toBe(401);
  });

  it("refuse une clé inconnue (401)", async () => {
    const res = await POST(formRequest({ title: "t", description: "d" }, undefined, { "x-embed-key": "nope" }));
    expect(res.status).toBe(401);
  });

  it("crée un ticket avec capture d'écran (201)", async () => {
    const res = await POST(
      formRequest(
        { title: "Bug factice", description: "Ça casse", type: "BUG", url: "https://app.example/page" },
        new File([PNG], "shot.png", { type: "image/png" }),
        { "x-embed-key": "it-key-1", origin: "https://app.example" }
      )
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.ok).toBe(true);

    const ticket = await prisma.ticket.findUnique({ where: { id: json.id }, include: { attachments: true } });
    expect(ticket?.title).toBe("Bug factice");
    expect(ticket?.attachments).toHaveLength(1);
    expect(existsSync(join(uploadDir, ticket!.attachments[0]!.path))).toBe(true);
  });

  it("refuse un type non autorisé (422)", async () => {
    const res = await POST(
      formRequest({ title: "Feature", description: "x", type: "FEATURE" }, undefined, { "x-embed-key": "it-key-1" })
    );
    expect(res.status).toBe(422);
  });

  it("refuse une origine non autorisée (403)", async () => {
    const res = await POST(
      formRequest({ title: "t", description: "d", type: "BUG" }, undefined, {
        "x-embed-key": "it-key-2",
        origin: "https://evil.example",
      })
    );
    expect(res.status).toBe(403);
  });

  it("accepte l'origine autorisée et renvoie les en-têtes CORS", async () => {
    const res = await POST(
      formRequest({ title: "t2", description: "d2", type: "FEATURE" }, undefined, {
        "x-embed-key": "it-key-2",
        origin: "https://allowed.example",
      })
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("access-control-allow-origin")).toBe("https://allowed.example");
  });

  it("accepte une origine autorisée saisie sans schéma en base", async () => {
    const ok = await POST(
      formRequest({ title: "t3", description: "d3", type: "BUG" }, undefined, {
        "x-embed-key": "it-key-3",
        origin: "https://bare.example",
      })
    );
    expect(ok.status).toBe(201);
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://bare.example");

    const ko = await POST(
      formRequest({ title: "t4", description: "d4", type: "BUG" }, undefined, {
        "x-embed-key": "it-key-3",
        origin: "https://bare.example.evil.test",
      })
    );
    expect(ko.status).toBe(403);
  });
});

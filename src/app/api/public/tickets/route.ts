// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "crypto";
import path from "path";
import { mkdir, writeFile } from "fs/promises";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/ratelimit";
import { notifyNewTicket } from "@/lib/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SCREENSHOT_BYTES = 15 * 1024 * 1024; // 15 Mo
const RATE_LIMIT = 30; // tickets
const RATE_WINDOW_MS = 10 * 60 * 1000; // par 10 minutes

const payloadSchema = z.object({
  title: z.string().min(1, "Titre requis").max(200),
  description: z.string().min(1, "Description requise").max(10000),
  type: z.enum(["BUG", "FEATURE", "QUESTION", "OTHER"]).default("BUG"),
  url: z.string().max(2000).optional(),
  reporterName: z.string().max(100).optional(),
  reporterEmail: z.string().email().max(200).optional().or(z.literal("")),
  viewport: z.string().max(50).optional(),
  consoleLogs: z.string().max(20000).optional(),
  tags: z.string().max(500).optional(),
});

function corsHeaders(project: { allowedOrigins: string[] }, origin: string | null) {
  const allowed =
    project.allowedOrigins.length === 0 || (origin !== null && project.allowedOrigins.includes(origin));
  return {
    "Access-Control-Allow-Origin": allowed ? origin ?? "*" : "null",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-embed-key",
    Vary: "Origin",
  };
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get("origin");
  const key = req.headers.get("x-embed-key");
  const project = key ? await prisma.project.findUnique({ where: { embedKey: key } }) : null;
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(project ?? { allowedOrigins: [] }, origin),
  });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const key = req.headers.get("x-embed-key");

  if (!key) {
    return NextResponse.json({ error: "Clé d'intégration manquante (x-embed-key)." }, { status: 401 });
  }

  const project = await prisma.project.findUnique({ where: { embedKey: key } });
  const headers = corsHeaders(project ?? { allowedOrigins: [] }, origin);
  if (!project) {
    return NextResponse.json({ error: "Clé d'intégration invalide." }, { status: 401, headers });
  }

  const allowed = project.allowedOrigins.length === 0 || (origin !== null && project.allowedOrigins.includes(origin));
  if (!allowed) {
    return NextResponse.json({ error: "Origine non autorisée pour ce projet." }, { status: 403, headers });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rl = rateLimit(`ticket:${project.id}:${ip}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Trop de tickets envoyés. Réessayez plus tard." },
      { status: 429, headers: { ...headers, "Retry-After": String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Corps de requête invalide (multipart/form-data attendu)." }, { status: 400, headers });
  }

  const raw = {
    title: String(form.get("title") ?? ""),
    description: String(form.get("description") ?? ""),
    type: String(form.get("type") ?? "BUG"),
    url: String(form.get("url") ?? "") || undefined,
    reporterName: String(form.get("reporterName") ?? "") || undefined,
    reporterEmail: String(form.get("reporterEmail") ?? "") || undefined,
    viewport: String(form.get("viewport") ?? `${req.headers.get("x-viewport") ?? ""}`) || undefined,
    consoleLogs: String(form.get("consoleLogs") ?? "") || undefined,
    tags: String(form.get("tags") ?? "") || undefined,
  };

  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Données invalides.", details: parsed.error.flatten().fieldErrors },
      { status: 422, headers }
    );
  }
  const data = parsed.data;

  // Règles imposées par le projet (config serveur, indépendante du widget)
  if (!project.allowedTypes.includes(data.type)) {
    return NextResponse.json(
      { error: `Type de ticket non autorisé pour ce projet : ${data.type}` },
      { status: 422, headers }
    );
  }

  const tags = (data.tags ?? "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);

  const ticket = await prisma.ticket.create({
    data: {
      projectId: project.id,
      title: data.title,
      description: data.description,
      type: data.type,
      url: data.url ?? null,
      reporterName: data.reporterName ?? null,
      reporterEmail: data.reporterEmail || null,
      viewport: data.viewport ?? null,
      userAgent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
      consoleLogs: data.consoleLogs ?? null,
      tags,
      activities: {
        create: { kind: "TICKET_CREATED", message: "Ticket créé via le widget embarqué." },
      },
    },
    include: { project: true },
  });

  // Capture d'écran (optionnelle, peut être désactivée côté projet)
  const file = form.get("screenshot");
  if (file && typeof file === "object" && "size" in file && file.size > 0) {
    if (!project.allowScreenshots) {
      return NextResponse.json(
        { error: "Les captures d'écran sont désactivées pour ce projet." },
        { status: 422, headers }
      );
    }
    const f = file as File;
    if (!f.type.startsWith("image/")) {
      return NextResponse.json({ error: "La capture doit être une image." }, { status: 422, headers });
    }
    if (f.size > MAX_SCREENSHOT_BYTES) {
      return NextResponse.json({ error: "Capture trop lourde (max 15 Mo)." }, { status: 413, headers });
    }
    const ext = f.type === "image/png" ? "png" : f.type === "image/jpeg" ? "jpg" : "webp";
    const filename = `screenshot-${randomBytes(6).toString("hex")}.${ext}`;
    const relPath = path.join("tickets", ticket.id, filename);
    const absDir = path.join(process.env.UPLOAD_DIR ?? "./uploads", "tickets", ticket.id);
    await mkdir(absDir, { recursive: true });
    const buffer = Buffer.from(await f.arrayBuffer());
    await writeFile(path.join(process.env.UPLOAD_DIR ?? "./uploads", relPath), buffer);
    await prisma.attachment.create({
      data: {
        ticketId: ticket.id,
        filename: f.name || filename,
        mime: f.type,
        size: f.size,
        path: relPath,
      },
    });
    await prisma.activity.create({
      data: { ticketId: ticket.id, kind: "ATTACHMENT_ADDED", message: `Capture d'écran ajoutée (${filename}).` },
    });
  }

  await notifyNewTicket(ticket, project);

  return NextResponse.json(
    { ok: true, id: ticket.id, shortId: ticket.id.slice(0, 8) },
    { status: 201, headers }
  );
}

// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { readFile } from "fs/promises";
import { getActor } from "@/lib/session";
import { ticketScope } from "@/lib/access";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const actor = await getActor();
  if (!actor) return new NextResponse("Non authentifié", { status: 401 });

  const { id } = await params;
  const attachment = await prisma.attachment.findFirst({ where: { id, ticket: ticketScope(actor) } });
  if (!attachment) return new NextResponse("Pièce jointe introuvable", { status: 404 });

  const uploadDir = process.env.UPLOAD_DIR ?? "./uploads";
  const absPath = path.join(uploadDir, attachment.path);
  // Empêche toute sortie du répertoire d'uploads
  if (!absPath.startsWith(path.resolve(uploadDir))) {
    return new NextResponse("Chemin invalide", { status: 400 });
  }

  try {
    const data = await readFile(absPath);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": attachment.mime,
        "Content-Disposition": `inline; filename="${encodeURIComponent(attachment.filename)}"`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new NextResponse("Fichier absent sur le disque", { status: 404 });
  }
}

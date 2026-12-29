// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";

const sent: { to: string; subject: string }[] = [];
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: async (m: { to: string; subject: string }) => void sent.push(m) }) },
}));

import { prisma } from "@/lib/db";
import { notifyNewTicket } from "@/lib/mail";
import { assignTicket } from "@/lib/tickets";

const PREFIX = "mail-it-"; // pas "it-…" : public-tickets.test.ts purge ces projets en parallèle
const email = (n: string) => `${PREFIX}${n}@example.test`;

async function cleanup() {
  await prisma.project.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.team.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

let ticketId: string;
let adminId: string;

beforeAll(async () => {
  process.env.SMTP_HOST = "smtp.test";
  process.env.ADMIN_EMAIL = email("root");
  await cleanup();
  const mk = async (n: string) => (await prisma.user.create({ data: { email: email(n), password: "x" } })).id;
  adminId = await mk("admin");
  const [withAccess, without] = [await mk("with"), await mk("without")];
  const team = await prisma.team.create({ data: { name: `${PREFIX}T`, members: { create: { userId: adminId, role: "ADMIN" } } } });
  const project = await prisma.project.create({ data: { name: `${PREFIX}P`, embedKey: `${PREFIX}key`, teamId: team.id } });
  await prisma.teamMember.create({ data: { teamId: team.id, userId: withAccess, projects: { connect: { id: project.id } } } });
  await prisma.teamMember.create({ data: { teamId: team.id, userId: without } });
  ticketId = (await prisma.ticket.create({ data: { projectId: project.id, title: "t", description: "d" } })).id;
});

beforeEach(() => void (sent.length = 0));

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

const load = () => prisma.ticket.findUniqueOrThrow({ where: { id: ticketId }, include: { project: true } });

describe("notifications email", () => {
  it("prévient ceux qui ont accès au projet et ADMIN_EMAIL, un envoi par personne", async () => {
    const ticket = await load();
    await notifyNewTicket(ticket, ticket.project);
    expect(sent.map((m) => m.to).sort()).toEqual([email("admin"), email("root"), email("with")]);
  });

  it("prévient la personne assignée, sauf si elle s'assigne elle-même", async () => {
    const admin = { userId: adminId, label: "admin", superAdmin: false };
    await assignTicket(await load(), { email: email("with") }, admin);
    expect(sent.map((m) => m.to)).toEqual([email("with")]);
    sent.length = 0;
    await assignTicket(await load(), { id: adminId }, admin);
    expect(sent).toEqual([]);
  });
});

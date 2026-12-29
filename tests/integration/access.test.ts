// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { POST as MCP_POST } from "@/app/api/mcp/route";
import { prisma } from "@/lib/db";
import { SUPER_ADMIN, agentScope, projectAdminScope, projectScope, ticketScope, type Actor } from "@/lib/access";
import { assignTicket, normalizeTags } from "@/lib/tickets";
import { acceptInvite, hashInviteToken } from "@/lib/invites";
import { computeSignature, sha256Hex } from "@/lib/mcp-auth";

// Jeu de données : équipe A (P1, P2) et équipe B (P3), plus un projet sans équipe (P0).
// admin = admin de A ; member = membre de A avec accès à P1 seulement ; other = admin de B.
const PREFIX = "access-it-"; // pas "it-…" : public-tickets.test.ts purge ces projets en parallèle
const email = (n: string) => `${PREFIX}${n}@example.test`;
const KEY_ID = "tessera_itaccess01";
const SECRET = "it-access-hmac-secret";

let admin: Actor, member: Actor, other: Actor;
let p1: string, p2: string, p3: string;
let teamA: string;
let t1: string, t2: string;

async function cleanup() {
  await prisma.project.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.team.deleteMany({ where: { name: { startsWith: PREFIX } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } }); // supprime aussi leurs agents
}

const projectNames = async (actor: Actor) =>
  (await prisma.project.findMany({ where: { AND: [projectScope(actor), { name: { startsWith: PREFIX } }] }, orderBy: { name: "asc" } })).map(
    (p) => p.name.slice(PREFIX.length)
  );

beforeAll(async () => {
  await cleanup();
  const mk = async (n: string) => (await prisma.user.create({ data: { email: email(n), password: "x" } })).id;
  const [adminId, memberId, otherId] = [await mk("admin"), await mk("member"), await mk("other")];
  admin = { userId: adminId, label: "admin", superAdmin: false };
  member = { userId: memberId, label: "member", superAdmin: false };
  other = { userId: otherId, label: "other", superAdmin: false };

  teamA = (await prisma.team.create({ data: { name: `${PREFIX}A`, members: { create: { userId: adminId, role: "ADMIN" } } } })).id;
  const teamB = (await prisma.team.create({ data: { name: `${PREFIX}B`, members: { create: { userId: otherId, role: "ADMIN" } } } })).id;
  const mkProject = async (n: string, teamId: string | null) =>
    (await prisma.project.create({ data: { name: `${PREFIX}${n}`, embedKey: `${PREFIX}key-${n}`, teamId } })).id;
  [, p1, p2, p3] = [await mkProject("P0", null), await mkProject("P1", teamA), await mkProject("P2", teamA), await mkProject("P3", teamB)];
  await prisma.teamMember.create({ data: { teamId: teamA, userId: memberId, projects: { connect: { id: p1 } } } });

  const mkTicket = async (projectId: string) => (await prisma.ticket.create({ data: { projectId, title: "t", description: "d" } })).id;
  [t1, t2] = [await mkTicket(p1), await mkTicket(p2)];
  await mkTicket(p3);
  await prisma.mcpAgent.create({ data: { name: "it-access-agent", keyId: KEY_ID, secret: SECRET, ownerId: memberId } });
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("portées d'accès par projet", () => {
  it("l'admin d'équipe voit tous les projets de son équipe, et seulement eux", async () => {
    expect(await projectNames(admin)).toEqual(["P1", "P2"]);
    expect(await projectNames(other)).toEqual(["P3"]);
  });

  it("un membre ne voit que les projets auxquels il a été ajouté", async () => {
    expect(await projectNames(member)).toEqual(["P1"]);
  });

  it("le super-admin voit tout, y compris les projets sans équipe", async () => {
    expect(await projectNames(SUPER_ADMIN)).toEqual(["P0", "P1", "P2", "P3"]);
  });

  it("les tickets suivent la portée de leur projet", async () => {
    const visible = await prisma.ticket.findMany({ where: { AND: [ticketScope(member), { id: { in: [t1, t2] } }] } });
    expect(visible.map((t) => t.id)).toEqual([t1]);
  });

  it("un membre n'administre aucun projet, même celui auquel il a accès", async () => {
    expect(await prisma.project.count({ where: { id: p1, ...projectAdminScope(member) } })).toBe(0);
    expect(await prisma.project.count({ where: { id: p1, ...projectAdminScope(admin) } })).toBe(1);
  });

  it("retirer un membre de l'équipe lui retire ses accès par projet", async () => {
    const tmp = await prisma.user.create({ data: { email: email("tmp"), password: "x" } });
    const actor: Actor = { userId: tmp.id, label: "tmp", superAdmin: false };
    const m = await prisma.teamMember.create({ data: { teamId: teamA, userId: tmp.id, projects: { connect: { id: p2 } } } });
    expect(await projectNames(actor)).toEqual(["P2"]);
    await prisma.teamMember.delete({ where: { id: m.id } });
    expect(await projectNames(actor)).toEqual([]);
  });

  it("chacun ne voit que ses propres agents", async () => {
    expect(await prisma.mcpAgent.count({ where: { keyId: KEY_ID, ...agentScope(member) } })).toBe(1);
    expect(await prisma.mcpAgent.count({ where: { keyId: KEY_ID, ...agentScope(admin) } })).toBe(0);
  });
});

describe("assignation", () => {
  const load = (id: string) => prisma.ticket.findUniqueOrThrow({ where: { id }, include: { project: true } });

  it("assigne à une personne ayant accès au projet et trace l'activité", async () => {
    await assignTicket(await load(t1), { email: email("member") }, admin);
    expect((await load(t1)).assigneeId).toBe(member.userId);
    expect(await prisma.activity.count({ where: { ticketId: t1, kind: "ASSIGNED" } })).toBe(1);
  });

  it("refuse une personne sans accès au projet", async () => {
    await expect(assignTicket(await load(t2), { id: member.userId! }, admin)).rejects.toThrow();
    await expect(assignTicket(await load(t2), { id: other.userId! }, admin)).rejects.toThrow();
    expect((await load(t2)).assigneeId).toBeNull();
  });

  it("normalise les tags (casse, doublons, vides)", () => {
    expect(normalizeTags([" Paiement", "paiement", "", "UI "])).toEqual(["paiement", "ui"]);
  });
});

describe("invitations", () => {
  async function invite(n: string) {
    const token = `${PREFIX}token-${n}`;
    await prisma.invite.create({
      data: { teamId: teamA, email: email(n), tokenHash: hashInviteToken(token), expiresAt: new Date(Date.now() + 60_000) },
    });
    return token;
  }

  it("crée le compte et l'adhésion, puis refuse de réutiliser le lien", async () => {
    const token = await invite("new");
    expect(await acceptInvite(token, { name: "New", password: "short" })).toMatchObject({ ok: false });
    expect(await acceptInvite(token, { name: "New", password: "long-enough-password" })).toEqual({ ok: true });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: email("new") }, include: { memberships: true } });
    expect(user.memberships.map((m) => [m.teamId, m.role])).toEqual([[teamA, "MEMBER"]]);
    expect(user.password).not.toContain("long-enough-password");
    expect(await acceptInvite(token, { name: "New", password: "long-enough-password" })).toMatchObject({ ok: false });
  });

  it("rattache un compte existant sans toucher à son mot de passe", async () => {
    const token = await invite("other");
    expect(await acceptInvite(token, {})).toEqual({ ok: true });
    expect(await projectNames(other)).toEqual(["P3"]); // membre simple de A : aucun projet de A sans accès explicite
    expect((await prisma.user.findUniqueOrThrow({ where: { id: other.userId! } })).password).toBe("x");
  });

  it("refuse un lien inconnu ou expiré", async () => {
    expect(await acceptInvite("nope", { name: "N", password: "long-enough-password" })).toMatchObject({ ok: false });
    const token = await invite("late");
    await prisma.invite.updateMany({ where: { email: email("late") }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await acceptInvite(token, { name: "N", password: "long-enough-password" })).toMatchObject({ ok: false });
  });

  it("exige un code A2F valide à la création quand l'A2F est obligatoire", async () => {
    const token = await invite("totp");
    process.env.ADMIN_TOTP_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    try {
      const res = await acceptInvite(token, {
        name: "T",
        password: "long-enough-password",
        totpSecret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
        totpCode: "000000",
      });
      expect(res).toMatchObject({ ok: false });
      expect(await prisma.user.findUnique({ where: { email: email("totp") } })).toBeNull();
    } finally {
      delete process.env.ADMIN_TOTP_SECRET;
    }
  });
});

describe("MCP : l'agent hérite des accès de son propriétaire", () => {
  async function call(name: string, args: Record<string, unknown>) {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
    const ts = Date.now().toString();
    const res = await MCP_POST(
      new NextRequest("http://localhost:3000/api/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "x-tessera-key-id": KEY_ID,
          "x-tessera-timestamp": ts,
          "x-tessera-signature": computeSignature(SECRET, ts, "POST", "/api/mcp", sha256Hex(body)),
        },
        body,
      })
    );
    expect(res.status).toBe(200);
    return res.text();
  }

  it("ne liste que les projets du propriétaire", async () => {
    const out = await call("list_projects", {});
    expect(out).toContain(`${PREFIX}P1`);
    expect(out).not.toContain(`${PREFIX}P2`);
    expect(out).not.toContain(`${PREFIX}P3`);
  });

  it("ne peut ni lire ni modifier un ticket hors de ses accès", async () => {
    expect(await call("get_ticket", { id: t2 })).toContain("introuvable");
    expect(await call("update_ticket_status", { id: t2, status: "CLOSED" })).toContain("introuvable");
    expect((await prisma.ticket.findUniqueOrThrow({ where: { id: t2 } })).status).toBe("OPEN");
    expect(await call("create_ticket", { projectId: p2, title: "x", description: "y" })).toContain("introuvable");
  });

  it("peut taguer un ticket auquel il a accès", async () => {
    await call("update_ticket_tags", { id: t1, tags: ["Urgent", "urgent"] });
    expect((await prisma.ticket.findUniqueOrThrow({ where: { id: t1 } })).tags).toEqual(["urgent"]);
  });
});

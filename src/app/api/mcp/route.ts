// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { MCP_HEADERS, verifyMcpRequest } from "@/lib/mcp-auth";
import { notifyStatusChange } from "@/lib/mail";
import { STATUS_LABELS, PRIORITY_LABELS, TYPE_LABELS } from "@/lib/constants";
import type { TicketStatus, TicketType, Priority } from "@prisma/client";
import { agentActor, projectScope, ticketScope, type Actor } from "@/lib/access";
import { assignTicket, normalizeTags } from "@/lib/tickets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TICKET_STATUS_VALUES = ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
const TICKET_TYPE_VALUES = ["BUG", "FEATURE", "QUESTION", "OTHER"] as const;
const PRIORITY_VALUES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

function text(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

// Tous les outils passent par cette portée : un ticket hors des accès de l'acteur est « introuvable ».
function findTicketWhere(actor: Actor, id: string) {
  return { AND: [ticketScope(actor), { OR: [{ id }, { id: { startsWith: id } }] }] };
}

function registerTools(server: McpServer, actor: Actor) {
  server.registerTool(
    "list_projects",
    { description: "Liste les projets Tessera (clients) accessibles, avec le nombre de tickets.", inputSchema: {} },
    async () => {
      const projects = await prisma.project.findMany({
        where: projectScope(actor),
        orderBy: { name: "asc" },
        include: { _count: { select: { tickets: true } } },
      });
      return text(projects.map((p) => ({ id: p.id, name: p.name, description: p.description, tickets: p._count.tickets, createdAt: p.createdAt })));
    }
  );

  server.registerTool(
    "list_tickets",
    {
      description: "Liste les tickets avec filtres optionnels (statut, type, priorité, projet, tag, assignation, recherche texte).",
      inputSchema: {
        status: z.enum(TICKET_STATUS_VALUES).optional(),
        type: z.enum(TICKET_TYPE_VALUES).optional(),
        priority: z.enum(PRIORITY_VALUES).optional(),
        projectId: z.string().optional(),
        tag: z.string().optional(),
        assignee: z.string().optional().describe("Email de la personne assignée, ou \"none\" pour les tickets non assignés"),
        q: z.string().optional().describe("Recherche dans le titre et la description"),
        limit: z.number().int().min(1).max(100).default(20),
      },
    },
    async (args) => {
      const tickets = await prisma.ticket.findMany({
        where: {
          ...ticketScope(actor),
          ...(args.tag ? { tags: { has: args.tag.toLowerCase() } } : {}),
          ...(args.assignee === "none" ? { assigneeId: null } : args.assignee ? { assignee: { email: args.assignee.toLowerCase() } } : {}),
          ...(args.status ? { status: args.status as TicketStatus } : {}),
          ...(args.type ? { type: args.type as TicketType } : {}),
          ...(args.priority ? { priority: args.priority as Priority } : {}),
          ...(args.projectId ? { projectId: args.projectId } : {}),
          ...(args.q
            ? { OR: [{ title: { contains: args.q, mode: "insensitive" } }, { description: { contains: args.q, mode: "insensitive" } }] }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: args.limit,
        include: {
          project: { select: { id: true, name: true } },
          assignee: { select: { email: true } },
          _count: { select: { attachments: true, comments: true } },
        },
      });
      return text(
        tickets.map((t) => ({
          id: t.id,
          shortId: t.id.slice(0, 8),
          title: t.title,
          status: t.status,
          type: t.type,
          priority: t.priority,
          tags: t.tags,
          assignee: t.assignee?.email ?? null,
          project: t.project,
          url: t.url,
          reporter: t.reporterName ?? t.reporterEmail,
          attachments: t._count.attachments,
          comments: t._count.comments,
          createdAt: t.createdAt,
        }))
      );
    }
  );

  server.registerTool(
    "get_ticket",
    {
      description: "Détail complet d'un ticket (id complet ou préfixe de 8 caractères), avec commentaires et activité.",
      inputSchema: { id: z.string().min(1) },
    },
    async (args) => {
      const ticket = await prisma.ticket.findFirst({
        where: findTicketWhere(actor, args.id),
        include: {
          project: { select: { id: true, name: true } },
          assignee: { select: { email: true, name: true } },
          attachments: { select: { id: true, filename: true, mime: true, size: true, createdAt: true } },
          comments: { orderBy: { createdAt: "asc" } },
          activities: { orderBy: { createdAt: "desc" }, take: 50 },
        },
      });
      if (!ticket) return { content: [{ type: "text" as const, text: `Ticket introuvable pour id="${args.id}"` }], isError: true };
      return text(ticket);
    }
  );

  server.registerTool(
    "create_ticket",
    {
      description: "Crée un ticket (utile pour remonter un bug constaté par l'agent).",
      inputSchema: {
        projectId: z.string().min(1),
        title: z.string().min(1).max(200),
        description: z.string().min(1).max(10000),
        type: z.enum(TICKET_TYPE_VALUES).default("BUG"),
        priority: z.enum(PRIORITY_VALUES).default("MEDIUM"),
        url: z.string().max(2000).optional(),
        reporterName: z.string().max(100).optional(),
        reporterEmail: z.string().max(200).optional(),
        tags: z.array(z.string().max(50)).max(20).optional(),
      },
    },
    async (args) => {
      const project = await prisma.project.findFirst({ where: { id: args.projectId, ...projectScope(actor) } });
      if (!project) return { content: [{ type: "text" as const, text: `Projet introuvable: ${args.projectId}` }], isError: true };
      const ticket = await prisma.ticket.create({
        data: {
          projectId: project.id,
          title: args.title,
          description: args.description,
          type: args.type as TicketType,
          priority: args.priority as Priority,
          url: args.url ?? null,
          reporterName: args.reporterName ?? "Agent IA",
          reporterEmail: args.reporterEmail ?? null,
          tags: normalizeTags(args.tags ?? []),
          activities: { create: { kind: "TICKET_CREATED", message: "Ticket créé via l'API MCP (agent IA)." } },
        },
      });
      return text({ id: ticket.id, shortId: ticket.id.slice(0, 8), status: ticket.status });
    }
  );

  server.registerTool(
    "update_ticket_status",
    {
      description: "Change le statut d'un ticket (OPEN, IN_PROGRESS, RESOLVED, CLOSED). Une activité est enregistrée et une notification email envoyée.",
      inputSchema: { id: z.string().min(1), status: z.enum(TICKET_STATUS_VALUES) },
    },
    async (args) => {
      const ticket = await prisma.ticket.findFirst({ where: findTicketWhere(actor, args.id), include: { project: true } });
      if (!ticket) return { content: [{ type: "text" as const, text: `Ticket introuvable: ${args.id}` }], isError: true };
      if (ticket.status === args.status) return text({ id: ticket.id, status: ticket.status, unchanged: true });
      const updated = await prisma.ticket.update({ where: { id: ticket.id }, data: { status: args.status as TicketStatus } });
      await prisma.activity.create({
        data: {
          ticketId: ticket.id,
          kind: "STATUS_CHANGED",
          message: `Statut : ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[args.status as TicketStatus]} (via MCP)`,
        },
      });
      await notifyStatusChange(updated, ticket.project, ticket.status);
      return text({ id: updated.id, shortId: updated.id.slice(0, 8), status: updated.status });
    }
  );

  server.registerTool(
    "update_ticket_priority",
    {
      description: "Change la priorité d'un ticket (LOW, MEDIUM, HIGH, URGENT).",
      inputSchema: { id: z.string().min(1), priority: z.enum(PRIORITY_VALUES) },
    },
    async (args) => {
      const ticket = await prisma.ticket.findFirst({ where: findTicketWhere(actor, args.id) });
      if (!ticket) return { content: [{ type: "text" as const, text: `Ticket introuvable: ${args.id}` }], isError: true };
      const updated = await prisma.ticket.update({ where: { id: ticket.id }, data: { priority: args.priority as Priority } });
      await prisma.activity.create({
        data: {
          ticketId: ticket.id,
          kind: "PRIORITY_CHANGED",
          message: `Priorité : ${PRIORITY_LABELS[ticket.priority]} → ${PRIORITY_LABELS[args.priority as Priority]} (via MCP)`,
        },
      });
      return text({ id: updated.id, shortId: updated.id.slice(0, 8), priority: updated.priority });
    }
  );

  server.registerTool(
    "update_ticket_type",
    {
      description: "Change le type d'un ticket (BUG, FEATURE, QUESTION, OTHER).",
      inputSchema: { id: z.string().min(1), type: z.enum(TICKET_TYPE_VALUES) },
    },
    async (args) => {
      const ticket = await prisma.ticket.findFirst({ where: findTicketWhere(actor, args.id) });
      if (!ticket) return { content: [{ type: "text" as const, text: `Ticket introuvable: ${args.id}` }], isError: true };
      const updated = await prisma.ticket.update({ where: { id: ticket.id }, data: { type: args.type as TicketType } });
      await prisma.activity.create({
        data: {
          ticketId: ticket.id,
          kind: "TYPE_CHANGED",
          message: `Type : ${TYPE_LABELS[ticket.type]} → ${TYPE_LABELS[args.type as TicketType]} (via MCP)`,
        },
      });
      return text({ id: updated.id, shortId: updated.id.slice(0, 8), type: updated.type });
    }
  );

  server.registerTool(
    "update_ticket_tags",
    {
      description: "Remplace les tags d'un ticket (liste complète ; liste vide pour tout retirer).",
      inputSchema: { id: z.string().min(1), tags: z.array(z.string().max(50)).max(20) },
    },
    async (args) => {
      const ticket = await prisma.ticket.findFirst({ where: findTicketWhere(actor, args.id) });
      if (!ticket) return { content: [{ type: "text" as const, text: `Ticket introuvable: ${args.id}` }], isError: true };
      const updated = await prisma.ticket.update({ where: { id: ticket.id }, data: { tags: normalizeTags(args.tags) } });
      return text({ id: updated.id, shortId: updated.id.slice(0, 8), tags: updated.tags });
    }
  );

  server.registerTool(
    "assign_ticket",
    {
      description: "Assigne un ticket à un membre ayant accès au projet (par email), ou retire l'assignation (assignee: null).",
      inputSchema: { id: z.string().min(1), assignee: z.string().email().nullable() },
    },
    async (args) => {
      const ticket = await prisma.ticket.findFirst({ where: findTicketWhere(actor, args.id), include: { project: true } });
      if (!ticket) return { content: [{ type: "text" as const, text: `Ticket introuvable: ${args.id}` }], isError: true };
      try {
        const user = await assignTicket(ticket, args.assignee ? { email: args.assignee.toLowerCase() } : null, actor);
        return text({ id: ticket.id, shortId: ticket.id.slice(0, 8), assignee: user?.email ?? null });
      } catch (err) {
        return { content: [{ type: "text" as const, text: (err as Error).message }], isError: true };
      }
    }
  );

  server.registerTool(
    "add_comment",
    {
      description: "Ajoute un commentaire (ou une note interne) à un ticket.",
      inputSchema: { id: z.string().min(1), body: z.string().min(1).max(5000), isInternal: z.boolean().default(false) },
    },
    async (args) => {
      const ticket = await prisma.ticket.findFirst({ where: findTicketWhere(actor, args.id) });
      if (!ticket) return { content: [{ type: "text" as const, text: `Ticket introuvable: ${args.id}` }], isError: true };
      const comment = await prisma.comment.create({
        data: { ticketId: ticket.id, author: "Agent IA (MCP)", body: args.body, isInternal: args.isInternal },
      });
      await prisma.activity.create({
        data: { ticketId: ticket.id, kind: "COMMENT_ADDED", message: args.isInternal ? "Note interne ajoutée (via MCP)" : "Commentaire ajouté (via MCP)" },
      });
      return text({ commentId: comment.id, createdAt: comment.createdAt });
    }
  );
}

function findAgentByKeyId(keyId: string) {
  return prisma.mcpAgent.findUnique({ where: { keyId }, include: { owner: { select: { id: true } } } });
}

async function handle(req: NextRequest): Promise<Response> {
  // --- Authentification : Bearer (OAuth) OU signature HMAC ---
  const authz = req.headers.get("authorization");
  let agent: Awaited<ReturnType<typeof findAgentByKeyId>> = null;
  let rawBody = "";

  if (authz?.startsWith("Bearer ")) {
    const tokenHash = createHash("sha256").update(authz.slice(7).trim()).digest("hex");
    const accessToken = await prisma.mcpAccessToken.findUnique({
      where: { tokenHash },
      include: { agent: { include: { owner: { select: { id: true } } } } },
    });
    if (accessToken && accessToken.expiresAt > new Date() && accessToken.agent.active) {
      agent = accessToken.agent;
    }
  } else {
    const keyId = req.headers.get(MCP_HEADERS.keyId);
    const timestamp = req.headers.get(MCP_HEADERS.timestamp);
    const signature = req.headers.get(MCP_HEADERS.signature);
    if (keyId && timestamp && signature) {
      const found = await findAgentByKeyId(keyId);
      if (found?.active) {
        rawBody = req.method === "POST" || req.method === "PUT" || req.method === "PATCH" ? await req.text() : "";
        const path = new URL(req.url).pathname;
        const check = verifyMcpRequest({ secret: found.secret, timestamp, signature, method: req.method, path, body: rawBody });
        if (check.ok) agent = found;
      }
    }
  }

  if (!agent) {
    return NextResponse.json(
      { jsonrpc: "2.0", error: { code: -32001, message: "Non authentifié : Bearer OAuth ou signature HMAC requis." } },
      {
        status: 401,
        headers: {
          "WWW-Authenticate":
            'Bearer realm="tessera-mcp", resource_metadata="' + (process.env.AUTH_URL ?? "") + "/.well-known/oauth-protected-resource" + '"',
        },
      }
    );
  }

  prisma.mcpAgent.update({ where: { id: agent.id }, data: { lastUsedAt: new Date() } }).catch(() => {});

  if (!rawBody && (req.method === "POST" || req.method === "PUT" || req.method === "PATCH")) {
    rawBody = await req.text();
  }

  // --- Serveur MCP stateless : une instance par requête ---
  const server = new McpServer({ name: "tessera", version: "0.1.0" });
  registerTools(server, agentActor(agent));
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });

  // Le body a été consommé pour la vérification de signature : on reconstruit la Request.
  const mcpRequest = new Request(req.url, {
    method: req.method,
    headers: req.headers,
    body: rawBody ? rawBody : undefined,
    // @ts-expect-error duplex requis par Node pour un body streamé
    duplex: rawBody ? "half" : undefined,
  });

  await server.connect(transport);
  try {
    const res = await transport.handleRequest(mcpRequest);
    // Bufferise la réponse (SSE/JSON) : Next doit la renvoyer comme Response neuve
    const body = await res.text();
    console.log(`[mcp] ${req.method} -> ${res.status} ${res.headers.get("content-type") ?? ""} (${body.length} o)`);
    return new NextResponse(body, { status: res.status, headers: res.headers });
  } finally {
    await server.close().catch(() => {});
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
export async function DELETE(req: NextRequest) {
  return handle(req);
}
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, " + Object.values(MCP_HEADERS).join(", "),
      "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
    },
  });
}

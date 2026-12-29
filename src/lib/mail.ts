// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import nodemailer from "nodemailer";
import type { Ticket, Project } from "@prisma/client";
import { prisma } from "./db";
import { projectUsersScope } from "./access";

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;
  if (!process.env.SMTP_HOST) return null;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth:
      process.env.SMTP_USER && process.env.SMTP_PASS
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
  });
  return transporter;
}

async function send(to: string, subject: string, text: string, html: string) {
  const t = getTransporter();
  if (!t) {
    console.log(`[mail] SMTP non configuré — email ignoré: "${subject}" -> ${to}`);
    return;
  }
  await t.sendMail({
    from: process.env.SMTP_FROM ?? "Tessera <no-reply@tessera.local>",
    to,
    subject,
    text,
    html,
  });
}

const baseUrl = () => process.env.AUTH_URL ?? "http://localhost:3000";

// Destinataires d'un projet : tous ceux qui y ont accès (admins de l'équipe + membres ajoutés),
// plus ADMIN_EMAIL (le super-admin). Un envoi par personne : personne ne voit l'adresse des autres.
async function sendToProject(project: Project, subject: string, text: string, html: string) {
  const users = await prisma.user.findMany({ where: projectUsersScope(project), select: { email: true } });
  const recipients = new Set(users.map((u) => u.email));
  if (process.env.ADMIN_EMAIL) recipients.add(process.env.ADMIN_EMAIL.toLowerCase());
  const results = await Promise.allSettled([...recipients].map((to) => send(to, subject, text, html)));
  for (const r of results) if (r.status === "rejected") throw r.reason;
}

export async function notifyNewTicket(ticket: Ticket, project: Project) {
  const url = `${baseUrl()}/admin/tickets/${ticket.id}`;
  const subject = `[Tessera] Nouveau ticket #${ticket.id.slice(0, 8)} — ${ticket.title}`;
  const text = `Projet : ${project.name}\nType : ${ticket.type}\nPriorité : ${ticket.priority}\nURL : ${ticket.url ?? "-"}\nSignaleur : ${ticket.reporterName ?? "-"} ${ticket.reporterEmail ? `<${ticket.reporterEmail}>` : ""}\n\n${ticket.description}\n\nVoir le ticket : ${url}`;
  const html = `<h2>Nouveau ticket sur ${escapeHtml(project.name)}</h2>
<p><strong>#${ticket.id.slice(0, 8)}</strong> — ${escapeHtml(ticket.title)}</p>
<p>Type : ${ticket.type} · Priorité : ${ticket.priority}<br>
URL : ${escapeHtml(ticket.url ?? "-")}<br>
Signaleur : ${escapeHtml(ticket.reporterName ?? "-")} ${ticket.reporterEmail ? `&lt;${escapeHtml(ticket.reporterEmail)}&gt;` : ""}</p>
<pre style="white-space:pre-wrap">${escapeHtml(ticket.description)}</pre>
<p><a href="${url}">Voir le ticket dans Tessera</a></p>`;
  try {
    await sendToProject(project, subject, text, html);
  } catch (err) {
    console.error("[mail] échec envoi notification nouveau ticket:", err);
  }
}

export async function notifyStatusChange(ticket: Ticket, project: Project, oldStatus: string) {
  const url = `${baseUrl()}/admin/tickets/${ticket.id}`;
  const subject = `[Tessera] Ticket #${ticket.id.slice(0, 8)} passé de ${oldStatus} à ${ticket.status}`;
  const text = `Projet : ${project.name}\nTitre : ${ticket.title}\nNouveau statut : ${ticket.status}\n\n${url}`;
  const html = `<p>Le ticket <strong>#${ticket.id.slice(0, 8)}</strong> (${escapeHtml(ticket.title)}) du projet ${escapeHtml(project.name)} est passé de <em>${oldStatus}</em> à <strong>${ticket.status}</strong>.</p><p><a href="${url}">Voir le ticket</a></p>`;
  try {
    await sendToProject(project, subject, text, html);
  } catch (err) {
    console.error("[mail] échec envoi notification statut:", err);
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

export async function notifyAssigned(ticket: { id: string; title: string }, project: { name: string }, to: string, by: string) {
  const url = `${baseUrl()}/admin/tickets/${ticket.id}`;
  const subject = `[Tessera] Ticket #${ticket.id.slice(0, 8)} vous est assigné — ${ticket.title}`;
  const text = `Projet : ${project.name}\nTitre : ${ticket.title}\nAssigné par : ${by}\n\n${url}`;
  const html = `<p>Le ticket <strong>#${ticket.id.slice(0, 8)}</strong> (${escapeHtml(ticket.title)}) du projet ${escapeHtml(project.name)} vous a été assigné par ${escapeHtml(by)}.</p><p><a href="${url}">Voir le ticket</a></p>`;
  try {
    await send(to, subject, text, html);
  } catch (err) {
    console.error("[mail] échec envoi notification assignation:", err);
  }
}

export async function sendInvite(to: string, teamName: string, link: string) {
  const subject = `[Tessera] Invitation à rejoindre l'équipe ${teamName}`;
  const text = `Vous êtes invité(e) à rejoindre l'équipe « ${teamName} » sur Tessera.\n\nAccepter l'invitation (lien valable 7 jours) : ${link}`;
  const html = `<p>Vous êtes invité(e) à rejoindre l'équipe <strong>${escapeHtml(teamName)}</strong> sur Tessera.</p><p><a href="${link}">Accepter l'invitation</a> (lien valable 7 jours)</p>`;
  try {
    await send(to, subject, text, html);
  } catch (err) {
    // L'admin dispose du lien affiché à l'écran : un échec SMTP ne doit pas annuler l'invitation.
    console.error("[mail] échec envoi invitation:", err);
  }
}

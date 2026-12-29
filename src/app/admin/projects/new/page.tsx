// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireActor } from "@/lib/session";
import { teamAdminScope } from "@/lib/access";
import NewProjectForm from "@/components/NewProjectForm";

export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  const actor = await requireActor();
  const teams = await prisma.team.findMany({
    where: teamAdminScope(actor),
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  if (teams.length === 0) redirect("/admin/teams"); // un projet appartient toujours à une équipe
  return <NewProjectForm teams={teams} />;
}

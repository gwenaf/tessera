// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session) redirect("/login");

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href="/admin" className="flex items-center gap-2 text-lg font-bold tracking-tight text-indigo-600">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="" className="h-7 w-7" />
            Tessera
          </Link>
          <Link href="/admin" className="text-sm font-medium text-slate-600 hover:text-indigo-600">
            Tickets
          </Link>
          <Link href="/admin/projects" className="text-sm font-medium text-slate-600 hover:text-indigo-600">
            Projets
          </Link>
          <Link href="/admin/teams" className="text-sm font-medium text-slate-600 hover:text-indigo-600">
            Équipes
          </Link>
          <Link href="/admin/agents" className="text-sm font-medium text-slate-600 hover:text-indigo-600">
            Agents IA
          </Link>
          <div className="ml-auto flex items-center gap-3">
            <Link href="/admin/account" className="hidden text-sm text-slate-500 hover:text-indigo-600 sm:inline">
              {session.user?.email}
            </Link>
            <LogoutButton />
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

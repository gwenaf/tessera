// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { findInvite } from "@/lib/invites";
import { totpMandatory } from "@/lib/access";
import { newTotpSecret, totpSetup } from "@/lib/totp";
import InviteForm from "@/components/InviteForm";

export const dynamic = "force-dynamic";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await findInvite(token);
  // Un nouveau compte confirme son secret A2F dès la création quand elle est obligatoire.
  const totp = found && !found.existingUserId && totpMandatory() ? await totpSetup(newTotpSecret(), found.invite.email) : null;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="" className="h-10 w-10" />
        {found ? (
          <>
            <h1 className="mt-3 text-lg font-bold">Rejoindre l'équipe « {found.invite.team.name} »</h1>
            <p className="mt-1 text-sm text-slate-500">Invitation pour {found.invite.email}.</p>
            <InviteForm
              token={token}
              hasAccount={Boolean(found.existingUserId)}
              totp={totp}
            />
          </>
        ) : (
          <>
            <h1 className="mt-3 text-lg font-bold text-red-600">Invitation invalide ou expirée</h1>
            <p className="mt-2 text-sm text-slate-500">Demandez un nouveau lien à l'admin de l'équipe.</p>
          </>
        )}
      </div>
    </div>
  );
}

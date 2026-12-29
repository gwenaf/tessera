// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { getSessionUser } from "@/lib/session";
import { totpMandatory } from "@/lib/access";
import TotpSettings from "@/components/TotpSettings";

export const dynamic = "force-dynamic";

// Seule page de l'admin accessible avant l'activation d'une A2F obligatoire (la session est vérifiée par le layout).
export default async function AccountPage() {
  const user = await getSessionUser();

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold tracking-tight">Mon compte</h1>
      {user ? (
        <>
          <p className="mt-1 text-sm text-slate-500">{user.email}</p>
          <div className="mt-6">
            <TotpSettings enabled={user.totpEnabled} mandatory={totpMandatory()} />
          </div>
        </>
      ) : (
        <p className="mt-4 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
          Vous êtes connecté avec la clé d'accès admin. Son second facteur se règle côté serveur, avec la variable{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">ADMIN_TOTP_SECRET</code>.
        </p>
      )}
    </div>
  );
}

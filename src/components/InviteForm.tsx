// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptInviteAction } from "@/actions/teams";

type Props = { token: string; hasAccount: boolean; totp: { secret: string; uri: string; qr: string } | null };

const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

export default function InviteForm({ token, hasAccount, totp }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await acceptInviteAction(token, {
        name: String(form.get("name") ?? ""),
        password: String(form.get("password") ?? ""),
        totpSecret: totp?.secret,
        totpCode: String(form.get("totpCode") ?? ""),
      }).catch(() => ({ ok: false as const, error: "Une erreur est survenue. Réessayez." }));
      if (res.ok) router.push("/login");
      else setError(res.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      {hasAccount ? (
        <p className="text-sm text-slate-600">Un compte existe déjà pour cette adresse : il sera ajouté à l'équipe.</p>
      ) : (
        <>
          <div>
            <label htmlFor="invite-name" className="block text-sm font-medium text-slate-700">Votre nom</label>
            <input id="invite-name" name="name" required maxLength={100} autoComplete="name" className={inputClass} />
          </div>
          <div>
            <label htmlFor="invite-password" className="block text-sm font-medium text-slate-700">
              Mot de passe (10 caractères minimum)
            </label>
            <input id="invite-password" name="password" type="password" required minLength={10} autoComplete="new-password" className={inputClass} />
          </div>
          {totp && (
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-sm text-slate-600">
                La double authentification est obligatoire. Scannez ce QR code avec votre application
                d'authentification, ou saisissez la clé (ou{" "}
                <a href={totp.uri} className="text-indigo-600 hover:underline">ouvrez-la dans l'application</a>) :
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={totp.qr} alt="QR code à scanner avec votre application d'authentification" width={200} height={200} className="mt-2 rounded-lg border border-slate-200 bg-white" />
              <code className="mt-2 block break-all rounded bg-white px-2 py-1.5 text-sm tracking-wider text-slate-800">{totp.secret}</code>
              <label htmlFor="invite-totp" className="mt-3 block text-sm font-medium text-slate-700">Code à 6 chiffres</label>
              <input id="invite-totp" name="totpCode" required inputMode="numeric" maxLength={6} autoComplete="one-time-code" className={inputClass} />
            </div>
          )}
        </>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {pending ? "Un instant…" : hasAccount ? "Rejoindre l'équipe" : "Créer mon compte"}
      </button>
    </form>
  );
}

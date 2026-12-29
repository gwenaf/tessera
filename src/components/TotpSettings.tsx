// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmTotp, disableTotp, startTotpEnrollment } from "@/actions/account";

export default function TotpSettings({ enabled, mandatory }: { enabled: boolean; mandatory: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(action: (code: string) => Promise<{ ok: boolean }>) {
    setError(null);
    startTransition(async () => {
      const res = await action(code).catch(() => ({ ok: false }));
      setCode("");
      if (!res.ok) return setError("Code invalide.");
      setSetup(null);
      router.refresh();
    });
  }

  const codeInput = (
    <input
      id="totp-code"
      inputMode="numeric"
      autoComplete="one-time-code"
      required
      maxLength={6}
      value={code}
      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
      placeholder="000000"
      className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-center tracking-widest focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
    />
  );
  const buttonClass =
    "rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-semibold text-slate-700">Double authentification (A2F)</h2>

      {enabled ? (
        <form onSubmit={(e) => { e.preventDefault(); submit(disableTotp); }} className="mt-3 space-y-3">
          <p className="text-sm text-emerald-700">Activée : un code à 6 chiffres vous est demandé à chaque connexion.</p>
          <label htmlFor="totp-code" className="block text-xs font-medium text-slate-500">
            Code actuel, pour désactiver{mandatory ? " (il faudra la réactiver aussitôt : elle est obligatoire ici)" : ""}
          </label>
          <div className="flex gap-2">
            {codeInput}
            <button type="submit" disabled={pending} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
              Désactiver
            </button>
          </div>
        </form>
      ) : setup ? (
        <form onSubmit={(e) => { e.preventDefault(); submit(confirmTotp); }} className="mt-3 space-y-3">
          <p className="text-sm text-slate-600">
            Scannez ce QR code avec votre application d'authentification, puis saisissez le code affiché. Sans appareil
            photo : saisissez la clé ci-dessous, ou{" "}
            <a href={setup.uri} className="text-indigo-600 hover:underline">ouvrez-la dans l'application</a>.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr} alt="QR code à scanner avec votre application d'authentification" width={200} height={200} className="rounded-lg border border-slate-200" />
          <code className="block break-all rounded-lg bg-slate-100 px-3 py-2 text-sm tracking-wider text-slate-800">{setup.secret}</code>
          <label htmlFor="totp-code" className="block text-xs font-medium text-slate-500">Code à 6 chiffres</label>
          <div className="flex gap-2">
            {codeInput}
            <button type="submit" disabled={pending} className={buttonClass}>Activer</button>
          </div>
        </form>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-slate-600">
            {mandatory
              ? "L'A2F est obligatoire sur cette instance : activez-la pour accéder aux tickets."
              : "Protégez votre compte avec un code à usage unique en plus du mot de passe."}
          </p>
          <button
            disabled={pending}
            className={buttonClass}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                try {
                  setSetup(await startTotpEnrollment());
                } catch {
                  setError("Impossible de démarrer l'activation.");
                }
              })
            }
          >
            Configurer l'A2F
          </button>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
    </section>
  );
}

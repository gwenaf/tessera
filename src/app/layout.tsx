// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tessera — Ticketing",
  description: "Ticketing personnel pour freelances : bug reports et demandes de features avec capture d'écran.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}

// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { timingSafeEqual } from "crypto";
import { authenticator } from "otplib";
import { prisma } from "./db";

function checkAccessKey(provided: string): boolean {
  const expected = process.env.ADMIN_ACCESS_KEY ?? "";
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mot de passe", type: "password" },
        accessKey: { label: "Clé d'accès", type: "password" },
        totp: { label: "Code A2F", type: "text" },
      },
      async authorize(credentials) {
        // Premier facteur : clé d'accès (ADMIN_ACCESS_KEY, temps constant) ou email + mot de passe
        const accessKey = String(credentials?.accessKey ?? "");
        let sessionUser: { id: string; email: string; name?: string } | null = null;
        if (accessKey && checkAccessKey(accessKey)) {
          sessionUser = { id: "access-key-admin", email: "admin@tessera.local", name: "Admin" };
        } else {
          if (!credentials?.email || !credentials?.password) return null;
          const user = await prisma.user.findUnique({
            where: { email: String(credentials.email).toLowerCase() },
          });
          if (!user) return null;
          const valid = await bcrypt.compare(String(credentials.password), user.password);
          if (!valid) return null;
          sessionUser = { id: user.id, email: user.email, name: user.name ?? undefined };
        }
        // Second facteur : TOTP (A2F) obligatoire si ADMIN_TOTP_SECRET est défini
        const totpSecret = process.env.ADMIN_TOTP_SECRET ?? "";
        if (totpSecret) {
          const token = String(credentials?.totp ?? "").replace(/\s/g, "");
          if (!token || !authenticator.verify({ token, secret: totpSecret, window: 1 })) return null;
        }
        return sessionUser;
      },
    }),
  ],
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.id = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) (session.user as { id?: string }).id = token.id as string;
      return session;
    },
  },
});

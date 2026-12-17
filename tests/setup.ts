// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

// Valeurs par défaut pour les tests (CI écrase par de vraies valeurs).
process.env.AUTH_SECRET ??= "test-secret-not-for-production";
process.env.AUTH_URL ??= "http://localhost:3000";
process.env.UPLOAD_DIR ??= ".test-uploads";
process.env.DATABASE_URL ??= "postgresql://tessera:tessera@localhost:5432/tessera";

// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

const config = [
  { ignores: [".next/**", "node_modules/**", "packages/widget/**", "public/**", "test-results/**", "next-env.d.ts", "**/*.cjs"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  // Interface en français : les apostrophes dans le texte JSX sont partout et sans risque.
  { rules: { "react/no-unescaped-entities": "off" } },
];

export default config;

// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

"use client";

import { useEffect } from "react";
import { initTessera, type TesseraWidgetConfig } from "./index";

/**
 * Composant React : injecte le widget Tessera au montage.
 * <TesseraWidget apiUrl="https://tessera.mon-domaine.fr" projectKey="..." />
 */
export function TesseraWidget(props: TesseraWidgetConfig) {
  useEffect(() => {
    const handle = initTessera(props);
    return () => handle.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.apiUrl, props.projectKey]);

  return null;
}

export default TesseraWidget;

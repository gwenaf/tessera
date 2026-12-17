// Copyright (C) 2026 Gwénolé ALLAL — SPDX-License-Identifier: AGPL-3.0-or-later

export type TesseraWidgetActions = {
  capture?: boolean;
  mask?: boolean;
  typeSelector?: boolean;
  reporterFields?: boolean;
  title?: boolean;
};

export type TesseraWidgetConfig = {
  /** URL du serveur Tessera, ex: "https://tessera.mon-domaine.fr" */
  apiUrl: string;
  /** Clé publique du projet (admin → Projets) */
  projectKey: string;
  buttonLabel?: string;
  primaryColor?: string;
  position?: "bottom-right" | "bottom-left" | "top-right" | "top-left";
  actions?: TesseraWidgetActions;
  allowedTypes?: Array<"BUG" | "FEATURE" | "QUESTION" | "OTHER">;
  maskSelector?: string;
  labels?: Record<string, unknown>;
};

export type TesseraWidgetHandle = {
  open: () => void;
  close: () => void;
  destroy: () => void;
};

type WindowWithTessera = Window & {
  TESSERA_CONFIG?: TesseraWidgetConfig;
  TesseraWidget?: { open: () => void; close: () => void };
};

const SCRIPT_ID = "tessera-widget-script";
const ROOT_ID = "tessera-widget-root";

/**
 * Injecte widget.js depuis votre instance Tessera et retourne un handle.
 * À appeler une seule fois par page.
 */
export function initTessera(config: TesseraWidgetConfig): TesseraWidgetHandle {
  if (typeof document === "undefined") {
    throw new Error("initTessera() doit être appelé côté navigateur.");
  }
  const w = window as WindowWithTessera;

  document.getElementById(SCRIPT_ID)?.remove();

  w.TESSERA_CONFIG = { ...(w.TESSERA_CONFIG ?? {}), ...config };

  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.src = `${config.apiUrl.replace(/\/$/, "")}/widget.js`;
  script.defer = true;
  document.head.appendChild(script);

  return {
    open: () => w.TesseraWidget?.open(),
    close: () => w.TesseraWidget?.close(),
    destroy: () => {
      document.getElementById(SCRIPT_ID)?.remove();
      document.getElementById(ROOT_ID)?.remove();
      delete w.TesseraWidget;
      delete w.TESSERA_CONFIG;
    },
  };
}

export default initTessera;

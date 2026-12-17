# tessera-widget

Widget de signalement de bugs pour [Tessera](https://github.com/gwenaf/tessera) (serveur self-hosted).

## Installation

Distribué en GitHub Release (pas sur npmjs) :

```bash
npm i https://github.com/gwenaf/tessera/releases/download/v0.1.0/tessera-widget-0.1.0.tgz
```

## Usage — vanilla

```ts
import { initTessera } from "tessera-widget";

const widget = initTessera({
  apiUrl: "https://tessera.mon-domaine.fr",
  projectKey: "CLE_PUBLIQUE_DU_PROJET",
  buttonLabel: "Signaler un bug",
  actions: { capture: true, mask: true, title: false },
});

// widget.open(); widget.close(); widget.destroy();
```

## Usage — React

```tsx
import { TesseraWidget } from "tessera-widget/react";

export function Layout() {
  return (
    <>
      {/* … */}
      <TesseraWidget apiUrl="https://tessera.mon-domaine.fr" projectKey="CLE_PUBLIQUE_DU_PROJET" />
    </>
  );
}
```

## Options

| Option | Défaut | Rôle |
|---|---|---|
| `apiUrl` | — | URL de votre serveur Tessera (obligatoire) |
| `projectKey` | — | Clé publique du projet (obligatoire) |
| `buttonLabel` | `"Signaler un bug"` | Libellé du bouton |
| `primaryColor` | `#4f46e5` | Couleur du widget |
| `position` | `bottom-right` | `bottom-left`, `top-right`, `top-left` |
| `actions.capture` | `true` | Capture d'écran |
| `actions.mask` | `true` | Mode masquage des zones sensibles |
| `actions.typeSelector` | `true` | Sélecteur de type |
| `actions.title` | `false` | Champ titre (sinon auto) |
| `actions.reporterFields` | `false` | Champs nom/email |
| `allowedTypes` | tous | Types proposés |
| `maskSelector` | `[data-tessera-mask]` | Éléments masqués dans la capture |
| `labels` | français | Textes UI (i18n partielle) |

Le script `widget.js` est servi par **votre** instance Tessera (`{apiUrl}/widget.js`) : mettre à jour
Tessera met à jour le widget, sans nouvelle version du package.

## Licence

AGPL-3.0-or-later — (C) 2026 Gwénolé ALLAL. Voir le [NOTICE](https://github.com/gwenaf/tessera/blob/main/NOTICE).

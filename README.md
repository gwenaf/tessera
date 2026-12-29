# Tessera

Ticketing personnel pour freelances : vos clients signalent bugs et demandes de features **directement depuis leur application web** (widget embarqué avec capture d'écran masquable), et vous gérez tout depuis une interface admin privée.

## Tests (pyramide)

| Niveau | Outil | Périmètre | Commande |
|---|---|---|---|
| Unitaire | Vitest | TOTP (RFC 6238), HMAC MCP, PKCE OAuth, origines — sans I/O | `npm run test:unit` |
| Intégration | Vitest + Postgres | `POST /api/public/tickets` (CORS, clé, types, captures), OAuth token + `/api/mcp` (Bearer, HMAC, expiry), accès par équipe/projet, assignation, invitations, portée des agents MCP | `npm run test:integration` |
| E2E | Playwright | Login (clé + A2F), garde `/admin`, `/widget.js` servi | `npm run test:e2e` |

Les tests d'intégration et E2E nécessitent une base : `docker compose up -d db` puis
`DATABASE_URL=postgresql://tessera:tessera@localhost:5432/tessera npm run test:integration`.

## CI/CD

- **CI** (`.github/workflows/ci.yml`) : à chaque push/PR sur `main` — typecheck, tests unitaires,
  intégration (service Postgres), build Next, build du package, E2E (Chromium), artifact du tarball `tessera-widget`
- **Publish** (`.github/workflows/publish.yml`) : un tag `vX.Y.Z` build `packages/widget`, vérifie que
  le tag égale la version du package et attache le tarball à une **GitHub Release** (aucun compte ni
  token externe : `GITHUB_TOKEN` suffit)

## Package `tessera-widget`

`packages/widget/` — wrapper `initTessera()` + composant React `<TesseraWidget />`, distribué sous
AGPL-3.0-or-later en GitHub Release (pas de publication npmjs). Installation :

```bash
npm i https://github.com/gwenaf/tessera/releases/download/v0.1.0/tessera-widget-0.1.0.tgz
```

Le `widget.js` reste servi par votre instance Tessera (pas de double hébergement) : l'usage courant
reste `<script src="https://votre-tessera/widget.js" data-project-key="…">`, le package ne concerne
que les intégrations bundler/React.

## Licence

**AGPL-3.0-or-later** — Copyright (C) 2026 Gwénolé ALLAL. Voir [`LICENSE`](LICENSE) (texte intégral),
[`NOTICE`](NOTICE) et en-tête SPDX de chaque fichier source.

Conséquence clé de l'AGPL : **toute mise à disposition en réseau (SaaS) compte comme une distribution**
et oblige à divulguer le source complet. Une version commerciale fermée n'est possible que par
licence écrite du titulaire.

## Identité visuelle

- **Logo** : mosaïque 2×2 de tesselles antiques avec point accent — [`public/logo.svg`](public/logo.svg),
  favicon [`src/app/icon.svg`](src/app/icon.svg), carte de partage [`public/og-image.svg`](public/og-image.svg)
- **Couleur primaire** : indigo `#4F46E5` (hover `#4338CA`), fond slate `#F8FAFC`, texte `#0F172A`
- **Typographie** : pile système (`ui-sans-serif, system-ui, Segoe UI, Roboto`), titres gras `tracking-tight`
- Le nom « Tessera » et le logo sont des signes distinctifs réservés (voir [`NOTICE`](NOTICE)) :
  logo protégé par le droit d'auteur, nom non déposé à l'INPI mais réservé contre la concurrence
  déloyale. Tout fork doit se rebrander et créditer « dérivé de Tessera — (C) 2026 Gwénolé ALLAL ».

## Architecture

- **Next.js 15 (App Router) + Prisma + PostgreSQL**, auto-hébergé via Docker Compose
- **Interface admin** (`/admin`) : protégée par login (NextAuth), liste/filtres des tickets, détail avec captures d'écran, commentaires, statuts, activité
- **Widget embarqué** (`/widget.js`) : à intégrer dans le site du client — bouton flottant → modale → capture d'écran (html2canvas) → envoi
- **API publique** (`POST /api/public/tickets`) : protégée par clé d'intégration par projet + origines autorisées (CORS) + rate limiting

## Démarrage rapide (Docker)

```bash
cp .env.example .env   # puis éditer les valeurs (AUTH_SECRET, SMTP, ADMIN_EMAIL/ADMIN_PASSWORD)
docker compose up -d --build
```

L'app tourne sur http://localhost:3000 — connectez-vous avec `ADMIN_EMAIL` / `ADMIN_PASSWORD` du `.env`.

## Intégrer le widget chez un client

1. Créez un **Projet** dans l'admin (`/admin/projects` → Nouveau projet) — cela génère une clé publique
2. Copiez le snippet proposé et collez-le dans le HTML de l'application du client :

```html
<script src="https://tessera.ton-domaine.fr/widget.js"
        data-project-key="CLE_PUBLIQUE_DU_PROJET"
        data-button-label="Signaler un bug"
        defer></script>
```

3. Optionnel : restreignez les origines autorisées dans les paramètres du projet

### Configurer le widget (self-host)

Le widget se configure par `window.TESSERA_CONFIG` (avant le script), par attributs `data-*`
(sur la balise `<script>`, prioritaires) ou par `TesseraWidget.init({...})` après chargement :

```html
<script>
  window.TESSERA_CONFIG = {
    apiUrl: "https://tessera.mon-domaine.fr", // serveur Tessera (défaut : origine du widget.js)
    projectKey: "CLE_PUBLIQUE_DU_PROJET",
    buttonLabel: "Signaler un bug",
    primaryColor: "#4f46e5",
    position: "bottom-right", // bottom-left | top-right | top-left
    maskSelector: "[data-tessera-mask]",
    actions: { capture: true, mask: true, typeSelector: true, reporterFields: true },
    allowedTypes: ["BUG", "FEATURE", "QUESTION", "OTHER"],
    labels: { submit: "Envoyer", cancel: "Annuler", types: { BUG: "Bug" } }, // i18n partielle
  };
</script>
<script src="https://tessera.mon-domaine.fr/widget.js" defer></script>
```

| Option | Défaut | Rôle |
|---|---|---|
| `apiUrl` | origine du `widget.js` | Serveur d'envoi des tickets |
| `projectKey` | — | Clé publique du projet (obligatoire) |
| `actions.capture` | `true` | Bouton de capture d'écran |
| `actions.mask` | `true` | Mode masquage des zones sensibles |
| `actions.typeSelector` | `true` | Sélecteur de type de ticket |
| `actions.title` | `false` | Champ titre (sinon auto-généré : `host/path · date`) |
| `actions.reporterFields` | `false` | Champs nom/email du signalant |
| `allowedTypes` | les 4 types | Types proposés (imposé aussi par l'API) |
| `allowScreenshots` (projet) | `true` | Si `false`, l'API refuse toute capture (réglage admin) |
| `labels` | français | Toute chaîne de l'interface (i18n) |

Les réglages `allowScreenshots` et `allowedTypes` sont aussi **imposés côté serveur** par
`POST /api/public/tickets` : un widget modifié côté client ne peut pas les contourner.

### Masquer les champs sensibles dans la capture

- Côté développeur du client : ajoutez `data-tessera-mask` sur les éléments sensibles (ils seront noircis)
- Côté utilisateur final : bouton **Masquer des zones** dans la modale, puis clic sur la page pour noircir/annuler une zone

## Développement local (hors Docker)

```bash
npm install
cp .env.example .env          # DATABASE_URL sur un Postgres local
npx prisma db push
npx tsx prisma/seed.ts        # crée l'utilisateur admin
npm run dev
```

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `DATABASE_URL` | Connexion Postgres |
| `AUTH_SECRET` | Secret NextAuth (chaîne aléatoire longue) |
| `ADMIN_ACCESS_KEY` | Clé d'accès admin (auth principale, `openssl rand -hex 32`) — comparée en temps constant |
| `ADMIN_TOTP_SECRET` | Secret TOTP base32 (`openssl rand -base32 20`) de la clé d'accès admin. S'il est défini, **l'A2F devient obligatoire pour tous** : chaque compte active sa propre A2F (page « Mon compte », ou dès l'acceptation de son invitation) avant d'accéder aux tickets. URI pour l'app d'authentification : `otpauth://totp/Tessera:admin?secret=...&issuer=Tessera` |
| `AUTH_URL` | URL publique de Tessera (ex: `https://tessera.ton-domaine.fr`) |
| `UPLOAD_DIR` | Dossier de stockage des captures (volume Docker) |
| `SMTP_HOST/PORT/USER/PASS/FROM` | Envoi des notifications email (optionnel) |
| `ADMIN_EMAIL` | Email de connexion admin (seed) ; reçoit en plus les notifications de tous les projets |
| `ADMIN_PASSWORD` | Mot de passe initial de l'admin (seed) |

## Équipes, accès par projet et assignation

- Chaque projet appartient à une **équipe** (`/admin/teams`). Un **admin** d'équipe voit tous ses projets, gère leurs réglages, invite et retire des membres. Un **membre** ne voit que les projets cochés pour lui sur la page de l'équipe.
- **Invitation par email** : lien à usage unique valable 7 jours (aussi affiché une fois à l'admin, utile sans SMTP). La personne choisit son mot de passe ; un compte existant est simplement rattaché à l'équipe.
- **Assignation** : un ticket s'assigne à une personne ayant accès à son projet ; filtres « Mes tickets », « Non assignés » et par **tag** dans la liste.
- **Agents MCP** : un agent appartient à son créateur et a exactement ses accès. Seul son propriétaire peut l'autoriser en OAuth.
- **Emails** : nouveau ticket et changement de statut sont envoyés à toutes les personnes ayant accès au projet (plus `ADMIN_EMAIL`) ; une assignation prévient la personne assignée.
- La **clé d'accès** (`ADMIN_ACCESS_KEY`) reste un super-admin qui voit tout.
- **Mise à jour d'une instance existante** : au démarrage, les comptes existants deviennent admins d'une « Équipe principale » qui reçoit tous les projets. S'il n'y a qu'un compte, les agents existants lui sont rattachés ; sinon ils restent globaux (gérés avec la clé d'accès).
- A2F perdue : remettre `totpEnabled` à `false` et `totpSecret` à `NULL` pour ce compte en base.

## Flux d'un ticket

`Widget (site client) → POST /api/public/tickets (clé projet + CORS + rate limit) → Ticket + capture stockée → notification email → traitement dans /admin`

## Serveur MCP signé pour agents IA

Tessera expose un endpoint **MCP Streamable HTTP** signé : `/api/mcp`.

1. Créez un agent dans l'admin (`/admin/agents` → Agents IA) : un `keyId` et un `secret` HMAC sont générés (secret affiché une seule fois)
2. L'agent signe chaque requête : `signature = HMAC-SHA256(secret, "<timestamp>\n<METHOD>\n<path>\n<sha256(body)>")` envoyée en headers
   `x-tessera-key-id`, `x-tessera-timestamp` (ms), `x-tessera-signature` (hex). Fenêtre de validité : ±5 min.

**Tools exposés** : `list_projects`, `list_tickets` (filtres statut/type/priorité/projet/recherche), `get_ticket`, `create_ticket`, `update_ticket_status`, `update_ticket_priority`, `update_ticket_type`, `add_comment`.

### Exemple de client signé (Node)

```js
const crypto = require("crypto");

const KEY_ID = "tessera_…";   // copié depuis l'admin
const SECRET = "…";            // secret hex, affiché une seule fois

async function mcpCall(url, method, params) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
  const path = new URL(url).pathname;
  const ts = Date.now().toString();
  const bodyHash = crypto.createHash("sha256").update(body).digest("hex");
  const sig = crypto.createHmac("sha256", SECRET).update([ts, "POST", path, bodyHash].join("\n")).digest("hex");
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "x-tessera-key-id": KEY_ID,
      "x-tessera-timestamp": ts,
      "x-tessera-signature": sig,
    },
    body,
  });
  return res.json();
}

// Lister les tickets ouverts :
console.log(await mcpCall("https://tessera.ton-domaine.fr/api/mcp", "tools/call", {
  name: "list_tickets", arguments: { status: "OPEN", limit: 10 },
}));
```

> Deux modes d'auth coexistent sur `/api/mcp` :
> - **OAuth 2.0 + PKCE** (recommandé pour les clients web type Le Chat) : métadonnées
>   `/.well-known/oauth-authorization-server` et `/.well-known/oauth-protected-resource`,
>   consentement sur `/oauth/authorize` (protégé par ta session admin A2F), échange du code
>   sur `POST /api/oauth/token`. Chaque agent a un `client_id`/`client_secret` (créés dans
>   `/admin/agents`) et des `redirect_uri` autorisées. Le token Bearer est valable 1 h.
> - **HMAC par requête** (scripts, CI) : headers `x-tessera-key-id/timestamp/signature`.
>
> Pour un client MCP stdio (Claude Desktop, Cursor, VS Code…), le **pont** `scripts/mcp-bridge.ts` :
>
> ```bash
> TESSERA_MCP_URL="https://tessera.gwenaf.fr/api/mcp" \
> TESSERA_KEY_ID="tessera_..." TESSERA_SECRET="..." \
> npx tsx scripts/mcp-bridge.ts
> ```
>
> puis déclarez-le comme serveur MCP `stdio` dans la config de votre client. Les credentials
> (`keyId`/`secret`) se créent dans `/admin/agents`.

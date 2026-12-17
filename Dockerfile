# ---------- Build ----------
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
# postinstall (prisma generate) est ignoré ici : le schéma n'est pas encore copié
RUN npm ci --no-audit --no-fund --ignore-scripts
COPY . .
RUN npx prisma generate
RUN npm run build

# ---------- Run ----------
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# node_modules complet (nécessaire pour `prisma db push` au démarrage)
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static

RUN mkdir -p /app/uploads

EXPOSE 3000
CMD ["sh", "-c", "npx prisma db push --skip-generate --accept-data-loss && npx tsx prisma/seed.ts && node server.js"]

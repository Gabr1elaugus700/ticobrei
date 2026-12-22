# Imagem única do portal e do worker; o comando de cada um está no compose.
FROM node:22-bookworm-slim

# openssl: Prisma. libnss3, libexpat1 e fontes: Chromium que gera o PDF do contrato.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates libnss3 libexpat1 fonts-liberation \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN chown node:node /app
USER node
ENV NEXT_TELEMETRY_DISABLED=1

COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node prisma ./prisma
RUN npm ci --no-audit --no-fund && npm cache clean --force

COPY --chown=node:node . .
RUN npm run build && rm -rf .next/cache

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start"]

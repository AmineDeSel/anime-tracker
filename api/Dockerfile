# Image de développement : le code est monté depuis l'hôte et rechargé à chaud.
FROM node:24-slim
# OpenSSL : utilisé par la CLI Prisma (migrations).
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci && sha1sum package-lock.json > node_modules/.lock-hash
COPY --chown=node:node . .

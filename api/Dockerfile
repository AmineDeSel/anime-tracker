# Image de développement : le code est monté depuis l'hôte et rechargé à chaud.
FROM node:24-slim
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci && sha1sum package-lock.json > node_modules/.lock-hash
COPY --chown=node:node . .

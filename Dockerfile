# Image du front : build Vite servi par Caddy, qui assure aussi le HTTPS et transmet l'API à Django.
# Voir deploy/docker-compose.yml et docs/deploiement.md.
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Front et API sur le même domaine : VITE_API_URL reste vide
RUN npm run build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv/www

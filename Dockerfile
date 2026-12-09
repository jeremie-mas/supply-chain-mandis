# Image du front : build Vite servi par Caddy, qui assure aussi le HTTPS et transmet l'API à Django.
# Voir deploy/docker-compose.yml et docs/deploiement.md.
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Front et API sur le même domaine : VITE_API_URL reste vide
RUN npm run build

# Application mobile Flutter en version web (PWA installable sur iPhone), servie sur /m/.
# Sans API_URL, elle appelle l'API sur le domaine qui la sert.
FROM ghcr.io/cirruslabs/flutter:3.35.6 AS mobile
WORKDIR /mobile
COPY mobile/pubspec.yaml mobile/pubspec.lock ./
RUN flutter pub get
COPY mobile/ ./
RUN flutter build web --release --base-href /m/ --no-web-resources-cdn
# Compression maximale faite une fois au build (brotli + gzip), servie telle quelle par Caddy :
# le moteur et l'app pèsent ~10 Mo bruts, c'est ce qui fait l'écran blanc au premier chargement sur mobile.
# Les fichiers .symbols ne servent qu'au débogage et ne sont jamais téléchargés par le navigateur.
RUN apt-get update && apt-get install -y --no-install-recommends brotli && rm -rf /var/lib/apt/lists/* \
 && find build/web -name '*.symbols' -delete \
 && find build/web -type f \( -name '*.js' -o -name '*.wasm' -o -name '*.json' -o -name '*.html' \
      -o -name '*.otf' -o -name '*.ttf' -o -name '*.bin' \) \
      -exec gzip -k -9 {} \; -exec brotli -k -q 11 {} \;

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv/www
COPY --from=mobile /mobile/build/web /srv/m

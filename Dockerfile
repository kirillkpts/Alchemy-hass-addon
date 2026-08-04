ARG BUILD_FROM=ghcr.io/home-assistant/base:3.23

FROM node:24-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY angular.json tsconfig.json tsconfig.app.json .postcssrc.json ngsw-config.json ./
COPY public ./public
COPY src ./src
RUN npm run build:addon

FROM ${BUILD_FROM}

ARG BUILD_VERSION=0.4.0
ARG BUILD_ARCH=amd64

RUN apk add --no-cache nodejs

COPY --from=build /app/dist/browser /usr/share/nginx/html
COPY rootfs /
RUN chmod a+x /run.sh

LABEL \
  io.hass.version="${BUILD_VERSION}" \
  io.hass.type="app" \
  io.hass.arch="${BUILD_ARCH}" \
  org.opencontainers.image.title="Home Assistant App: alchemy_hass_addon" \
  org.opencontainers.image.description="Cocktail discovery and home bar assistant for Home Assistant." \
  org.opencontainers.image.source="https://github.com/yashnaiduu/Alchemy" \
  org.opencontainers.image.licenses="MIT"

CMD ["/run.sh"]

# Imagem do frontend em dois estágios:
#   build:   Node instala as dependências pelo lockfile (npm ci), confere os
#            tipos e gera o build do Vite
#   runtime: Caddy sem root serve os arquivos na porta 8080
#
# Construída pelo docker-compose.yml da raiz (serviço "frontend").

FROM node:24-alpine AS build
WORKDIR /app

# só o package.json e o lockfile primeiro: a camada das dependências fica em
# cache enquanto eles não mudarem
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM caddy:2-alpine AS runtime

# arquivos do root, só leitura para o servidor
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

# o Caddy grava configuração e dados em XDG_*: sem root, eles vão para /tmp
ENV XDG_CONFIG_HOME=/tmp/caddy/config \
    XDG_DATA_HOME=/tmp/caddy/data
USER 10001

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8080/ || exit 1

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]

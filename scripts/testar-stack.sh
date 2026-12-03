#!/usr/bin/env bash
# Teste de fumaça das imagens de produção: sobe o db, a api e o frontend do docker-compose.yml
# num projeto isolado (nomes, portas e volumes próprios, com um .env gerado na
# hora) e confere o que a produção depende:
#
#   - a imagem constrói pelo backend/Dockerfile, sem Java na máquina;
#   - a API só sobe depois do MySQL ficar saudável (nenhum reinício na subida);
#   - os dois containers ficam "healthy", e /saude responde UP;
#   - a API roda sem root e não consegue alterar os próprios arquivos;
#   - a JVM é o PID 1, com o heap limitado pela memória do container;
#   - a porta de gerenciamento não é publicada;
#   - os logs saem em JSON, com o ID da requisição;
#   - "docker stop" encerra a JVM pelo SIGTERM (graceful shutdown), sem SIGKILL;
#   - o frontend fica "healthy", roda sem root, manda a CSP, devolve o index.html
#     em qualquer rota da SPA e repassa /api para a API, na mesma origem;
#   - a sessão do frontend funciona pelo /api do frontend, contra o MySQL real:
#     cadastro, login com o cookie seguro, renovação que gira o token e reuso
#     do token antigo recusado;
#   - com E2E=1, o teste ponta a ponta do Playwright (frontend/e2e) num Chromium
#     de verdade contra esta stack: criar conta, entrar, recarregar, duas abas e
#     sair, sem nenhuma violação da CSP.
#
# Uso: scripts/testar-stack.sh
# Precisa de Docker com Compose 2.24 ou mais novo. Não usa o .env do projeto nem
# toca nos containers da stack normal. No fim, apaga containers, volumes e imagem.
#
# IMAGEM_API=<imagem> usa uma imagem da API já construída pelo mesmo Dockerfile,
# em vez de construí-la aqui. É o que o CI faz, para construir com o cache do
# GitHub Actions e não baixar o Maven e as dependências a cada execução.
# IMAGEM_FRONTEND=<imagem> faz o mesmo com a imagem do frontend.
# E2E=1 roda também o Playwright. Precisa do Node, das dependências do frontend
# (npm ci em frontend/) e do Chromium do Playwright
# (npx playwright install --with-deps chromium). O CI roda assim.
set -euo pipefail

PROJETO=${PROJETO:-criptovision-teste-stack}
PORTA_API=${PORTA_API:-18080}
PORTA_DB=${PORTA_DB:-13307}
PORTA_FRONT=${PORTA_FRONT:-15173}
IMAGEM_API=${IMAGEM_API:-}
IMAGEM_FRONTEND=${IMAGEM_FRONTEND:-}
E2E=${E2E:-}

raiz=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
falhas=0

# o perfil "producao" traria o Caddy e o backup, que não fazem parte deste teste
unset COMPOSE_PROFILES

dc() {
    docker compose -p "$PROJETO" --project-directory "$raiz" \
        --env-file "$tmp/.env" \
        -f "$raiz/docker-compose.yml" -f "$tmp/override.yml" "$@"
}

limpar() {
    dc down -v --rmi local --remove-orphans >/dev/null 2>&1 || true
    rm -rf "$tmp"
}
trap limpar EXIT

ok() { echo "  ok      $1"; }
falhou() { echo "  FALHOU  $1"; falhas=$((falhas + 1)); }

conferir() {
    local descricao=$1 esperado=$2 obtido=$3
    if [ "$obtido" = "$esperado" ]; then
        ok "$descricao"
    else
        falhou "$descricao (esperado: $esperado, obtido: $obtido)"
    fi
}

# segredos descartáveis, só para este teste
cat > "$tmp/.env" <<EOF
MYSQL_ROOT_PASSWORD=$(openssl rand -hex 24)
DB_USER=criptovision
DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')
CORS_ALLOWED_ORIGINS=http://localhost:5173,http://localhost:$PORTA_FRONT
EOF

# sem nomes fixos de container e com outras portas, para não colidir com a
# stack normal que estiver rodando na mesma máquina
cat > "$tmp/override.yml" <<EOF
services:
  db:
    container_name: !reset null
    ports: !override
      - "127.0.0.1:$PORTA_DB:3306"
EOF

# api e frontend: sem nome fixo, com outra porta e, se a imagem foi informada,
# com ela pronta, sem build e sem tentar baixá-la de um registro
servico() {
    local nome=$1 porta=$2 imagem=$3
    cat >> "$tmp/override.yml" <<EOF
  $nome:
    container_name: !reset null
    ports: !override
      - "127.0.0.1:$porta:8080"
EOF
    if [ -n "$imagem" ]; then
        cat >> "$tmp/override.yml" <<EOF
    build: !reset null
    image: $imagem
    pull_policy: never
EOF
        echo "Usando a imagem $imagem no serviço $nome."
    fi
}
servico api "$PORTA_API" "$IMAGEM_API"
# o navegador do teste ponta a ponta abre o frontend nesta porta: a origem dele
# precisa valer para a sessão, além da padrão (a que os curl abaixo mandam)
cat >> "$tmp/override.yml" <<EOF
    environment:
      SESSAO_ORIGENS: "http://localhost:5173,http://localhost:$PORTA_FRONT"
EOF
servico frontend "$PORTA_FRONT" "$IMAGEM_FRONTEND"

construir=(--build)
if [ -n "$IMAGEM_API" ] && [ -n "$IMAGEM_FRONTEND" ]; then
    construir=()
fi

echo "Subindo db + api + frontend (projeto $PROJETO)..."
if ! dc up -d "${construir[@]}" --wait --wait-timeout 300 db api frontend; then
    echo "A stack não ficou saudável em 5 minutos."
    dc ps -a
    dc logs --tail 80 db api frontend
    exit 1
fi

api=$(dc ps -q api)
db=$(dc ps -q db)
frontend=$(dc ps -q frontend)

echo "Conferindo:"

conferir "MySQL saudável" "healthy" \
    "$(docker inspect -f '{{.State.Health.Status}}' "$db")"
conferir "API saudável (HEALTHCHECK da imagem)" "healthy" \
    "$(docker inspect -f '{{.State.Health.Status}}' "$api")"

# sem o depends_on com service_healthy, a API subia antes do MySQL,
# falhava ao conectar e só funcionava depois de o Docker reiniciá-la
conferir "API subiu de primeira, depois do MySQL" "0" \
    "$(docker inspect -f '{{.RestartCount}}' "$api")"

conferir "/saude responde UP" '{"status":"UP"}' \
    "$(curl -fsS "http://127.0.0.1:$PORTA_API/saude" || echo "sem resposta")"

conferir "API roda sem root (UID 10001)" "10001" \
    "$(dc exec -T api id -u)"
conferir "API não altera os próprios arquivos" "protegido" \
    "$(dc exec -T api sh -c 'touch /app/teste 2>/dev/null && echo gravou || echo protegido')"

comando=$(dc exec -T api sh -c "tr '\0' ' ' < /proc/1/cmdline")
case "$comando" in
    java*-XX:MaxRAMPercentage=75*) ok "JVM é o PID 1, com MaxRAMPercentage=75" ;;
    *) falhou "JVM não é o PID 1 ou está sem MaxRAMPercentage: $comando" ;;
esac

# o heap máximo deve acompanhar o limite do container: 75% dele
limite=$(docker inspect -f '{{.HostConfig.Memory}}' "$api")
heap=$(dc exec -T api wget -qO- \
    "http://127.0.0.1:8081/actuator/metrics/jvm.memory.max?tag=area:heap" \
    | sed -n 's/.*"value":\([0-9.E+-]*\).*/\1/p')
if [ "$limite" -gt 0 ] && awk -v h="$heap" -v l="$limite" \
    'BEGIN { exit !(h > 0.6 * l && h <= 0.76 * l) }'; then
    ok "heap máximo de $(awk -v h="$heap" 'BEGIN { printf "%.0f", h / 1048576 }') MiB para um limite de $((limite / 1048576)) MiB"
else
    falhou "heap máximo ($heap) fora de 60-75% do limite do container ($limite)"
fi

conferir "porta de gerenciamento não publicada" "8080/tcp -> 127.0.0.1:$PORTA_API" \
    "$(docker port "$api" | tr -d '\r')"

# frontend: o Caddy da imagem serve o build do Vite e repassa /api
front="http://127.0.0.1:$PORTA_FRONT"
conferir "frontend saudável (HEALTHCHECK da imagem)" "healthy" \
    "$(docker inspect -f '{{.State.Health.Status}}' "$frontend")"
conferir "frontend roda sem root (UID 10001)" "10001" \
    "$(dc exec -T frontend id -u)"
conferir "frontend não altera os próprios arquivos" "protegido" \
    "$(dc exec -T frontend sh -c 'touch /srv/teste 2>/dev/null && echo gravou || echo protegido')"

# os cabeçalhos vão para uma variável antes da busca, pelo mesmo motivo dos logs abaixo
cabecalhos=$(curl -sS -D - -o /dev/null "$front/" | tr -d '\r' || true)
if grep -qi "^content-security-policy: default-src 'self'" <<< "$cabecalhos"; then
    ok "frontend manda a CSP"
else
    falhou "frontend sem a CSP: $cabecalhos"
fi
conferir "rota da SPA devolve o index.html" "200 text/html" \
    "$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$front/ativos/BTC" | cut -d';' -f1)"

# o X-Request-Id é posto pela API: se ele volta, /api chegou nela
cabecalhos=$(curl -sS -D - -o /dev/null "$front/api/v1/teste-da-stack" | tr -d '\r' || true)
if grep -qi '^x-request-id: ' <<< "$cabecalhos"; then
    ok "/api do frontend chega na API"
else
    falhou "/api do frontend não chegou na API: $cabecalhos"
fi

# sessão do frontend pelo /api do frontend, como o navegador faria: o caminho
# /api/v1/sessao chega inteiro na API (o cookie só vale nele) e o Origin do app
# passa pelo proxy. O curl manda o cookie à mão: o cookie jar dele não devolve um
# cookie Secure por http
post_sessao() {
    local rota=$1
    shift
    curl -sS -D - -o /dev/null         -H "Origin: http://localhost:5173"         -H "X-CriptoVision-Sessao: 1"         "$@" -X POST "$front/api/v1/sessao$rota" | tr -d '' || true
}
cookie_da_sessao() {
    local linha
    linha=$(grep -i -m 1 '^set-cookie: __Secure-cv_refresh=' <<< "$1" || true)
    linha=${linha#*=}
    echo "${linha%%;*}"
}
credenciais='{"login": "conta.sessao.stack", "senha": "SenhaDaStack@2026"}'

conferir "cadastro pelo /api/v1/contas" "201"     "$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json'         -d "$credenciais" "$front/api/v1/contas")"

cabecalhos=$(post_sessao "" -H "Content-Type: application/json" -d "$credenciais")
read -r _ status _ <<< "$cabecalhos"
conferir "login pelo /api/v1/sessao" "200" "$status"
cookie_do_login=$(cookie_da_sessao "$cabecalhos")
set_cookie=$(grep -i -m 1 '^set-cookie: __Secure-cv_refresh=' <<< "$cabecalhos" || true)
faltando=""
for atributo in "Path=/api/v1/sessao" "Secure" "HttpOnly" "SameSite=Strict"; do
    case "$set_cookie" in
        *"; $atributo"*) ;;
        *) faltando="$faltando $atributo" ;;
    esac
done
if [ -n "$cookie_do_login" ] && [ -z "$faltando" ]; then
    ok "cookie da sessão com Path, Secure, HttpOnly e SameSite=Strict"
else
    falhou "cookie da sessão sem:${faltando:- o valor} ($set_cookie)"
fi

cabecalhos=$(post_sessao /renovacao -H "Cookie: __Secure-cv_refresh=$cookie_do_login")
read -r _ status _ <<< "$cabecalhos"
cookie_renovado=$(cookie_da_sessao "$cabecalhos")
if [ "$status" = "200" ] && [ -n "$cookie_renovado" ] && [ "$cookie_renovado" != "$cookie_do_login" ]; then
    ok "renovação gira o token de renovação"
else
    falhou "renovação não girou o token (status $status)"
fi

# o token do login já foi usado: reuso, que derruba a sessão inteira
read -r _ status _ <<< "$(post_sessao /renovacao -H "Cookie: __Secure-cv_refresh=$cookie_do_login")"
conferir "reuso do token antigo é recusado" "401" "$status"
read -r _ status _ <<< "$(post_sessao /renovacao -H "Cookie: __Secure-cv_refresh=$cookie_renovado")"
conferir "o reuso revoga também o token novo" "401" "$status"

# teste ponta a ponta no navegador (decisão AH), pelo localhost: é a origem que
# vale para a sessão, e o Chromium aceita o cookie Secure em http://localhost
if [ -n "$E2E" ]; then
    echo "Rodando o teste ponta a ponta (Playwright)..."
    if (cd "$raiz/frontend" && E2E_URL="http://localhost:$PORTA_FRONT" npx playwright test); then
        ok "teste ponta a ponta no navegador, sem violação da CSP"
    else
        falhou "teste ponta a ponta no navegador (o rastro fica em frontend/test-results)"
    fi
fi

# 6 senhas erradas na mesma conta: a sexta é bloqueada e gera um log de aviso
for i in 1 2 3 4 5 6; do
    curl -s -o /dev/null -H "X-Request-Id: teste-stack-$i" \
        -H "Content-Type: application/json" \
        -d '{"login": "conta.teste.stack", "senha": "senha-errada"}' \
        "http://127.0.0.1:$PORTA_API/auth/login"
done
# os logs vão para uma variável antes da busca. Com pipefail, "dc logs | grep -q"
# falha à toa: o grep sai ao achar a linha, o "dc logs" ainda escrevendo leva
# SIGPIPE, e o pipeline inteiro conta como erro mesmo com a linha encontrada
logs_da_api=$(dc logs --no-log-prefix api)
linha=$(grep -m 1 '"requestId":"teste-stack-' <<< "$logs_da_api" || true)
case "$linha" in
    '{"@timestamp"'*) ok "logs em JSON com o requestId" ;;
    *) falhou "nenhuma linha de log em JSON com o requestId das requisições do teste" ;;
esac

# java como PID 1 recebe o SIGTERM: sai com 143. Um 137 seria o SIGKILL do
# Docker depois do prazo, sem graceful shutdown
dc stop -t 40 api >/dev/null 2>&1
conferir "docker stop encerra a JVM pelo SIGTERM" "143" \
    "$(docker inspect -f '{{.State.ExitCode}}' "$api")"
logs_da_api=$(dc logs --no-log-prefix api)
if grep -q "Graceful shutdown complete" <<< "$logs_da_api"; then
    ok "graceful shutdown concluído"
else
    falhou "o log não mostra o graceful shutdown"
fi

if [ "$falhas" -gt 0 ]; then
    echo "$falhas verificação(ões) falharam."
    exit 1
fi
echo "Tudo certo."

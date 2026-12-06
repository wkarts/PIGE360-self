#!/usr/bin/env bash
# Apenas um projeto descartável pige360-ci-*. Nunca usa os volumes da instalação.
set -Eeuo pipefail
cd "$(dirname "$0")/../.."
IMAGE="${1:?Informe a imagem}"
MODE="${2:-remote}"
[[ "$MODE" == remote || "$MODE" == local ]]
mkdir -p ci-evidence
# Bind mounts relativos pertencem ao diretorio do compose. Nunca use os
# data-postgres/data-documents de uma instalacao real para o smoke test.
STACK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/pige360-smoke.XXXXXXXX")"
# Protege também falhas de preparação antes do trap completo de cleanup.
trap 'rm -rf -- "$STACK_DIR"' EXIT
cp deploy/docker/compose.yaml "$STACK_DIR/compose.yaml"
mkdir -p "$STACK_DIR/services"
cp -a services/mail-agent services/sogo services/website services/portal "$STACK_DIR/services/"
sed -i 's#../../services/#./services/#g' "$STACK_DIR/compose.yaml"
touch "$STACK_DIR/.pige360-smoke-owned"
ENVFILE="$STACK_DIR/.env.ci"
PROJECT="pige360-ci-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}-${RANDOM}"
export APP_IMAGE="$IMAGE" APP_PULL_POLICY=never COMPOSE_PROJECT_NAME="$PROJECT"
if [[ "$MODE" == local ]]; then
  export MAIL_AGENT_IMAGE=pige360-mail-agent:ci SOGO_IMAGE=pige360-sogo:ci WEBSITE_IMAGE=pige360-website:ci PORTAL_IMAGE=pige360-portal:ci TEACHER_PORTAL_IMAGE=pige360-teacher-portal:ci
fi
export POSTGRES_IMAGE="${POSTGRES_IMAGE:-ghcr.io/wkarts/pige360-self-postgres:17-bookworm}"
python - "$ENVFILE" <<'PYCONF'
import base64, json, os, secrets, sys, socket
from pathlib import Path
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0));app_port=sock.getsockname()[1]
values={'ASSISTANT_CORE_IMAGE':json.loads(Path('deploy/assistant-image.lock.json').read_text())['image'],
        'APP_SECRET_KEY':secrets.token_urlsafe(48),'SETUP_TOKEN':secrets.token_urlsafe(32),
        'POSTGRES_PASSWORD':secrets.token_urlsafe(36),'STORAGE_SECRET_KEY':secrets.token_urlsafe(36),
        'STORAGE_ACCESS_KEY':'pige360minio','STORAGE_ENDPOINT_URL':'http://minio:9000', 'APP_ENV':'production',
        # Docker allocates the surface ports atomically; probes discover them.
        # The public Host stays explicit, as with a reverse proxy in production.
        'TEACHER_PORTAL_PUBLIC_URL':'http://localhost:58084','TEACHER_PORTAL_PORT':'0','PORTAL_PUBLIC_URL':'http://localhost','PORTAL_PORT':'0','WEBSITE_PORT':'0',
        'PORTAL_BIND':'127.0.0.1','WEBSITE_BIND':'127.0.0.1',
        'WEBSITE_INTERNAL_TOKEN':secrets.token_urlsafe(36),'PORTAL_INTERNAL_TOKEN':secrets.token_urlsafe(48),'APP_URL':f'http://127.0.0.1:{app_port}','APP_PORT':str(app_port),'APP_BIND':'127.0.0.1',
        'COOKIE_SECURE':'false','ALLOWED_HOSTS':'localhost,127.0.0.1',
        'INTEGRATION_ENCRYPTION_KEY':base64.urlsafe_b64encode(secrets.token_bytes(32)).decode(),
        'MAIL_AGENT_SHARED_KEY':secrets.token_urlsafe(48),'SOGO_DB_PASSWORD':secrets.token_urlsafe(36),
        'SOGO_UPSTREAM_URL':'http://sogo','SOGO_SMTP_SERVER':'smtp://smtp.example.invalid'}
with open(sys.argv[1],'w') as f:f.writelines(f'{k}={v}\n' for k,v in values.items())
os.chmod(sys.argv[1],0o600)
PYCONF
compose() { docker compose --env-file "$ENVFILE" -p "$PROJECT" -f "$STACK_DIR/compose.yaml" "$@"; }
cleanup() {
  code=$?
  compose ps --all > ci-evidence/docker-ps.txt 2>&1 || true
  compose logs --no-color --tail=150 > ci-evidence/docker-smoke.log 2>&1 || true
  if [[ "$code" -ne 0 ]]; then
    echo "Falha no smoke Docker; diagnóstico sanitizado do SOGo:"
    compose ps --all sogo || true
    python - "$ENVFILE" ci-evidence/docker-smoke.log <<'PYREDACT'
import pathlib, sys
env_path, log_path = map(pathlib.Path, sys.argv[1:])
content = log_path.read_text(errors="replace")
for line in env_path.read_text().splitlines():
    key, sep, value = line.partition("=")
    if sep and value:
        content = content.replace(value, "[REDACTED]")
print("\n".join(line for line in content.splitlines() if "sogo" in line.lower())[-12000:])
PYREDACT
    container="$(compose ps -q sogo || true)"
    if [[ -n "$container" ]]; then
      docker inspect --format '{{json .State.Health}}' "$container" | python -c 'import json,sys; d=json.load(sys.stdin); [print(json.dumps(x)) for x in d.get("Log", [])[-5:]]' || true
    fi
  fi
  # Secrets gerados nunca são publicados junto aos logs. O marker foi criado
  # no mesmo diretorio temporario retornado pelo mktemp desta execucao.
  if [[ "$PROJECT" == pige360-ci-* ]]; then
    compose down --remove-orphans >/dev/null 2>&1 || true
    if [[ -f "$STACK_DIR/.pige360-smoke-owned" ]]; then
      if ! rm -rf -- "$STACK_DIR" 2>/dev/null; then
        if command -v sudo >/dev/null 2>&1; then
          sudo -n rm -rf -- "$STACK_DIR" || echo "Aviso: remova manualmente a stack temporária $STACK_DIR" >&2
        else
          echo "Aviso: remova manualmente a stack temporária $STACK_DIR" >&2
        fi
      fi
    fi
  fi
  exit "$code"
}
trap cleanup EXIT
if [[ "$MODE" == remote ]]; then
  : "${MAIL_AGENT_IMAGE:?Informe a imagem do agente pelo digest}" "${SOGO_IMAGE:?Informe a imagem SOGo pelo digest}"
  # Baixar exatamente os candidatos fornecidos, inclusive os dois portais.
  printf '%s\n' "$IMAGE" "$MAIL_AGENT_IMAGE" "$SOGO_IMAGE" "${WEBSITE_IMAGE:?}" \
    "${PORTAL_IMAGE:?}" "${TEACHER_PORTAL_IMAGE:?}" "$POSTGRES_IMAGE" | xargs -P 4 -n 1 docker pull
else
  docker pull "$POSTGRES_IMAGE"
fi
compose config --quiet
compose up -d --wait --wait-timeout 240
# Nenhum serviço de longa duração pode permanecer Exited (inclui storage-init).
assert_healthy_services() {
  local service container
  for service in db storage-init app mail-agent sogo worker worker-ocr; do
    container="$(compose ps -q "$service")"
    [[ -n "$container" ]] || { echo "Serviço ausente: $service"; return 1; }
    [[ "$(docker inspect --format '{{.State.Status}}/{{.State.Health.Status}}' "$container")" == running/healthy ]] \
      || { echo "Serviço não saudável: $service"; return 1; }
  done
}
assert_healthy_services
# O processo do monitor deve ter abandonado root e suas capabilities.
compose exec -T storage-init python - <<'PYSTORAGE'
import json
from pathlib import Path
from app.storage_guard import drop_privileges, healthy, probe, STATE
payload = json.loads(STATE.read_text())
status = dict(line.split(':', 1) for line in Path(f"/proc/{payload['pid']}/status").read_text().splitlines() if ':' in line)
assert all(int(uid) == 10001 for uid in status['Uid'].split()), status['Uid']
assert all(int(gid) == 10001 for gid in status['Gid'].split()), status['Gid']
assert int(status['CapEff'].strip(), 16) == 0, status['CapEff']
assert status['NoNewPrivs'].strip() == '1', status['NoNewPrivs']
drop_privileges()
assert healthy(), 'Heartbeat do monitor deve estar saudável'
probe()
print('storage-init: running/healthy, UID/GID 10001, sem capabilities; escrita/leitura OK')
PYSTORAGE
# Parada deve ser normal (exit 0), não morte forçada de um init sem CAP_KILL.
STORAGE_CONTAINER="$(compose ps -q storage-init)"
compose stop --timeout 10 storage-init
[[ "$(docker inspect --format '{{.State.ExitCode}}' "$STORAGE_CONTAINER")" == 0 ]]
# Novo start executa novamente o preparo e produz um heartbeat novo.
compose start storage-init
compose up -d --wait --wait-timeout 240
assert_healthy_services
printf '{"services":["db","storage-init","app","mail-agent","sogo","worker","worker-ocr"],"all_running_healthy":true,"storage_restart":true,"storage_stop_exit_code":0,"monitor_uid":10001,"monitor_capabilities":0}\n' > ci-evidence/docker-storage-health.json
# Mesmo runtime, UID e subprocesso limitado do worker: rotação, foto degradada,
# PDF multipágina e rejeições. A métrica registra erros; foto ruim não vira
# reconhecimento bem-sucedido por o processo simplesmente terminar.
compose exec -T worker-ocr python -c 'import os; assert os.getuid()==10001'
compose exec -T worker-ocr python -S -m app.ocr_worker --health
COMPOSE_FILE="$STACK_DIR/compose.yaml" COMPOSE_ENV_FILES="$ENVFILE" python backend/app/stack_monitor.py --publish > ci-evidence/stack-health.json
compose exec -T app python -c 'from app.telemetry import directory; from app.stack_monitor import report; s=report(directory()); assert s["status"] == "recent" and s["services"]["worker-ocr"] == "healthy", s'
compose exec -T worker-ocr python - < scripts/evaluate-ocr.py > ci-evidence/docker-ocr-evaluation.json
python - <<'PYOCR'
import json
from pathlib import Path
data=json.loads(Path('ci-evidence/docker-ocr-evaluation.json').read_text())
cases={row['case']:row for row in data['cases']}
assert data['safety_checks_passed'] and not data['real_document_accuracy_established']
for name in ('scan','rotation90','rotation180','rotation270','digital_pdf','multipage_pdf'):
    assert cases[name]['correct_fields']==cases[name]['expected_fields']==3, cases[name]
assert cases['multipage_pdf']['pages']==3
assert cases['degraded_photo']['status']=='succeeded' and cases['degraded_photo']['all_fields_require_review']
for name in ('over_page_limit','active_pdf','malformed_pdf'):
    assert cases[name]['rejected_as_expected'], cases[name]
print('OCR sintético na imagem:',data['correct_fields'],'/',data['expected_fields'],'campos; foto degradada:',
      cases['degraded_photo']['correct_fields'],'/',cases['degraded_photo']['expected_fields'])
PYOCR
ADDRESS="$(compose port app 8000)"
python - "$ADDRESS" "$IMAGE" <<'PYHTTP'
import json,sys,urllib.request
url='http://'+sys.argv[1]
result={}
for path in ['/health/live','/health/ready','/','/online.html','/manifest.webmanifest','/build-info.json']:
    with urllib.request.urlopen(url+path,timeout=15) as r:
        body=r.read();assert r.status==200
        result[path]=r.status
        if path=='/build-info.json':result['frontend']=json.loads(body)
result['image']=sys.argv[2]
with open('ci-evidence/docker-smoke.json','w') as f:json.dump(result,f,indent=2)
print(json.dumps(result,indent=2))
PYHTTP

# Restauração efetiva, não apenas verificação de hashes. Os nomes e volumes são
# exclusivos do projeto pige360-ci-* criado acima; a instalação real não é usada.
compose --profile s3 up -d --wait --wait-timeout 180 minio
compose stop app worker worker-ocr
compose run --rm -T --no-deps --entrypoint python app - < scripts/ci/backup-smoke.py
compose up -d --no-recreate --wait --wait-timeout 240 app worker worker-ocr
assert_healthy_services
printf '{"postgresql_restore":true,"local_documents":true,"minio_documents":true,"isolated_stack":true}\n' > ci-evidence/backup-restore.json

# Site e portal construídos/puxados separadamente, usando API interna real.
compose --profile website --profile portal --profile teacher up -d --wait --wait-timeout 180 website portal teacher-portal
python scripts/ci/surfaces-smoke.py "$ADDRESS" "$STACK_DIR" "$ENVFILE" "$PROJECT"

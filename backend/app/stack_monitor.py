"""Inventário da stack Compose no host; gravação opcional do resumo no gestor."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

SERVICES = ('app', 'worker', 'worker-ocr', 'db', 'storage-init', 'portal', 'teacher-portal',
            'website', 'mail-agent', 'sogo', 'sogo-cache', 'redis', 'rabbitmq', 'minio')
STATES = ('healthy', 'unhealthy', 'starting', 'running', 'missing', 'restarting', 'paused',
          'exited', 'dead', 'created', 'removing', 'unknown')
# Em réplicas, guarde a pior observação do serviço.
PRIORITY = ('healthy', 'running', 'starting', 'created', 'unknown', 'paused', 'restarting',
            'removing', 'missing', 'exited', 'dead', 'unhealthy')
MAX_BYTES = 8192
FRESH_SECONDS = 180


def collect(compose):
    def read(*args):
        return subprocess.run([*compose, *args], capture_output=True, text=True,
                              check=True, timeout=20).stdout
    expected = set(read('config', '--services').splitlines()) & set(SERVICES)
    raw = read('ps', '--all', '--format', 'json').strip()
    rows = json.loads(raw) if raw.startswith('[') else [json.loads(line) for line in raw.splitlines()]
    observed = {}
    for row in rows:
        service = row['Service']
        if service not in SERVICES:
            continue
        state = row.get('State', '').lower()
        if state == 'running':
            state = row.get('Health') or 'running'
        if state not in STATES:
            state = 'unknown'
        if service not in observed or PRIORITY.index(state) > PRIORITY.index(observed[service]):
            observed[service] = state
    for service in expected:
        observed.setdefault(service, 'missing')
    if not observed:
        raise ValueError('Nenhum serviço PIGE360 encontrado no projeto Compose.')
    return {'observed_at': datetime.now(timezone.utc).isoformat(), 'services': observed}


def sanitize(data):
    stamp = datetime.fromisoformat(data['observed_at'])
    if stamp.tzinfo is None or not isinstance(data['services'], dict):
        raise ValueError('Formato de amostra inválido.')
    services = {k:v for k,v in data['services'].items() if k in SERVICES and v in STATES}
    if not services or len(services) != len(data['services']):
        raise ValueError('Serviços ou estados inválidos.')
    return {'observed_at': stamp.astimezone(timezone.utc).isoformat(), 'services': services}


def store(sample, folder):
    sample = sanitize(sample)
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode='w', dir=folder, delete=False) as tmp:
        try:
            json.dump(sample, tmp)
            tmp.flush()
            os.replace(tmp.name, folder/'stack-health.json')
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def report(folder):
    try:
        with (folder/'stack-health.json').open('rb') as f:
            sample = sanitize(json.loads(f.read(MAX_BYTES + 1)))
        age = time.time() - datetime.fromisoformat(sample['observed_at']).timestamp()
        return {**sample, 'status':'recent' if 0 <= age < FRESH_SECONDS else 'stale'}
    except FileNotFoundError:
        return {'status':'not_observed', 'services':{}}
    except (OSError, ValueError, TypeError, KeyError, OverflowError):
        return {'status':'unreadable', 'services':{}}


def main():
    parser = argparse.ArgumentParser(description='Consultar os serviços do projeto Docker Compose atual.')
    parser.add_argument('--publish', action='store_true', help='Gravar a amostra no painel Diagnóstico da instalação.')
    parser.add_argument('--watch', action='store_true', help='Atualizar a cada 60 segundos.')
    parser.add_argument('--receive', action='store_true', help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.receive:
        from .telemetry import directory
        store(json.loads(sys.stdin.buffer.read(MAX_BYTES + 1)), directory())
        return
    compose = ['docker', 'compose']
    while True:
        try:
            sample = collect(compose)
            print(json.dumps(sample, ensure_ascii=False), flush=True)
            if args.publish:
                subprocess.run([*compose, 'exec', '-T', 'app', 'python', '-m', 'app.stack_monitor', '--receive'],
                               input=json.dumps(sample), text=True, check=True, timeout=20)
        except (OSError, subprocess.SubprocessError, KeyError, ValueError) as exc:
            print(f'Falha ao consultar ou registrar a stack ({type(exc).__name__}).', file=sys.stderr)
            if not args.watch:
                return 1
        if not args.watch:
            return 0
        time.sleep(60)


if __name__ == '__main__':
    raise SystemExit(main())

"""Sonda local do OCR. A verificação Docker depende apenas da biblioteca padrão."""
import json
import math
import os
from pathlib import Path
import time

STATE = Path('/tmp/ocr-worker-health.json')
GRACE_SECONDS = 60


def probe(path=STATE):
    try:
        with path.open('rb') as source:
            record = json.loads(source.read(2048))
        pid = record['pid']
        if type(pid) is not int or not 0 < pid <= 2**31 - 1:
            raise ValueError
        # O registro anterior à inclusão de max_age usava o mesmo parâmetro da stack.
        limit = (record['max_age'] if 'max_age' in record else
                 int(os.environ.get('OCR_TIMEOUT_SECONDS', '120')) + GRACE_SECONDS)
        if type(limit) is not int or not 90 <= limit <= 240:
            raise ValueError
        age = time.time() - float(record['time'])
        if not math.isfinite(age):
            raise ValueError
        os.kill(pid, 0)
    except FileNotFoundError:
        return False, 'heartbeat_missing: arquivo de atividade ausente'
    except ProcessLookupError:
        return False, 'process_missing: processo do OCR ausente'
    except (PermissionError, OSError):
        return False, 'probe_io_error: falha ao ler atividade ou verificar o processo'
    except (TypeError, ValueError, KeyError, OverflowError):
        return False, 'heartbeat_invalid: registro de atividade inválido'
    if age < 0:
        return False, 'clock_mismatch: atividade com data futura'
    if age >= limit:
        return False, f'heartbeat_stale: última atividade há {int(age)} s (limite {limit} s)'
    return True, 'ok'


def main():
    healthy, message = probe()
    if not healthy:
        print(message)
    return 0 if healthy else 1

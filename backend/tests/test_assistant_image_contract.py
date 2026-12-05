"""Execute the image's actual SDK guard before a package reaches publication."""
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize('mismatch', [None, 'sdk', 'revision'])
def test_docker_guard_accepts_the_pinned_sdk_and_rejects_another_image(tmp_path, mismatch):
    line = next(line for line in (ROOT/'Dockerfile').read_text().splitlines()
                if line.startswith('RUN python -c ') and 'argws_assistant.integrity' in line)
    command = shlex.split(line.removeprefix('RUN '))
    command[0] = sys.executable
    lock = json.loads((ROOT/'deploy/assistant-image.lock.json').read_text())
    if mismatch:
        lock[mismatch] = '0.0.0' if mismatch == 'sdk' else '0' * 40
    (tmp_path/'assistant-image.lock.json').write_text(json.dumps(lock))
    result = subprocess.run(command, cwd=tmp_path,
                            env={**os.environ, 'PYTHONPATH': str(ROOT/'backend')},
                            text=True, capture_output=True, timeout=15)
    if mismatch:
        assert result.returncode != 0
        assert 'AssertionError' in result.stderr
    else:
        assert result.returncode == 0, result.stderr

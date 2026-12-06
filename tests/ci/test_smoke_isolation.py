"""O smoke de imagem não pode apagar arquivos de uma instalação local."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]


class SmokeIsolationTests(unittest.TestCase):
    def test_failed_pull_preserves_existing_deployment_data(self):
        with tempfile.TemporaryDirectory(prefix='pige360-smoke-test-') as tmp:
            directory = Path(tmp)
            checkout = directory / 'checkout'
            (checkout / 'scripts' / 'ci').mkdir(parents=True)
            deployment = checkout / 'deploy' / 'docker'
            deployment.mkdir(parents=True)
            shutil.copy2(ROOT / 'scripts/ci/smoke.sh', checkout / 'scripts/ci/smoke.sh')
            shutil.copy2(ROOT / 'deploy/docker/compose.yaml', deployment / 'compose.yaml')
            shutil.copy2(ROOT / 'deploy/assistant-image.lock.json', checkout / 'deploy/assistant-image.lock.json')
            shutil.copytree(ROOT / 'services/mail-agent', checkout / 'services/mail-agent')
            shutil.copytree(ROOT / 'services/sogo', checkout / 'services/sogo')
            shutil.copytree(ROOT / 'services/website', checkout / 'services/website')
            shutil.copytree(ROOT / 'services/portal', checkout / 'services/portal')
            for name in ('data-postgres', 'data-documents'):
                folder = deployment / name
                folder.mkdir()
                (folder / 'preserve-me').write_bytes(b'existing installation')

            binaries = directory / 'bin'
            binaries.mkdir()
            docker = binaries / 'docker'
            docker.write_text('''#!/bin/sh
# Capture only the generated port/origin settings, never generated secrets.
while [ "$#" -gt 0 ]; do
  if [ "$1" = --env-file ]; then
    sed -n '/^PORTAL_PORT=/p; /^WEBSITE_PORT=/p; /^PORTAL_PUBLIC_URL=/p' "$2" > "$CAPTURE_PORTS"
    break
  fi
  shift
done
exit 69
''')
            docker.chmod(0o755)
            isolated_tmp = directory / 'tmp'
            isolated_tmp.mkdir()
            captured_ports = directory / 'ports'
            environment = dict(os.environ, PATH=str(binaries) + os.pathsep + os.environ['PATH'], TMPDIR=str(isolated_tmp), CAPTURE_PORTS=str(captured_ports))
            result = subprocess.run(
                ['bash', str(checkout / 'scripts/ci/smoke.sh'), 'example.invalid/image:ci', 'remote'],
                cwd=checkout, env=environment, text=True, capture_output=True, timeout=30,
            )
            self.assertNotEqual(result.returncode, 0, result.stdout)
            for name in ('data-postgres', 'data-documents'):
                self.assertEqual((deployment / name / 'preserve-me').read_bytes(), b'existing installation')
            self.assertEqual(list(isolated_tmp.iterdir()), [], 'Diretório temporário do smoke não foi limpo')
            self.assertEqual(set(captured_ports.read_text().splitlines()), {
                'PORTAL_PORT=0', 'WEBSITE_PORT=0', 'PORTAL_PUBLIC_URL=http://localhost'})


if __name__ == '__main__':
    unittest.main()

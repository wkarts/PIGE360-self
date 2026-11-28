"""Plano Bake e digests dos seis candidatos. Apenas a etapa de promoção move aliases."""
import argparse
import json
import os
from pathlib import Path
import re

TARGETS = {
    'image': ('', '.', 'Dockerfile', ''),
    'mail_agent': ('-mail-agent', 'services/mail-agent', 'Dockerfile', ''),
    'sogo': ('-sogo', 'services/sogo', 'Dockerfile', ''),
    'website': ('-website', 'services/website', 'Dockerfile', ''),
    'portal': ('-portal', '.', 'services/portal/Dockerfile', 'family'),
    'teacher': ('-teacher-portal', '.', 'services/portal/Dockerfile', 'teacher'),
}


def plan(env):
    root = 'ghcr.io/' + env['GITHUB_REPOSITORY'].lower()
    targets = {}
    for name, (suffix, context, dockerfile, stage) in TARGETS.items():
        image = root + suffix
        args = dict(APP_VERSION=env['APP_VERSION'], SOURCE_REVISION=env['SOURCE_REVISION'])
        if name in ('image', 'portal', 'teacher'):
            args['NODE_BASE_IMAGE'] = env['NODE_BASE']
        if name in ('image', 'portal', 'teacher', 'website'):
            args['PYTHON_BASE_IMAGE'] = env['PYTHON_BASE']
        if name == 'image':
            args['POSTGRES_IMAGE'] = env['POSTGRES_BASE']
        target = dict(context=context, dockerfile=dockerfile, args=args,
                      platforms=['linux/amd64'], tags=[image + ':' + env['CANDIDATE']])
        if stage:
            target['target'] = stage
        target['cache-from'] = ['type=registry,ref=' + image + ':' + tag for tag in ('develop', 'stable')]
        target['cache-to'] = ['type=inline']
        targets[name] = target
    return {'group': {'default': {'targets': list(targets)}}, 'target': targets}


def digests(data):
    result = {}
    for name in TARGETS:
        digest = data[name]['containerimage.digest']
        if not re.fullmatch(r'sha256:[0-9a-f]{64}', digest):
            raise ValueError('Digest inválido para ' + name)
        result[name] = digest
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('operation', choices=['plan', 'digests'])
    parser.add_argument('file', type=Path)
    args = parser.parse_args()
    if args.operation == 'plan':
        args.file.write_text(json.dumps(plan(os.environ), indent=2))
    else:
        values = digests(json.loads(args.file.read_text()))
        with Path(os.environ['GITHUB_OUTPUT']).open('a') as out:
            for name, value in values.items():
                print(f'{name}={value}', file=out)

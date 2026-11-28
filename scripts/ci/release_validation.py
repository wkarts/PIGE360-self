"""Reaproveita apenas testes do develop protegido, para a mesma árvore e base PostgreSQL."""
import os
from pathlib import Path
import re
import subprocess
from urllib.error import URLError

from auto_promotion import GitHub, REPOSITORY

PROOF_STEP = 'PostgreSQL validado '
POSTGRES = re.compile(r'ghcr\.io/wkarts/pige360-self-postgres@sha256:[0-9a-f]{64}')


def find_proof(api, correlation, parents, tree):
    if not re.fullmatch(r'[1-9]\d*-[1-9]\d*', correlation) or len(parents) != 2:
        return ''
    run_id, attempt = correlation.split('-')
    endpoint = f'/actions/runs/{run_id}/attempts/{attempt}'
    run = api.api(endpoint)
    if (run.get('path') != '.github/workflows/develop-image.yml'
            or run.get('head_branch') != 'develop' or run.get('head_sha') != parents[1]
            or str(run.get('run_attempt')) != attempt
            or run.get('event') not in ('push', 'workflow_dispatch')
            or any((run.get(key) or {}).get('full_name') != REPOSITORY for key in ('repository', 'head_repository'))):
        return ''
    source = api.api('/git/commits/' + parents[1])
    if source['tree']['sha'] != tree:
        return ''
    jobs = api.pages(endpoint + '/jobs', key='jobs')
    for job in jobs:
        if job.get('name') != 'publish / publish' or job.get('conclusion') != 'success':
            continue
        for step in job.get('steps', []):
            name = step.get('name', '')
            if name.startswith(PROOF_STEP) and step.get('conclusion') == 'success':
                ref = name[len(PROOF_STEP):]
                if POSTGRES.fullmatch(ref):
                    return ref
    return ''


def validated_postgres(api, correlation, parents, tree):
    if correlation:
        return find_proof(api, correlation, parents, tree)
    if len(parents) != 2:
        return ''
    # Um merge humano e o evento push em main não carregam correlação.
    head = parents[1]
    runs = api.api(f'/actions/workflows/develop-image.yml/runs?branch=develop&head_sha={head}&per_page=5')
    for run in runs['workflow_runs']:
        ref = find_proof(api, f"{int(run['id'])}-{int(run['run_attempt'])}", parents, tree)
        if ref:
            return ref
    return ''


def main():
    correlation = os.environ.get('CORRELATION', '')
    tree = subprocess.check_output(['git', 'rev-parse', 'HEAD^{tree}'], text=True).strip()
    parents = subprocess.check_output(['git', 'show', '-s', '--format=%P', 'HEAD'], text=True).split()
    try:
        ref = validated_postgres(GitHub(), correlation, parents, tree)
    except (RuntimeError, URLError, TimeoutError, KeyError, ValueError):
        ref = ''
        print('Sem comprovação da execução anterior. A suíte completa será executada.')
    with Path(os.environ['GITHUB_OUTPUT']).open('a') as out:
        print('tree=' + (tree if ref else ''), file=out)
        print('postgres=' + ref, file=out)


if __name__ == '__main__':
    main()

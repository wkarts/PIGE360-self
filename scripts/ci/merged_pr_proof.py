"""Confere o CI de uma PR já incorporada antes de reutilizar os testes em develop."""
import os
from pathlib import Path
import subprocess
from urllib.error import URLError

from auto_promotion import GitHub, REPOSITORY
from release_validation import POSTGRES


def proof_from_pr(api, target, parents, tree):
    if len(parents) != 2:
        return ''
    head = parents[1]
    pulls = api.api(f'/commits/{target}/pulls')
    eligible = [p for p in pulls if p.get('merged_at') and p.get('merge_commit_sha') == target
                and p['base']['ref'] == 'develop' and p['head']['sha'] == head
                and all((p[side].get('repo') or {}).get('full_name') == REPOSITORY for side in ('base', 'head'))]
    if len(eligible) != 1:
        return ''
    number = eligible[0]['number']
    endpoint = '/actions/workflows/pr-validation.yml/runs'
    runs = api.api(f'{endpoint}?head_sha={head}&event=pull_request&status=success&per_page=20')
    for run in runs['workflow_runs']:
        if (run.get('path') != '.github/workflows/pr-validation.yml' or run.get('event') != 'pull_request'
                or run.get('conclusion') != 'success' or run.get('head_sha') != head
                or (run.get('head_repository') or {}).get('full_name') != REPOSITORY
                or not any(p.get('number') == number and p['base']['sha'] == parents[0]
                           and p['head']['sha'] == head for p in run.get('pull_requests', []))):
            continue
        jobs = api.pages(f"/actions/runs/{int(run['id'])}/attempts/{int(run['run_attempt'])}/jobs", key='jobs')
        marker = f'Árvore validada {tree} com '
        for job in jobs:
            if job.get('name') == 'tests / validate' and job.get('conclusion') == 'success':
                for step in job.get('steps', []):
                    name = step.get('name', '')
                    if step.get('conclusion') == 'success' and name.startswith(marker):
                        postgres = name[len(marker):]
                        if POSTGRES.fullmatch(postgres):
                            return postgres
    return ''


def main():
    target = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    tree = subprocess.check_output(['git', 'rev-parse', 'HEAD^{tree}'], text=True).strip()
    parents = subprocess.check_output(['git', 'show', '-s', '--format=%P', 'HEAD'], text=True).split()
    ref = ''
    # Uma PR que modifica o mecanismo de comprovação exige uma validação independente.
    if len(parents) == 2 and subprocess.run([
        'git', 'diff', '--quiet', parents[0], target, '--', '.github', 'scripts/ci'
    ]).returncode == 0:
        try:
            ref = proof_from_pr(GitHub(), target, parents, tree)
        except (RuntimeError, URLError, TimeoutError, KeyError, ValueError):
            print('Comprovação da PR indisponível. Executando novamente os testes.')
    with Path(os.environ['GITHUB_OUTPUT']).open('a') as out:
        print('tree=' + (tree if ref else ''), file=out)
        print('postgres=' + ref, file=out)


if __name__ == '__main__':
    main()

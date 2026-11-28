from copy import deepcopy
from pathlib import Path
import re
import sys
import unittest
from unittest.mock import Mock

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/ci'))
import candidate_images
import release_validation as proof


class ValidationProofTests(unittest.TestCase):
    parents = ['a' * 40, 'b' * 40]
    tree = 'c' * 40
    postgres = 'ghcr.io/wkarts/pige360-self-postgres@sha256:' + '1' * 64

    def setUp(self):
        self.run = dict(path='.github/workflows/develop-image.yml', head_sha=self.parents[1],
                        head_branch='develop', event='push', run_attempt=2,
                        repository={'full_name': proof.REPOSITORY}, head_repository={'full_name': proof.REPOSITORY})
        self.job = dict(name='publish / publish', conclusion='success', steps=[
            dict(name=proof.PROOF_STEP + self.postgres, conclusion='success')])

    def lookup(self, run=None, job=None, source_tree=None):
        api = Mock()
        api.api.side_effect = [run or self.run, {'tree': {'sha': source_tree or self.tree}}]
        api.pages.return_value = [job or self.job]
        return proof.find_proof(api, '123-2', self.parents, self.tree)

    def test_exact_tree_and_postgres_from_trusted_attempt(self):
        self.assertEqual(self.lookup(), self.postgres)

    def test_uncorrelated_main_uses_only_verified_develop_attempt(self):
        api = Mock()
        api.api.side_effect = [{'workflow_runs': [{'id': 123, 'run_attempt': 2}]},
                               self.run, {'tree': {'sha': self.tree}}]
        api.pages.return_value = [self.job]
        self.assertEqual(proof.validated_postgres(api, '', self.parents, self.tree), self.postgres)
        self.assertFalse(proof.validated_postgres(None, '', self.parents[:1], self.tree))

    def test_different_commit_workflow_attempt_fork_or_tree_runs_full_suite(self):
        for field, value in [('head_sha', self.parents[0]), ('head_branch', 'other'), ('event', 'pull_request'),
                             ('run_attempt', 3), ('path', '.github/workflows/other.yml'),
                             ('head_repository', {'full_name': 'other/repo'})]:
            with self.subTest(field=field):
                self.assertFalse(self.lookup(run={**self.run, field: value}))
        self.assertFalse(self.lookup(source_tree='d' * 40))
        for correlation, parents in [('', self.parents), ('123/2', self.parents), ('123-2', self.parents[:1])]:
            self.assertFalse(proof.find_proof(None, correlation, parents, self.tree))

    def test_missing_failed_or_mutable_proof_runs_full_suite(self):
        for job in [dict(self.job, conclusion='failure'), dict(self.job, name='tests / validate'),
                    dict(self.job, steps=[]), dict(self.job, steps=[dict(name=proof.PROOF_STEP+'latest', conclusion='success')])]:
            self.assertFalse(self.lookup(job=job))
        job = deepcopy(self.job)
        job['steps'][0]['conclusion'] = 'skipped'
        self.assertFalse(self.lookup(job=job))


class CandidateInputsTests(unittest.TestCase):
    def test_each_service_has_one_candidate_with_its_own_cache(self):
        env = dict(GITHUB_REPOSITORY='wkarts/PIGE360-self', APP_VERSION='1.2.3', SOURCE_REVISION='a'*40,
                   NODE_BASE='node', PYTHON_BASE='python', POSTGRES_BASE='postgres', CANDIDATE='test-candidate')
        targets = candidate_images.plan(env)['target']
        tags = [target['tags'][0] for target in targets.values()]
        self.assertEqual(len(set(tags)), 6)
        for target in targets.values():
            self.assertTrue(target['tags'][0].endswith(':test-candidate'))
            self.assertEqual(target['args']['SOURCE_REVISION'], env['SOURCE_REVISION'])
            self.assertIn('type=registry,ref='+target['tags'][0].split(':')[0]+':develop', target['cache-from'])
            self.assertTrue((ROOT / target['context'] / target['dockerfile']).is_file())
        self.assertEqual(targets['teacher']['target'], 'teacher')
        self.assertEqual(targets['portal']['target'], 'family')

    def test_missing_or_malformed_digest_stops_publication(self):
        metadata = {key: {'containerimage.digest': 'sha256:'+'a'*64} for key in candidate_images.TARGETS}
        self.assertEqual(len(candidate_images.digests(metadata)), 6)
        metadata['teacher']['containerimage.digest'] = 'latest'
        with self.assertRaises(ValueError):
            candidate_images.digests(metadata)
        del metadata['teacher']
        with self.assertRaises(KeyError):
            candidate_images.digests(metadata)

    def test_browser_matrix_runs_each_entrypoint_once(self):
        entrypoints = {p.relative_to(ROOT).as_posix() for p in (ROOT/'scripts').glob('e2e*.py')}
        wrapper = (ROOT/'scripts/e2e-online.py').read_text()
        self.assertIn("runpy.run_path(str(ROOT / 'scripts/e2e-portal-polished.py')", wrapper)
        entrypoints.remove('scripts/e2e-portal-polished.py')  # Runs through e2e-online.
        entrypoints.remove('scripts/e2e-school-workflows.py')  # Imported by e2e-portal-polished.
        entrypoints.add('scripts/qa/capture-site-models.py')
        script = (ROOT/'scripts/ci/browser-suite.sh').read_text()
        entries = re.findall(r'python (scripts/[\w./-]+\.py)', script)
        self.assertCountEqual(entries, entrypoints)


class MergedPRProofTests(unittest.TestCase):
    def setUp(self):
        from merged_pr_proof import proof_from_pr
        self.lookup = proof_from_pr
        self.parents = ['a'*40, 'b'*40]
        self.target = 'c'*40
        self.tree = 'd'*40
        self.ref = ValidationProofTests.postgres
        base, head = self.parents
        repo = {'full_name': proof.REPOSITORY}
        self.pr = dict(merged_at='2026-11-28', merge_commit_sha=self.target, number=136,
                       base=dict(repo=repo, ref='develop'), head=dict(repo=repo, sha=head))
        self.run = dict(id=1, run_attempt=1, path='.github/workflows/pr-validation.yml', event='pull_request',
                        conclusion='success', head_sha=head, head_repository=repo,
                        pull_requests=[dict(number=136, base=dict(sha=base), head=dict(sha=head))])
        self.job = dict(name='tests / validate', conclusion='success', steps=[dict(
            name=f'Árvore validada {self.tree} com {self.ref}', conclusion='success')])

    def lookup_fixture(self):
        api = Mock()
        api.api.side_effect = [[self.pr], {'workflow_runs': [self.run]}]
        api.pages.return_value = [self.job]
        return self.lookup(api, self.target, self.parents, self.tree)

    def test_only_merged_pr_and_exact_run_match(self):
        self.assertEqual(self.lookup_fixture(), self.ref)
        self.run['pull_requests'][0]['base']['sha'] = 'f'*40
        self.assertFalse(self.lookup_fixture())

    def test_other_tree_or_skipped_gate_cannot_supply_proof(self):
        self.tree = 'e'*40
        self.assertFalse(self.lookup_fixture())
        self.tree = 'd'*40
        self.job['conclusion'] = 'skipped'
        self.assertFalse(self.lookup_fixture())

    def test_unmerged_or_foreign_pr_cannot_supply_proof(self):
        self.pr['head']['repo'] = {'full_name': 'another/repo'}
        self.assertFalse(self.lookup_fixture())

    def test_metadata_edit_requires_same_pr_base_head_and_successful_suite(self):
        from merged_pr_proof import edited_pr_proof
        event = {'action': 'edited', 'changes': {'body': {}}, 'pull_request': self.pr}
        self.pr['base']['sha'] = self.parents[0]
        api = Mock()
        api.api.return_value = {'workflow_runs': [self.run]}
        api.pages.return_value = [self.job]
        self.assertEqual(edited_pr_proof(api, event, self.parents, self.tree), self.ref)
        self.assertFalse(edited_pr_proof(api, event, list(reversed(self.parents)), self.tree))
        event['changes']['base'] = {}
        self.assertFalse(edited_pr_proof(api, event, self.parents, self.tree))

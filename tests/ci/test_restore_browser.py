"""Regressões do histórico visual durante recriação da rede do Compose."""
import importlib.util
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import MagicMock, Mock, call

from playwright.sync_api import Error, TimeoutError

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('restore_browser', ROOT / 'scripts/ci/restore_browser.py')
restore_browser = importlib.util.module_from_spec(spec)
spec.loader.exec_module(restore_browser)


class RestoreBrowserTests(unittest.TestCase):
    url = 'http://127.0.0.1:48000'

    def setUp(self):
        self.page = MagicMock()
        self.page.goto.return_value = SimpleNamespace(ok=True)
        self.navigation = self.page.expect_navigation.return_value
        self.history = SimpleNamespace(ok=True, url=self.url + '/restore-history', status=200)
        self.navigation.__enter__.return_value = SimpleNamespace(value=self.history)
        self.pause = Mock()

    def open_history(self):
        return restore_browser.open_restore_history(self.page, self.url, pause=self.pause)

    def test_repeats_only_history_when_chromium_aborts_navigation(self):
        self.navigation.__exit__.side_effect = [
            Error('Page.expect_navigation: net::ERR_NETWORK_CHANGED'), False,
        ]
        self.assertIs(self.open_history(), self.history)
        self.assertEqual(self.page.goto.call_count, 2)
        self.assertEqual(self.page.get_by_role.call_args_list, [
            call('button', name='Acompanhar restauração', exact=True),
        ] * 2)
        self.assertEqual(self.page.get_by_role.return_value.click.call_count, 2)
        self.pause.assert_called_once_with(0.5)

    def test_same_transient_error_can_occur_before_history_click(self):
        self.page.goto.side_effect = [
            Error('Page.goto: net::ERR_NETWORK_CHANGED'), SimpleNamespace(ok=True),
        ]
        self.assertIs(self.open_history(), self.history)
        self.page.get_by_role.assert_called_once()

    def test_persistent_network_error_still_fails(self):
        self.navigation.__exit__.side_effect = Error('net::ERR_NETWORK_CHANGED')
        with self.assertRaisesRegex(Error, 'ERR_NETWORK_CHANGED'):
            self.open_history()
        self.assertEqual(self.page.goto.call_count, 3)
        self.assertEqual(self.pause.call_count, 2)

    def test_timeout_still_fails_without_retry(self):
        self.navigation.__exit__.side_effect = TimeoutError('Timeout waiting for navigation')
        with self.assertRaises(TimeoutError):
            self.open_history()
        self.page.goto.assert_called_once()
        self.pause.assert_not_called()

    def test_http_failure_and_login_redirect_are_not_treated_as_network_change(self):
        for ok, url, status in (
            (False, self.url + '/restore-history', 500),
            (True, self.url + '/login', 200),
        ):
            with self.subTest(status=status, url=url):
                self.history.ok, self.history.url, self.history.status = ok, url, status
                self.page.goto.reset_mock()
                with self.assertRaisesRegex(AssertionError, 'Falha ao consultar o histórico'):
                    self.open_history()
                self.page.goto.assert_called_once()
                self.pause.assert_not_called()

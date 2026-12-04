"""Navegação do navegador no histórico somente leitura do deployer."""
from collections.abc import Callable
import time

from playwright.sync_api import Error, Page, Response


def open_restore_history(
    page: Page,
    deployer: str,
    *,
    pause: Callable[[float], None] = time.sleep,
) -> Response:
    """Repete apenas a consulta, nunca o POST que inicia a restauração.

    Ao recriar containers, a mudança de interfaces no host pode abortar a
    navegação do Chromium mesmo depois de o deployer responder HTTP 200.
    Falhas reais de HTTP, autenticação e interface continuam fatais.
    """
    for attempt in range(1, 4):
        try:
            dashboard = page.goto(deployer, wait_until='domcontentloaded')
            assert dashboard and dashboard.ok, 'O painel do deployer não respondeu durante a restauração'
            with page.expect_navigation(wait_until='domcontentloaded') as navigation:
                page.get_by_role('button', name='Acompanhar restauração', exact=True).click()
            response = navigation.value
            assert response and response.url == deployer + '/restore-history' and response.ok, (
                'Falha ao consultar o histórico pelo deployer', response.status if response else None)
            return response
        except Error as error:
            if 'net::ERR_NETWORK_CHANGED' not in error.message or attempt == 3:
                raise
            print(f'Chromium perdeu a navegação durante a troca de rede do Docker; '
                  f'repetindo somente a consulta ao histórico ({attempt}/2).', flush=True)
            pause(0.5)
    raise AssertionError('Consulta ao histórico sem resultado')

"""Percorre o Gestor em escola efêmera. Usar --evidencias para guardar imagens e métricas."""
import json
from pathlib import Path
import runpy

from playwright.sync_api import expect

SCRIPTS = Path(__file__).resolve().parents[1]
ui = runpy.run_path(str(SCRIPTS / 'e2e-usability.py'))
PAGES = (
    'products supplyLists supplyDesk stockPlaces stockRequests stockLedger stockCount stockReports '
    'workshops workshopOffers workshopRecords workshopAgenda reports protocols finOverview banking '
    'finReceive finInvoices finRules finPay finCash finMatch finReports finSettings educacenso '
    'integrations email connect assistant diagnostics audit legacy-import certificate community community/site'
).split()
SIZES = [(1366, 860), (360, 800), (768, 1024)]


def seed(api):
    ui['seed'](api)
    for item in ['Bloco de desenho A4', 'Caderno de atividades', 'Lápis de cor', 'Papel sulfite']:
        api.post('/operations/products', {'description': item})
    runpy.run_path(str(SCRIPTS / 'e2e-navigation-protocols.py'))['seed'](api)


def capture(page, width, output):
    main = page.get_by_role('main')
    checks = []
    for route in PAGES:
        page.evaluate("r => location.hash='#/'+r", route)
        expect(page.locator('aside a[aria-current="page"]')).to_have_attribute('href', '#/'+route)
        expect(page.locator('.app-root')).to_have_attribute('aria-busy', 'false')
        expect(main.locator('h1')).to_be_visible()
        expect(main.locator('.loading-strip:visible, [aria-busy=true]:visible, .portal-fieldset:disabled')).to_have_count(0)
        expect(main.get_by_text('Carregando relatórios…', exact=True)).to_have_count(0)
        page.evaluate('document.fonts.ready')
        main.evaluate("el => el.scrollTop = 0")
        ui['layout'](page, route.replace('/', '-'), output)
        metrics = main.evaluate("""el => {
            const components = el.querySelectorAll(
                '.panel,.x-heading,.actions,.btn,.filter-bar,.record-list,fieldset,.modal,' +
                '.form-grid,.x-grid,section,article,.pagination,.x-filter'
            );
            return {
                heading:el.querySelector('h1').innerText,
                errors:[...el.querySelectorAll('.alert.error')].filter(s=>s.clientWidth).length,
                overflow:[...components].filter(s=>s.clientWidth && s.scrollWidth>s.clientWidth+2)
                    .map(s=>[s.className||s.tagName,s.clientWidth,s.scrollWidth]),
                large_icons:[...el.querySelectorAll('button svg, a svg')]
                    .filter(s=>s.clientWidth>24 || s.clientHeight>24).length
            };
        }""")
        assert metrics['heading'] and not (metrics['errors'] or metrics['overflow'] or metrics['large_icons']), (
            route, width, metrics
        )
        checks.append({'route': route, 'width': width, **metrics})
    if output:
        (output / f'gestor-{width}.json').write_text(
            json.dumps(checks, indent=2, ensure_ascii=False) + '\n', encoding='utf-8'
        )


if __name__ == '__main__':
    ui['run_scenarios'](capture, 'Gestor em três larguras', SIZES, prepare=seed)

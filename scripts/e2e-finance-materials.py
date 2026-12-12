"""Fluxo real no Gestor e no portal familiar com escola e banco descartáveis."""

import argparse
import base64
import re
import socket
import sys, os, threading, time
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--chromium", help="Caminho opcional do Chromium instalado.")
parser.add_argument("--screenshots", type=Path, help="Diretório opcional para capturas com dados fictícios.")
args = parser.parse_args()
if args.screenshots:
    args.screenshots.mkdir(parents=True, exist_ok=True)

root = Path(__file__).resolve().parents[1]
os.environ.pop("PIGE_TEST_DATABASE_URL", None)  # este roteiro sempre cria seu próprio SQLite
sys.path[:0] = [str(root / "backend"), str(root / "backend/tests")]
import conftest as t

sock = socket.socket()
sock.bind(("127.0.0.1", 0))
port = sock.getsockname()[1]
base = f"http://127.0.0.1:{port}"
os.environ["APP_URL"] = base
from app.main import app
import uvicorn
from playwright.sync_api import sync_playwright, expect
from pypdf import PdfReader
from test_finance_materials import account, bill, post, TODAY

gen = t.client.__wrapped__()
client = next(gen)
admin = t.admin.__wrapped__(client)
school = client.get("/api/v1/schools", headers=admin).json()[0]
api = t.API(client, admin, school)
child = api.student("Aluno do navegador")
payer = api.guardian(child, "Responsável do navegador")
api.post(
    "/users",
    dict(
        name="Acesso familiar",
        email="familia@example.com",
        password=t.PASSWORD,
        role="guardian",
        person_id=payer["id"],
    ),
)
catalog = api.catalogs(year="2027", capacity=2)
enrollment = api.enroll(child, catalog["group"])
api.move(enrollment, "activate")
server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error"))
thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
thread.start()
while not server.started:
    time.sleep(0.05)


def install_synthetic_camera(page, image):
    # A câmera transmite o próprio QR do PDF ao leitor local. Em seguida, testa a API nativa simulada.
    page.evaluate("""async png => {
        const camera = window.testCamera = {code:'', tracks:[]};
        camera.image = new Image();
        camera.image.src = 'data:image/png;base64,' + png;
        await camera.image.decode();
        camera.Reader = class {
            static async getSupportedFormats() { return ['qr_code','code_128','ean_8']; }
            constructor({formats}) { camera.formats = formats; }
            async detect() { return camera.code ? [{rawValue:camera.code}] : []; }
        };
        Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia: async () => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 480;
            const stream = canvas.captureStream(10);
            const [track] = stream.getVideoTracks();
            camera.tracks.push(track);
            const ctx = canvas.getContext('2d');
            const tick = setInterval(() => {
                if (track.readyState === 'ended') clearInterval(tick);
                else if (camera.image) {
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0,0,480,480);
                    ctx.drawImage(camera.image,108,108);
                } else ctx.fillRect(0,0,2,2);
            },100);
            return stream;
        }}});
    }""", base64.b64encode(image).decode())


def test_local_reader(page, code):
    dialog = page.get_by_role("dialog")
    page.get_by_role("button", name="Receber por código", exact=True).click()
    assert page.evaluate("!window.BarcodeDetector && !window.PigeQR")
    with page.expect_response("**/vendor/jsqr.js") as script:
        dialog.get_by_role("button", name="Usar câmera").click()
    assert script.value.ok
    expect(dialog.locator("[data-supply-code]")).to_have_text(code)
    expect(dialog).to_contain_text(child["person"]["name"])
    assert page.evaluate("testCamera.tracks[0].readyState") == "ended"
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    page.evaluate("() => { testCamera.image = null; window.BarcodeDetector = testCamera.Reader; }")


def test_list_camera(page, code):
    dialog = page.get_by_role("dialog")
    for value in ("", code):
        page.evaluate("code => testCamera.code = code", value)
        page.get_by_role("button", name="Ler QR Code ou barras").click()
        expect(dialog.get_by_label("Código da lista", exact=True)).to_be_focused()
        dialog.get_by_role("button", name="Usar câmera").click()
        if not value:
            expect(dialog.get_by_role("status")).to_contain_text("Centralize")
        else:
            expect(dialog).to_contain_text(child["person"]["name"])
            expect(dialog.locator("video")).to_have_count(0)
        page.keyboard.press("Escape")
        expect(dialog).to_be_hidden()
        assert page.evaluate("testCamera.tracks.at(-1).readyState") == "ended"
    assert page.evaluate("testCamera.formats") == ["qr_code", "code_128"]
    assert page.evaluate("testCamera.tracks.length") == 3


def issued_list_flow(page, student_portal):
    """O código vem da via entregue à família, sem consultar IDs internos para a leitura."""
    title = "Materiais de arte da turma"
    notebook, paper, pencil = "Caderno escolar do navegador", "Papel para revisão", "Lápis grafite"
    peer = api.student("Aluno da segunda família")
    peer_guardian = api.guardian(peer, "Responsável da segunda família")
    api.move(api.enroll(peer, catalog["group"]), "activate")
    api.post("/operations/products", {"description": pencil})

    def capture(target, name):
        assert target.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), name
        if args.screenshots:
            target.screenshot(path=args.screenshots / f"{name}.png", animations="disabled")

    def download_pdf(target, scope, label, name):
        with target.expect_download() as download:
            scope.get_by_role("button", name=label, exact=True).click()
        result = download.value
        if args.screenshots:
            result.save_as(args.screenshots / f"{name}.pdf")
        pdf = PdfReader(str(result.path()))
        return " ".join(" ".join(p.extract_text() for p in pdf.pages).split()), pdf

    # Na primeira entrega, um item será quitado, outro será parcial e o terceiro ficará em aberto.
    page.get_by_role("button", name="Montar lista", exact=True).click()
    form = page.get_by_role("dialog", name="Montar lista")
    form.get_by_label("Descrição", exact=True).fill(title)
    form.get_by_label("Ano letivo", exact=True).select_option(catalog["year"]["id"])
    form.get_by_label("Lista por", exact=True).select_option("Turma")
    form.get_by_label("Turma", exact=True).select_option(catalog["group"]["id"])
    form.get_by_label("Período", exact=True).fill("Primeiro período")
    form.get_by_role("button", name="Materiais", exact=True).click()
    for i, (product, qty) in enumerate(((notebook, "2"), (paper, "4"), (pencil, "1")), start=1):
        if i > 1:
            form.get_by_role("button", name="Adicionar item em Materiais").click()
        row = form.get_by_role("group", name=f"Materiais {i}", exact=True)
        row.get_by_label("Produto", exact=True).select_option(label=product)
        row.get_by_label("Quantidade", exact=True).fill(qty)
    form.get_by_role("button", name="Montar lista").click()
    published_list = page.get_by_role("row").filter(has_text=title)
    published_list.get_by_role("button", name="Publicar").click()
    publish = page.get_by_role("dialog", name="Publicar lista")
    publish.get_by_role("button", name="Publicar lista").click()
    expect(publish).to_be_hidden()

    dialog = page.get_by_role("dialog")

    def issue(person, recipient, filename, guardian_id=None):
        choice = dialog.get_by_label("Responsável pela lista", exact=True)
        if guardian_id:
            choice.select_option(guardian_id)
        else:
            choice.select_option("other")
            dialog.get_by_label("Nome do responsável", exact=True).fill(recipient)
        dialog.get_by_role("button", name="Emitir lista", exact=True).click()
        pdf, source = download_pdf(page, dialog, "Baixar lista em PDF", filename)
        for fact in (person["person"]["name"], recipient, catalog["group"]["name"], notebook, paper, pencil):
            assert fact in pdf, (fact, pdf)
        match = re.search(r"\bLM[A-Z2-7]{26}\b", pdf)
        assert match, pdf
        code = match.group()
        expect(dialog.locator("[data-supply-code]")).to_have_text(code)
        if person is child:
            capture(page, "lista-emitida")
        dialog.get_by_role("button", name="Fechar", exact=True).first.click()
        expect(dialog).to_be_hidden()
        return code, source

    published_list.get_by_role("button", name="Emitir por aluno").click()
    select = dialog.get_by_role("button", name="Selecionar", exact=True)
    expect(select).to_have_count(2)
    capture(page, "lista-turma")
    dialog.get_by_label("Pesquisar aluno", exact=True).fill(child["person"]["name"])
    dialog.get_by_role("button", name="Buscar", exact=True).click()
    expect(select).to_have_count(1)
    select.click()
    code, original = issue(child, payer["name"], "lista-individual", payer["id"])

    # A escola de teste não possui logomarca. O QR é a única imagem incorporada.
    install_synthetic_camera(page, original.pages[0].images[0].data)
    test_local_reader(page, code)
    page.goto(base + "/#/supplyDesk")
    student = page.get_by_role("combobox", name="Aluno", exact=True)
    group_list = page.get_by_role("region", name=title, exact=True)
    student.select_option(peer["id"])
    group_list.get_by_role("button", name="Emitir lista", exact=True).click()
    peer_code, _ = issue(peer, "Portador autorizado", "lista-segundo-aluno")
    assert code != peer_code
    expect(group_list).to_contain_text("Portador autorizado")
    group_list.get_by_role("button", name="Registrar outra retirada").click()
    second_copy, _ = issue(peer, peer_guardian["name"], "lista-outra-retirada", peer_guardian["id"])
    assert second_copy == peer_code
    expect(group_list).to_contain_text(peer_guardian["name"])
    expect(group_list).not_to_contain_text("Portador autorizado")

    test_list_camera(page, code)
    expect(student).to_have_value(peer["id"])

    def read_list(shortcut):
        # Simula um leitor USB que envia os caracteres do código impresso e Enter.
        page.get_by_role("button", name=shortcut, exact=True).click()
        reader = dialog.get_by_label("Código da lista", exact=True)
        expect(reader).to_be_focused()
        reader.press_sequentially(code)
        reader.press("Enter")
        expect(dialog).to_contain_text(child["person"]["name"])
        expect(dialog).not_to_contain_text(peer["person"]["name"])
        expect(dialog.locator("[data-supply-code]")).to_have_text(code)

    def mark_all(balances):
        dialog.get_by_role("button", name="Marcar todos", exact=True).click()
        for product, balance in balances.items():
            selector = dialog.get_by_label(f"Receber {product}", exact=True)
            field = dialog.get_by_label(f"Quantidade de {product}", exact=True)
            if balance:
                expect(selector).to_be_checked()
                expect(field).to_have_value(str(balance))
                expect(field).to_have_attribute("max", str(balance))
            else:
                expect(selector).to_be_disabled()
                expect(selector).not_to_be_checked()
                expect(field).to_have_count(0)

    def receive(day, file):
        dialog.get_by_label("Quem entregou", exact=True).select_option(payer["id"])
        date_field = dialog.get_by_label("Data do recebimento", exact=True)
        date_field.fill(day)
        date_field.blur()
        capture(page, file)
        dialog.get_by_role("button", name="Confirmar recebimento", exact=True).click()

    def check_partial_pdf(pdf):
        proof, remaining = pdf.split("Materiais a entregar", 1)
        assert "Comprovante de entrega" in proof and "Recebido nesta entrega" in proof and code in pdf
        assert notebook in proof and paper in proof and pencil not in proof
        assert notebook not in remaining and paper in remaining and pencil in remaining

    # O segundo aluno estava selecionado. O código da primeira via deve prevalecer.
    read_list("Ler QR Code ou barras")
    mark_all({notebook: 2, paper: 4, pencil: 1})
    capture(page, "lista-marcar-todos")
    dialog.get_by_role("button", name="Limpar seleção", exact=True).click()
    expect(dialog.get_by_role("checkbox", checked=True)).to_have_count(0)
    expect(dialog.get_by_role("spinbutton")).to_have_count(0)
    expect(dialog.get_by_role("button", name="Confirmar recebimento")).to_be_disabled()
    dialog.get_by_label(f"Receber {notebook}", exact=True).check()
    dialog.get_by_label(f"Receber {paper}", exact=True).check()
    field = dialog.get_by_label(f"Quantidade de {paper}", exact=True)
    field.fill("1.5")
    expect(dialog.get_by_text("Saldo · 2,5 un", exact=True)).to_be_visible()
    field.fill("1")
    expect(dialog.get_by_text("Saldo · 3 un", exact=True)).to_be_visible()
    dialog.get_by_role("button", name="Marcar todos", exact=True).click()
    expect(field).to_have_value("1")
    last_item = dialog.get_by_label(f"Receber {pencil}", exact=True)
    expect(last_item).to_be_checked()
    last_item.uncheck()
    receive("2027-02-22", "lista-conferencia")
    pending, _ = download_pdf(page, dialog, "Baixar pendências", "lista-pendencias")
    expect(dialog).to_contain_text("22/02/2027")
    capture(page, "lista-parcial")
    check_partial_pdf(pending)
    assert "Conferido por" in pending and "Administrador de Teste" in pending and payer["name"] in pending
    dialog.get_by_role("button", name="Fechar", exact=True).first.click()
    expect(student).to_have_value(child["id"])
    for product, received, left in ((notebook, "2", "0"), (paper, "1", "3"), (pencil, "0", "1")):
        row = group_list.get_by_role("row").filter(has_text=product)
        expect(row.locator('td[data-label="Recebido"]')).to_have_text(received)
        expect(row.locator('td[data-label="Pendente"]')).to_have_text(left)
    capture(page, "lista-saldos")

    # Conta efetivamente do aluno, separada do responsável já testado neste roteiro.
    portal = session(student_portal, "/family?view=supplies", "aluno-lista@example.com", True)
    card = portal.get_by_role("article").filter(has_text=title)
    expect(card).to_be_visible()
    expect(card).to_contain_text("22/02/2027")
    expect(portal.locator("main")).not_to_contain_text(peer_code)
    reprint, _ = download_pdf(portal, card, "Baixar lista em PDF", "lista-portal")
    assert code in reprint and all(product in reprint for product in (notebook, paper, pencil))
    assert payer["name"] not in reprint and peer_code not in reprint
    open_items, _ = download_pdf(portal, card, "Baixar pendências", "lista-portal-pendencias")
    check_partial_pdf(open_items)
    assert payer["name"] not in open_items and "Administrador de Teste" not in open_items
    capture(portal, "lista-portal-390")

    # A lista impressa continua válida. O atalho da listagem aceita apenas os saldos restantes.
    page.goto(base + "/#/supplyLists")
    expect(page.get_by_role("button", name="Receber por código")).to_be_visible()
    capture(page, "lista-receber-codigo")
    page.set_viewport_size({"width": 390, "height": 844})
    read_list("Receber por código")
    mark_all({notebook: 0, paper: 3, pencil: 1})
    receive("2027-02-23", "lista-conclusao-390")
    receipt, _ = download_pdf(page, dialog, "Baixar comprovante", "lista-comprovante")
    assert "Comprovante de entrega" in receipt and code in receipt and payer["name"] in receipt
    dialog.get_by_role("button", name="Fechar", exact=True).first.click()
    portal.get_by_role("button", name="Atualizar", exact=True).click()
    copy, _ = download_pdf(portal, card, "Baixar comprovante", "lista-portal-comprovante")
    assert "Comprovante de entrega" in copy and code in copy and payer["name"] not in copy
    for target, printed, balances in ((child, code, [0, 0, 0]), (peer, peer_code, [2000, 4000, 1000])):
        rows = api.get(f"/operations/students/{target['id']}/lists")
        assigned = next(row for row in rows if row["name"] == title)
        assert assigned["code"] == printed
        assert [item["pending"] for item in assigned["items"]] == balances
    print("OK: lista por turma, códigos distintos, nova retirada, QR do PDF lido por jsQR, câmera nativa simulada,"
          " leitura por dois atalhos, seleção total e por item,"
          " entrega parcial, comprovante e reimpressão no portal do aluno.")


with sync_playwright() as pw:

    def browser():
        return pw.chromium.launch(
            executable_path=args.chromium,
            args=[
                "--no-sandbox",
                "--no-zygote",
                "--disable-dev-shm-usage",
                "--single-process",
                "--disable-gpu",
            ],
        )

    def session(browser, path, email, mobile=False):
        page = browser.new_page(viewport=dict(width=390 if mobile else 1366, height=844), locale="pt-BR")
        if path == "/#/supplyLists":
            page.add_init_script("window.BarcodeDetector = undefined")
        page.on("pageerror", lambda e: print("pageerror", e, flush=True))
        page.on(
            "response",
            lambda r: (
                print("http", r.status, r.url, flush=True)
                if r.status >= 400 and ("/operations/" in r.url or "auth/login" in r.url)
                else None
            ),
        )
        page.set_default_timeout(10000)
        page.goto(base + path)
        page.locator("input[type=email]").first.fill(email)
        page.locator("input[type=password]").first.fill(t.PASSWORD)
        page.locator("input[type=password]").first.press("Enter")
        return page

    mgr = browser()
    pg = session(mgr, "/#/products", "admin@example.com")
    pg.get_by_role("button", name="Novo produto", exact=True).click()
    dialog = pg.get_by_role("dialog", name="Novo produto")
    expect(dialog).to_be_visible()
    dialog.get_by_label("Descrição", exact=True).fill("Caderno escolar do navegador")
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    expect(dialog.locator(".discard-banner")).to_be_visible()
    dialog.get_by_role("button", name="Continuar editando", exact=True).click()
    expect(dialog.get_by_label("Descrição", exact=True)).to_have_value("Caderno escolar do navegador")
    if args.screenshots:
        pg.screenshot(path=args.screenshots / "produto-modal.png", animations="disabled")
    dialog.get_by_role("button", name="Salvar produto", exact=True).click()
    expect(dialog).to_have_count(0)
    expect(pg.get_by_text("Caderno escolar do navegador", exact=True)).to_be_visible()
    pg.goto(base + "/#/finReceive")
    pg.get_by_role("button", name="Novo recebível", exact=True).click()
    pg.get_by_label("Descrição", exact=True).fill("Mensalidade do navegador")
    pg.get_by_role("combobox", name="Pagador ou fornecedor", exact=True).select_option(payer["id"])
    pg.get_by_role("combobox", name="Aluno", exact=True).select_option(child["id"])
    pg.get_by_label("Vencimento", exact=True).fill("2027-01-10")
    pg.get_by_label("Competência", exact=True).fill("2027-01-01")
    # A validação leva à seção do primeiro campo inválido sem apagar os valores.
    pg.get_by_role("dialog").get_by_role("button", name="Registrar título").click()
    expect(pg.get_by_label("Descrição do item", exact=True)).to_be_focused()
    expect(pg.get_by_role("dialog").get_by_role("button", name="Itens e valores", exact=True)).to_have_attribute("aria-current", "step")
    pg.get_by_label("Descrição do item", exact=True).fill("Serviço escolar")
    pg.get_by_label("Preço unitário (R$)", exact=True).fill("75.50")
    if args.screenshots:
        pg.get_by_role("dialog").get_by_role("button", name="Lançamento", exact=True).click()
        pg.get_by_role("dialog", name="Novo recebível").get_by_label("Descrição", exact=True).focus()
        pg.screenshot(path=args.screenshots / "recebivel-modal.png", animations="disabled")
    pg.get_by_role("dialog", name="Novo recebível").get_by_role("button", name="Registrar título").click()
    expect(pg.get_by_role("dialog")).to_have_count(0)
    expect(pg.get_by_text("Mensalidade do navegador", exact=True)).to_be_visible()
    table = pg.get_by_role("table", name="Contas a receber", exact=True)
    expect(table.get_by_role("columnheader", name="Saldo a receber")).to_be_visible()
    expect(table.get_by_text("10/01/2027", exact=True)).to_be_visible()
    # Os dois limites de vencimento são inclusivos e funcionam junto da pesquisa de texto.
    inicio = pg.get_by_label("Vencimento de", exact=True)
    inicio.fill("2027-01-11")
    expect(pg.get_by_role("heading", name="Nenhum resultado para a busca")).to_be_visible()
    inicio.fill("2027-01-10")
    pg.get_by_label("Vencimento até", exact=True).fill("2027-01-10")
    expect(table.get_by_text("Mensalidade do navegador", exact=True)).to_be_visible()
    query = pg.get_by_role("searchbox", name="Buscar nesta listagem")
    query.fill("sem correspondência")
    expect(pg.get_by_role("heading", name="Nenhum resultado para a busca")).to_be_visible()
    pg.get_by_role("button", name="Limpar busca").click()
    expect(table.get_by_text("Mensalidade do navegador", exact=True)).to_be_visible()
    if args.screenshots:
        pg.screenshot(path=args.screenshots / "financeiro-recebiveis.png", animations="disabled")
    pg.set_viewport_size({"width":390,"height":844})
    expect(inicio).to_be_hidden()
    pg.get_by_role("button", name="Filtros", exact=True).click()
    expect(inicio).to_be_visible()
    expect(inicio).to_have_value("")
    if args.screenshots:
        pg.screenshot(path=args.screenshots / "financeiro-filtros-celular.png", animations="disabled")
    expect(table.get_by_text("Mensalidade do navegador", exact=True)).to_be_visible()
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    pg.set_viewport_size({"width":1366,"height":844})
    toggle = pg.get_by_role("button", name="Financeiro", exact=True)
    if toggle.get_attribute("aria-expanded") != "true":
        toggle.click()
    menu = pg.locator("#finance-menu")
    expect(menu.locator("a svg use")).to_have_count(10)
    assert all(menu.locator("a svg use").evaluate_all(
        """nodes => nodes.map(node => node.getAttribute("href")?.startsWith("/ui-icons.svg#"))"""
    ))
    menu.get_by_role("link", name="Visão geral financeira", exact=True).click()
    indicators = pg.get_by_role("group", name="Indicadores financeiros")
    expect(indicators.get_by_text("Saldo a receber", exact=True)).to_be_visible()
    expect(indicators.get_by_text("R$ 75,50", exact=True)).to_be_visible()
    if args.screenshots:
        pg.screenshot(path=args.screenshots / "financeiro-painel.png", animations="disabled")
    post(api, "recurrences", 201, **bill(api, payer["id"], name="Oficina mensal de teste"))
    for title in ("Faturas", "Recorrências", "Contas a pagar e despesas", "Caixa e contas bancárias",
                  "Conciliação", "Relatórios financeiros", "Configurações financeiras", "Cobranças"):
        menu.get_by_role("link", name=title, exact=True).click()
        expect(pg.get_by_role("heading", name=title, level=1, exact=True)).to_be_visible()
        if title == "Recorrências":
            recorrencia = pg.get_by_role("row").filter(has_text="Oficina mensal de teste")
            expect(recorrencia.get_by_role("button", name="Pausar")).to_be_visible()
            if args.screenshots:
                pg.screenshot(path=args.screenshots / "financeiro-recorrencias.png", animations="disabled")
            situacao = pg.get_by_role("combobox", name="Situação", exact=True)
            situacao.select_option(label="Ativo")
            for comando, proximo in (("Pausar", "Retomar"), ("Retomar", "Pausar")):
                recorrencia.get_by_role("button", name=comando).click()
                acao = pg.get_by_role("dialog", name=comando+" recorrência")
                expect(acao.get_by_role("group", name="Registro selecionado")).to_contain_text("Oficina mensal de teste")
                expect(acao.get_by_label("Vencimento", exact=True)).to_have_count(0)
                acao.get_by_label("Motivo", exact=True).fill("Conferência da ação contextual")
                acao.get_by_role("button", name=comando+" recorrência").click()
                if comando == "Pausar":
                    expect(pg.get_by_role("heading", name="Nenhum resultado para a busca")).to_be_visible()
                    expect(situacao).to_have_value("Ativo")
                    pg.get_by_role("button", name="Limpar busca").click()
                expect(recorrencia.get_by_role("button", name=proximo)).to_be_visible()
            assert api.get("/operations/finance")["recurrences"][0]["state"] == "active"
        if title == "Configurações financeiras":
            regras = pg.get_by_role("region", name="Parâmetros financeiros")
            expect(regras.get_by_text("Tolerância de datas (dias)")).to_be_visible()
            if args.screenshots:
                pg.screenshot(path=args.screenshots / "financeiro-configuracoes.png", animations="disabled")
            pg.get_by_role("button", name="Editar configurações").click()
            dias = pg.get_by_role("spinbutton", name="Tolerância de datas (dias)")
            dias.fill("91")
            assert not dias.evaluate("input => input.checkValidity()")
            dias.fill("0")
            if args.screenshots:
                pg.screenshot(path=args.screenshots / "financeiro-editar-configuracoes.png", animations="disabled")
            pg.get_by_role("dialog").get_by_role("button", name="Salvar configurações").click()
            expect(pg.get_by_role("dialog")).to_have_count(0)
            expect(regras.get_by_text("Mesmo dia", exact=True)).to_be_visible()
        if title == "Relatórios financeiros":
            pg.get_by_role("combobox", name="Relatório", exact=True).select_option("receber")
            results = pg.get_by_role("region", name="Resultados do relatório")
            expect(results.get_by_text("Mensalidade do navegador", exact=True)).to_be_visible()
            expect(results.get_by_text("10/01/2027", exact=True)).to_be_visible()
            expect(results.get_by_text("Total geral", exact=True)).to_be_visible()
            expect(results.get_by_role("status")).to_contain_text("1 registro · Página 1 de 1")
            expect(results.get_by_text("R$ 75,50", exact=True).first).to_be_visible()
            export = pg.get_by_role("button", name="Exportar CSV", exact=True)
            expect(export).to_be_enabled()
            pg.get_by_label("De", exact=True).fill("2027-02-01")
            expect(export).to_be_disabled()
            pg.get_by_role("button", name="Aplicar filtros").click()
            expect(results).to_have_count(0)
            pg.get_by_role("button", name="Limpar filtros").click()
            expect(export).to_be_enabled()
            expect(results.get_by_text("Mensalidade do navegador", exact=True)).to_be_visible()
            if args.screenshots:
                pg.screenshot(path=args.screenshots / "financeiro-relatorio.png", animations="disabled")
    expect(pg.get_by_role("heading", name="Cobranças e recebimentos")).to_be_visible()
    # A deferred statement must not let an older account populate the table or form options.
    account_a = account(api, "Conta fictícia A")
    account_b = account(api, "Conta fictícia B")
    for ident, description in ((account_a, "Extrato exclusivo A"), (account_b, "Extrato exclusivo B")):
        post(api, "statements/confirm", account_id=ident, filename="extrato.csv", format="CSV",
             content=f"data;valor;descricao;id\n{TODAY};98,00;{description};{ident}")
    menu.get_by_role("link", name="Conciliação", exact=True).click()
    selector = pg.get_by_role("combobox", name="Conta do extrato", exact=True)
    pg.get_by_role("button", name="Atualizar", exact=True).click()
    expect(selector.locator("option")).to_have_count(3)
    expect(selector).to_be_enabled()
    held = []
    with pg.expect_request(f"**/statement-lines/{account_a}"):
        pg.route(f"**/statement-lines/{account_a}", lambda route: held.append(route))
        selector.select_option(account_a)
    expect(selector).to_be_disabled()
    expect(pg.get_by_text("Carregando o extrato da conta selecionada…")).to_be_visible()
    assert len(held) == 1
    # Even an event injected during the request cannot change the active selection.
    selector.evaluate("(field, id) => { field.value=id; field.dispatchEvent(new Event('change')); }", account_b)
    expect(selector).to_have_value(account_a)
    held.pop().continue_()
    expect(pg.get_by_text("Extrato exclusivo A",exact=True)).to_be_visible()
    selector.select_option(account_b)
    expect(pg.get_by_text("Extrato exclusivo B",exact=True)).to_be_visible()
    expect(pg.get_by_text("Extrato exclusivo A",exact=True)).to_have_count(0)
    statement = pg.get_by_role("table",name="Conciliação",exact=True).get_by_role("row").filter(has_text="Extrato exclusivo B")
    statement.get_by_role("button",name="Conciliar",exact=True).click()
    form = pg.get_by_role("dialog",name="Conciliar movimento")
    expect(form.get_by_role("group",name="Registro selecionado")).to_contain_text("Extrato exclusivo B")
    expect(form.get_by_role("combobox",name="Linha do extrato")).to_have_count(0)
    form.get_by_role("button",name="Cancelar",exact=True).click()
    pg.get_by_text("Outras ações",exact=True).click()
    pg.get_by_role("button",name="Conciliar movimento",exact=True).click()
    chooser = pg.get_by_role("dialog").get_by_role("combobox",name="Linha do extrato",exact=True)
    expect(chooser.locator("option")).to_have_count(2)
    expect(chooser.locator("option").last).to_have_text("Extrato exclusivo B")
    pg.get_by_role("dialog").get_by_role("button",name="Cancelar",exact=True).click()
    selector.select_option("")
    expect(pg.get_by_text("Extrato exclusivo B",exact=True)).to_have_count(0)
    expect(pg.get_by_role("heading",name="Selecione uma conta para consultar o extrato")).to_be_visible()
    # Registrar baixa parcial na origem e conciliá-la pela sugestão, sem novo recebimento.
    menu.get_by_role("link",name="Contas a receber",exact=True).click()
    pg.get_by_role("button",name="Atualizar",exact=True).click()
    row = pg.get_by_role("table",name="Contas a receber").get_by_role("row").filter(has_text="Mensalidade do navegador")
    row.get_by_role("button",name="Ver detalhes").click()
    pg.get_by_role("dialog").get_by_role("button",name="Registrar recebimento").click()
    form = pg.get_by_role("dialog",name="Registrar recebimento")
    expect(form.get_by_role("group",name="Registro selecionado")).to_contain_text("Mensalidade do navegador")
    expect(form.get_by_role("combobox",name="Título",exact=True)).to_have_count(0)
    form.get_by_role("combobox",name="Conta de caixa ou banco",exact=True).select_option(account_b)
    form.get_by_label("Valor (R$)",exact=True).fill("20")
    form.get_by_label("Data",exact=True).fill(TODAY)
    form.get_by_label("Motivo",exact=True).fill("Recebimento parcial fictício")
    form.get_by_role("button",name="Registrar recebimento").click()
    expect(row.get_by_text("R$ 55,50",exact=True)).to_be_visible()
    post(api,"statements/confirm",account_id=account_b,filename="revisao.csv",format="CSV",
         content=f"data;valor;descricao;id\n{TODAY};20,00;Crédito de teste;revisao")
    menu.get_by_role("link",name="Conciliação",exact=True).click()
    selector.select_option(account_b)
    pg.get_by_role("button",name="Atualizar",exact=True).click()
    line = pg.get_by_role("table",name="Conciliação").get_by_role("row").filter(has_text="Crédito de teste")
    line.get_by_role("button",name="Revisar baixa:",exact=False).click()
    form=pg.get_by_role("dialog",name="Conciliar movimento")
    expect(form.get_by_role("group",name="Registro selecionado")).to_contain_text("Crédito de teste")
    expect(form.get_by_role("combobox",name="Baixa existente",exact=True)).not_to_have_value("")
    form.get_by_label("Motivo",exact=True).fill("Conferência fictícia por baixa")
    if args.screenshots:
        pg.screenshot(path=args.screenshots / "conciliacao-contextual.png",animations="disabled")
    form.get_by_role("button",name="Conciliar movimento",exact=True).click()
    expect(line.get_by_text("Concluído",exact=True)).to_be_visible()
    # O mesmo controle de título está disponível na saída, sem chamar o banco.
    post(api,"titles",201,**bill(api,p=payer["id"],side="pagar",name="Despesa sintética"))
    menu.get_by_role("link",name="Contas a pagar e despesas",exact=True).click()
    pg.get_by_role("button",name="Atualizar",exact=True).click()
    payable = pg.get_by_role("table",name="Contas a pagar e despesas").get_by_role("row").filter(has_text="Despesa sintética")
    payable.get_by_role("button",name="Registrar pagamento",exact=True).click()
    form=pg.get_by_role("dialog",name="Registrar pagamento")
    expect(form.get_by_role("group",name="Registro selecionado")).to_contain_text("Despesa sintética")
    form.get_by_role("combobox",name="Conta de caixa ou banco",exact=True).select_option(account_b)
    form.get_by_label("Data",exact=True).fill(TODAY)
    form.get_by_label("Motivo",exact=True).fill("Saída sintética")
    form.get_by_role("button",name="Registrar pagamento",exact=True).click()
    expect(payable.get_by_role("button",name="Registrar pagamento")).to_have_count(0)
    post(api,"finance-policy",approval=True)
    post(api,"titles",201,**bill(api,p=payer["id"],side="pagar",name="Despesa para aprovar"))
    pg.get_by_role("button",name="Atualizar",exact=True).click()
    queued=pg.get_by_role("region",name="Despesas para análise").get_by_role("row").filter(has_text="Despesa para aprovar")
    for operation in ["Aprovar despesa","Efetivar despesa"]:
        queued.get_by_role("button",name=operation,exact=True).click()
        form=pg.get_by_role("dialog",name=operation)
        expect(form.get_by_role("group",name="Registro selecionado")).to_contain_text("Despesa para aprovar")
        form.get_by_label("Motivo",exact=True).fill("Validação local da fila")
        form.get_by_role("button",name=operation,exact=True).click()
        expect(form).to_be_hidden()
    expect(queued).to_have_count(0)
    fam = browser()
    pf = session(fam, "/family?view=finance", "familia@example.com", True)
    expect(pf.get_by_role("heading", name="Faturas e recebimentos")).to_be_visible()
    expect(pf.get_by_text("Mensalidade do navegador", exact=True).first).to_be_visible()
    assert pf.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    print(
        "OK: produto só com descrição, título sem cobrança no Gestor e saldo no Portal da Família a 390 px."
    )
    pg.goto(base + "/#/supplyLists")
    pg.get_by_role("button", name="Montar lista", exact=True).click()
    pg.get_by_label("Descrição", exact=True).fill("Lista de conferência fictícia")
    pg.get_by_role("combobox", name="Ano letivo", exact=True).select_option(catalog["year"]["id"])
    pg.get_by_role("dialog").get_by_label("Lista por", exact=True).select_option("Aluno")
    expect(pg.get_by_role("combobox", name="Turma", exact=True)).to_have_count(0)
    pg.get_by_role("combobox", name="Aluno", exact=True).select_option(child["id"])
    pg.get_by_label("Período", exact=True).fill("Primeiro período")
    pg.get_by_role("dialog").get_by_role("button", name="Materiais", exact=True).click()
    pg.get_by_role("combobox", name="Produto", exact=True).select_option(label="Caderno escolar do navegador")
    pg.get_by_label("Quantidade", exact=True).fill("5")
    pg.get_by_role("dialog", name="Montar lista").get_by_role("button", name="Montar lista").click()
    expect(pg.get_by_role("table",name="Listas escolares").get_by_text("Lista de conferência fictícia", exact=True)).to_be_visible()
    ident = api.get("/operations/lists")[0]["id"]
    pg.get_by_role("button", name="Ver itens", exact=True).click()
    details = pg.get_by_role("dialog", name="Itens da lista")
    expect(details.get_by_text("Caderno escolar do navegador", exact=True)).to_be_visible()
    details.get_by_role("button", name="Fechar", exact=True).first.click()
    pg.get_by_role("button", name="Publicar", exact=True).click()
    expect(pg.get_by_role("combobox", name="Lista", exact=True)).to_have_value(ident)
    pg.get_by_role("dialog", name="Publicar lista").get_by_role("button", name="Publicar lista").click()
    expect(pg.get_by_role("heading", name="Publicar lista", exact=True)).to_have_count(0)
    pg.goto(base + "/#/supplyDesk")
    pg.get_by_role("button", name="Registrar conferência", exact=True).click()
    form = pg.get_by_role("dialog", name="Registrar conferência")
    form.get_by_role("combobox", name="Aluno", exact=True).select_option(child["id"])
    form.get_by_role("combobox", name="Lista", exact=True).select_option(ident)
    form.get_by_role("combobox", name="Produto", exact=True).select_option(
        label="Caderno escolar do navegador"
    )
    form.get_by_label("Quantidade", exact=True).fill("2")
    form.get_by_label("Data", exact=True).fill("2027-02-20")
    form.get_by_label("Motivo", exact=True).fill("Conferência fictícia de duas unidades")
    form.get_by_role("button", name="Registrar conferência", exact=True).click()
    expect(form).to_have_count(0)
    expect(pg.get_by_text(re.compile(r"Aluno\s*[:·] Aluno do navegador")).first).to_be_visible()
    pg.get_by_role("button", name="Registrar conferência", exact=True).click()
    form.get_by_role("combobox", name="Lista", exact=True).select_option(ident)
    form.get_by_role("combobox", name="Produto", exact=True).select_option(label="Caderno escolar do navegador")
    form.get_by_label("Operação", exact=True).select_option("uso pelo aluno")
    form.get_by_label("Quantidade", exact=True).fill("1")
    form.get_by_label("Data", exact=True).fill("2027-02-21")
    form.get_by_label("Motivo", exact=True).fill("Uso individual em sala")
    form.get_by_role("button", name="Registrar conferência", exact=True).click()
    expect(form).to_have_count(0)
    custody = pg.get_by_role("table", name="Lista de conferência fictícia").get_by_role("row").filter(has_text="Caderno escolar do navegador")
    for label, qty in (("Recebido","2"),("Pendente","3"),("Em custódia","1"),("Utilizado","1")):
        expect(custody.locator(f'td[data-label="{label}"]')).to_have_text(qty)
    assert api.get("/operations/stock")["balances"] == []
    pf.goto(base + "/family?view=supplies")
    expect(pf.get_by_role("heading", name="Lista e entrega de material")).to_be_visible()
    expect(pf.get_by_text("Caderno escolar do navegador", exact=True)).to_be_visible()
    expect(pf.get_by_text("Recebido 2", exact=False).first).to_contain_text("Pendente 3")
    with pf.expect_download() as received:
        pf.get_by_role("button", name="Comprovante", exact=True).first.click()
    assert Path(received.value.path()).read_bytes().startswith(b"%PDF")
    print(
        "Lista individual criada e publicada no Gestor, recepção de duas unidades e uso individual de uma sem movimentar estoque, família com três unidades pendentes e comprovante PDF conferido."
    )
    # Padronização de apresentação: passar por cada destino, com pesquisa e volumes reais
    # de operação em um banco descartável, inclusive com um inventário apenas em revisão.
    stock_product = api.get("/operations/products")[0]["id"]
    store = post(api, "locations", 201, name="Armário didático", shelf="Prateleira Azul")["id"]
    move = dict(product_id=stock_product, location_id=store, lot="Lote didático", reason="Teste local")
    for kind, qty in (("abertura", 9), ("requisição", 2), ("inventário", 8)):
        post(api, "stock-movements", 201, kind=kind, quantity=qty, sector="Artes", **move)
    pages = [
        ("products","Produtos e materiais","Caderno escolar do navegador","caderno"),
        ("supplyLists","Listas escolares","Lista de conferência fictícia","conferencia"),
        ("supplyDesk","Lista de conferência fictícia","Caderno escolar do navegador","caderno"),
        ("stockPlaces","Almoxarifados","Armário didático","armario"),
        ("stockRequests","Requisições e dispensação","Caderno escolar do navegador","artes"),
        ("stockLedger","Movimentações e Kardex","Caderno escolar do navegador","lote didatico"),
        ("stockCount","Inventário","Caderno escolar do navegador","em revisao"),
        ("stockReports","Saldos por material e local","Caderno escolar do navegador","lote didatico"),
    ]
    for width in (1366,390):
        pg.set_viewport_size({"width":width,"height":844})
        for route, title, witness, term in pages:
            pg.goto(base + "/#/" + route)
            if route=="supplyDesk":
                selt=pg.get_by_role("combobox",name="Aluno",exact=True)
                expect(selt.locator("option").last).to_have_text("Aluno do navegador")
                selt.select_option(child["id"])
            if route=="stockReports":
                # As guias do Gestor preservam o relatório selecionado ao alternar.
                pg.get_by_role("combobox",name="Relatório",exact=True).select_option("saldos")
            if route=="stockPlaces":
                with pg.expect_download() as movement:
                    pg.get_by_role("button", name="Exportar kardex · CSV", exact=True).click()
                assert b"Lote did" in Path(movement.value.path()).read_bytes()
            table=pg.get_by_role("table",name=title,exact=True)
            expect(table.get_by_text(witness,exact=True).first).to_be_visible()
            q=pg.get_by_role("searchbox",name="Buscar registros",exact=True)
            expect(q).to_be_visible()
            q.fill("texto inexistente")
            if route=="products": q.press("Enter")
            expect(table).to_have_count(0)
            q.fill(term)
            if route=="products": q.press("Enter")
            expect(table.get_by_text(witness,exact=True).first).to_be_visible()
            if route=="supplyLists":
                selector=pg.get_by_role("combobox",name="Lista por",exact=True)
                selector.select_option("Turma")
                expect(table).to_have_count(0)
                selector.select_option("Aluno")
                expect(table).to_be_visible()
            if route=="stockRequests":
                table.get_by_role("button",name="Atender requisição").click()
                frm=pg.get_by_role("dialog",name="Reservar ou atender material")
                expect(frm.get_by_role("combobox",name="Operação",exact=True)).to_have_value("atendimento")
                expect(frm.get_by_role("combobox",name="Produto",exact=True)).to_have_value(stock_product)
                frm.get_by_role("button",name="Cancelar",exact=True).click()
                expect(frm).to_be_hidden()
            if route=="stockCount":
                table.get_by_role("button",name="Revisar ajuste").click()
                frm=pg.get_by_role("dialog",name="Efetivar ajuste")
                expect(frm.get_by_role("combobox",name="Contagem",exact=True)).not_to_have_value("")
                frm.get_by_role("button",name="Cancelar",exact=True).click()
                expect(frm).to_be_hidden()
            if route=="stockReports":
                sel=pg.get_by_role("combobox",name="Relatório",exact=True)
                sel.select_option("kardex")
                expect(pg.get_by_role("table",name="Histórico do Kardex")).to_be_visible()
            assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), (route,width)
            if args.screenshots:
                pg.screenshot(path=args.screenshots/f"{route}-{width}.png",animations="disabled")
    final_stock=api.get("/operations/stock")
    assert len(final_stock["movements"])==2 and final_stock["balances"][0]["available"]==7000
    print("OK: 8 destinos em desktop e celular, origem individual preservada, contagem e atendimento sem baixa implícita.")
    # A paginação consulta o servidor, volta à primeira página ao filtrar e preserva edições.
    post(api, "product-import", items=[{"description": f"Material escolar {i:02d}"} for i in range(1, 33)])
    pg.goto(base + "/#/products")
    catalog_table = pg.get_by_role("table", name="Produtos e materiais", exact=True)
    query = pg.get_by_role("searchbox", name="Buscar registros", exact=True)
    query.fill("Material escolar")
    query.press("Enter")
    expect(catalog_table.locator("tbody tr")).to_have_count(30)
    with pg.expect_request("**/products?offset=30&**"):
        pg.get_by_role("button", name="Próxima", exact=True).click()
    expect(catalog_table.locator("tbody tr")).to_have_count(2)
    expect(catalog_table.get_by_text("Material escolar 32", exact=True)).to_be_visible()
    expect(pg.get_by_role("button", name="Próxima", exact=True)).to_be_disabled()
    query.fill("Caderno")
    query.press("Enter")
    expect(catalog_table.get_by_text("Caderno escolar do navegador", exact=True)).to_be_visible()
    expect(pg.get_by_role("button", name="Anterior", exact=True)).to_be_disabled()
    catalog_table.get_by_role("button", name="Editar", exact=True).click()
    editor = pg.get_by_role("dialog", name="Editar produto")
    expect(editor.get_by_role("navigation", name="Seções do cadastro")).to_be_visible()
    if args.screenshots:
        pg.screenshot(path=args.screenshots / "produto-modal-390.png", animations="disabled")
    editor.get_by_label("Código interno").fill("CAD-001")
    editor.get_by_role("button", name="Minimizar", exact=True).click()
    expect(editor).to_be_hidden()
    pg.get_by_role("button", name="Novo produto", exact=True).click()
    expect(pg.get_by_text("para concluir ou fechar a edição", exact=False)).to_be_visible()
    pg.get_by_role("button", name="Retomar formulário").click()
    expect(editor.get_by_label("Código interno")).to_have_value("CAD-001")
    editor.get_by_role("button", name="Preços e venda", exact=True).click()
    editor.get_by_label("Preço de venda (R$)").fill("9.95")
    editor.get_by_role("button", name="Identificação", exact=True).click()
    expect(editor.get_by_label("Código interno")).to_have_value("CAD-001")
    editor.get_by_role("button", name="Salvar produto").click()
    expect(editor).to_have_count(0)
    expect(catalog_table.get_by_text("CAD-001", exact=True)).to_be_visible()
    assert api.get("/operations/products?q=CAD-001")[0]["specs"]["price"] == 995
    print("OK: página remota de 30 itens, filtros, validação entre seções, edição móvel e consulta financeira.")
    pg.set_viewport_size({"width": 1366, "height": 844})
    # O fornecedor salvo não está nos primeiros 50 resultados de pesquisa.
    for i in range(50):
        api.post("/persons", {"name": f"Contato do catálogo {i:02d}"})
    supplier = api.post("/persons", {"name": "Zeta do catálogo"})["id"]
    assert all(row["id"] != supplier for row in api.get("/operations/options/pessoas"))
    api.post("/operations/products", {"description": "Papel para revisão", "suppliers": [{"person_id": supplier}]})
    query.fill("Papel para revisão")
    query.press("Enter")
    catalog_table.get_by_role("row").filter(has_text="Papel para revisão").get_by_role("button", name="Editar").click()
    editor.get_by_role("button", name="Fornecimento", exact=True).click()
    supplier_select = editor.get_by_role("combobox", name="Fornecedor", exact=True)
    expect(supplier_select).to_have_value(supplier)
    expect(supplier_select.locator("option:checked")).to_have_text("Zeta do catálogo")
    editor.get_by_role("button", name="Identificação", exact=True).click()
    editor.get_by_label("Código interno").fill("PAP-002")
    editor.get_by_role("button", name="Salvar produto").click()
    expect(editor).to_be_hidden()
    assert api.get("/operations/products?q=PAP-002")[0]["specs"]["suppliers"][0]["person_id"] == supplier
    # Alterar o conjunto de faturas invalida a prévia sem emitir títulos.
    invoices = [post(api, "invoices", 201, **bill(api, payer["id"], name=f"Rascunho {i}"))["id"] for i in (1, 2)]
    pg.goto(base + "/#/finInvoices")
    pg.get_by_role("button", name="Atualizar", exact=True).click()
    rascunho = pg.get_by_role("row").filter(has_text="Rascunho 2")
    rascunho.get_by_role("button", name="Efetivar", exact=True).click()
    acao = pg.get_by_role("dialog", name="Efetivar documento")
    expect(acao.get_by_role("group", name="Registro selecionado")).to_contain_text("Rascunho 2")
    acao.get_by_role("button", name="Cancelar", exact=True).click()
    expect(rascunho.get_by_role("button", name="Efetivar", exact=True)).to_be_visible()
    if args.screenshots:
        pg.screenshot(path=args.screenshots / "financeiro-faturas.png", animations="disabled")
    pg.get_by_text("Outras ações", exact=True).click()
    pg.get_by_role("button", name="Efetivar faturas em lote", exact=True).click()
    batch = pg.get_by_role("dialog", name="Efetivar faturas em lote")
    batch.get_by_role("button", name="Adicionar item em Faturas em rascunho").click()
    for index, invoice in enumerate(invoices):
        batch.get_by_role("combobox", name="Fatura", exact=True).nth(index).select_option(invoice)
    batch.get_by_role("button", name="Ver prévia").click()
    expect(batch.get_by_role("button", name="Efetivar o lote")).to_be_visible()
    batch.get_by_role("button", name="Remover item 2 de Faturas em rascunho").click()
    expect(batch.get_by_role("button", name="Efetivar o lote")).to_have_count(0)
    batch.get_by_role("button", name="Ver prévia").click()
    expect(batch.get_by_text("Rascunho 1 · ", exact=False)).to_be_visible()
    expect(batch.get_by_text("Rascunho 2 · ", exact=False)).to_have_count(0)
    print("OK: edição minimizada, fornecedor fora da página inicial e revisão de lote alterado.")
    fam.close()
    mgr.close()
    api.post("/users", dict(name="Acesso do aluno", email="aluno-lista@example.com", password=t.PASSWORD,
                            role="student", person_id=child["person"]["id"]))
    desk = browser()
    student_portal = browser()
    issued_list_flow(session(desk, "/#/supplyLists", "admin@example.com"), student_portal)
    student_portal.close()
    desk.close()
server.should_exit = True
thread.join(5)
gen.close()

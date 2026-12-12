"""Validação local das três interfaces com dados descartáveis em banco SQLite."""

import argparse
from contextlib import contextmanager
import socket
import sys, os, threading, time
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--chromium", help="Caminho opcional do Chromium instalado.")
parser.add_argument("--evidencias", type=Path, help="Diretório para as capturas de homologação.")
args = parser.parse_args()
if args.evidencias:
    args.evidencias.mkdir(parents=True, exist_ok=True)
root = Path(__file__).resolve().parents[1]
os.environ.pop("PIGE_TEST_DATABASE_URL", None)  # este roteiro sempre cria seu próprio SQLite
sys.path[:0] = [str(root / "backend"), str(root / "backend/tests")]
import conftest as t

sock = socket.socket()
sock.bind(("127.0.0.1", 0))
port = sock.getsockname()[1]
base = f"http://127.0.0.1:{port}"
os.environ["APP_URL"] = base
from test_workshops import group, offer, choice, campaign, family, today
from app.main import app
import uvicorn
from playwright.sync_api import sync_playwright, expect

@contextmanager
def serving_app():
    gen = t.client.__wrapped__()
    server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error"))
    thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
    try:
        client = next(gen)
        admin = t.admin.__wrapped__(client)
        school = client.get("/api/v1/schools", headers=admin).json()[0]
        thread.start()
        deadline = time.monotonic() + 30
        while not server.started:
            if not thread.is_alive() or time.monotonic() >= deadline:
                raise RuntimeError("O servidor de homologação não iniciou.")
            time.sleep(0.05)
        yield t.API(client, admin, school)
    finally:
        server.should_exit = True
        if thread.ident is not None:
            thread.join(5)
        # A fixture mantém o portal AnyIO do TestClient aberto até fechar o generator.
        # Fechá-lo também em falhas permite ao processo encerrar com a assertion original.
        gen.close()
        sock.close()


def seed_after_first_type(typ):
    music = group(api, "Música de teste", typ["id"])
    off = offer(
        api, "Oferta musical", [choice("Incluso", [music])], on_submit="solicitada", changes=True, term="Termo fictício."
    )
    camp = campaign(api, [off])
    child, guardian = family(api, "Portal navegador")
    teacher = api.post("/persons", {"name": "Instrutora do navegador"})
    api.post(
        "/workshops/groups/" + music["id"] + "/instructors",
        dict(person_id=teacher["id"], role="titular", starts=today().isoformat(), reason="Teste isolado"),
    )
    for p, r in [(teacher, "instructor"), (guardian, "guardian")]:
        api.post(
            "/users",
            dict(name=p["name"], email=r + "@example.com", password=t.PASSWORD, role=r, person_id=p["id"]),
        )
    return off, camp

with serving_app() as api, sync_playwright() as pw:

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
        page = browser.new_page(viewport=dict(width=390 if mobile else 1366, height=844))
        page.on("pageerror", lambda e: print("pageerror", e, flush=True))
        page.on(
            "response",
            lambda r: (
                print("http", r.status, r.url, flush=True)
                if r.status >= 400 and ("workshop" in r.url or "auth/login" in r.url)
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
    pg = session(mgr, "/#/workshops", "admin@example.com")
    def open_workshops(label):
        sidebar = pg.get_by_role("button", name="Atividades", exact=True)
        if sidebar.get_attribute("aria-expanded") != "true":
            sidebar.click()
        pg.locator("#workshops-menu").get_by_role("link",name=label,exact=True).click()

    expect(pg.get_by_role("heading",name="Cadastros de atividades",level=1)).to_be_visible()
    sections = pg.get_by_role("tablist",name="Seções desta página de atividades")
    expect(sections.get_by_role("tab")).to_have_count(5)
    expect(pg.get_by_role("combobox", name="Cadastro", exact=True)).to_have_count(0)
    native = pg.get_by_role("button", name="Atividades", exact=True).locator(".nav-icon")
    assert native.get_attribute("class") == pg.get_by_role("button", name="Documentos", exact=True).locator(".nav-icon").get_attribute("class")
    open_workshops("Cadastros")
    expect(pg.locator("#workshops-menu a svg.nav-icon")).to_have_count(4)
    assert pg.locator("#school-navigation .nav-group-items a").evaluate_all("""links => links.length >= 30 && links.every(link => {
        const icons = link.querySelectorAll('svg.nav-icon');
        return icons.length === 1 && icons[0].getAttribute('aria-hidden') === 'true' &&
          icons[0].querySelector('use')?.getAttribute('href')?.startsWith('/ui-icons.svg#') &&
          getComputedStyle(icons[0]).width === '17px' && getComputedStyle(icons[0]).height === '17px';
    })"""), "Todo submenu do Gestor usa um ícone nativo discreto e decorativo"

    assert pg.locator("#workshops-menu a").all_text_contents()==["Cadastros","Ofertas e campanhas","Inscrições","Agenda e presença"]
    first = sections.get_by_role("tab",name="Atividades",exact=True)
    second = sections.get_by_role("tab",name="Turmas",exact=True)
    expect(first).to_be_enabled()
    expect(second).to_be_enabled()
    first.focus()
    expect(first).to_be_focused()
    pg.keyboard.press("ArrowRight")
    expect(second).to_be_focused()
    pg.keyboard.press("Enter")
    expect(pg.get_by_role("tabpanel",name="Turmas")).to_be_visible()
    first.click()
    open_workshops("Inscrições")
    expect(pg).to_have_url(base+"/#/workshopRecords")
    expect(pg.get_by_text("Cadastre uma oferta para liberar a inscrição direta.",exact=False)).to_be_visible()
    open_workshops("Agenda e presença")
    expect(pg).to_have_url(base+"/#/workshopAgenda")
    expect(pg.get_by_role("heading",name="Agenda de oficinas")).to_be_visible()
    open_workshops("Cadastros")
    pg.get_by_role("button",name="Recolher menu lateral").click()
    pg.get_by_role("button",name="Atividades",exact=True).click()
    flyout = pg.locator("#workshops-menu")
    expect(flyout.get_by_role("link",name="Ofertas e campanhas").locator("svg.nav-icon")).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"menu-recolhido-icones.png",animations="disabled")
    flyout.get_by_role("link",name="Ofertas e campanhas").click()
    expect(pg).to_have_url(base+"/#/workshopOffers")
    pg.get_by_role("button",name="Expandir menu lateral").click()
    open_workshops("Cadastros")
    pg.get_by_role("button",name="Publicidade",exact=True).click()
    site = pg.locator("#publicity-menu").get_by_role("link",name="Site da escola",exact=True)
    news = pg.locator("#publicity-menu").get_by_role("link",name="Notícias e eventos",exact=True)
    assert site.locator("use").get_attribute("href")=="/ui-icons.svg#website"
    assert news.locator("use").get_attribute("href")=="/ui-icons.svg#bell"
    integrations = pg.locator("#integrations-menu")
    administration = pg.locator("#administration-menu")
    assert administration.get_by_role("link",name="Assistente · IA",include_hidden=True).locator("use").get_attribute("href")=="/ui-icons.svg#assistant"
    expect(integrations.get_by_role("link",name="Assistente · IA",include_hidden=True)).to_have_count(0)
    assert integrations.get_by_role("link",name="Parâmetros de e-mail",include_hidden=True).locator("use").get_attribute("href")=="/ui-icons.svg#email"
    site.click()
    expect(pg).to_have_url(base+"/#/community/site")
    expect(site).to_have_attribute("aria-current","page")
    expect(news).not_to_have_attribute("aria-current","page")
    expect(pg.locator(".website-editor")).to_be_visible()
    expect(pg.get_by_role("button",name="Nova publicação")).to_have_count(0)
    news.click()
    expect(pg).to_have_url(base+"/#/community")
    expect(news).to_have_attribute("aria-current","page")
    expect(site).not_to_have_attribute("aria-current","page")
    expect(pg.get_by_role("button",name="Nova publicação")).to_be_visible()
    site.click()
    expect(site).to_have_attribute("aria-current","page")
    expect(pg.locator(".website-editor")).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"site-ativo-no-menu.png",animations="disabled")
    open_workshops("Cadastros")
    def selecionar_catalogo(label):
        sections.get_by_role("tab",name="Atividades" if label=="Atividades e oficinas" else label,exact=True).click()
        expect(pg.get_by_role("heading",name=label,exact=True)).to_be_visible()
    def header_actions(dialog):
        header = dialog.locator(".modal-header")
        expect(header.get_by_role("button", name="Minimizar")).to_be_visible()
        assert header.evaluate("""header => {
            const title = header.querySelector('[data-dialog-title]').getBoundingClientRect();
            const min = header.querySelector('[data-task-minimize]').getBoundingClientRect();
            const close = header.querySelector('[data-dialog-close]').getBoundingClientRect();
            return title.right <= min.left + 1 && min.right <= close.left + 1
                && close.right <= header.getBoundingClientRect().right + 1
                && close.top < min.bottom && min.top < close.bottom;
        }"""), "O cabeçalho deve mostrar título, Minimizar e Fechar, nessa ordem"
    def lista(label):
        return pg.get_by_role("table", name=label, exact=True)
    # Start from an empty school: the shortcut creates only the type the manager saves.
    expect(pg.get_by_label("Buscar neste cadastro")).to_be_visible()
    expect(pg.get_by_role("heading",name="Nenhuma atividade cadastrada.")).to_be_visible()
    pg.get_by_role("button", name="Cadastrar tipo de atividade").click()
    first_type = pg.get_by_role("dialog", name="Cadastrar tipo de atividade")
    first_type.get_by_label("Nome", exact=True).fill("Oficina")
    first_type.get_by_role("button", name="Salvar cadastro").click()
    expect(first_type).to_be_hidden()
    expect(first).to_have_attribute("aria-selected", "true")
    items = api.get("/workshops/catalog")["items"]
    assert len(items)==1 and items[0]["kind"]=="types"
    open_workshops("Ofertas e campanhas")
    pg.get_by_role("button", name="Abrir cadastro de turmas").click()
    expect(sections.get_by_role("tab", name="Turmas", exact=True)).to_have_attribute("aria-selected", "true")
    off, camp = seed_after_first_type(items[0])
    open_workshops("Inscrições")
    pg.get_by_role("button",name="Nova inscrição",exact=True).click()
    desk = pg.get_by_role("dialog",name="Nova inscrição")
    expect(desk.get_by_label("Oferta",exact=True)).to_be_visible()
    desk.get_by_label("Oferta",exact=True).select_option(off["id"])
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"balcao-desktop.png")
    desk.get_by_role("button",name="Cancelar").click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.get_by_role("dialog").locator(".discard-banner").get_by_role("button",name="Descartar alterações",exact=True).click()
    expect(desk).to_be_hidden()
    open_workshops("Cadastros")
    selecionar_catalogo("Atividades e oficinas")
    expect(pg.get_by_role("button", name="Nova atividade")).to_be_visible()
    pg.get_by_label("Buscar neste cadastro").fill("sem-correspondencia")
    expect(pg.get_by_text("Nenhum registro corresponde à busca.")).to_be_visible()
    pg.get_by_role("button", name="Limpar busca").click()
    expect(lista("Atividades e oficinas")).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"catalogo-atividades-desktop.png")
    selecionar_catalogo("Turmas")
    expect(lista("Turmas").get_by_text("Instrutora do navegador", exact=True)).to_be_visible()
    open_workshops("Ofertas e campanhas")
    expect(pg).to_have_url(base+"/#/workshopOffers")
    expect(sections.get_by_role("tab")).to_have_count(2)
    selecionar_catalogo("Ofertas e combos")
    vigente = pg.get_by_label("Vigente em", exact=True)
    vigente.fill("1800-01-01")
    expect(pg.get_by_text("Nenhum registro corresponde à busca.")).to_be_visible()
    vigente.fill(today().isoformat())
    expect(lista("Ofertas e combos")).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"ofertas-filtros.png")
    pg.get_by_role("button", name="Limpar busca").click()
    pg.get_by_role("button", name="Editar", exact=True).first.click()
    oferta = pg.get_by_role("dialog", name="Editar oferta")
    header_actions(oferta)
    expect(oferta.get_by_role("option", name="Oficina avulsa")).to_have_attribute("value", "oficina")
    steps = oferta.get_by_role("navigation", name="Seções do cadastro")
    expect(oferta.get_by_label("Política financeira")).to_be_hidden()
    steps.get_by_role("button", name="Valores e cobrança").click()
    expect(oferta.get_by_label("Política financeira")).to_be_visible()
    steps.get_by_role("button", name="Turmas e escolhas").click()
    expect(oferta.get_by_label("Política financeira")).to_be_hidden()
    oferta.get_by_role("button",name="Adicionar grupo de escolha").click()
    groups = oferta.get_by_role("group",name="Grupo de escolha",exact=False)
    expect(groups).to_have_count(2)
    steps.get_by_role("button", name="Participantes").click()
    oferta.get_by_role("button", name="Salvar cadastro").click()
    expect(groups.last.get_by_label("Nome do grupo")).to_be_focused()
    groups.last.get_by_label("Nome do grupo").fill("Segundo grupo de teste")
    groups.last.get_by_role("button", name="Remover grupo").click()
    expect(groups).to_have_count(1)
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"modal-oferta-desktop.png")
    pg.set_viewport_size(dict(width=390, height=844))
    steps.get_by_role("button", name="Reserva e termo").click()
    expect(oferta.get_by_label("Termo de adesão", exact=True)).to_be_visible()
    assert oferta.locator(".modal-body").evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"modal-oferta-celular.png")
    pg.set_viewport_size(dict(width=1366, height=844))
    oferta.get_by_role("button", name="Cancelar").click()


    open_workshops("Cadastros")
    selecionar_catalogo("Tipos de atividade")
    opener = pg.get_by_role("button", name="Novo tipo de atividade")
    opener.click()
    dialog = pg.get_by_role("dialog", name="Cadastrar tipo de atividade")
    expect(dialog.get_by_role("heading")).to_be_focused()
    dialog.get_by_label("Nome", exact=True).fill("Arte e movimento")
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"cadastro-desktop.png")
    dialog.get_by_role("button", name="Minimizar").click()
    expect(dialog).to_be_hidden()
    expect(opener).to_be_disabled()
    pg.get_by_role("button", name="Retomar formulário").click()
    expect(dialog.get_by_label("Nome", exact=True)).to_have_value("Arte e movimento")
    dialog.get_by_role("button", name="Salvar cadastro").click()
    expect(dialog).to_be_hidden()
    expect(sections.get_by_role("tab",name="Tipos de atividade")).to_have_attribute("aria-selected","true")
    pg.set_viewport_size(dict(width=390, height=844))
    lista("Tipos de atividade").get_by_role("row").filter(has_text="Arte e movimento").get_by_role("button", name="Editar").click()
    editor = pg.get_by_role("dialog", name="Editar tipo de atividade")
    expect(editor.get_by_label("Nome", exact=True)).to_have_value("Arte e movimento")
    header_actions(editor)
    assert editor.evaluate("el => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth + 1")
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"edicao-celular.png")
    editor.get_by_label("Nome", exact=True).fill("Alteração descartada")
    pg.keyboard.press("Escape")
    pg.get_by_role("button", name="Descartar alterações", exact=True).click()
    expect(editor).to_be_hidden()
    expect(lista("Tipos de atividade").get_by_role("row").filter(has_text="Arte e movimento")).to_be_visible()
    expect(sections.get_by_role("tab",name="Tipos de atividade")).to_have_attribute("aria-selected","true")
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    pg.set_viewport_size(dict(width=1366, height=844))
    selecionar_catalogo("Turmas")
    pg.get_by_role("button", name="Instrutores", exact=True).first.click()
    instructors = pg.get_by_role("dialog", name="Instrutores", exact=False)
    expect(instructors.get_by_label("Profissional", exact=True)).to_be_visible()
    instructors.get_by_role("button", name="Cancelar").click()
    open_workshops("Ofertas e campanhas")
    # O acesso parte do mesmo menu de inscrições, sem duplicar o cadastro escolar.
    pg.locator("a[href='#/online']:visible").first.click()
    publicacao=pg.get_by_role("navigation",name="Publicar inscrições online")
    expect(publicacao).to_be_visible()
    publicacao.get_by_role("button",name="Ver processos de matrícula").click()
    expect(pg.get_by_role("heading", name="Processos de matrícula online")).to_be_visible()
    if args.evidencias:
        publicacao.evaluate("el => el.scrollIntoView({block:'center'})")
        pg.screenshot(path=args.evidencias/"dois-tipos-inscricoes.png", animations="disabled")
    publicacao.get_by_role("button",name="Abrir campanhas de atividades").click()
    expect(pg).to_have_url(base+"/#/workshopOffers")
    expect(sections.get_by_role("tab",name="Campanhas",exact=True)).to_have_attribute("aria-selected","true")
    expect(pg.get_by_role("link", name="Abrir link")).to_have_count(0)
    expect(pg.get_by_role("button", name="Publicar para inscrição online")).to_have_count(0)
    pg.get_by_role("button", name="Revisar página").click()
    expect(pg.get_by_role("dialog", name="Prévia")).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"campanha-revisao.png")
    pg.get_by_role("button", name="Publicar para inscrição online").click()
    expect(pg.get_by_role("link", name="Abrir link")).to_be_visible()
    fam = browser()
    pf = session(fam, "/family?view=workshops&campaign=" + camp["id"], "guardian@example.com", True)
    pf.get_by_label("Oferta", exact=True).select_option(off["id"])
    pf.get_by_text("Li e aceito o termo da oferta.").click()
    pf.get_by_role("button", name="Revisar inscrição").click()
    pf.get_by_role("button", name="Enviar inscrição").click()
    expect(pf.get_by_text("Protocolo AC-", exact=False)).to_be_visible()
    open_workshops("Inscrições")
    fila = pg.get_by_role("region", name="Lista de inscrições")
    expect(fila.get_by_text("Oferta musical")).to_be_visible()
    situacao = pg.get_by_role("search", name="Buscar inscrições").get_by_label("Situação", exact=True)
    situacao.select_option("confirmada")
    aviso = pg.get_by_text("Clique em Buscar para aplicar os novos filtros à lista.")
    expect(aviso).to_be_visible()
    situacao.select_option("")
    expect(aviso).to_be_hidden()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"inscricoes-fila-desktop.png")
    fila.get_by_role("button", name="Ver inscrição").click()
    pg.get_by_role("button", name="Analisar", exact=True).click()
    pg.get_by_label("Decisão").select_option("confirmada")
    pg.get_by_label("Motivo", exact=True).fill("Homologação local")
    pg.get_by_role("button", name="Registrar", exact=True).click()
    expect(pg.get_by_text("Operação registrada.")).to_be_visible()
    open_workshops("Agenda e presença")
    agenda=pg.get_by_role("searchbox",name="Buscar na agenda")
    agenda.fill("nenhum encontro assim")
    expect(pg.get_by_text("Nenhuma aula corresponde à busca.")).to_be_visible()
    agenda.fill("musica")
    filtro_chamada = pg.get_by_role("combobox", name="Chamada", exact=True)
    filtro_chamada.select_option("complete")
    expect(pg.get_by_text("Nenhuma aula corresponde à busca.")).to_be_visible()
    filtro_chamada.select_option("pending")
    expect(pg.get_by_role("button",name="Ver chamada").first).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"agenda-gestor.png")
    pg.get_by_role("button",name="Ver chamada").first.click()
    chamada=pg.get_by_role("dialog",name="Chamada")
    header_actions(chamada)
    chamada.get_by_label("Buscar participante").fill("sem-correspondencia")
    expect(chamada.get_by_text("Nenhum participante corresponde à busca.")).to_be_visible()
    chamada.get_by_label("Buscar participante").fill("")
    expect(chamada.get_by_role("button",name="Registrar chamada").first).to_be_disabled()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"chamada-gestor.png")
    # A chamada minimizada mantém os dados locais até salvar ou confirmar o descarte.
    frequencia = chamada.get_by_label("Frequência", exact=True).first
    observacao = chamada.get_by_label("Observação", exact=True).first
    frequencia.select_option("justificada")
    observacao.fill("Rascunho de teste")
    chamada.get_by_role("button", name="Minimizar").click()
    expect(chamada).to_be_hidden()
    consultar = pg.get_by_role("button", name="Consultar agenda", exact=True)
    abrir = pg.get_by_role("button", name="Ver chamada", exact=True).first
    expect(consultar).to_be_disabled()
    expect(abrir).to_be_disabled()
    pg.get_by_role("button", name="Retomar formulário").click()
    expect(frequencia).to_have_value("justificada")
    expect(observacao).to_have_value("Rascunho de teste")
    expect(chamada.get_by_role("button", name="Registrar chamada").first).to_be_enabled()
    chamada.locator(".modal-footer").get_by_role("button",name="Fechar").click()
    chamada.get_by_role("button", name="Descartar alterações", exact=True).click()
    expect(consultar).to_be_enabled()
    expect(abrir).to_be_enabled()
    open_workshops("Inscrições")
    prof = browser()
    pt = session(prof, "/professor", "instructor@example.com", True)
    pt.get_by_role("button", name="Abrir menu", exact=True).click()
    menu = pt.get_by_role("button", name="Rotina docente", exact=True)
    if menu.get_attribute("aria-expanded") != "true":
        menu.click()
    pt.get_by_role("button", name="Minhas Oficinas e Atividades", exact=True).click()
    pt.get_by_role("button", name="Ver chamada").first.click()
    pt.get_by_label("Frequência", exact=True).first.select_option("presente")
    pt.get_by_role("button", name="Registrar chamada").first.click()
    expect(pt.get_by_text("Chamada de Estudante", exact=False)).to_be_visible()
    pf.reload()
    expect(pf.get_by_text("presente", exact=False).first).to_be_visible()
    # O menu móvel abre a mesma rota, sem criar navegação ou controles paralelos.
    pg.set_viewport_size(dict(width=390,height=844))
    pg.get_by_role("button",name="Abrir menu",exact=True).click()
    if args.evidencias:
        expect(pg.locator("#workshops-menu").get_by_role("link",name="Cadastros").locator("svg.nav-icon")).to_be_visible()
        pg.screenshot(path=args.evidencias/"menu-atividades-celular.png",animations="disabled")
    open_workshops("Cadastros")
    expect(pg).to_have_url(base+"/#/workshops")
    expect(first).to_be_visible()
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    pg.set_viewport_size(dict(width=1366,height=844))
    assert pf.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    assert pt.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    # A família acompanha a resposta do seu pedido; observações internas ficam na Secretaria.
    pf.get_by_role("button", name="Solicitar alteração").click()
    pf.get_by_label("Motivo", exact=True).fill("Solicitação de teste da família")
    pf.get_by_role("button", name="Registrar", exact=True).click()
    expect(pf.get_by_text("Pedido de troca · pendente")).to_be_visible()
    open_workshops("Inscrições")
    busca=pg.get_by_role("searchbox",name="Buscar aluno, protocolo, oferta, atividade ou turma")
    expect(busca).to_be_visible()
    busca.fill("sem-correspondencia")
    expect(pg.get_by_text("Nenhuma inscrição corresponde à busca.")).to_be_visible()
    pg.get_by_role("button",name="Limpar filtros").click()
    busca.fill("musica")
    expect(fila.get_by_text("Oferta musical")).to_be_visible()
    busca.fill("Portal navegador")
    expect(fila.get_by_text("Oferta musical")).to_be_visible()
    protocolo=fila.get_by_text("AC-",exact=False).first.inner_text()
    busca.fill(protocolo)
    expect(fila.get_by_text("Oferta musical")).to_be_visible()
    busca.fill("")
    pg.get_by_role("search",name="Buscar inscrições").get_by_role("button",name="Buscar",exact=True).click()
    pg.get_by_role("combobox",name="Solicitações da família").select_option(label="Com solicitação pendente")
    pg.set_viewport_size(dict(width=390, height=844))
    expect(fila.get_by_text("1 pendente")).to_be_visible()
    expect(busca).to_be_visible()
    assert busca.evaluate("""el => {
        const lupa=el.parentNode.querySelector('span').getBoundingClientRect();
        return el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft) > lupa.right
            && el.getBoundingClientRect().width > 275;
    }""")
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"busca-inscricoes-celular.png")
    fila.get_by_role("button", name="Ver inscrição").click()
    expect(pg.get_by_text("Solicitação de teste da família", exact=False)).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"inscricao-pedido-mobile.png")
    pg.get_by_role("button", name="Indeferir", exact=True).click()
    pg.get_by_label("Motivo", exact=False).fill("Nota interna de teste")
    pg.get_by_role("button",name="Registrar",exact=True).click()
    expect(pg.get_by_text("Nenhuma solicitação pendente",exact=False)).to_be_visible()
    pf.reload()
    expect(pf.get_by_text("Pedido de troca · indeferida")).to_be_visible()
    expect(pf.get_by_text("Nota interna de teste")).to_have_count(0)
    pg.set_viewport_size(dict(width=1366, height=844))
    pg.get_by_role("combobox",name="Solicitações da família").select_option(label="Todas as inscrições")
    # An independent enrollment at the counter uses the same API without a campaign.
    desk_child, desk_guardian = family(api,"Balcão fictício")
    open_workshops("Inscrições")
    pg.get_by_role("button",name="Nova inscrição",exact=True).click()
    expect(desk.get_by_label("Campanha",exact=True)).to_have_value("")
    desk.get_by_label("Oferta",exact=True).select_option(off["id"])
    desk.get_by_label("Buscar aluno").fill("Balcão fictício")
    desk.get_by_role("button",name="Buscar aluno").click()
    desk.get_by_label("Aluno",exact=True).select_option(desk_child["id"])
    desk.get_by_label("Responsável vinculado").select_option(desk_guardian["id"])
    desk.get_by_text("Li e aceito o termo da oferta.").click()
    desk.get_by_role("button",name="Revisar inscrição").click()
    expect(desk.get_by_role("heading",name="Resumo do pedido")).to_be_visible()
    expect(desk.get_by_text("Balcão fictício",exact=False).first).to_be_visible()
    expect(desk.get_by_label("Oferta",exact=True)).to_have_count(0)
    desk.get_by_role("button",name="Rever escolhas").click()
    expect(desk.get_by_label("Aluno",exact=True)).to_have_value(desk_child["id"])
    desk.get_by_role("button",name="Revisar inscrição").click()
    desk.get_by_role("button",name="Enviar inscrição").click()
    expect(desk).to_be_hidden()
    expect(pg.get_by_text("Protocolo AC-",exact=False)).to_be_visible()
    # O novo atalho não se concede a perfis que só podem consultar matrícula.
    profile=api.post("/access-profiles",{"name":"Consulta de matrículas","base_role":"secretary","permissions":["read","profile.read","admissions.read"]})
    api.post("/users",{"name":"Leitora de matrículas de teste","email":"leitora@example.com","password":t.PASSWORD,"role":"secretary","access_profile_id":profile["id"]})
    restricted=browser()
    only=session(restricted,"/#/online","leitora@example.com")
    expect(only.get_by_role("button",name="Inscrições recebidas")).to_be_visible()
    expect(only.get_by_role("button",name="Abrir campanhas de atividades")).to_have_count(0)
    restricted.close()
    print(
        "OK: publicação explícita -> inscrição pelo celular -> decisão no Gestor -> chamada no celular -> família.",
        flush=True,
    )
    for b in (prof, fam, mgr):
        b.close()

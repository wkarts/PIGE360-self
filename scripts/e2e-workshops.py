"""Validação local das três interfaces com dados descartáveis em banco SQLite."""

import argparse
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

gen = t.client.__wrapped__()
client = next(gen)
admin = t.admin.__wrapped__(client)
school = client.get("/api/v1/schools", headers=admin).json()[0]
api = t.API(client, admin, school)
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

server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="error"))
thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
thread.start()
while not server.started:
    time.sleep(0.05)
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
    pg.locator('a[href="#/workshops"]:visible').first.click()
    catalogo = pg.get_by_label("Cadastro", exact=True)
    sections = pg.get_by_role("tablist",name="Áreas de atividades complementares")
    expect(sections.get_by_role("tab")).to_have_count(3)
    expect(sections.get_by_text("Inscrever pelo Gestor",exact=True)).to_have_count(0)
    expect(catalogo.locator("option")).to_have_count(7)
    first = sections.get_by_role("tab",name="Cadastros e campanhas")
    first.focus()
    pg.keyboard.press("ArrowRight")
    expect(sections.get_by_role("tab",name="Inscrições",exact=True)).to_be_focused()
    pg.keyboard.press("Enter")
    expect(pg.get_by_role("tabpanel",name="Inscrições")).to_be_visible()
    expect(pg.get_by_text("Cadastre uma oferta para liberar a inscrição direta.",exact=False)).to_be_visible()
    first.click()
    def selecionar_catalogo(label):
        catalogo.select_option(label=label)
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
    expect(pg.get_by_role("heading",name="Nenhuma atividade cadastrada.")).to_be_visible()
    pg.get_by_role("button", name="Cadastrar tipo de atividade").click()
    first_type = pg.get_by_role("dialog", name="Cadastrar tipo de atividade")
    first_type.get_by_label("Nome", exact=True).fill("Oficina")
    first_type.get_by_role("button", name="Salvar cadastro").click()
    expect(first_type).to_be_hidden()
    expect(catalogo).to_have_value("activities")
    items = api.get("/workshops/catalog")["items"]
    assert len(items)==1 and items[0]["kind"]=="types"
    off, camp = seed_after_first_type(items[0])
    pg.get_by_role("tab",name="Inscrições",exact=True).click()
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
    sections.get_by_role("tab", name="Cadastros e campanhas").click()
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
    selecionar_catalogo("Ofertas e combos")
    pg.get_by_role("button", name="Editar", exact=True).first.click()
    oferta = pg.get_by_role("dialog", name="Editar oferta")
    header_actions(oferta)
    expect(oferta.get_by_role("option", name="Oficina avulsa")).to_have_attribute("value", "oficina")
    extra = oferta.locator("details.workshops-options").filter(has=pg.get_by_role("heading", name="Valores e cobrança"))
    expect(extra.get_by_label("Política financeira")).to_be_hidden()
    extra.locator("summary").click()
    expect(extra.get_by_label("Política financeira")).to_be_visible()
    extra.locator("summary").click()
    oferta.get_by_role("button",name="Adicionar grupo de escolha").click()
    groups = oferta.get_by_role("group",name="Grupo de escolha",exact=False)
    expect(groups).to_have_count(2)
    groups.last.get_by_label("Nome do grupo").fill("Segundo grupo de teste")
    groups.last.get_by_role("button", name="Remover grupo").click()
    expect(groups).to_have_count(1)
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"modal-oferta-desktop.png")
    oferta.get_by_role("button", name="Cancelar").click()


    expect(sections.get_by_role("tab", name="Cadastros e campanhas")).to_have_attribute("aria-selected", "true")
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
    pg.get_by_role("button", name="Retomar formulário").click()
    expect(dialog.get_by_label("Nome", exact=True)).to_have_value("Arte e movimento")
    dialog.get_by_role("button", name="Salvar cadastro").click()
    expect(dialog).to_be_hidden()
    expect(catalogo).to_have_value("types")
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
    expect(catalogo).to_have_value("types")
    assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    pg.set_viewport_size(dict(width=1366, height=844))
    selecionar_catalogo("Turmas")
    pg.get_by_role("button", name="Instrutores", exact=True).first.click()
    instructors = pg.get_by_role("dialog", name="Instrutores", exact=False)
    expect(instructors.get_by_label("Profissional", exact=True)).to_be_visible()
    instructors.get_by_role("button", name="Cancelar").click()
    selecionar_catalogo("Campanhas")
    pg.get_by_role("button", name="Revisar página").click()
    pg.get_by_role("button", name="Publicar para inscrição online").click()
    expect(pg.get_by_role("link", name="Abrir link")).to_be_visible()
    fam = browser()
    pf = session(fam, "/family?view=workshops&campaign=" + camp["id"], "guardian@example.com", True)
    pf.get_by_label("Oferta", exact=True).select_option(off["id"])
    pf.get_by_text("Li e aceito o termo da oferta.").click()
    pf.get_by_role("button", name="Revisar inscrição").click()
    pf.get_by_role("button", name="Enviar inscrição").click()
    expect(pf.get_by_text("Protocolo AC-", exact=False)).to_be_visible()
    sections.get_by_role("tab", name="Inscrições", exact=True).click()
    fila = pg.get_by_role("region", name="Lista de inscrições")
    expect(fila.get_by_text("Oferta musical")).to_be_visible()
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"inscricoes-fila-desktop.png")
    fila.get_by_role("button", name="Ver inscrição").click()
    pg.get_by_role("button", name="Analisar", exact=True).click()
    pg.get_by_label("Decisão").select_option("confirmada")
    pg.get_by_label("Motivo", exact=True).fill("Homologação local")
    pg.get_by_role("button", name="Registrar", exact=True).click()
    expect(pg.get_by_text("Operação registrada.")).to_be_visible()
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
    assert pf.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    assert pt.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    # A família acompanha a resposta do seu pedido; observações internas ficam na Secretaria.
    pf.get_by_role("button", name="Solicitar alteração").click()
    pf.get_by_label("Motivo", exact=True).fill("Solicitação de teste da família")
    pf.get_by_role("button", name="Registrar", exact=True).click()
    expect(pf.get_by_text("Pedido de troca · pendente")).to_be_visible()
    pg.locator("details.workshop-filters summary").click()
    pg.get_by_role("button", name="Filtrar inscrições").click()
    pg.get_by_role("combobox",name="Solicitações da família").select_option(label="Com solicitação pendente")
    pg.set_viewport_size(dict(width=390, height=844))
    expect(fila.get_by_text("1 pendente")).to_be_visible()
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
    pg.get_by_role("tab",name="Inscrições",exact=True).click()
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
    desk.get_by_role("button",name="Enviar inscrição").click()
    expect(desk).to_be_hidden()
    expect(pg.get_by_text("Protocolo AC-",exact=False)).to_be_visible()
    print(
        "OK: publicação explícita -> inscrição pelo celular -> decisão no Gestor -> chamada no celular -> família.",
        flush=True,
    )
    for b in (prof, fam, mgr):
        b.close()
server.should_exit = True
thread.join(5)
gen.close()

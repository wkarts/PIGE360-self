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
from test_workshops import group, create, offer, choice, campaign, family, today
from app.main import app
import uvicorn
from playwright.sync_api import sync_playwright, expect

gen = t.client.__wrapped__()
client = next(gen)
admin = t.admin.__wrapped__(client)
school = client.get("/api/v1/schools", headers=admin).json()[0]
api = t.API(client, admin, school)
typ = create(api, "types", "Oficina")
music = group(api, "Música de teste", typ["id"])
off = offer(
    api, "Oferta musical", [choice("Incluso", [music])], on_submit="solicitada", term="Termo fictício."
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
    cadastro = pg.get_by_label("Cadastro", exact=True)
    expect(pg.get_by_role("button", name="Cadastros e campanhas")).to_have_attribute("aria-pressed", "true")
    cadastro.select_option("types")
    opener = pg.get_by_role("button", name="Novo cadastro")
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
    expect(cadastro).to_have_value("types")
    pg.set_viewport_size(dict(width=390, height=844))
    pg.locator("article").filter(has_text="Arte e movimento").get_by_role("button", name="Editar").click()
    editor = pg.get_by_role("dialog", name="Editar tipo de atividade")
    expect(editor.get_by_label("Nome", exact=True)).to_have_value("Arte e movimento")
    assert editor.evaluate("el => el.getBoundingClientRect().right <= innerWidth && el.scrollWidth <= el.clientWidth + 1")
    if args.evidencias:
        pg.screenshot(path=args.evidencias/"edicao-celular.png")
    editor.get_by_label("Nome", exact=True).fill("Alteração descartada")
    pg.keyboard.press("Escape")
    pg.get_by_role("button", name="Descartar alterações", exact=True).click()
    expect(editor).to_be_hidden()
    expect(pg.locator("article").filter(has_text="Arte e movimento")).to_be_visible()
    expect(cadastro).to_have_value("types")
    pg.set_viewport_size(dict(width=1366, height=844))
    cadastro.select_option("groups")
    pg.get_by_role("button", name="Instrutores", exact=True).first.click()
    instructors = pg.get_by_role("dialog", name="Instrutores", exact=False)
    expect(instructors.get_by_label("Profissional", exact=True)).to_be_visible()
    instructors.get_by_role("button", name="Cancelar").click()
    pg.get_by_label("Cadastro", exact=True).select_option("campaigns")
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
    pg.get_by_role("button", name="Inscrições", exact=True).click()
    pg.get_by_role("button", name="Analisar").click()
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
    print(
        "OK: publicação explícita -> inscrição pelo celular -> decisão no Gestor -> chamada no celular -> família.",
        flush=True,
    )
    for b in (prof, fam, mgr):
        b.close()
server.should_exit = True
thread.join(5)
gen.close()

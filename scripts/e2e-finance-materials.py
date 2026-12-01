"""Fluxo real no Gestor e no portal familiar com escola e banco descartáveis."""

import argparse
import socket
import sys, os, threading, time
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--chromium", help="Caminho opcional do Chromium instalado.")
args = parser.parse_args()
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
    pg.get_by_label("Descrição", exact=True).fill("Caderno escolar do navegador")
    pg.get_by_role("button", name="Confirmar", exact=True).click()
    expect(pg.get_by_text("Caderno escolar do navegador", exact=True)).to_be_visible()
    pg.goto(base + "/#/finReceive")
    pg.get_by_role("button", name="Novo recebível", exact=True).click()
    pg.get_by_label("Descrição", exact=True).fill("Mensalidade do navegador")
    pg.get_by_role("combobox", name="Pagador ou fornecedor", exact=True).select_option(payer["id"])
    pg.get_by_role("combobox", name="Aluno", exact=True).select_option(child["id"])
    pg.get_by_label("Vencimento", exact=True).fill("2027-01-10")
    pg.get_by_label("Competência", exact=True).fill("2027-01-01")
    pg.get_by_label("Descrição do item", exact=True).fill("Serviço escolar")
    pg.get_by_label("Preço unitário (R$)", exact=True).fill("75.50")
    pg.get_by_role("button", name="Confirmar", exact=True).click()
    expect(pg.get_by_text("Mensalidade do navegador", exact=True)).to_be_visible()
    fam = browser()
    pf = session(fam, "/family?view=finance", "familia@example.com", True)
    expect(pf.get_by_role("heading", name="Faturas e recebimentos")).to_be_visible()
    expect(pf.get_by_text("Mensalidade do navegador", exact=True).first).to_be_visible()
    assert pf.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    print(
        "OK: produto só com descrição, título sem cobrança no Gestor e saldo no Portal da Família a 390 px."
    )
    fam.close()
    mgr.close()
server.should_exit = True
thread.join(5)
gen.close()

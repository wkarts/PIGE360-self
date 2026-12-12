#!/usr/bin/env python3
"""Confere áreas úteis do Gestor no Chromium com a API real e SQLite descartável."""

import argparse
import os
import shutil
import socket
import sys
import threading
import time
from contextlib import closing, contextmanager
from pathlib import Path

import uvicorn
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = "Contrato de prestação de serviços educacionais para turmas em período integral"
STUDENT = "Estudante Exemplo com Nome Completo Extenso para Conferência da Matrícula"


def seed(api):
    api.post("/document-templates", {
        "name": TEMPLATE, "kind": "educational_contract",
        "body": "Contrato educacional de {{aluno.nome}} com {{escola.nome}}.",
        "require_signature": True,
    })
    group = api.post("/class-groups", {
        "name": "Ensino fundamental matutino A", "capacity": 25,
        "unit_id": api.get("/units")[0]["id"],
        "academic_year_id": api.get("/academic-years")[0]["id"],
        "grade_id": api.post("/grades", {"name": "3º Ano"})["id"],
        "shift_id": api.post("/shifts", {"name": "Matutino"})["id"],
    })
    api.enroll(api.student(STUDENT), group)


@contextmanager
def school(prepare=seed):
    # A mesma fixture usada em e2e-workshops cria uma base exclusiva, mesmo na CI.
    os.environ.pop("PIGE_TEST_DATABASE_URL", None)
    sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "backend/tests")]
    import conftest as fixtures

    try:
        with socket.socket() as sock, closing(fixtures.client.__wrapped__()) as setup:
            sock.bind(("127.0.0.1", 0))
            url = f"http://127.0.0.1:{sock.getsockname()[1]}"
            os.environ["APP_URL"] = url
            client = next(setup)
            admin = fixtures.admin.__wrapped__(client)
            school_data = client.get("/api/v1/schools", headers=admin).json()[0]
            prepare(fixtures.API(client, admin, school_data))
            server = uvicorn.Server(uvicorn.Config(client.app, log_level="error"))
            thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
            thread.start()
            try:
                deadline = time.monotonic() + 30
                while not server.started:
                    if not thread.is_alive() or time.monotonic() >= deadline:
                        raise RuntimeError("Servidor de teste não iniciou")
                    time.sleep(.05)
                yield url, fixtures.PASSWORD
            finally:
                server.should_exit = True
                thread.join(5)
    finally:
        shutil.rmtree(fixtures.TEST_ROOT, ignore_errors=True)


def button(scope, name):
    return scope.get_by_role("button", name=name, exact=True)


def target(control, width):
    """A ação principal precisa caber sem a rolagem automática que o click faria."""
    expect(control).to_be_visible()
    expect(control).to_be_in_viewport(ratio=1)
    metrics = control.evaluate("""el => {
        const {left,top,width,height} = el.getBoundingClientRect();
        const hit = document.elementFromPoint(left+width/2, top+height/2);
        return {left,top,width,height, reachable:el.contains(hit),
                overflow:el.scrollWidth - el.clientWidth, coveredBy:hit?.className};
    }""")
    assert metrics["reachable"], (control, metrics)
    assert metrics["overflow"] <= 1, (control, metrics)
    if width <= 800:
        assert min(metrics["width"], metrics["height"]) >= 43.5, (control, metrics)


def layout(page, name, output):
    issues = page.evaluate("""() => {
        const main = document.querySelector('main');
        const boxes = [document.documentElement, main, ...document.querySelectorAll(
            '.topbar, .page-header, .modal, .modal-body, .x-heading, .school-flow, .flow-list, .admissions-editor')];
        const issues = boxes.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
            .map(el => [el.className || el.tagName, el.scrollWidth, el.clientWidth]);
        for (const icon of document.querySelectorAll(
            '.topbar .ui-icon, .sidebar .nav-icon, .work-tabs .ui-icon, main .stat-card .ui-icon')) {
            if (Math.max(icon.clientWidth, icon.clientHeight) > 24)
                issues.push(['Ícone ampliado', icon.outerHTML.slice(0, 80), icon.clientWidth, icon.clientHeight]);
        }
        return issues;
    }""")
    if output:
        page.screenshot(path=output / f"{name}-{page.viewport_size['width']}.png", animations="disabled")
    assert not issues, (name, page.viewport_size, issues)


def check_screen(page, width, output):
    main = page.get_by_role("main")
    expect(main.locator(".stat-card .ui-icon").first).to_be_visible()
    layout(page, "visao-geral", output)
    sidebar = page.locator("#school-navigation")

    def navigate(name, action, slug, *, via_search=False):
        if width <= 800:
            button(page, "Abrir menu").click()
        if via_search:
            query = sidebar.get_by_role("searchbox", name="Buscar no menu")
            results = sidebar.get_by_role("navigation", name="Resultados do menu")
            query.fill("item-inexistente")
            expect(results.get_by_role("status")).to_contain_text("Nenhuma opção")
            expect(results.get_by_role("link")).to_have_count(0)
            query.press("Escape")
            expect(query).to_be_focused()
            expect(query).to_have_value("")
            expect(results).to_have_count(0)
            query.fill("contrato")
            expect(results.get_by_role("link")).to_have_count(1)
            expect(results.get_by_role("link", name=name, exact=True)).to_be_visible()
            query.press("Enter")
        else:
            sidebar.get_by_role("link", name=name, exact=True).click()
        expect(main.locator("h1")).to_have_text(name)
        expect(page.locator(".app-root")).to_have_attribute("aria-busy", "false")
        expect(main.locator(".loading-strip:visible")).to_have_count(0)
        expect(main.get_by_role("heading", name=name, exact=True)).to_have_count(1)
        expect(main.locator("h1")).to_be_in_viewport(ratio=1)
        expect(button(main, action)).to_be_enabled()
        target(button(main, "Guia de uso"), width)
        target(button(main, action), width)
        layout(page, slug, output)

    navigate("Estrutura acadêmica", "Preparar ano letivo", "estrutura")
    button(main, "Preparar ano letivo").click()
    expect(main.get_by_label("Copiar turmas do ano")).to_be_visible()
    layout(page, "preparar-ano", output)
    button(main, "Cancelar").click()

    navigate("Matrículas", "+ Nova matrícula", "matriculas")
    expect(main.get_by_text(STUDENT, exact=True)).to_be_visible()
    if width <= 800:
        assert main.locator(".list-filters .list-query").evaluate(
            "el => el.clientWidth >= el.parentElement.clientWidth - 1"
        ), "No celular a pesquisa deve usar a largura disponível"
    button(main, "+ Nova matrícula").click()
    dialog = page.get_by_role("dialog")
    target(button(dialog, "Salvar rascunho"), width)
    target(button(dialog, "Fechar janela"), width)
    layout(page, "nova-matricula", output)
    button(dialog, "Fechar janela").click()
    expect(dialog).to_have_count(0)
    button(main, "Assistente de matrícula").click()
    workflow = page.get_by_role("dialog", name="Assistente de matrícula")
    expect(button(workflow, "Selecionar")).to_be_enabled()
    expect(button(workflow, "Avançar")).to_be_disabled()
    target(button(workflow, "Cancelar"), width)
    layout(page, "assistente-manual", output)
    if width == 360:
        for narrow in (320, 390):
            page.set_viewport_size({"width": narrow, "height": 800})
            layout(page, "assistente-manual", output)
        page.set_viewport_size({"width": width, "height": 800})
    button(workflow, "Selecionar").click()
    button(workflow, "Avançar").click()
    expect(button(workflow, "Simular matrículas")).to_be_disabled()
    target(button(workflow, "Voltar"), width)
    layout(page, "assistente-turma", output)
    button(workflow, "Voltar").click()
    expect(button(workflow, "Avançar")).to_be_enabled()
    page.keyboard.press("Escape")
    button(workflow, "Descartar alterações").click()
    expect(workflow).to_have_count(0)
    expect(button(main, "Assistente de matrícula")).to_be_focused()

    navigate("Inscrições online", "Inscrições recebidas", "inscricoes")
    search = main.get_by_label("Pesquisar aluno / inscrição")
    expect(search).to_be_in_viewport(ratio=1)
    search.fill("Estudante teste")
    button(main, "Pesquisar").click()
    expect(main.get_by_text("Nenhuma inscrição encontrada", exact=True)).to_be_visible()
    button(main, "Processos e link público").click()
    expect(button(main, "+ Novo processo")).to_be_enabled()
    layout(page, "processos", output)
    button(main, "+ Novo processo").click()
    campaign = main.get_by_role("form", name="Configurar processo de matrícula")
    title = campaign.get_by_label("Nome do processo", exact=True)
    title.fill("Matrículas 2027 · Série inicial")
    title.blur()
    expect(campaign.get_by_label("Endereço do link público")).to_have_value("matriculas-2027-serie-inicial")
    layout(page, "novo-processo", output)
    button(campaign, "Voltar aos processos").click()
    button(page.get_by_role("dialog", name="Descartar alterações do processo?"), "Descartar e voltar").click()
    expect(campaign).to_have_count(0)
    button(main, "Inscrições recebidas").click()
    expect(search).to_have_value("Estudante teste")
    button(main, "Limpar").click()
    expect(search).to_have_value("")

    navigate("Modelos e contratos", "+ Novo modelo", "contratos", via_search=True)
    expect(main.get_by_text(TEMPLATE, exact=True)).to_be_visible()
    if width <= 600:
        table = main.locator(".contract-library-list")
        assert table.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), "Biblioteca exige rolagem lateral"
    model = main.get_by_role("searchbox", name="Buscar modelo")
    model.fill("INTEGRAL servicos")
    expect(main.get_by_text(TEMPLATE, exact=True)).to_be_visible()
    model.fill("modelo inexistente")
    expect(main.get_by_text(TEMPLATE, exact=True)).to_have_count(0)
    button(main, "Limpar filtros").click()
    expect(model).to_have_value("")
    expect(main.get_by_text(TEMPLATE, exact=True)).to_be_visible()
    button(main, "+ Novo modelo").click()
    target(button(main, "Salvar modelo"), width)
    expect(main.get_by_role("textbox", name="Cláusulas e conteúdo", exact=True)).to_be_editable()
    layout(page, "editor", output)


def run_scenarios(check, description, sizes, prepare=seed):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--evidencias", type=Path, help="Salvar capturas das telas sintéticas neste diretório.")
    output = parser.parse_args().evidencias
    if output:
        output.mkdir(parents=True, exist_ok=True)
    with school(prepare) as (url, password), sync_playwright() as pw:
        binary = os.getenv("CHROMIUM_PATH")
        if not binary and not Path(pw.chromium.executable_path).exists():
            binary = shutil.which("chromium")
        browser = pw.chromium.launch(executable_path=binary, args=["--no-sandbox"])
        for width, height in sizes:
            page = browser.new_page(viewport={"width": width, "height": height}, locale="pt-BR",
                                    is_mobile=width <= 800, has_touch=width <= 800, base_url=url)
            try:
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.set_default_timeout(12000)
                page.goto("/")
                page.get_by_label("E-mail", exact=True).fill("admin@example.com")
                page.get_by_label("Senha", exact=True).fill(password)
                page.get_by_role("button", name="Entrar na aplicação").click()
                expect(page.get_by_role("main").locator("h1")).to_have_text("Visão geral")
                check(page, width, output)
                assert not errors, errors
                print(f"OK {width}×{height} · {description}", flush=True)
            except Exception:
                if output:
                    page.screenshot(path=output / f"falha-{width}.png")
                raise
            finally:
                page.close()
        browser.close()


if __name__ == "__main__":
    run_scenarios(check_screen, __doc__, [(360, 800), (768, 1024), (1366, 768)])

#!/usr/bin/env python3
"""Edita contratos e relatórios, confere a prévia em PDF e reabre o texto salvo."""

import runpy
from pathlib import Path

from playwright.sync_api import expect
from pypdf import PdfReader

# Reutiliza exatamente a mesma aplicação, login e SQLite descartável do teste de usabilidade.
ui = runpy.run_path(str(Path(__file__).with_name("e2e-usability.py")))
button = ui["button"]
SIZES = [(360, 800), (1366, 768)]


def seed(api):
    for width, _ in SIZES:
        api.post("/document-templates", {
            "name": f"Modelo sem formatação {width}", "kind": "educational_contract",
            "body": "Contrato educacional da {{escola.nome}}.", "require_signature": True,
        })


def editor_body(editor):
    body = editor.locator('[role="textbox"][contenteditable="true"]')
    expect(body).to_be_editable()
    return body


def edit(page, editor, title, detail):
    body = editor_body(editor)
    body.fill(title)
    body.press("End")
    body.press("Enter")
    page.keyboard.insert_text(detail)
    body.press("Control+Home")
    body.press("Shift+End")
    assert page.evaluate("getSelection().toString()") == title
    button(editor, "Negrito").click()
    body.press("Control+End")
    return body


def check_bold(body, title):
    expect(body).to_contain_text(title)
    # Observa a apresentação final mesmo quando o navegador usa tags de formatação diferentes.
    bold = body.evaluate("""el => {
        const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let result = '';
        while (nodes.nextNode()) {
            if (+getComputedStyle(nodes.currentNode.parentElement).fontWeight >= 600)
                result += nodes.currentNode.textContent;
        }
        return result;
    }""")
    assert title in bold, (title, bold)


def check_preview(page, editor, name, output, title, detail):
    ui["layout"](page, name, output)
    assert editor.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), "Editor exige rolagem lateral"
    with page.expect_download() as pending:
        button(editor, "Prévia PDF").click()
    download = pending.value
    if output:
        download.save_as(output / f"{name}-{page.viewport_size['width']}.pdf")
    pdf = PdfReader(download.path())
    bold = []

    def read_font(text, matrix, text_matrix, font, size):
        if font and "bold" in str(font.get("/BaseFont", "")).lower():
            bold.append(text)

    content = " ".join(p.extract_text(visitor_text=read_font) for p in pdf.pages)
    assert title in "".join(bold), (title, bold)
    assert detail in " ".join(content.split()), (detail, content)


def save(page, editor, method, path, label="Salvar"):
    with page.expect_response(lambda r: r.request.method == method and path in r.url) as pending:
        button(editor, label).click()
    result = pending.value
    assert result.ok, (result.status, result.text()[:500])
    return result.json()


def contract(page, width, output):
    page.goto("/#/contracts")
    model = page.get_by_role("row").filter(has_text=f"Modelo sem formatação {width}")
    button(model, "Editar").click()
    editor = page.locator(".contract-editor .document-editor")
    expect(editor_body(editor)).to_contain_text("Contrato educacional da {{escola.nome}}.")
    button(editor, "Ampliar editor").click()
    title = "Cláusula inicial"
    body = edit(page, editor, title, "Matrícula de ")
    button(editor, "Inserir campo").click()
    editor.get_by_label("Buscar campo", exact=True).fill("Nome do aluno")
    button(editor, "Nome do aluno").click()
    expect(body).to_contain_text("Matrícula de {{aluno.nome}}")
    check_bold(body, title)
    expect(body.locator(".de-token")).to_have_text("{{aluno.nome}}")
    body.press("Control+Home")
    editor.get_by_role("combobox", name="Formatar parágrafos").select_option("title")
    expect(body.locator("p").first).to_have_css("text-align", "center")
    button(editor, "Desfazer").click()
    expect(body.locator("p").first).to_have_css("text-align", "left")
    button(editor, "Refazer").click()
    expect(body.locator("p").first).to_have_css("text-align", "center")
    check_preview(page, editor, "editor-contrato", output, title, "[Nome do aluno]")
    button(editor, "Sair do modo ampliado").click()
    result = save(page, page, "PATCH", "/document-templates/", "Salvar modelo")
    assert result["version"] == 2 and result["rich_text"], result
    assert "{{aluno.nome}}" in result["body"]
    title_block = result["rich_text"]["paragraphs"][0]
    assert title_block["align"] == "center" and title_block["runs"][0]["size"] == 18
    expect(page.locator(".contracts")).to_have_attribute("aria-busy", "false")
    page.reload()
    button(model, "Editar").click()
    check_bold(editor_body(editor), title)
    expect(editor_body(editor)).to_contain_text("Matrícula de {{aluno.nome}}")


def report(page, width, output):
    page.goto("/#/reports")
    designer = page.locator(".report-designer")
    editor = designer.locator(".document-editor")
    family = "records" if width == 360 else "management"

    def open_designer():
        button(page, "Editar modelos de relatórios").click()
        designer.get_by_role("combobox", name="Modelo de relatório", exact=True).select_option(family)
        button(designer, "Abertura").click()

    open_designer()
    title, detail = "Visão da escola", "Dados para conferência."
    body = edit(page, editor, title, detail)
    body.press("Shift+Home")
    body.press("Control+i")
    check_bold(body, title)
    check_preview(page, editor, "editor-relatorio", output, title, detail)
    prefs = save(page, editor, "PUT", "/report-preferences")
    opening = prefs["report_texts"][family]["opening"]
    assert opening["text"] == title + "\n" + detail, opening
    assert any(r.get("italic") for r in opening["rich_text"]["paragraphs"][1]["runs"]), opening
    expect(designer.locator(".report-unsaved")).to_have_count(0)
    page.reload()
    open_designer()
    check_bold(editor_body(editor), title)
    expect(editor_body(editor)).to_contain_text(detail)


def word_copy(page, output):
    # O mesmo arquivo sintético da suíte de OOXML tem título em negrito e uma tabela.
    from test_docx_layout import document

    original = document()
    page.goto("/#/contracts")
    button(page, "+ Novo modelo").click()
    page.get_by_label("Selecionar DOCX de até 8 MB").set_input_files({
        "name": "Termo Word.docx",
        "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "buffer": original,
    })
    review = page.get_by_role("region", name="Revisão do original DOCX")
    review.get_by_label("Aprovar substituição desta região").check()
    source = save(page, page, "POST", "/document-templates", "Salvar modelo")
    assert source["source_docx_file_id"] and not source["active"]
    button(review, "Editar uma cópia").click()
    editor = page.locator(".contract-editor .document-editor")
    body = editor_body(editor)
    check_bold(body, "DADOS DO ALUNO")
    expect(body).to_contain_text("{{aluno.nome}}")
    expect(body).to_contain_text("Cláusula que permanece intacta.")
    body.press("ArrowDown")
    body.press("End")
    page.keyboard.insert_text(" Texto adicional.")
    ui["layout"](page, "copia-editavel", output)
    copy = save(page, page, "POST", "/document-templates", "Salvar modelo")
    assert copy["id"] != source["id"] and not copy["active"] and not copy["source_docx_file_id"]
    assert copy["rich_text"] and "Texto adicional." in copy["body"]
    expect(page.locator(".contracts")).to_have_attribute("aria-busy", "false")
    page.reload()
    row = page.get_by_role("row").filter(has=page.get_by_text("Termo Word", exact=True))
    button(row, "Editar").click()
    with page.expect_download() as pending:
        button(review, "Baixar original").click()
    assert Path(pending.value.path()).read_bytes() == original


def check_screen(page, width, output):
    contract(page, width, output)
    report(page, width, output)
    if width == 1366:
        word_copy(page, output)


if __name__ == "__main__":
    ui["run_scenarios"](check_screen, __doc__, SIZES, prepare=seed)

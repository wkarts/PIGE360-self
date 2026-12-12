#!/usr/bin/env python3
"""Confere painel, réguas, imagens, assinaturas, PDF e ida e volta por DOCX."""

import runpy
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect
from pypdf import PdfReader

base = runpy.run_path(str(Path(__file__).with_name("e2e-document-editor.py")))
ui, button = base["ui"], base["button"]
SIZES = [(1366, 768), (360, 800), (1920, 1032)]
ICON = Path(__file__).resolve().parents[1] / "frontend/public/icons/icon-192.png"


def seed(api):
    for width, _ in SIZES:
        api.post("/document-templates", {
            "name": f"Contrato de serviços educacionais {width}", "kind": "educational_contract",
            "body": ("CONTRATO DE SERVIÇOS EDUCACIONAIS\n"
                     "Pelo presente instrumento, a {{escola.nome}} e a família do estudante "
                     "celebram o contrato de prestação de serviços educacionais.\n"
                     "Estudante: \n"
                     "Cláusula 1 · Objeto\nAs atividades seguem o calendário da instituição.\n"
                     "Cláusula 2 · Comunicação\nOs responsáveis acompanham os comunicados da escola.\n"
                     "Cláusula 3 · Calendário\nAs datas serão informadas no portal da família.\n"
                     "De acordo com as condições acima, as partes assinam este documento."),
            "header": "{{escola.nome}}", "footer": "Secretaria escolar", "require_signature": True,
        })


def margins(page, editor, width, output):
    expect(editor.locator(".de-handle")).to_have_count(0)
    button(editor, "Desbloquear margens").click()
    top = editor.get_by_label("Margem superior em cm")
    top.fill("3.1")
    top.press("Tab")
    expect(top).to_have_value("3.1")
    if width >= 1366:
        for name, dx, dy in [("esquerda", 23, 0), ("superior", 0, -14)]:
            grip = editor.get_by_role("slider", name="Margem " + name, exact=True).first
            original = grip.get_attribute("aria-valuenow")
            box = grip.bounding_box()
            x, y = box["x"] + box["width"]/2, box["y"] + box["height"]/2
            page.mouse.move(x, y)
            page.mouse.down()
            page.mouse.move(x + dx, y + dy, steps=4)
            page.mouse.up()
            expect(grip).not_to_have_attribute("aria-valuenow", original)
        editor.get_by_role("slider", name="Margem direita", exact=True).press("ArrowLeft")
        expect(editor.get_by_label("Margem direita em cm")).to_have_value("2.3")
    bottom = editor.get_by_label("Margem inferior em cm")
    bottom.fill("3.5")
    bottom.press("Tab")
    ui["layout"](page, "reguas", output)
    button(editor, "Bloquear margens").click()
    expect(editor.locator(".de-handle")).to_have_count(0)


def clipboard(page, editor, body):
    """O atalho real do navegador mantém os objetos no mesmo editor."""
    picture = body.locator(".de-object img")
    placement = body.locator(".de-placement")
    signature = body.locator(".de-stamp").filter(has_text="manual")
    for node in (picture, placement, signature):
        node.click()
        expect(body.locator(".ProseMirror-selectednode")).to_have_count(1)
        page.keyboard.press("Control+x")
        expect(node).to_have_count(0)
        body.press("Control+End")
        body.press("Control+v")
        expect(node).to_have_count(1)
    placement.click()
    page.keyboard.press("Control+c")
    body.press("Control+End")
    body.press("Control+v")
    expect(editor.get_by_role("alert")).to_contain_text("já tem um carimbo A1")
    expect(placement).to_have_count(1)
    button(editor, "Fechar painel").click()
    # Um texto de fora continua colável. O HTML não pode introduzir imagens.
    body.press("Control+End")
    body.evaluate("""el => {
        const data = new DataTransfer();
        data.setData('text/html', '<p data-pige-clip="externo"><img src="/imagem-falsa.png">Texto externo</p>');
        el.dispatchEvent(new ClipboardEvent('paste', {clipboardData:data, bubbles:true, cancelable:true}));
    }""")
    expect(body).to_contain_text("Texto externo")
    expect(body.locator("img")).to_have_count(1)
    body.press("Control+z")
    expect(body).not_to_contain_text("Texto externo")


def check(page, width, output):
    page.goto("/#/contracts")
    model = page.get_by_role("row").filter(has_text=f"Contrato de serviços educacionais {width}")
    button(model, "Editar").click()
    editor = page.locator(".contract-editor .document-editor")
    body = base["editor_body"](editor)
    body.press("Control+Home")
    body.locator("p").nth(2).click()
    body.press("End")
    canvas = editor.locator(".de-canvas")
    height = canvas.bounding_box()["height"]
    button(editor, "Inserir campo").click()
    search = editor.get_by_label("Buscar campo", exact=True)
    search.fill("aluno")
    expect(button(editor, "Nome do aluno")).to_be_visible()
    assert canvas.bounding_box()["height"] >= height - 1
    if width >= 1366:
        assert editor.locator(".de-inspector").bounding_box()["x"] >= canvas.bounding_box()["x"] + canvas.bounding_box()["width"] - 1
    ui["layout"](page, "campos", output)
    button(editor, "Nome do aluno").click()
    expect(body).to_contain_text("{{aluno.nome}}")
    margins(page, editor, width, output)
    body.press("Control+End")
    button(editor, "Quebra de página").click()
    page.keyboard.insert_text("Assinaturas")
    button(editor, "Imagem").click()
    editor.get_by_label("Escolher imagem do contrato").set_input_files(ICON)
    expect(body.locator(".de-object img")).to_have_count(1)
    button(editor, "Marca d’água").click()
    editor.get_by_label("Escolher marca d’água").set_input_files(ICON)
    expect(editor.locator(".de-watermark").first).to_be_attached()
    ui["layout"](page, "marca", output)
    button(editor, "Fechar painel").click()
    for label in ["Todas as páginas", "Assinatura manual", "Assinatura gov.br"]:
        button(editor, "Carimbo e assinaturas").click()
        choice = editor.locator(".de-choice").filter(has_text=label)
        expect(choice).to_be_enabled()
        if label == "Todas as páginas":
            ui["layout"](page, "carimbos", output)
        choice.click()
    expect(editor.locator(".de-foot-stamp")).to_have_count(2)
    if width == 1366:
        clipboard(page, editor, body)
    result = base["save"](page, page, "PATCH", "/document-templates/", "Salvar modelo")
    assert result["rich_text"]["page_margins"]["bottom"] == round(3.5 * 1440 / 2.54)
    assert result["rich_text"]["watermark"]["opacity"] == 15
    for marker in ["imagem", "assinatura.escola_todas", "assinatura.manual", "assinatura.govbr"]:
        assert "[[" + marker + "]]" in result["body"]
    expect(page.locator(".contracts")).to_have_attribute("aria-busy", "false")
    page.reload()
    button(model, "Editar").click()
    expect(editor.locator(".de-watermark")).to_have_count(2)
    expect(body.locator(".de-object img")).to_have_count(1)
    expect(editor.locator(".de-handle")).to_have_count(0)
    button(editor, "Desbloquear margens").click()
    expect(editor.get_by_label("Margem inferior em cm")).to_have_value("3.5")
    button(editor, "Bloquear margens").click()
    page.get_by_role("tab", name="Prévia", exact=True).click()
    expect(page.locator(".contract-proof-pages img")).to_have_count(2, timeout=30000)
    with page.expect_download() as pdf:
        button(page, "Baixar PDF").click()
    pages = PdfReader(pdf.value.path()).pages
    assert len(pages) == 2
    for sheet in pages:
        text = sheet.extract_text()
        assert "Secretaria escolar" in text and "[[" not in text and "{{" not in text
    with page.expect_download() as word:
        button(page, "Exportar DOCX").click()
    path = word.value.path()
    with ZipFile(path) as document:
        assert {"word/document.xml", "word/header1.xml", "word/footer1.xml"} <= set(document.namelist())
        assert any(key.startswith("word/media/") for key in document.namelist())
    if width == 1366:
        page.reload()
        button(page, "+ Novo modelo").click()
        page.get_by_label("Selecionar DOCX de até 8 MB").set_input_files({
            "name": "Modelo editável.docx",
            "mimeType": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "buffer": path.read_bytes(),
        })
        expect(page.locator(".contract-proof-pages img").first).to_be_visible(timeout=45000)
        button(page, "Editar uma cópia").click()
        expect(body).to_contain_text("{{aluno.nome}}")
        expect(body.locator(".de-object img")).to_have_count(1)
        expect(editor.locator(".de-watermark").first).to_be_attached()
        restored = base["save"](page, page, "POST", "/document-templates", "Salvar modelo")
        for key in ["header", "footer", "body"]:
            assert result[key].strip() == restored[key].strip(), key


if __name__ == "__main__":
    ui["run_scenarios"](check, __doc__, SIZES, prepare=seed)

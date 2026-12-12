from io import BytesIO
from unittest.mock import Mock

from pypdf import PdfReader

from app import supply_print
from app.models import School
from app.supply_print import supply_pdf


CODE = "LMDH5TX7UO6XGQMSRWAHHN4DMDTE"


def _item(description, *, received=0, waived=0, optional=False):
    return dict(description=description, unit="un", expected=2000, received=received, waived=waived,
                pending=2000 - received - waived, optional=optional, due="2027-02-15")


def _pdf(items, *, pending_only=False, guardian="João da Silva", **changes):
    school = School(name="Escola de Teste")
    db = Mock()
    db.get.side_effect = lambda model, key: school if model is School else None
    db.scalar.return_value = school
    data = dict(name="Material <A> & B", period="1º semestre", audience={"year": "2027"}, items=items)
    pdf = supply_pdf(db, "school", {**data, **changes}, student_name="Lívia Lima", student_number="AL-001",
                     class_name="4º ano A", guardian_name=guardian, code=CODE, pending_only=pending_only)
    return PdfReader(BytesIO(pdf)).pages


def test_individual_copy_and_partial_delivery():
    items = [_item("Caderno", received=375), _item("Estojo", waived=2000),
             _item("Lápis", received=2000), _item("Pasta", optional=True)]
    original = _pdf(items)[0].extract_text()
    for label in ("Lista de materiais", "Material <A> & B", "Escola de Teste", "1º semestre", "2027",
                  "Lívia Lima", "João da Silva", "AL-001", "4º ano A", "Caderno", "Estojo", "Lápis",
                  "Opcionais", "Pasta", "Dispensa", "15/02/2027", CODE):
        assert label in original
    rest = _pdf(items, pending_only=True, delivered_by="José Lima", delivered_on="2027-02-03")[0].extract_text()
    for label in ("Materiais a entregar", "José Lima", "03/02/2027", "Caderno", "0,375", "1,625", CODE):
        assert label in rest
    for label in ("Estojo", "Lápis", "Pasta"):
        assert label not in rest


def test_no_required_balance_optional_and_waived_are_not_debts():
    items = [_item("Estojo", waived=2000), _item("Lápis", received=2000), _item("Tinta", optional=True)]
    proof = _pdf(items, pending_only=True, guardian="")[0].extract_text()
    for label in ("Comprovante de entrega", "Sem pendências obrigatórias", "Estojo", "Dispensa", "Lápis", CODE):
        assert label in proof
    assert "Tinta" not in proof and "João da Silva" not in proof


def test_pages_repeat_codes_and_headings_for_long_lists():
    items = [_item(f"Material {i:03d}") for i in range(44)]
    items[5].update(description="É" * 240, unit="A" * 160)
    pages = _pdf(items)
    assert len(pages) > 1
    for number, page in enumerate(pages, 1):
        text = page.extract_text()
        assert f"Página {number}" in text and "Materiais obrigatórios" in text
        assert CODE in text and "AL-001" in text
        assert len(page.images) == 1
    assert "Material 043" in pages[-1].extract_text()


def test_no_receipt_without_any_material_received():
    proof = _pdf([_item("Pasta", optional=True)], pending_only=True)[0].extract_text()
    assert "Comprovante de regularidade" in proof
    assert "Sem pendências obrigatórias" in proof


def test_maximum_quantity_stays_on_one_line():
    item = _item("Caneta")
    item.update(expected=999999999999, pending=999999999999)
    assert _pdf([item])[0].extract_text().count("999999999,999") == 2


def test_both_readers_receive_only_the_opaque_code(monkeypatch):
    qr = Mock(wraps=supply_print.qrcode.make)
    bars = Mock(wraps=supply_print.Code128)
    monkeypatch.setattr(supply_print.qrcode, "make", qr)
    monkeypatch.setattr(supply_print, "Code128", bars)
    _pdf([_item("Papel A4")])
    assert qr.call_args.args == bars.call_args.args == (CODE,)


def test_partial_receipt_distinguishes_this_delivery_from_totals_and_remaining():
    items = [_item("Caderno", received=1375), _item("Papel", received=2000),
             _item("Lápis"), _item("Pasta", waived=2000), _item("Tinta", optional=True, received=500)]
    last = [dict(description="Caderno", unit="un", quantity=375),
            dict(description="Papel", unit="un", quantity=2000),
            dict(description="Tinta", unit="litro", quantity=500)]
    result = _pdf(items, pending_only=True, delivered_by="José Lima", delivered_on="2027-02-03",
                  received_by="Fernanda Souza", last_delivery=last)[0].extract_text()
    receipt, remaining = result.split("Materiais a entregar", 1)
    for label in ("Comprovante de entrega", "Última entrega", "03/02/2027", "Entregue por", "José Lima",
                  "Conferido por", "Fernanda Souza", "Recebido nesta entrega", "Caderno", "0,375",
                  "Papel", "Tinta", "litro", CODE):
        assert label in receipt
    assert "Lápis" not in receipt and "1,375" not in receipt
    for label in ("Caderno", "1,375", "0,625", "Lápis"):
        assert label in remaining
    assert "Papel" not in remaining and "Tinta" not in remaining
    assert "Pasta" not in result


def test_finished_portal_receipt_has_last_delivery_and_totals_without_private_names():
    items = [_item("Papel", received=2000), _item("Lápis", waived=2000)]
    last = [dict(description="Papel", unit="un", quantity=1000)]
    result = _pdf(items, pending_only=True, delivered_by="", delivered_on="2027-02-04",
                  received_by="", guardian="", last_delivery=last)[0].extract_text()
    receipt, totals = result.split("Totais da lista", 1)
    assert "Comprovante de entrega" in receipt and "04/02/2027" in receipt
    assert "Entregue por" not in receipt and "Conferido por" not in receipt
    assert "Papel" in receipt and "Lápis" not in receipt
    assert "Lápis" in totals and "Sem pendências obrigatórias" in totals
    assert "Materiais a entregar" not in result


def test_long_partial_receipt_keeps_both_sections_and_repeats_the_code():
    items = [_item(f"Produto {i}", received=1000) for i in range(80)]
    last = [dict(description=row["description"], unit="un", quantity=1000) for row in items]
    pages = _pdf(items, pending_only=True, last_delivery=last, delivered_on="2027-02-04")
    assert len(pages) > 2
    assert all(CODE in page.extract_text() for page in pages)
    receipt, remaining = "".join(page.extract_text() for page in pages).split("Materiais a entregar")
    assert "Produto 79" in receipt and "Produto 79" in remaining

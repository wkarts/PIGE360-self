"""Emissão e recepção de vias individuais, sem movimentar o estoque geral."""

import re
from io import BytesIO

from pypdf import PdfReader
from sqlalchemy import select

from app import models as m
from app.db import SessionLocal
from app.operations_models import Delivery, Document
from conftest import API
from test_finance_materials import BASE, TODAY, key, login, post, product, race


def student(api, group, name, adult=False):
    child = api.student(name, adult=adult)
    recipient = child["person"] if adult else api.guardian(child, "Responsável de " + name)
    api.move(api.enroll(child, group), "activate")
    return child, recipient


def publish(api, catalogs, previous=None):
    items = []
    for name, amount, optional in (("Pasta", 2, False), ("Papel", 4, False), ("Lápis extra", 1, True)):
        ident = product(api, name + (" novo" if previous else ""))["id"]
        items.append(dict(product_id=ident, quantity=amount, optional=optional))
    row = post(
        api, "lists", 201, name="Lista da turma", year_id=catalogs["year"]["id"],
        class_id=catalogs["group"]["id"], period="Anual", items=items, previous_id=previous,
    )
    post(api, "list-publications", list_id=row["id"])
    return row["id"], [i["product_id"] for i in items]


def read_pdf(response):
    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert "no-store" in response.headers["cache-control"]
    return "\n".join(page.extract_text() for page in PdfReader(BytesIO(response.content)).pages)


def scan(api, code, expected=200):
    return api.post(BASE + "list-scan", dict(code=code), expected)


def test_issue_and_receive_partial_checklist(api):
    c = api.catalogs(capacity=4)
    child, guardian = student(api, c["group"], "Érica Silva")
    peer, adult = student(api, c["group"], "João Souza", adult=True)
    list_id, (folder, paper, extra) = publish(api, c)
    path = BASE + "students/" + child["id"] + "/lists"
    printable = path + "/" + list_id + "/print.pdf"
    students = BASE + "lists/" + list_id + "/students"
    before = api.get(path)[0]
    code = before["code"]
    assert re.fullmatch(r"LM[A-Z2-7]{26}", code)
    assert before["guardians"][0]["id"] == guardian["id"]
    assert before["recipient_name"] == ""
    assert api.get(students + "?q=erica")["items"][0]["code"] == code
    assert api.get(students + "?size=1")["total"] == 2
    assert len(api.get(students + "?size=1&page=2")["items"]) == 1
    issue = dict(key=key(), student_id=child["id"], list_id=list_id, guardian_id=guardian["id"])
    issued = api.post(BASE + "list-issues", issue, 200)
    assert issued["code"] == code
    assert api.post(BASE + "list-issues", issue, 200) == issued
    assert api.get(students + "?q=erica")["items"][0]["recipient_name"] == guardian["name"]
    snapshot = scan(api, code.lower())
    assert snapshot == api.get(path)[0]
    assert snapshot["recipient_id"] == guardian["id"]
    assert snapshot["class_name"] == c["group"]["name"]
    assert snapshot["revision"] != before["revision"]
    peer_copy = post(api, "list-issues", student_id=peer["id"], list_id=list_id, guardian_id=adult["id"])
    assert peer_copy["code"] != code
    assert scan(api, peer_copy["code"])["guardians"][0]["relationship"] == "Próprio aluno"
    pdf = read_pdf(api.get(printable))
    assert all(text in pdf for text in (code, guardian["name"], child["person"]["name"], "Lápis extra"))

    payload = dict(
        key=key(), code=code, revision=snapshot["revision"], day=TODAY, delivered_by="Portador autorizado",
        items=[dict(product_id=folder, quantity=2), dict(product_id=paper, quantity="0.375")],
    )
    receive = BASE + "list-receipts"
    api.post(receive, dict(payload, revision=before["revision"]), 409)
    for ident, qty, status in ((folder, 1, 422), (key(), 2, 422), (paper, 5, 409), (paper, 0, 422), (paper, "0.0001", 422)):
        api.post(receive, dict(payload, items=[payload["items"][0], dict(product_id=ident, quantity=qty)]), status)
    assert scan(api, code) == snapshot
    received = api.post(receive, payload, 200)
    assert received["code"] == code
    assert api.post(receive, payload, 200) == received
    api.post(receive, dict(payload, delivered_by="Outra pessoa"), 409)
    api.post(receive, dict(payload, key=key()), 409)
    with SessionLocal() as db:
        issue_doc, receipt_doc = (db.get(Document, r["id"]) for r in (issued, received))
        assert issue_doc.data["author_id"] and receipt_doc.data["author_id"] == issue_doc.data["author_id"]
        assert issue_doc.created_at and receipt_doc.created_at
        assert issue_doc.data["assignment_id"] == receipt_doc.data["assignment_id"]
        rows = list(db.scalars(select(Delivery).where(Delivery.list_id == list_id)))
        assert len(rows) == 2
        assert all(row.data["receipt_id"] == received["id"] for row in rows)
    partial = scan(api, code)
    assert partial["delivered_by"] == payload["delivered_by"] and partial["delivered_on"] == TODAY
    assert [i["pending"] for i in partial["items"]] == [0, 3625, 1000]
    assert all(not i["history"] for i in scan(api, peer_copy["code"])["items"])
    pending = read_pdf(api.get(printable + "?pending=true"))
    assert all(text in pending for text in (code, "Materiais a entregar", "Papel", "3,625", payload["delivered_by"]))
    delivered, missing = pending.split("Materiais a entregar", 1)
    assert all(text in delivered for text in ("Comprovante de entrega", "Recebido nesta entrega",
                                               "Pasta", "Papel", "0,375", "Conferido por", partial["received_by"]))
    assert "Pasta" not in missing and "Lápis extra" not in pending
    assert "Papel" in missing and "3,625" in missing
    personal = login(api, child["person"]["id"], "student")
    url = "/api/v1/family/students/" + child["id"] + "/supply-lists"
    public = api.client.get(url, headers=personal).json()[0]
    assert set(public).isdisjoint({"received_by", "delivered_by", "recipient_name", "guardians"})
    family_pdf = read_pdf(api.client.get(url + "/" + list_id + "/print.pdf?pending=true", headers=personal))
    assert "Recebido nesta entrega" in family_pdf and "Materiais a entregar" in family_pdf
    assert not any(name in family_pdf for name in (partial["received_by"], payload["delivered_by"], guardian["name"]))
    post(api, "deliveries", 201, list_id=list_id, student_id=child["id"], product_id=paper, quantity="3.625",
         kind="dispensa", reason="Dispensa da secretaria", day=TODAY)
    proof = read_pdf(api.get(printable + "?pending=true"))
    assert all(text in proof for text in (code, "Comprovante de entrega", "Dispensa", "Pasta", "Papel"))
    assert "Lápis extra" not in proof
    assert not api.get(BASE + "stock")["balances"] and not api.get(BASE + "finance")["titles"]


def test_late_enrollment_preserves_version_and_protects_family(api):
    c = api.catalogs(capacity=4)
    first, _ = publish(api, c)
    child, guardian = student(api, c["group"], "Aluno posterior")
    url = "/api/v1/family/students/" + child["id"] + "/supply-lists"
    headers = login(api, guardian["id"], "guardian")
    initial = api.client.get(url, headers=headers).json()[0]
    assert initial["code"] == ""
    assert api.client.get(url + "/" + first + "/print.pdf", headers=headers).status_code == 409
    assert api.get(BASE + "lists/" + first + "/students")["items"][0]["code"] == ""
    prepare = url + "/" + first + "/prepare"
    prepared = api.client.post(prepare, headers=headers, json={})
    assert prepared.status_code == 200
    code = prepared.json()["code"]
    assert api.client.post(prepare, headers=headers, json={}).json()["code"] == code
    assert scan(api, code)["student_id"] == child["id"]
    issued = post(api, "list-issues", student_id=child["id"], list_id=first, recipient_name="Retirada por terceiro")
    assert issued["code"] == code
    second, _ = publish(api, c, previous=first)
    newer, _ = student(api, c["group"], "Outro aluno")
    assert [r["id"] for r in api.get(BASE + "students/" + newer["id"] + "/lists")] == [second]
    assert [r["student_id"] for r in api.get(BASE + "lists/" + second + "/students")["items"]] == [newer["id"]]
    assert [r["student_id"] for r in api.get(BASE + "lists/" + first + "/students")["items"]] == [child["id"]]
    newer_issue = post(api, "list-issues", list_id=second, student_id=newer["id"], recipient_name="Portador")
    assert newer_issue["code"] != code
    assert scan(api, code)["id"] == first
    personal = login(api, child["person"]["id"], "student")
    for actor in (headers, personal):
        result = api.client.get(url, headers=actor).json()
        assert len(result) == 1 and result[0]["code"] == code
        assert set(result[0]).isdisjoint({"recipient_name", "recipient_id", "guardians", "delivered_by"})
        pdf = read_pdf(api.client.get(url + "/" + first + "/print.pdf", headers=actor))
        assert code in pdf and "Retirada por terceiro" not in pdf
        assert api.client.get(url + "/" + second + "/print.pdf", headers=actor).status_code == 404
        assert api.client.post(url + "/" + second + "/prepare", headers=actor, json={}).status_code == 404
        assert api.client.post(api.base + BASE + "list-scan", headers=actor, json={"code": code}).status_code == 403
    with SessionLocal() as db:
        link = db.scalar(select(m.GuardianLink).where(m.GuardianLink.student_id == child["id"]))
        link.active = False
        db.commit()
    assert api.client.get(url + "/" + first + "/print.pdf", headers=headers).status_code == 404
    assert api.client.post(prepare, headers=headers, json={}).status_code == 404
    post(api, "list-issues", 422, student_id=child["id"], list_id=first, guardian_id=guardian["id"])


def test_invalid_receipts_school_scope_and_concurrent_updates(api, client, admin):
    c = api.catalogs(capacity=4)
    child, guardian = student(api, c["group"], "Estudante Alfa")
    peer, stranger = student(api, c["group"], "Estudante Beta")
    list_id, ids = publish(api, c)
    view = api.get(BASE + "students/" + child["id"] + "/lists")[0]
    code = view["code"]
    issue = dict(list_id=list_id, student_id=child["id"])
    post(api, "list-issues", 422, **issue)
    post(api, "list-issues", 422, **issue, guardian_id=guardian["id"], recipient_name="Outro")
    post(api, "list-issues", 422, **issue, guardian_id=child["person"]["id"])
    post(api, "list-issues", 422, **issue, guardian_id=stranger["id"])
    scan(api, "URL ou código desconhecido", 422)
    scan(api, code[:-1] + "B", 422)
    company = api.school["company_id"]
    other = client.post("/api/v1/schools", headers=admin, json=dict(company_id=company, name="Outra escola")).json()
    foreign = API(client, admin, other)
    scan(foreign, code, 404)
    foreign.call("GET", BASE + "students/" + child["id"] + "/lists/" + list_id + "/print.pdf", expect=404)
    headers = login(api, stranger["id"], "guardian")
    url = "/api/v1/family/students/" + child["id"] + "/supply-lists/" + list_id
    assert client.get(url + "/print.pdf", headers=headers).status_code == 404
    assert client.post(url + "/prepare", headers=headers, json={}).status_code == 404
    payload = dict(code=code, revision=view["revision"], day=TODAY, guardian_id=guardian["id"],
                   items=[dict(product_id=ids[0], quantity="0.5")])
    foreign.post(BASE + "list-receipts", dict(payload, key=key()), 404)
    api.post(BASE + "list-receipts", dict(payload, key=key(), guardian_id=stranger["id"]), 422)
    api.post(BASE + "list-receipts", dict(payload, key=key(), guardian_id=None), 422)
    results = race(api, "list-receipts", [dict(payload, key=key()), dict(payload, key=key())])
    assert sorted(r.status_code for r in results) == [200, 409]
    first = scan(api, code)
    assert first["items"][0]["received"] == 500
    post(api, "delivery-corrections", id=first["items"][0]["history"][0]["id"], day=TODAY, reason="Correção")
    assert scan(api, code)["items"][0]["received"] == 0
    assert not scan(api, code)["delivered_by"]
    api.post(BASE + "list-receipts", dict(payload, key=key()), 409)


def test_last_receipt_respects_batches_corrections_returns_and_legacy(api):
    c = api.catalogs()
    child, guardian = student(api, c["group"], "Estudante das entregas")
    list_id, (folder, paper, extra) = publish(api, c)
    path = BASE + "students/" + child["id"] + "/lists"
    receipt_pdf = path + "/" + list_id + "/print.pdf?pending=true"
    code = api.get(path)[0]["code"]

    def correction(ident):
        post(api, "delivery-corrections", id=ident, day=TODAY, reason="Ajuste da conferência")

    def single(kind, ident, number):
        return post(api, "deliveries", 201, list_id=list_id, student_id=child["id"], product_id=ident,
                    quantity=number, kind=kind, day=TODAY, reason="Operação individual")

    def last():
        return {item["description"]: item["quantity"] for item in scan(api, code)["last_delivery"]}

    single("entrega", paper, "1.5")
    assert last() == {"Papel": 1500}
    assert "Recebido nesta entrega" in read_pdf(api.get(receipt_pdf))
    api.post(BASE + "list-receipts", dict(
        key=key(), code=code, revision=scan(api, code)["revision"], day=TODAY, guardian_id=guardian["id"],
        items=[dict(product_id=folder, quantity=1), dict(product_id=paper, quantity=2)],
    ), 200)
    assert last() == {"Papel": 2000, "Pasta": 1000}
    first, second, _ = scan(api, code)["items"]
    assert second["received"] == 3500
    correction(first["history"][0]["id"])
    assert last() == {"Papel": 2000}
    delivered, missing = read_pdf(api.get(receipt_pdf)).split("Materiais a entregar", 1)
    assert "Pasta" not in delivered and "Pasta" in missing
    returned = single("devolução", paper, ".25")
    assert last() == {"Papel": 1750}
    correction(returned["id"])
    assert last() == {"Papel": 2000}
    correction(second["history"][1]["id"])
    assert not last()
    assert scan(api, code)["items"][1]["received"] == 1500
    assert not scan(api, code)["received_by"] and not scan(api, code)["delivered_on"]
    assert "Recebido nesta entrega" not in read_pdf(api.get(receipt_pdf))
    single("entrega", extra, 1)
    assert last() == {"Lápis extra": 1000}
    single("devolução", extra, 1)
    assert not last() and "Recebido nesta entrega" not in read_pdf(api.get(receipt_pdf))

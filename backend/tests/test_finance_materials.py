"""Aceite operacional sem rede, dinheiro real ou dados de produção."""

from datetime import date
from decimal import Decimal
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4
import io
from fastapi.testclient import TestClient
from sqlalchemy import select, func
from app.main import app
from app.db import SessionLocal
from app import models as m
from app.operations_models import Document, Title, Entry, Delivery, Product, StockMove, StatementLine
from conftest import PASSWORD
from app.portal_access import today

BASE = "/operations/"
TODAY = today().isoformat()


def key():
    return uuid4().hex


def post(api, path, code=200, **kwargs):
    return api.post(BASE + path, {"key": key(), **kwargs}, code)


def person(api, label="Pagador"):
    return api.post("/persons", {"name": label})["id"]


def bill(api, p=None, **changes):
    return dict(
        dict(
            name="Material faturado explicitamente",
            person_id=p or person(api),
            due=TODAY,
            competence=TODAY,
            items=[dict(label="Serviço", price=10000, quantity=1)],
        ),
        **changes,
    )


def account(api, label="Caixa"):
    return post(api, "accounts", 201, name=label, kind="caixa", cutoff="2020-01-01")["id"]


def product(api, label, **fields):
    return api.post(BASE + "products", dict(description=label, **fields))


def location(api, name):
    return post(api, "locations", 201, name=name)["id"]


def login(api, person_id, role):
    email = key() + "@example.com"
    api.post(
        "/users", dict(name="Pessoa de teste", role=role, email=email, password=PASSWORD, person_id=person_id)
    )
    token = api.client.post("/api/v1/auth/login", json=dict(email=email, password=PASSWORD)).json()[
        "access_token"
    ]
    return {"Authorization": "Bearer " + token, "X-School-Id": api.school["id"]}


def race(api, path, bodies):
    gate = Barrier(len(bodies))

    def run(body):
        with TestClient(app) as c:
            gate.wait(timeout=10)
            return c.post(api.base + BASE + path, headers=api.headers, json=body)

    with ThreadPoolExecutor(max_workers=len(bodies)) as pool:
        return list(pool.map(run, bodies))


def test_catalog_uniqueness_import_sale_and_tenants(api, admin, client):
    from conftest import API

    p = product(api, "Lápis HB")
    assert p["code"] is None and p["for_sale"] is False
    api.post(BASE + "products", {"description": "  lapis   HB "}, 409)
    post(api, "product-import", items=[{"description": "Caderno"}, {"description": "Tesoura"}])
    other = product(
        api,
        "Estojo",
        code="001",
        barcode="00098",
        packages=[dict(name="Caixa", factor="12", barcode="00099")],
    )
    api.post(BASE + "products", dict(description="Outro", code="001"), 409)
    post(api, "product-csv", 409, content="descricao;codigo_barras\nNovo;00099")
    uri = api.base + BASE + "products/" + other["id"]
    for mark, status in [(True, 200), (False, 409)]:
        changed = api.client.put(
            uri,
            headers=api.headers,
            json=dict(
                description="Estojo", version=other["version"], for_sale=mark, price=800, ncm="12345678"
            ),
        )
        assert changed.status_code == 200, changed.text
        other = changed.json()
        api.post(BASE + "sale-eligibility", dict(ids=[other["id"]]), status)
    race_answers = race(api, "products", [{"description": "Papel A4"}, {"description": "PAPEL   A4"}])
    assert sorted(r.status_code for r in race_answers) == [201, 409]
    company = api.client.get("/api/v1/companies", headers=admin).json()[0]["id"]
    st = api.client.post(
        "/api/v1/schools", headers=admin, json={"company_id": company, "name": "Outra escola"}
    ).json()
    other_school = API(client, admin, st)
    foreign_product = product(other_school, "Lápis HB")
    visible = api.call("GET", BASE + "options/produtos", params={
        "selected_id": [foreign_product["id"], p["id"], p["id"]],
    })
    assert [item["id"] for item in visible] == [p["id"]]
    other_school.post(BASE + "sale-eligibility", dict(ids=[p["id"]]), 404)


def test_invoice_installments_manual_link_batch_and_reports(api):
    payer = person(api)
    cfg = bill(api, payer)
    title = post(api, "titles", 201, **cfg)["id"]
    d = post(api, "invoices", 201, **dict(cfg, title_ids=[title]))
    assert post(api, "invoice-actions/efetivar", id=d["id"])["titles"][0]["id"] == title
    d2 = post(api, "invoices", 201, **dict(cfg, installments=3))
    for _ in range(2):
        ts = post(api, "invoice-actions/efetivar", id=d2["id"])["titles"]
        assert [t["amount"] for t in ts] == [3334, 3333, 3333]
    wallet = account(api)
    body = dict(
        key=key(), account_id=wallet, title_id=title, amount=4000, day=TODAY, reason="Recebimento parcial"
    )
    replies = race(api, "cash", [body, body])
    assert [r.status_code for r in replies] == [201, 201] and replies[0].json()["id"] == replies[1].json()[
        "id"
    ]
    entries = api.get(BASE + "finance")
    assert len(entries["titles"]) == 4 and len(entries["entries"]) == 1
    assert next(t for t in entries["titles"] if t["id"] == title)["balance"] == 6000
    assert entries["accounts"][0]["balance"] == 4000
    r = api.get(BASE + "report/faturamento")
    assert Decimal(r["rows"][-1][-1]) == 200
    cash = api.get(BASE + "report/caixa")
    assert Decimal(cash["rows"][-1][-2]) == 40
    from openpyxl import load_workbook

    xls = api.client.get(api.base + BASE + "report/faturamento?fmt=xlsx", headers=api.headers)
    assert list(load_workbook(io.BytesIO(xls.content), read_only=True).active.values)[-1][-1] == 200
    pdf = api.client.get(api.base + BASE + "report/faturamento?fmt=pdf", headers=api.headers)
    assert pdf.content.startswith(b"%PDF")
    from pypdf import PdfReader

    assert "200" in "".join(p.extract_text() for p in PdfReader(io.BytesIO(pdf.content)).pages)
    items = [dict(cfg, key=key(), reference="origem A"), dict(cfg, key=key(), reference="origem B")]
    assert len(post(api, "billing-batches/preview", bills=items)["items"]) == 2
    k = key()
    post(api, "billing-batches/confirm", key=k, bills=items)
    post(api, "billing-batches/confirm", key=k, bills=items)
    assert len(api.get(BASE + "finance")["titles"]) == 6


def test_recurrence_cycles_pause_and_worker(api):
    from app.operation_cycles import run_due
    from app.db import engine
    from app.school_finance import month

    cfg = bill(api)
    first = today()
    second = month(first, 1)
    rule = post(api, "recurrences", 201, **cfg, automatic=True)
    run_due(engine, first)
    run_due(engine, first)
    post(api, "recurrence-actions/gerar", id=rule["id"], due=first.isoformat())
    result = post(api, "recurrence-actions/gerar", id=rule["id"], due=second.isoformat())
    assert post(api, "recurrence-actions/gerar", id=rule["id"], due=second.isoformat())["id"] == result["id"]
    post(api, "recurrence-actions/pausar", id=rule["id"], due=second.isoformat())
    run_due(engine, month(first, 2))
    post(api, "recurrence-actions/gerar", 409, id=rule["id"], due=month(first, 2).isoformat())
    assert len(api.get(BASE + "finance")["titles"]) == 2


def test_expenses_approval_partial_reversal_transfer_close(api):
    a = account(api)
    b = account(api, "Banco")
    post(api, "finance-policy", approval=True)
    doc = post(api, "titles", 201, **bill(api, side="pagar", installments=2))["id"]
    post(api, "invoice-actions/efetivar", 409, id=doc)
    post(api, "invoice-actions/aprovar", id=doc)
    titles = post(api, "invoice-actions/efetivar", id=doc)["titles"]
    args = dict(account_id=a, day=TODAY, reason="Comprovado", amount=1800)
    e = post(api, "cash", 201, **args, title_id=titles[0]["id"])
    r = api.get(BASE + "finance")
    assert sum(v["balance"] for v in r["titles"]) == 8200
    post(api, "cash-reversals", id=e["id"], day=TODAY)
    post(api, "cash-reversals", 409, id=e["id"], day=TODAY)
    post(api, "cash", 201, **args, kind="transferência", target_id=b)
    r = api.get(BASE + "finance")
    assert sum(v["balance"] for v in r["titles"]) == 10000
    assert sorted(v["balance"] for v in r["accounts"]) == [-1800, 1800]
    assert Decimal(api.get(BASE + "report/caixa")["rows"][-1][-1]) == 0
    closing = post(api, "account-closings", account_id=a, end=TODAY, balance=-1800, reason="Conferido")
    post(api, "cash", 409, **args, kind="tarifa")
    post(api, "account-reopenings", id=closing["id"], reason="Revisão")


def test_statement_net_fee_replay_and_external_confirmation(api):
    a = account(api)
    t = post(api, "titles", 201, **bill(api))["id"]
    # Confirmação de webhook exercita o mesmo adaptador de leitura usado pelo worker.
    from app.banking import apply_remote

    with SessionLocal.begin() as db:
        c = db.get(m.BankCharge, t)
        conn = m.IntegrationConnection(
            school_id=api.school["id"],
            provider="asaas",
            environment="sandbox",
            enabled=False,
            encrypted_secrets="",
            config={},
        )
        db.add(conn)
        db.flush()
        c.collection_mode = "provider"
        c.connection_id = conn.id
        c.billing_type = "PIX"
        payload = dict(
            id="pay-test",
            externalReference=c.external_reference,
            value=100,
            billingType="PIX",
            status="RECEIVED",
        )
        apply_remote(db, c, payload, "webhook")
        apply_remote(db, c, payload, "webhook")
        apply_remote(db, c, dict(payload, status="PENDING"), "webhook")
    cfg = dict(
        account_id=a,
        filename="banco.csv",
        format="CSV",
        content="data;valor;descricao;id\n" + TODAY + ";98,00;credito;abc",
    )
    assert not post(api, "statements/preview", **cfg)["items"][0]["duplicate"]
    line = post(api, "statements/confirm", **cfg)["items"][0]
    again = post(api, "statements/confirm", **cfg)["items"][0]
    assert again["duplicate"] and again["id"] == line["id"]
    matched = post(
        api,
        "statement-matches",
        line_id=line["id"],
        allocations=[dict(title_id=t, amount=10000)],
        fee=200,
        reason="Recebido líquido",
    )
    assert matched["state"] == "matched"
    post(
        api,
        "statement-matches",
        409,
        line_id=line["id"],
        allocations=[dict(title_id=t, amount=10000)],
        fee=200,
        reason="Repetição",
    )
    cfg.update(
        format="OFX",
        filename="real.ofx",
        content="<OFX><BANKTRANLIST><STMTTRN><DTPOSTED>"
        + TODAY.replace("-", "")
        + "<TRNAMT>98.00<FITID>abc<MEMO>credito</STMTTRN></BANKTRANLIST></OFX>",
    )
    assert post(api, "statements/confirm", **cfg)["items"][0]["duplicate"]
    result = api.get(BASE + "finance")
    assert (
        result["accounts"][0]["balance"] == 9800
        and result["titles"][0]["paid"] == 10000
        and len(result["entries"]) == 2
    )


def test_existing_provider_same_title_and_unsupported_finance_bridge(api, monkeypatch):
    from test_online import bank, provider_mock, run_issue, CPF
    from app.crm_bridge_models import CRMBridgeRequest, CRMBridgeExternalRequest

    bank({"api": api})
    payer = api.post("/persons", {"name": "Pessoa fictícia", "cpf": CPF})["id"]
    t = post(api, "titles", 201, **bill(api, payer))["id"]
    d = post(api, "invoices", 201, **bill(api, payer, title_ids=[t]))
    post(api, "invoice-actions/efetivar", id=d["id"])
    cfg = dict(title_id=t, billing_type="PIX", channel="crm-finance")
    api.post(BASE + "instruments", cfg, 409)
    cfg["channel"] = "asaas-existente"
    api.post(BASE + "instruments", cfg, 409)
    post(api, "finance-policy", native_issue=True)
    for _ in range(2):
        assert api.post(BASE + "instruments", cfg, 202)["charge_id"] == t
    calls, store = provider_mock(monkeypatch)
    charge, job = run_issue({"id": t})
    assert job.status == "completed" and charge.id == t and len(store["payments"]) == 1
    assert len(api.get(BASE + "finance")["titles"]) == 1
    with SessionLocal() as db:
        for cls in (CRMBridgeRequest, CRMBridgeExternalRequest):
            assert not db.scalar(select(cls.id).where(cls.charge_id == t))
    api.post(BASE + "instruments", dict(cfg, billing_type="BOLETO"), 409)


def test_stock_requests_concurrent_output_transfer_count_and_reversal(api):
    p = product(api, "Lápis")["id"]
    a = location(api, "Almoxarifado")
    b = location(api, "Armário da sala")

    def move(kind, quantity, location_id=a, code=201, **kwargs):
        return post(
            api,
            "stock-movements",
            code,
            kind=kind,
            product_id=p,
            location_id=location_id,
            quantity=quantity,
            reason="Uso fictício",
            **kwargs,
        )

    move("abertura", 15)
    req = move("requisição", 5, sector="Turma A")
    move("atendimento", 2, request_id=req["id"], receiver="Pessoa de teste")
    mv = move("transferência", 6, target_id=b)
    move("consumo", 2, b, sector="Turma A")
    move("atendimento", 3, request_id=req["id"], receiver="Pessoa de teste")
    inv = move("inventário", 5, b)
    post(api, "inventory-adjustments", id=inv["id"], reason="Contagem revisada")
    pos = api.get(BASE + "stock")
    assert {r["location_id"]: (r["physical"], r["reserved"]) for r in pos["balances"]} == {
        a: (4000, 0),
        b: (5000, 0),
    }
    assert all(r["before"] + r["delta"] == r["after"] for r in pos["movements"])
    post(api, "stock-reversals", 409, id=mv["id"], reason="Há consumo no destino")
    body = dict(key=key(), product_id=p, quantity=4, location_id=a, kind="consumo", reason="Último saldo")
    answers = race(api, "stock-movements", [body, dict(body, key=key())])
    assert sorted(v.status_code for v in answers) == [201, 409]
    winner = next(v.json() for v in answers if v.status_code == 201)
    post(api, "stock-reversals", id=winner["id"], reason="Devolução auditada")
    move("devolução", 1, b)
    post(api, "stock-reversals", id=mv["id"], reason="Transferência conferida")
    final = api.get(BASE + "stock")
    assert sum(v["physical"] for v in final["balances"]) == 10000
    assert api.client.get(
        api.base + BASE + "receipt/stock/" + winner["id"] + ".pdf", headers=api.headers
    ).content.startswith(b"%PDF")


def test_student_custody_partial_waiver_portal_and_security(api):
    child = api.student("Aluno fictício")
    guardian = api.guardian(child, "Responsável fictício")
    catalogs = api.catalogs(capacity=10)
    enroll = api.enroll(child, catalogs["group"])
    api.move(enroll, "activate")
    p = product(api, "Pasta azul")["id"]
    a = location(api, "Armário")
    cfg = dict(
        name="Lista anual",
        year_id=catalogs["year"]["id"],
        class_id=catalogs["group"]["id"],
        period="Primeiro período",
        items=[dict(product_id=p, quantity=6)],
    )
    v1 = post(api, "lists", 201, **cfg)
    post(api, "list-publications", list_id=v1["id"])
    for n, d in [(2, "2026-03-02"), (1, "2026-03-04")]:
        h = post(
            api,
            "deliveries",
            201,
            list_id=v1["id"],
            student_id=child["id"],
            product_id=p,
            kind="entrega",
            quantity=n,
            day=d,
            reason="Conferido",
        )
    post(
        api,
        "deliveries",
        201,
        list_id=v1["id"],
        student_id=child["id"],
        product_id=p,
        kind="dispensa",
        quantity=1,
        day=TODAY,
        reason="Decisão registrada",
    )
    v2 = post(api, "lists", 201, **dict(cfg, previous_id=v1["id"]))
    post(api, "list-publications", list_id=v2["id"])
    assert api.get(BASE + "stock")["balances"] == [] and api.get(BASE + "finance")["titles"] == []
    fam = login(api, guardian["id"], "guardian")
    url = "/api/v1/family/students/" + child["id"]
    items = api.client.get(url + "/supply-lists", headers=fam).json()
    assert len(items) == 1 and items[0]["id"] == v1["id"]
    assert {k: items[0]["items"][0][k] for k in ("received", "waived", "pending", "custody")} == dict(
        received=3000, waived=1000, pending=2000, custody=3000
    )
    assert api.client.get(
        url + "/operation-receipts/delivery/" + h["id"] + ".pdf", headers=fam
    ).content.startswith(b"%PDF")
    t = post(api, "titles", 201, **bill(api, guardian["id"], student_id=child["id"]))["id"]
    wallet = account(api)
    e = post(api, "cash", 201, title_id=t, amount=3000, account_id=wallet, day=TODAY, reason="Baixa parcial")
    assert api.client.get(url + "/school-finance", headers=fam).json()[0]["balance"] == 7000
    assert (
        api.client.get(url + "/operation-receipts/cash/" + e["id"] + ".pdf", headers=fam).status_code == 200
    )
    other = api.student("Outro aluno")
    stranger = login(api, api.guardian(other, "Outro responsável")["id"], "guardian")
    assert api.client.get(url + "/supply-lists", headers=stranger).status_code in (403, 404)
    assert api.client.get(url + "/school-finance", headers=stranger).status_code in (403, 404)
    teacher = login(api, person(api, "Professor fictício"), "teacher")
    for path in ["finance", "stock", "lists", "products"]:
        assert api.client.get(api.base + BASE + path, headers=teacher).status_code == 403
    post(
        api,
        "deliveries",
        201,
        list_id=v1["id"],
        student_id=child["id"],
        product_id=p,
        kind="devolução",
        quantity=1,
        day=TODAY,
        reason="Retirada",
    )
    assert not api.get(BASE + "stock")["balances"]
    post(
        api,
        "deliveries",
        201,
        list_id=v1["id"],
        student_id=child["id"],
        product_id=p,
        kind="destinação coletiva",
        quantity=1,
        day=TODAY,
        reason="Doação explícita",
        location_id=a,
    )
    assert api.get(BASE + "stock")["balances"][0]["physical"] == 1000


def test_upgrade_existing_diary_family_and_finance_starts_empty(tmp_path, monkeypatch):
    from alembic import command
    from alembic.config import Config
    from alembic.script import ScriptDirectory
    from app.workshop_models import Catalog
    from app.config import settings
    from app.operations_models import Command, Barcode, SupplierCode
    from sqlalchemy.orm import Session
    from sqlalchemy import MetaData, Table, create_engine, text
    from app.db import now
    from conftest import ROOT

    url = "sqlite:///" + str(tmp_path / "upgrade.db")
    monkeypatch.setattr(settings(), "database_url", url)
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    assert ScriptDirectory.from_config(cfg).get_heads() == ["0081_enrollment_form_details"]
    command.upgrade(cfg, "0077_workshops")
    engine = create_engine(url)
    with Session(engine) as db:

        def add(model, **kw):
            row = model(**kw)
            db.add(row)
            db.flush()
            return row.id

        co = add(m.Company, name="Entidade fictícia")
        sid = add(m.School, company_id=co, name="Escola anterior")
        u = add(m.User, name="Operador", email="legado@example.test", role="admin", password_hash="inativo")
        person_id = add(m.Person, school_id=sid, name="Pagador fictício")
        old = add(
            m.BankCharge,
            school_id=sid,
            description="Cobrança histórica",
            created_by=u,
            client_key=key(),
            external_reference=key(),
            collection_mode="manual",
            status="cancelled",
            amount=Decimal("16.75"),
            billing_type="MANUAL",
            due_on=date.today(),
            payer_snapshot={"person_id": person_id},
        )
        family = add(
            m.PortalAccount,
            school_id=sid,
            email="familia@example.test",
            name="Família anterior",
            password_hash="inativo",
        )
        year = add(
            m.AcademicYear,
            school_id=sid,
            name="Ano anterior",
            starts_on=date(2026, 1, 1),
            ends_on=date(2026, 12, 31),
        )
        # O turno legado precede os horários adicionados pela migração 0081.
        # Refletir a tabela antiga evita inserir campos do modelo atual antes do upgrade.
        shift = str(uuid4())
        shifts = Table("shifts", MetaData(), autoload_with=db.connection())
        db.execute(shifts.insert().values(id=shift, school_id=sid, name="Turno", active=True,
                                         created_at=now(), updated_at=now(), version=1))
        group = add(
            m.ClassGroup,
            school_id=sid,
            name="Turma",
            academic_year_id=year,
            grade_id=add(m.Grade, school_id=sid, name="Série"),
            unit_id=add(m.Unit, school_id=sid, name="Unidade"),
            shift_id=shift,
        )
        diary = add(
            m.SchoolDiary,
            school_id=sid,
            class_group_id=group,
            academic_year_id=year,
            component_id=add(m.CurriculumComponent, school_id=sid, name="Ciências"),
            notes="Conteúdo anterior",
        )
        activity = add(Catalog, school_id=sid, name="Oficina preexistente", kind="activities", config={})
        db.commit()
    command.upgrade(cfg, "head")
    command.upgrade(cfg, "head")
    with Session(engine) as db:
        from app.operation_reports import title_rows

        before = title_rows(db, sid)
        assert len(before) == 1 and before[0]["id"] == old and before[0]["balance"] == 0
        for cls in (
            Command,
            Document,
            Entry,
            Title,
            Product,
            Barcode,
            SupplierCode,
            StockMove,
            Delivery,
            StatementLine,
        ):
            assert db.scalar(select(func.count()).select_from(cls)) == 0
        assert db.get(m.BankCharge, old).status == "cancelled"
        assert (
            db.get(m.PortalAccount, family).active
            and db.get(m.SchoolDiary, diary).notes == "Conteúdo anterior"
        )
        assert db.get(Catalog, activity).name == "Oficina preexistente"
        upgraded_shift = db.get(m.Shift, shift)
        assert upgraded_shift.name == "Turno" and upgraded_shift.active
        assert upgraded_shift.entry_time == upgraded_shift.exit_time == ""
        assert not db.execute(text("PRAGMA foreign_key_check")).first()
    engine.dispose()


def test_existing_entry_split_multi_title_match_and_atomic_rollback(api):
    a = account(api)
    t1 = post(api, "titles", 201, **bill(api))["id"]
    t2 = post(api, "titles", 201, **bill(api))["id"]
    e = post(api, "cash", 201, account_id=a, title_id=t1, amount=3200, day=TODAY, reason="Comprovado")
    source = dict(
        account_id=a,
        format="CSV",
        filename="sintetico.csv",
        content="data;valor;id\n" + TODAY + ";60,00;A\n" + TODAY + ";12,00;B",
    )
    lines = post(api, "statements/confirm", **source)["items"]
    post(
        api,
        "statement-matches",
        409,
        line_id=lines[0]["id"],
        allocations=[dict(entry_id=e["id"], amount=2000), dict(title_id=t2, amount=1000)],
        reason="Divergente",
    )
    assert len(api.get(BASE + "finance")["entries"]) == 1
    post(
        api,
        "statement-matches",
        line_id=lines[0]["id"],
        allocations=[dict(entry_id=e["id"], amount=2000), dict(title_id=t2, amount=4000)],
        reason="Divisão",
    )
    post(
        api,
        "statement-matches",
        line_id=lines[1]["id"],
        allocations=[dict(entry_id=e["id"], amount=1200)],
        reason="Restante",
    )
    assert api.get(BASE + "finance")["accounts"][0]["balance"] == 7200


def test_expense_paid_and_credit_allocation_without_extra_cash(api):
    a = account(api)
    p = person(api)
    cfg = bill(api, p, side="pagar")
    post(
        api, "paid-expenses", 201, expense=dict(cfg, key=key()), account_id=a, day=TODAY, reason="Comprovado"
    )
    cred = post(
        api,
        "cash",
        201,
        kind="adiantamento",
        account_id=a,
        day=TODAY,
        person_id=p,
        amount=5000,
        reason="Crédito do pagador",
    )
    t = post(api, "titles", 201, **bill(api, p))["id"]
    allocation = post(
        api,
        "credit-applications",
        entry_id=cred["id"],
        title_id=t,
        amount=3000,
        day=TODAY,
        reason="Autorizado",
    )
    post(
        api,
        "credit-applications",
        409,
        entry_id=cred["id"],
        title_id=t,
        amount=2500,
        day=TODAY,
        reason="Excesso",
    )
    data = api.get(BASE + "finance")
    assert (
        data["accounts"][0]["balance"] == -5000
        and next(v for v in data["titles"] if v["id"] == t)["balance"] == 7000
    )
    post(api, "cash-reversals", id=allocation["id"], day=TODAY, reason="Reverter aplicação")
    post(
        api,
        "credit-applications",
        entry_id=cred["id"],
        title_id=t,
        amount=5000,
        day=TODAY,
        reason="Usar crédito integral",
    )


def test_account_and_location_scope_exports_files_and_isolation(api):
    from PIL import Image

    foreign_account = post(
        api,
        "accounts",
        201,
        name="Conta restrita",
        kind="banco",
        cutoff=TODAY,
        users=[api.client.get("/api/v1/auth/me", headers=api.headers).json()["id"]],
    )["id"]
    limited = login(api, person(api, "Financeiro restrito"), "finance")
    assert api.client.get(api.base + BASE + "finance", headers=limited).json()["accounts"] == []
    for path in ["statement-lines/" + foreign_account, "report/caixa?fmt=csv&account_id=" + foreign_account]:
        assert api.client.get(api.base + BASE + path, headers=limited).status_code == 403
    assert (
        api.client.post(
            api.base + BASE + "cash",
            headers=limited,
            json=dict(
                key=key(), account_id=foreign_account, kind="crédito", amount=500, day=TODAY, reason="Teste"
            ),
        ).status_code
        == 403
    )
    buf = io.BytesIO()
    Image.new("RGB", (16, 16)).save(buf, format="PNG")
    response = api.client.post(
        api.base + BASE + "uploads/product",
        headers=api.headers,
        files={"file": ("item.png", buf.getvalue(), "image/png")},
    )
    assert response.status_code == 201, response.text
    file = response.json()["id"]
    p = product(api, "Produto com imagem", photo_id=file)
    assert (
        api.client.get(api.base + BASE + "attachments/product/" + p["id"], headers=api.headers).content
        == buf.getvalue()
    )
    assert api.client.get(api.base + "/files/" + file + "/download", headers=api.headers).status_code == 404
    post(api, "titles", 403, **bill(api, file_id=file))
    other = api.client.post(
        "/api/v1/schools",
        headers=api.headers,
        json={"company_id": api.school["company_id"], "name": "Entidade isolada"},
    ).json()
    prefix = "/api/v1/schools/" + other["id"] + BASE
    assert api.client.get(prefix + "attachments/product/" + p["id"], headers=api.headers).status_code == 404
    assert (
        api.client.get(prefix + "statement-lines/" + foreign_account, headers=api.headers).status_code == 404
    )


def test_legacy_title_projection_and_partial_then_statement(api):
    from test_manual_banking import context, payload

    enrollment, guardian = context(api)
    old = api.post("/bank-charges", payload(enrollment))["items"][0]
    assert api.get(BASE + "finance")["titles"][0]["id"] == old["id"]
    with SessionLocal() as db:
        assert not db.get(Title, old["id"])
    wallet = account(api)
    first = post(
        api,
        "cash",
        201,
        title_id=old["id"],
        account_id=wallet,
        amount=1250,
        day=TODAY,
        reference="p-001",
        reason="Recebido",
    )
    post(
        api,
        "cash",
        409,
        title_id=old["id"],
        account_id=wallet,
        amount=1250,
        day=TODAY,
        reference="p-001",
        reason="Repetição",
    )
    line = post(
        api,
        "statements/confirm",
        account_id=wallet,
        format="CSV",
        filename="entrada.csv",
        content="data;valor;id\n" + TODAY + ";12,50;p-001",
    )["items"][0]
    post(
        api,
        "statement-matches",
        409,
        line_id=line["id"],
        allocations=[{"title_id": old["id"], "amount": 1250}],
        reason="Pedido repetido",
    )
    post(
        api,
        "statement-matches",
        line_id=line["id"],
        allocations=[{"entry_id": first["id"], "amount": 1250}],
        reason="Mesma baixa",
    )
    assert len(api.get(BASE + "finance")["titles"]) == 1 and len(api.get(BASE + "finance")["entries"]) == 1


def test_scoped_teacher_request_and_cost_snapshot(api):
    school = api.school["id"]
    catalog = api.catalogs()
    group = catalog["group"]["id"]
    teacher = login(api, person(api, "Docente fictícia"), "teacher")
    me = api.client.get("/api/v1/auth/me", headers=teacher).json()
    api.post(
        "/teacher-assignments",
        {"teacher_user_id": me["id"], "class_group_id": group, "subject_name": "Ciências"},
    )
    p = product(api, "Argila", cost=275)["id"]
    a = location(api, "Oficina")
    path = "/api/v1/teacher/schools/" + school + "/supply-requests"
    form = dict(
        key=key(), description="Argila", class_id=group, location_id=a, quantity=2, reason="Aula de modelagem"
    )
    assert api.client.get(path, headers=teacher).json() == []
    assert api.client.post(path, json=form, headers=teacher).status_code == 403
    post(api, "teacher-request-access", location_id=a, teachers=[me["id"]])
    assert api.client.get(path, headers=teacher).json() == [{"id": a, "name": "Oficina"}]
    assert api.client.post(path, json=dict(form, class_id=key()), headers=teacher).status_code == 403
    response = api.client.post(path, json=form, headers=teacher)
    assert response.status_code == 201, response.text
    demand = response.json()["id"]
    assert api.client.post(path, json=form, headers=teacher).json()["id"] == demand
    assert api.get(BASE + "stock")["balances"] == []
    post(api, "stock-valuation", method="Custo de referência")
    move = dict(product_id=p, location_id=a, quantity=2, reason="Separação")
    post(api, "stock-movements", 201, kind="entrada", **move)
    assert api.get(BASE + "stock")["movements"][0]["unit_cost"] == 275
    post(api, "stock-movements", 201, kind="requisição", request_id=demand, class_id=group, **move)
    result = api.get(BASE + "stock")
    assert result["demands"] == [] and result["balances"][0]["reserved"] == 2000
    post(api, "stock-valuation", method="Sem valorização")
    assert all("unit_cost" not in m for m in api.get(BASE + "stock")["movements"])


def test_supply_list_targets_overlap_and_personal_use(api, client, admin):
    from conftest import API
    c = api.catalogs(capacity=4)
    group = c["group"]
    peer_group = api.post("/class-groups", dict(name="3º B", unit_id=c["unit"]["id"],
        academic_year_id=c["year"]["id"], grade_id=c["grade"]["id"], shift_id=c["shift"]["id"], capacity=3))
    a, b, peer, draft = [api.student(n)["id"] for n in ("Aluno A", "Aluno B", "Aluno da outra turma", "Sem matrícula efetiva")]
    for sid, g in [(a, group), (b, group), (peer, peer_group)]:
        api.guardian({"id": sid}, "Responsável " + sid)
        api.move(api.enroll({"id": sid}, g), "activate")
    api.enroll({"id": draft}, group)
    product_id = product(api, "Estojo do aluno")["id"]
    common = dict(name="Conferência", year_id=c["year"]["id"], period="Março",
                  items=[dict(product_id=product_id, quantity=3)])
    grade, turma, individual = [post(api, "lists", 201, **common, **target)["id"] for target in (
        dict(grade_id=c["grade"]["id"]), dict(class_id=group["id"]), dict(student_id=a))]
    for ident in (grade, turma, individual):
        post(api, "list-publications", list_id=ident)
    post(api, "lists", 422, **common, student_id=draft)
    post(api, "lists", 422, **common, student_id=a, class_id=group["id"])
    def check(sid):
        return {r["id"]:r for r in api.get(BASE+"students/"+sid+"/lists")}
    company = api.client.get("/api/v1/companies", headers=admin).json()[0]["id"]
    school = client.post("/api/v1/schools", headers=admin, json=dict(company_id=company,name="Outro colégio")).json()
    foreign = API(client,admin,school).student("Aluno externo")["id"]
    post(api,"lists",404,**common,student_id=foreign)
    assert set(check(a)) == {grade, turma, individual}
    assert set(check(b)) == {grade, turma}
    assert set(check(peer)) == {grade}
    assert not check(draft)
    assert check(a)[individual]["audience"] == dict(kind="Aluno", name="Aluno A", year="2026")
    opts = api.get(BASE+"options/alunos?year_id="+c["year"]["id"])
    assert {r["id"] for r in opts} == {a, b, peer}
    selected = api.call("GET", BASE + "options/alunos", params={
        "year_id": c["year"]["id"], "selected_id": [a, draft, foreign],
    })
    assert [item["id"] for item in selected] == [a]
    payload = dict(list_id=individual, student_id=a, product_id=product_id, day=TODAY, reason="Conferência")
    post(api, "deliveries", 409, **dict(payload, student_id=b), quantity=1, kind="entrega")
    receipt = post(api, "deliveries", 201, **payload, quantity=2, kind="entrega")
    used = post(api, "deliveries", 201, **payload, quantity=1, kind="uso pelo aluno")
    post(api, "deliveries", 409, **payload, quantity=2, kind="uso pelo aluno")
    post(api, "deliveries", 201, **payload, quantity=1, kind="dispensa")
    row = check(a)[individual]["items"][0]
    assert (row["received"], row["consumed"], row["custody"], row["pending"], row["waived"]) == (2000,1000,1000,0,1000)
    assert check(a)[turma]["items"][0]["pending"] == 3000
    assert check(a)[grade]["items"][0]["history"] == []
    post(api, "delivery-corrections", 409, id=receipt["id"], day=TODAY, reason="Uso posterior")
    post(api, "delivery-corrections", id=used["id"], day=TODAY, reason="Ajuste do consumo")
    assert check(a)[individual]["items"][0]["custody"] == 2000
    assert api.get(BASE+"stock")["balances"] == []

def test_options_preserve_links_outside_search_page(api):
    route = BASE + "options/pessoas"
    ids = [person(api, f"Fornecedor {i:03}") for i in range(52)]
    assert len(api.get(route)) == 50
    assert ids[-1] not in {row["id"] for row in api.get(route)}
    matches = api.call("GET", route, params={"selected_id": ids[1:]})
    assert [item["id"] for item in matches] == ids[1:]
    assert matches[-1]["name"] == "Fornecedor 051"
    api.call("GET", route, params={"selected_id": ids * 2}, expect=422)

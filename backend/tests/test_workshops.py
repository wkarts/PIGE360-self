"""Aceite das atividades. Todos os cadastros são locais à escola descartável do teste."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import models as m
from app.db import SessionLocal, now
from app.main import app
from app.portal_access import today
from app.workshop_models import ActivityBill, Attendance, Registration, Seat
from conftest import PASSWORD

BASE = "/workshops"


def create(api, resource, name, **cfg):
    return api.post(BASE + "/catalog/" + resource, dict(name=name, **cfg))


def group(api, label, type_id, begin="14:00", finish="15:00", capacity=10, **overrides):
    activity = create(api, "activities", label, type_id=type_id)
    cfg = dict(
        activity_id=activity["id"],
        starts=today().isoformat(),
        ends=(today() + timedelta(days=2)).isoformat(),
        weekdays=list(range(7)),
        begin=begin,
        finish=finish,
        location="Sala fictícia",
        capacity=capacity,
    )
    return create(api, "groups", label + " A", **dict(cfg, **overrides))


def choice(name, groups, minimum=1, maximum=1, container=False):
    return dict(
        name=name, groups=[g["id"] for g in groups], minimum=minimum, maximum=maximum, container=container
    )


def offer(api, name, groups, **cfg):
    config = dict(
        starts=today().isoformat(),
        ends=(today() + timedelta(days=5)).isoformat(),
        kind="oficina",
        groups=groups,
    )
    return create(api, "offers", name, **dict(config, **cfg))


def campaign(api, offers):
    return create(
        api,
        "campaigns",
        "Programa de teste",
        offers=[o["id"] for o in offers],
        starts=today().isoformat(),
        ends=(today() + timedelta(days=2)).isoformat(),
    )


def view(api, ident):
    return next(x["offer"] for x in api.get(BASE + "/catalog")["items"] if x["id"] == ident)


def family(api, suffix):
    child = api.student("Estudante " + suffix)
    return child, api.guardian(child, "Familiar " + suffix)


def order(api, off, groups, child, guardian, **cfg):
    return dict(
        client_key=str(uuid4()),
        offer_id=off["id"],
        groups=[g["id"] for g in groups],
        student_id=child["id"],
        guardian_id=guardian["id"],
        accepted=True,
        revision=view(api, off["id"])["revision"],
        **cfg,
    )


def account(api, person_id, role):
    email = "atividade-" + uuid4().hex + "@example.com"
    api.post(
        "/users", dict(name="Acesso " + role, email=email, password=PASSWORD, role=role, person_id=person_id)
    )
    login = api.client.post("/api/v1/auth/login", json=dict(email=email, password=PASSWORD))
    assert login.status_code == 200, login.text
    return {"Authorization": "Bearer " + login.json()["access_token"], "X-School-Id": api.school["id"]}


def tables(db, sid):
    return [
        db.scalar(select(func.count()).select_from(model).where(model.school_id == sid))
        for model in (m.Enrollment, m.BankCharge, m.SchoolDiary, m.TeacherProfile)
    ]


def test_family_teacher_and_counter(api):
    sid = api.school["id"]
    catalog = api.get(BASE + "/catalog")
    assert catalog["items"] == [] and catalog["instructors"] == [] and api.get(BASE + "/registrations") == []
    with SessionLocal() as db:
        initial = tables(db, sid)
    typ = create(api, "types", "Oficina")
    music = group(api, "Música", typ["id"])
    karate = group(api, "Karatê", typ["id"], begin="15:00", finish="16:00")
    stay = group(api, "Permanência", typ["id"], begin="13:00", finish="17:00")
    core = choice("Incluído", [stay], container=True)
    gold = offer(
        api,
        "Gold",
        [core, choice("Uma oficina", [music, karate])],
        kind="combo",
        price=59000,
        frequency="mensal",
        disclose=True,
        term="Termo versão um",
    )
    platinum = offer(
        api, "Platinum", [core, choice("Duas oficinas", [music, karate], 2, 2)], kind="combo", price=69000
    )
    basic = offer(api, "Essencial", [core], price=48000)
    single = offer(api, "Música avulsa", [choice("Música", [music])], price=14000)
    daily = offer(api, "Diária", [core], kind="diária", price=3000, frequency="por data")
    camp = campaign(api, [basic, gold, platinum, single, daily])
    public = "/api/v1/family/workshop-campaigns/" + camp["id"]
    assert api.client.get(public).status_code == 404
    child, guardian = family(api, "Balcão")
    internal = order(api, gold, [stay, music], child, guardian)
    internal_result = api.post(BASE + "/registrations", internal)
    decide = BASE + "/registrations/" + internal_result["id"] + "/decision"
    api.post(
        decide,
        dict(status="confirmada", version=internal_result["version"], reason="Conferido no balcão"),
        200,
    )
    assert api.client.get(public).status_code == 404
    child, guardian = family(api, "Portal")
    headers = account(api, guardian["id"], "guardian")
    student_headers = account(api, child["person"]["id"], "student")
    family_url = "/api/v1/family/students/" + child["id"] + "/workshops"
    data = order(api, gold, [stay, music], child, guardian, campaign_id=camp["id"])
    assert api.client.post(family_url, json=data, headers=headers).status_code == 404
    publish = BASE + "/campaigns/" + camp["id"] + "/publish?version=1"
    assert api.post(publish, {}, 200)["url"]
    assert len(api.client.get(public).json()["offers"]) == 5
    assert api.get(BASE + "/campaigns/" + camp["id"] + "/qr").content.startswith(b"\x89PNG")
    for groups in ([stay], [stay, music, karate]):
        invalid = dict(data, groups=[g["id"] for g in groups])
        assert api.client.post(family_url, json=invalid, headers=headers).status_code == 422
    incomplete = order(api, platinum, [stay, music], child, guardian, campaign_id=camp["id"])
    assert api.client.post(family_url, json=incomplete, headers=headers).status_code == 422
    resp = api.client.post(family_url, json=data, headers=headers)
    assert resp.status_code == 201, resp.text
    reg = resp.json()
    assert api.client.post(family_url, json=data, headers=headers).json() == reg
    assert reg["status"] == "solicitada"
    api.post(
        BASE + "/registrations/" + reg["id"] + "/decision",
        dict(version=reg["version"], reason="Aprovada", status="confirmada"),
        200,
    )
    own = api.client.get(family_url, headers=headers).json()
    assert own["registrations"][0]["price"] == 59000 and own["registrations"][0]["bills"] == []
    assert len(own["agenda"]) == 6 and not own["agenda"][0]["instructors"]
    assert api.client.get(family_url, headers=student_headers).json()["registrations"] == []
    changed = api.call(
        "PUT",
        BASE + "/catalog/offers/" + gold["id"],
        dict(gold["config"], name=gold["name"], version=gold["version"], price=10000, term="Revisado"),
    )
    assert changed["version"] == 2 and api.client.get(public).status_code == 409
    saved = api.client.get(family_url, headers=headers).json()["registrations"][0]
    assert (saved["price"], saved["term"]) == (59000, "Termo versão um")
    old = api.post("/persons", {"name": "Profissional Um"})
    new = api.post("/persons", {"name": "Profissional Dois"})
    teachers = [account(api, p["id"], "instructor") for p in (old, new)]
    assign = BASE + "/groups/" + music["id"] + "/instructors"
    incumbent = api.post(
        assign,
        {
            "person_id": old["id"],
            "role": "titular",
            "starts": today().isoformat(),
            "reason": "Primeiro vínculo",
        },
    )
    route = "/api/v1/teacher/schools/" + sid + "/workshops"
    end = (today() + timedelta(days=2)).isoformat()
    schedule = route + "/agenda?first=" + today().isoformat() + "&last=" + end
    lessons = api.client.get(schedule, headers=teachers[0]).json()
    assert len(lessons) == 3
    for l in lessons:
        assert l["group_id"] == music["id"]
    roster = route + "/lessons/" + lessons[0]["id"]
    items = api.client.get(roster, headers=teachers[0]).json()
    assert len(items) == 2 and all("price" not in i and "offer_id" not in i for i in items)
    assert api.client.get(roster, headers=teachers[1]).status_code == 403
    mark = dict(registration_id=reg["id"], mark="presente", note="Participou", version=0)
    assert api.client.put(roster, headers=teachers[0], json=mark).status_code == 200
    assert api.client.put(roster, headers=teachers[0], json=mark).status_code == 409
    api.post(
        assign,
        dict(
            person_id=new["id"],
            role="titular",
            starts=(today() + timedelta(days=1)).isoformat(),
            replace_id=incumbent["id"],
            reason="Nova titularidade",
        ),
    )
    assert len(api.client.get(schedule, headers=teachers[0]).json()) == 1
    assert len(api.client.get(schedule, headers=teachers[1]).json()) == 2
    assert (
        api.client.put(route + "/lessons/" + lessons[1]["id"], headers=teachers[0], json=mark).status_code
        == 403
    )
    assert api.client.get(api.base + "/enrollments", headers=teachers[0]).status_code == 403
    assert (
        api.client.get("/api/v1/teacher/schools/" + sid + "/diaries", headers=teachers[1]).status_code == 403
    )
    assert any(
        a["presence"] == "presente" for a in api.client.get(family_url, headers=headers).json()["agenda"]
    )
    assert any(r["mark"] == "presente" for r in api.get(BASE + "/lessons/" + lessons[0]["id"]))
    outsider, _ = family(api, "Outro vínculo")
    assert (
        api.client.get(
            "/api/v1/family/students/" + outsider["id"] + "/workshops", headers=headers
        ).status_code
        == 404
    )
    with SessionLocal() as db:
        attendance = db.scalar(select(Attendance).where(Attendance.registration_id == reg["id"]))
        assert db.get(m.User, attendance.author_id).person_id == old["id"]
        assert tables(db, sid) == initial


def test_last_seat_combo_and_expiry(api):
    typ = create(api, "types", "Atividade")
    left = group(api, "Livre", typ["id"], capacity=4)
    right = group(api, "Última", typ["id"], begin="16:00", finish="17:00", capacity=1)
    single = offer(api, "Avulsa", [choice("Única", [right])], on_submit="confirmada")
    combo = offer(api, "Duas", [choice("Duas", [left, right], 2, 2)], kind="combo", on_submit="confirmada")
    first = order(api, single, [right], *family(api, "A"))
    second = order(api, combo, [left, right], *family(api, "B"))
    ready = Barrier(2)

    def concurrent(payload):
        with TestClient(app) as client:
            ready.wait(timeout=10)
            return client.post(api.base + BASE + "/registrations", headers=api.headers, json=payload)

    with ThreadPoolExecutor(max_workers=2) as pool:
        replies = list(pool.map(concurrent, [first, second]))
    assert sorted(r.status_code for r in replies) == [201, 409], [r.text for r in replies]
    with SessionLocal() as db:
        regs = list(db.scalars(select(Registration).where(Registration.school_id == api.school["id"])))
        assert len(regs) == 1
        count = db.scalar(select(func.count()).select_from(Seat).where(Seat.registration_id == regs[0].id))
        assert count == (3 if regs[0].offer_id == single["id"] else 6)
    winner = next(r.json() for r in replies if r.status_code == 201)
    api.post(
        BASE + "/registrations/" + winner["id"] + "/decision",
        dict(version=winner["version"], status="cancelada", reason="Liberar vagas"),
        200,
    )
    hold = offer(api, "Reserva", [choice("Turma", [right])], on_submit="reservada", hold_minutes=2)
    reserved = api.post(BASE + "/registrations", order(api, hold, [right], *family(api, "C")))
    with SessionLocal.begin() as db:
        db.get(Registration, reserved["id"]).expires = now() - timedelta(seconds=1)
    api.post(
        BASE + "/registrations/" + reserved["id"] + "/decision",
        dict(version=reserved["version"], status="confirmada", reason="Retorno tardio"),
        409,
    )
    result = api.post(BASE + "/registrations", order(api, combo, [left, right], *family(api, "D")))
    assert result["status"] == "confirmada"


def test_calendar_external_shared_capacity_and_collection(api):
    typ = create(api, "types", "Recreação")
    space = create(api, "spaces", "Pátio", capacity=1)
    a = group(api, "Mensalista", typ["id"], space_id=space["id"])
    b = group(api, "Diarista", typ["id"], space_id=space["id"])
    monthly = offer(api, "Mensal", [choice("Pátio", [a])], on_submit="confirmada", frequency="mensal")
    daily = offer(
        api,
        "Passe",
        [choice("Data", [b])],
        kind="diária",
        frequency="por data",
        on_submit="confirmada",
        waitlist=True,
        audience="aberto",
    )
    child, guardian = family(api, "Titular")
    reg = api.post(BASE + "/registrations", order(api, monthly, [a], child, guardian))
    group_url = api.base + BASE + "/catalog/groups/" + a["id"]
    change = dict(a["config"], name=a["name"], version=a["version"], capacity=1)
    assert api.client.put(group_url, headers=api.headers, json=change).status_code == 200
    change.update(version=a["version"] + 1, capacities={today().isoformat(): 0})
    assert api.client.put(group_url, headers=api.headers, json=change).status_code == 409
    assert view(api, monthly["id"])["price"] is None
    api.post(
        BASE + "/registrations/" + reg["id"] + "/invoice",
        dict(due=today().isoformat(), client_id=1, connection_id="sandbox"),
        409,
    )
    other = order(api, daily, [b], *family(api, "Espera"), day=today().isoformat())
    assert api.post(BASE + "/registrations", other)["status"] == "espera"
    camp = campaign(api, [daily])
    api.post(BASE + "/campaigns/" + camp["id"] + "/publish?version=1", {}, 200)
    url = "/api/v1/family/workshop-campaigns/" + camp["id"] + "/external"
    data = dict(
        other,
        client_key=str(uuid4()),
        campaign_id=camp["id"],
        student_id=None,
        guardian_id=None,
        external=dict(
            name="Criança externa",
            birth_date="2019-01-01",
            guardian="Responsável externo",
            contact="teste@example.com",
        ),
    )
    resp = api.client.post(url, headers={"X-CSRF-Protection": "1"}, json=data)
    assert resp.status_code == 201 and resp.json()["status"] == "solicitada", resp.text
    with SessionLocal() as db:
        assert not db.scalar(select(ActivityBill.id).where(ActivityBill.school_id == api.school["id"]))
    api.post(BASE + "/campaigns/" + camp["id"] + "/pause?version=2", {}, 200)
    assert api.client.get(url.removesuffix("/external")).status_code == 404


def test_financial_approval_and_atomic_transfer(api, monkeypatch):
    from test_crm_bridge import configured
    from app.crm_bridge_models import CRMBridgeRequest

    configured(api, monkeypatch)
    typ = create(api, "types", "Esporte")
    source = group(api, "Origem", typ["id"], capacity=2)
    target = group(api, "Destino", typ["id"], capacity=1)
    # Outra turma da mesma atividade, sem duplicar o cadastro de atividade.
    alternate = create(
        api, "groups", "Outro horário", **dict(source["config"], begin="16:00", finish="17:00", capacity=1)
    )
    options = [choice("Uma turma", [source, alternate, target])]
    off = offer(
        api,
        "Plano mensal",
        options,
        frequency="mensal",
        billing="crm",
        price=14000,
        disclose=True,
        on_submit="reservada",
        require_paid=True,
    )
    child, guardian = family(api, "Mensal")
    original = api.post(BASE + "/registrations", order(api, off, [source], child, guardian))
    admin_path = BASE + "/registrations/" + original["id"]
    api.post(
        admin_path + "/decision",
        dict(version=original["version"], status="confirmada", reason="Ainda sem pagamento"),
        409,
    )
    api.post(BASE + "/registrations", order(api, off, [alternate], *family(api, "Lotação")))
    api.post(
        admin_path + "/transfer",
        dict(version=original["version"], groups=[alternate["id"]], reason="Destino cheio"),
        409,
    )
    reg = next(r for r in api.get(BASE + "/registrations") if r["id"] == original["id"])
    assert reg["groups"] == [source["id"]] and reg["bills"] == []
    data = dict(
        version=original["version"],
        kind="desconto",
        amount=12000,
        starts=today().isoformat(),
        reason="Aprovação fictícia",
    )
    agreed = api.post(admin_path + "/condition", data, 200)
    bill = dict(connection_id="test", client_id=17, due=today().isoformat())
    issued = api.post(admin_path + "/invoice", bill, 202)
    assert api.post(admin_path + "/invoice", bill, 202)["id"] == issued["id"]
    with SessionLocal() as db:
        b = db.scalars(select(ActivityBill).where(ActivityBill.registration_id == original["id"])).one()
        native = db.get(m.BankCharge, b.charge_id)
        assert native.amount == 120 and native.enrollment_id is None and not native.required_for_enrollment
        assert (
            db.scalar(
                select(func.count())
                .select_from(CRMBridgeRequest)
                .where(CRMBridgeRequest.charge_id == b.charge_id)
            )
            == 1
        )
    headers = account(api, guardian["id"], "guardian")
    money = api.client.get("/api/v1/family/students/" + child["id"] + "/charges", headers=headers).json()
    assert any(r["id"] == issued["charge_id"] for r in money["items"])
    # Expiração da reserva e recebimento posterior exigem nova decisão e lotação.
    with SessionLocal.begin() as db:
        db.get(Registration, original["id"]).expires = now() - timedelta(minutes=1)
        db.get(m.BankCharge, issued["charge_id"]).status = "received_external"
    api.post(
        admin_path + "/decision",
        dict(version=agreed["version"], status="confirmada", reason="Retorno tardio"),
        409,
    )
    reviewed = api.post(
        admin_path + "/decision",
        dict(version=agreed["version"], status="reservada", reason="Revisão de vaga"),
        200,
    )
    api.post(
        admin_path + "/decision",
        dict(version=reviewed["version"], status="confirmada", reason="Aprovação"),
        200,
    )


def test_later_charge_and_selection_by_activity(api, monkeypatch):
    from test_crm_bridge import configured

    configured(api, monkeypatch)
    typ = create(api, "types", "Oficina")
    first = group(api, "Canto", typ["id"])
    second = group(api, "Violão", typ["id"], begin="15:00", finish="16:00")
    off = offer(
        api,
        "Avulsas",
        [choice("Uma ou duas", [first, second], 1, 2)],
        price=14000,
        per_activity=True,
        disclose=True,
    )
    child, guardian = family(api, "Escolhas")
    registration = api.post(BASE + "/registrations", order(api, off, [first, second], child, guardian))
    path = BASE + "/registrations/" + registration["id"]
    stored = api.get(BASE + "/registrations")[0]
    assert stored["price"] == 28000 and stored["bills"] == [] and stored["condition"] is None
    assert api.get(path + "/receipt").content.startswith(b"%PDF")
    api.post(
        path + "/approve-billing",
        dict(version=registration["version"], amount=28000, reason="Autorização posterior da entidade"),
        200,
    )
    assert api.get(BASE + "/registrations")[0]["bills"] == []
    api.post(path + "/invoice", dict(connection_id="test", client_id=17, due=today().isoformat()), 202)
    stored = api.get(BASE + "/registrations")[0]
    assert len(stored["bills"]) == 1 and float(stored["bills"][0]["amount"]) == 280


def test_private_scope_poster_and_snapshot(api):
    from io import BytesIO
    from PIL import Image
    from conftest import API

    typ = create(api, "types", "Oficina")
    g = group(api, "Espaço", typ["id"])
    off = offer(api, "Oficina sem preço", [choice("Incluso", [g])], changes=True)
    camp = campaign(api, [off])
    # Mesmo um operador com acesso às duas unidades não pode misturar identificadores.
    other = api.client.get("/api/v1/schools", headers=api.headers).json()
    another = next(school for school in other if school["id"] != api.school["id"])
    foreign = API(api.client, api.headers, another)
    foreign.call("GET", BASE + "/campaigns/" + camp["id"] + "/preview", expect=404)
    foreign.post(BASE + "/catalog/activities", {"type_id": typ["id"], "name": "Inválida"}, 404)
    png = BytesIO()
    Image.new("RGB", (5, 5)).save(png, "PNG")
    attachment = api.client.post(
        api.base + BASE + "/posters",
        files={"file": ("teste.png", png.getvalue(), "image/png")},
        headers=api.headers,
    )
    assert attachment.status_code == 201, attachment.text
    revised = api.call(
        "PUT",
        BASE + "/catalog/campaigns/" + camp["id"],
        dict(camp["config"], name=camp["name"], version=1, poster_file=attachment.json()["id"]),
    )
    url = "/api/v1/family/workshop-campaigns/" + camp["id"]
    assert api.client.get(url + "/poster").status_code == 404
    api.post(BASE + "/campaigns/" + camp["id"] + "/publish?version=" + str(revised["version"]), {}, 200)
    assert api.client.get(url + "/poster").headers["content-type"] == "image/jpeg"
    assert api.client.get(url).json()["offers"][0]["price"] is None
    child, guardian = family(api, "Sem valor")
    headers = account(api, guardian["id"], "guardian")
    public = "/api/v1/family/students/" + child["id"] + "/workshops"
    reg = api.client.post(
        public, json=order(api, off, [g], child, guardian, campaign_id=camp["id"]), headers=headers
    )
    assert reg.status_code == 201
    r = reg.json()
    assert (
        api.client.post(
            public + "/" + r["id"] + "/change",
            headers=headers,
            json=dict(action="cancelamento", reason="Pedido fictício"),
        ).status_code
        == 200
    )
    assert api.client.get(public + "/" + r["id"] + "/receipt", headers=headers).content.startswith(b"%PDF")
    own = api.client.get(public, headers=headers).json()["registrations"][0]
    req = own["requests"][0]
    assert (req["action"], req["status"]) == ("cancelamento", "pendente")
    path = BASE + "/registrations/" + r["id"]
    # A decisão avulsa não responde pedidos sem vínculo explícito.
    decision = dict(version=r["version"], status="confirmada", reason="Nota restrita da Secretaria")
    api.post(path + "/decision", dict(decision, request_id=req["id"]), 422)
    updated = api.post(path + "/decision", decision, 200)
    own = api.client.get(public, headers=headers).json()["registrations"][0]
    assert own["requests"][0]["status"] == "pendente" and "Nota restrita" not in str(own)
    assert api.client.post(public + "/" + r["id"] + "/change", headers=headers,
                           json=dict(action="troca", reason="Segundo pedido")).status_code == 200
    requests = api.client.get(public, headers=headers).json()["registrations"][0]["requests"]
    swap = next(x for x in requests if x["action"] == "troca")
    decline = path + "/requests/" + swap["id"] + "/decline"
    decision = dict(version=updated["version"], reason="Parecer privado")
    next_version = api.post(decline, decision, 200)["version"]
    api.post(decline, dict(decision, version=next_version), 409)
    decision = dict(version=next_version, reason="Autorização interna", status="cancelada", request_id=req["id"])
    api.post(path + "/decision", dict(decision, request_id=swap["id"]), 409)
    api.post(path + "/decision", decision, 200)
    own = api.client.get(public, headers=headers).json()["registrations"][0]
    assert {x["id"]:x["status"] for x in own["requests"]} == {req["id"]:"aprovada", swap["id"]:"indeferida"}
    assert "Parecer privado" not in str(own) and "Autorização interna" not in str(own)
    assert [x["status"] for x in own["movements"]] == ["confirmada", "cancelada"]
    assert own["bills"] == [] and own["price"] is None and own["condition"] is None


def test_linked_change_preserves_place_and_only_answers_its_own_request(api):
    typ = create(api, "types", "Esporte")
    home = group(api, "Grupo de origem", typ["id"])
    other = create(api, "groups", "Outro horário", **dict(home["config"], begin="16:00", finish="17:00", capacity=1))
    off = offer(api, "Esporte em dois horários", [choice("Uma turma", [home, other])], changes=True, on_submit="confirmada")
    child, guardian = family(api, "Pedido da família")
    reg = api.post(BASE + "/registrations", order(api, off, [home], child, guardian))
    second = api.post(BASE + "/registrations", order(api, off, [other], *family(api, "Outra família")))
    headers = account(api, guardian["id"], "guardian")
    public = "/api/v1/family/students/" + child["id"] + "/workshops"
    assert api.client.post(public + "/" + reg["id"] + "/change", headers=headers,
                           json=dict(action="troca", reason="Mudança de horário")).status_code == 200
    req = api.client.get(public, headers=headers).json()["registrations"][0]["requests"][0]["id"]
    path = BASE + "/registrations/"
    move = dict(version=reg["version"], groups=[other["id"]], request_id=req, reason="Parecer interno")
    api.post(path + second["id"] + "/transfer", dict(move, version=second["version"]), 404)
    api.post(path + reg["id"] + "/transfer", move, 409)
    before = api.client.get(public, headers=headers).json()["registrations"][0]
    assert before["groups"] == [home["id"]] and before["requests"][0]["status"] == "pendente"
    api.post(path + second["id"] + "/decision", dict(version=second["version"], status="cancelada", reason="Liberar vaga fictícia"), 200)
    api.post(path + reg["id"] + "/transfer", move, 200)
    after = api.client.get(public, headers=headers).json()["registrations"][0]
    assert after["groups"] == [other["id"]] and after["requests"][0]["status"] == "aprovada"
    assert "Parecer interno" not in str(after)


def test_upgrade_preserves_existing_and_restart_is_empty(tmp_path, monkeypatch):
    from alembic import command
    from alembic.config import Config
    from sqlalchemy import create_engine, inspect, text
    from sqlalchemy.orm import Session
    from app.config import settings
    from conftest import ROOT

    url = "sqlite:///" + str(tmp_path / "upgrade.db")
    monkeypatch.setattr(settings(), "database_url", url)
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    command.upgrade(cfg, "0076_educacenso_revisions")
    engine = create_engine(url)
    with Session(engine) as db:
        company = m.Company(name="Instituição preexistente")
        db.add(company)
        db.flush()
        school = m.School(company_id=company.id, name="Unidade preexistente")
        db.add(school)
        db.flush()
        person = m.Person(school_id=school.id, name="Pessoa preexistente")
        db.add(person)
        db.flush()
        user = m.User(
            name=person.name,
            person_id=person.id,
            role="teacher",
            email="legado@example.com",
            password_hash="indisponível",
        )
        db.add(user)
        db.flush()
        keys = user.id, school.id
        db.add(m.SchoolAccess(user_id=user.id, school_id=school.id))
        db.commit()
    command.upgrade(cfg, "head")
    command.upgrade(cfg, "head")
    with Session(engine) as db:
        tables = [t for t in inspect(engine).get_table_names() if t.startswith("workshop_")]
        assert len(tables) == 7
        assert all(db.scalar(text(f"SELECT COUNT(*) FROM {t}")) == 0 for t in tables)
        assert db.get(m.SchoolAccess, keys).active and db.get(m.User, keys[0]).role == "teacher"
        assert not db.execute(text("PRAGMA foreign_key_check")).first()
    engine.dispose()


def test_explicit_offer_benefit_and_settlement(api, monkeypatch):
    from test_crm_bridge import configured

    configured(api, monkeypatch)
    typ = create(api, "types", "Artes")
    grp = group(api, "Pintura", typ["id"])
    benefit = dict(
        kind="bolsa", amount=7000, starts=today().isoformat(), reason="Aprovação fictícia da entidade"
    )
    off = offer(
        api,
        "Ateliê",
        [choice("Oficina", [grp])],
        price=14000,
        billing="crm",
        disclose=True,
        benefit=benefit,
        settlement="proporcionalidade",
        on_submit="confirmada",
    )
    reg = api.post(BASE + "/registrations", order(api, off, [grp], *family(api, "Ateliê")))
    path = BASE + "/registrations/" + reg["id"]
    api.post(path + "/invoice", dict(connection_id="test", client_id=17, due=today().isoformat()), 202)
    before = api.get(BASE + "/registrations")[0]
    assert float(before["bills"][0]["amount"]) == 70
    cancelled = api.post(
        path + "/decision", dict(version=reg["version"], status="cancelada", reason="Encerrado"), 200
    )
    assert api.get(BASE + "/registrations")[0]["financial_review"]["policy"] == "proporcionalidade"
    api.post(path + "/invoice", dict(connection_id="test", client_id=17, due=today().isoformat()), 409)
    api.post(
        path + "/settlement",
        dict(version=cancelled["version"], amount=3500, reference="CRM-FICTICIO", reason="Acerto conferido"),
        200,
    )
    assert api.get(BASE + "/registrations")[0]["financial_review"]["status"] == "concluída"


def test_five_offers_on_same_public_link_and_all_required_seats(api):
    typ = create(api, "types", "Atividade do programa")
    # Horários sintéticos e capacidades exclusivos desta escola descartável.
    stay = group(api, "Permanência", typ["id"], begin="13:00", finish="17:00", capacity=12)
    names = ["Acompanhamento pedagógico", "English Experience", "Funcional Kids", "Brincadeiras", "Leitura"]
    core = []
    for idx, name in enumerate(names):
        hour = 13 + idx // 3
        minute = (idx % 3) * 15
        core.append(
            group(api, name, typ["id"], begin=f"{hour:02}:{minute:02}", finish=f"{hour:02}:{minute + 15:02}")
        )
    karate = group(api, "Karatê", typ["id"], begin="15:00", finish="16:00")
    music = group(api, "Música", typ["id"], begin="16:00", finish="17:00")
    fixed = [
        choice("Permanência", [stay], container=True),
        choice("Atividades inclusas", core, len(core), len(core)),
    ]
    offers = [
        offer(api, "Essencial", fixed, kind="combo", price=48000, frequency="mensal"),
        offer(
            api,
            "Gold",
            fixed + [choice("Uma oficina", [music, karate])],
            kind="combo",
            price=59000,
            frequency="mensal",
        ),
        offer(
            api,
            "Platinum",
            fixed + [choice("As duas", [music, karate], 2, 2)],
            kind="combo",
            price=69000,
            frequency="mensal",
        ),
        offer(
            api,
            "Avulsas",
            [choice("Oficinas", [music, karate, core[2]], 1, 3)],
            price=14000,
            frequency="mensal",
            per_activity=True,
        ),
        offer(
            api, "Diária", [choice("Permanência", [stay])], kind="diária", frequency="por data", price=3000
        ),
    ]
    camp = campaign(api, offers)
    api.post(BASE + "/campaigns/" + camp["id"] + "/publish?version=1", {}, 200)
    for index, groups in enumerate(
        [[stay, *core], [stay, *core, music], [stay, *core, karate, music], [karate, music], [stay]]
    ):
        child, guardian = family(api, "Plano " + str(index))
        headers = account(api, guardian["id"], "guardian")
        route = "/api/v1/family/students/" + child["id"] + "/workshops"
        req = order(api, offers[index], groups, child, guardian, campaign_id=camp["id"])
        if index == 4:
            req["day"] = today().isoformat()
        response = api.client.post(route, headers=headers, json=req)
        assert response.status_code == 201, response.text
        reg = response.json()
        api.post(
            BASE + "/registrations/" + reg["id"] + "/decision",
            dict(version=reg["version"], status="confirmada", reason="Conferido"),
            200,
        )
        with SessionLocal() as db:
            stored = db.get(Registration, reg["id"])
            assert stored.snapshot["amount"] == [48000, 59000, 69000, 28000, 3000][index]
            assert not db.scalar(select(ActivityBill.id).where(ActivityBill.registration_id == stored.id))
        if index == 1:
            repeated = order(api, offers[3], [core[2]], child, guardian, campaign_id=camp["id"])
            assert api.client.post(route, headers=headers, json=repeated).status_code == 409

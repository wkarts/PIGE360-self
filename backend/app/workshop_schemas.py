from datetime import date, time
from typing import Annotated, Literal
from uuid import UUID
from pydantic import Field, model_validator
from .schemas import Input


Id = Annotated[str, Field(min_length=1, max_length=36)]
Name = Annotated[str, Field(min_length=1, max_length=160)]


class Named(Input):
    name: Name
    version: int | None = None


class Activity(Named):
    type_id: Id
    program_id: Id | None = None


class Space(Named):
    capacity: int = Field(ge=1, le=100000)


class Group(Named):
    activity_id: Id
    starts: date
    ends: date
    weekdays: list[Annotated[int, Field(ge=0, le=6)]] = Field(default_factory=list, max_length=7)
    capacities: dict[date, Annotated[int, Field(ge=0, le=100000)]] = Field(
        default_factory=dict, max_length=730
    )
    extra: list[date] = Field(default_factory=list, max_length=730)
    excluded: list[date] = Field(default_factory=list, max_length=730)
    begin: time
    finish: time
    location: Name
    capacity: int = Field(ge=1, le=100000)
    space_id: Id | None = None
    notice: str = Field(default="", max_length=1000)

    @model_validator(mode="after")
    def valid(self):
        if not 0 <= (self.ends - self.starts).days <= 730 or self.begin >= self.finish:
            raise ValueError("Confira o período (até dois anos) e os horários.")
        if any(not self.starts <= d <= self.ends for d in self.extra + self.excluded + list(self.capacities)):
            raise ValueError("Data excepcional fora do período da turma.")
        return self


class Choice(Input):
    name: Name
    groups: list[Id] = Field(min_length=1, max_length=100)
    minimum: int = Field(ge=0)
    maximum: int = Field(ge=1)
    container: bool = False

    @model_validator(mode="after")
    def bounds(self):
        if not self.minimum <= self.maximum <= len(set(self.groups)):
            raise ValueError("Limites de escolha incompatíveis com as turmas.")
        return self


class Benefit(Input):
    kind: Literal["desconto", "gratuidade", "bolsa", "isenção"]
    amount: int = Field(ge=0)
    starts: date
    ends: date | None = None
    reason: str = Field(min_length=1, max_length=500)

    @model_validator(mode="after")
    def valid(self):
        if (self.ends and self.ends < self.starts) or (
            self.kind in ("gratuidade", "isenção") and self.amount
        ):
            raise ValueError("Confira a vigência e o valor da condição aprovada.")
        return self


class Offer(Named):
    kind: Literal["combo", "oficina", "adicional", "diária"]
    groups: list[Choice] = Field(min_length=1, max_length=50)
    public_text: str = Field(default="", max_length=4000)
    starts: date
    ends: date
    age_min: int | None = Field(default=None, ge=0, le=120)
    age_max: int | None = Field(default=None, ge=0, le=120)
    age_date: date | None = None
    audience: Literal["escolar", "aberto"] = "escolar"
    combinable: bool = True
    term: str = Field(default="", max_length=12000)
    price: int | None = Field(default=None, ge=0, le=9999999999)
    per_activity: bool = False
    disclose: bool = False
    frequency: Literal["única", "mensal", "por data"] = "única"
    benefit: Benefit | None = None
    billing: Literal["coleta", "externo", "crm"] = "coleta"
    issue_stage: Literal["solicitada", "reservada", "confirmada"] = "solicitada"
    require_paid: bool = False
    external_on_submit: Literal["solicitada", "reservada", "confirmada"] = "solicitada"
    on_submit: Literal["solicitada", "reservada", "confirmada"] = "solicitada"
    hold_minutes: int | None = Field(default=None, ge=1, le=525600)
    waitlist: bool = False
    changes: bool = False
    settlement: Literal["análise", "encerramento", "proporcionalidade", "devolução"] = "análise"
    cancellation_policy: str = Field(default="", max_length=2000)

    @model_validator(mode="after")
    def valid(self):
        if self.ends < self.starts or (
            self.age_min is not None and self.age_max is not None and self.age_max < self.age_min
        ):
            raise ValueError("Confira o período e a faixa etária.")
        if self.benefit and (self.billing != "crm" or self.benefit.amount > (self.price or 0)):
            raise ValueError("Confira a política financeira e o valor da condição especial.")
        if self.per_activity and self.kind not in ("oficina", "adicional"):
            raise ValueError("Pacotes e diárias têm preço pela oferta.")
        if self.billing == "crm" and not self.price:
            raise ValueError("A emissão pelo CRM exige valor positivo.")
        if self.require_paid and (
            self.billing != "crm"
            or self.on_submit == "confirmada"
            or (self.audience == "aberto" and self.external_on_submit == "confirmada")
            or self.issue_stage == "confirmada"
        ):
            raise ValueError("A confirmação por pagamento exige cobrança e análise posterior.")
        if self.kind == "diária" and self.frequency != "por data":
            raise ValueError("Configure cobrança única por data para a diária.")
        ids = [g for c in self.groups for g in c.groups]
        if len(ids) != len(set(ids)):
            raise ValueError("Uma turma só pode participar de um grupo de escolha por oferta.")
        return self


class Campaign(Named):
    offers: list[Id] = Field(default_factory=list, max_length=150)
    starts: date
    ends: date
    description: str = Field(default="", max_length=8000)
    poster_file: Id | None = None
    poster: str = Field(default="", max_length=2048, pattern=r"^(https://[^\s]+)?$")

    @model_validator(mode="after")
    def valid(self):
        if self.ends < self.starts:
            raise ValueError("Confira a janela de inscrição.")
        return self


class Assignment(Input):
    person_id: Id
    role: Literal["titular", "auxiliar", "substituto"]
    starts: date
    ends: date | None = None
    replace_id: Id | None = None
    reason: str = Field(min_length=1, max_length=500)


class External(Input):
    name: Name
    birth_date: date
    guardian: Name
    contact: str = Field(min_length=5, max_length=160)


class Order(Input):
    client_key: UUID
    offer_id: Id
    campaign_id: Id | None = None
    student_id: Id | None = None
    guardian_id: Id | None = None
    external: External | None = None
    groups: list[Id] = Field(min_length=1, max_length=100)
    day: date | None = None
    accepted: bool = False
    revision: str = Field(min_length=1, max_length=64)


class Decision(Input):
    request_id: Id | None = None
    status: Literal["reservada", "confirmada", "espera", "cancelada"]
    reason: str = Field(min_length=1, max_length=500)
    version: int


class Mark(Input):
    registration_id: Id
    mark: Literal["presente", "falta", "justificada"]
    note: str = Field(default="", max_length=1000)
    arrived: str = Field(default="", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$|^$")
    departed: str = Field(default="", pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$|^$")
    version: int = Field(ge=0)


class Bill(Input):
    due: date
    connection_id: Id
    client_id: int = Field(ge=1, le=2147483647)

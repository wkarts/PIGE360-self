"""Catálogo único das unidades da escola e validação para uso comercial futuro."""

from decimal import Decimal
from typing import Annotated
from fastapi import APIRouter, Request, Query
from pydantic import Field
from sqlalchemy import select, delete, or_
from .common import audit, output
from .operations_common import attachment_scope, Action, Input, execute, lock, refs
from .operations_models import Product, Barcode, SupplierCode
from .security import Actor, DB, Scope, require, scoped, fail, check_version
from .text_normalization import normalized_name

BASE = "/api/v1/schools/{school_id}/operations"
router = APIRouter(prefix=BASE, tags=["Produtos e materiais"])
Qty = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=3)]
Text = Annotated[str, Field(max_length=160)]
Cost = Annotated[int, Field(ge=0, le=999999999999)]


class Package(Input):
    name: Text
    factor: Qty
    barcode: Text = ""


class Supplier(Input):
    person_id: str
    reference: Text = ""


class ProductInput(Input):
    description: str = Field(min_length=1, max_length=240)
    code: str = Field(default="", max_length=80)
    barcode: str = Field(default="", max_length=80)
    active: bool = True
    for_sale: bool = False
    category: Text = ""
    subcategory: Text = ""
    brand: Text = ""
    manufacturer: Text = ""
    reference: Text = ""
    photo_id: str | None = None
    notes: str = Field(default="", max_length=4000)
    technical: str = Field(default="", max_length=4000)
    unit: Text = ""
    packages: list[Package] = Field(default_factory=list, max_length=50)
    suppliers: list[Supplier] = Field(default_factory=list, max_length=100)
    cost: Cost | None = None
    price: Cost | None = None
    unit_prices: dict[str, Cost] = Field(default_factory=dict, max_length=100)
    stockable: bool = False
    ncm: Text = ""
    cest: Text = ""
    origin: Text = ""
    taxable_gtin: Text = ""
    taxable_unit: Text = ""
    taxable_factor: Qty | None = None
    fiscal_profile: Text = ""
    version: int | None = None


def save_product(db, sid, data, ident=None):
    p = scoped(db, Product, ident, sid) if ident else Product(school_id=sid)
    if ident:
        check_version(p, data.version)
    norm = normalized_name(data.description)
    code = data.code or None
    conflict = Product.normalized == norm
    if code:
        conflict = or_(conflict, Product.code == code)
    if not norm or db.scalar(
        select(Product.id).where(Product.school_id == sid, Product.id != (ident or ""), conflict)
    ):
        fail(409, "Descrição ou código existente. Localize, vincule ou reative o produto.")
    bars = [x for x in [data.barcode, *[v.barcode for v in data.packages]] if x]
    if (
        len(set(bars)) != len(bars)
        or any(len(x) > 80 for x in bars)
        or db.scalar(
            select(Barcode.id).where(
                Barcode.school_id == sid, Barcode.product_id != (ident or ""), Barcode.code.in_(bars)
            )
        )
    ):
        fail(409, "Código de barras atribuído a outro produto ou embalagem.")
    if len(set(v.name for v in data.packages)) != len(data.packages) or any(
        not v.name for v in data.packages
    ):
        fail(422, "Identifique cada embalagem com um nome distinto.")
    attachment_scope(db, sid, data.photo_id, "product")
    for unit in data.unit_prices:
        refs(db, sid, unit_id=unit)
    if data.photo_id:
        refs(db, sid, file_id=data.photo_id)
    supplier_keys = set()
    for v in data.suppliers:
        refs(db, sid, person_id=v.person_id)
        key = (v.person_id, v.reference)
        if v.reference:
            if key in supplier_keys or db.scalar(
                select(SupplierCode.id).where(
                    SupplierCode.school_id == sid,
                    SupplierCode.person_id == v.person_id,
                    SupplierCode.code == v.reference,
                    SupplierCode.product_id != (ident or ""),
                )
            ):
                fail(409, "Referência já vinculada para este fornecedor.")
            supplier_keys.add(key)
    p.description, p.normalized, p.code, p.active, p.for_sale = (
        data.description,
        norm,
        code,
        data.active,
        data.for_sale,
    )
    p.specs = data.model_dump(mode="json", exclude={"description", "code", "active", "for_sale", "version"})
    if ident:
        db.execute(delete(SupplierCode).where(SupplierCode.product_id == ident))
        db.execute(delete(Barcode).where(Barcode.product_id == ident))
        p.version += 1
    db.add(p)
    db.flush()
    db.add_all(
        [
            SupplierCode(school_id=sid, product_id=p.id, person_id=person, code=code)
            for person, code in supplier_keys
        ]
    )
    db.add_all([Barcode(school_id=sid, product_id=p.id, code=b) for b in bars])
    db.flush()
    return p


@router.get("/products")
def products(
    db: DB,
    school: Scope,
    user: Actor,
    q: str = "",
    category: str = "",
    active: bool | None = None,
    for_sale: bool | None = None,
    offset: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
):
    require(user, "materials.read")
    query = select(Product).where(Product.school_id == school.id)
    if q:
        query = query.where(
            or_(
                Product.normalized.contains(normalized_name(q), autoescape=True),
                Product.code == q,
                Product.id.in_(
                    select(Barcode.product_id).where(Barcode.school_id == school.id, Barcode.code == q)
                ),
            )
        )
    if category:
        query = query.where(Product.specs["category"].as_string() == category)
    if active is not None:
        query = query.where(Product.active == active)
    if for_sale is not None:
        query = query.where(Product.for_sale == for_sale)
    return [output(p) for p in db.scalars(query.order_by(Product.normalized).offset(offset).limit(limit))]


@router.post("/products", status_code=201)
def create_product(data: ProductInput, db: DB, user: Actor, school: Scope, request: Request):
    require(user, "materials.catalog")
    lock(db, school.id)
    p = save_product(db, school.id, data)
    audit(db, request, user, "materials.product_created", p, school.id)
    return output(p)


@router.put("/products/{ident}")
def edit_product(ident: str, data: ProductInput, db: DB, user: Actor, school: Scope, request: Request):
    require(user, "materials.catalog")
    lock(db, school.id)
    p = save_product(db, school.id, data, ident)
    audit(db, request, user, "materials.product_updated", p, school.id)
    return output(p)


class ProductImport(Action):
    items: list[ProductInput] = Field(min_length=1, max_length=1000)


@router.post("/product-import")
def import_products(data: ProductImport, db: DB, user: Actor, school: Scope, request: Request):
    require(user, "materials.catalog")
    return execute(
        db,
        school,
        user,
        request,
        "product-import",
        data,
        lambda: {"ids": [save_product(db, school.id, p).id for p in data.items]},
    )


class Selection(Input):
    ids: list[str] = Field(min_length=1, max_length=500)


@router.post("/sale-eligibility")
def eligibility(data: Selection, db: DB, user: Actor, school: Scope):
    require(user, "materials.read")
    for ident in data.ids:
        p = scoped(db, Product, ident, school.id)
        if not p.active or not p.for_sale:
            fail(409, p.description + " não está disponível para venda.")
    return {"eligible": True, "ids": data.ids}


class ProductCsv(Action):
    content: str = Field(min_length=1, max_length=1_000_000)


@router.post("/product-csv")
def product_csv(data: ProductCsv, db: DB, school: Scope, user: Actor, request: Request):
    import csv, io

    require(user, "materials.catalog")

    def run():
        reader = csv.DictReader(io.StringIO(data.content.lstrip("\ufeff")), delimiter=";")
        if not reader.fieldnames or "descricao" not in reader.fieldnames:
            fail(422, "Informe o cabeçalho descricao.")
        ids = []
        for i, row in enumerate(reader, 2):
            if i > 1001 or not row.get("descricao", "").strip():
                fail(422, "Confira a descrição ou reduza o lote a mil produtos.")
            try:
                product = ProductInput(
                    description=row["descricao"],
                    code=row.get("codigo") or "",
                    barcode=row.get("codigo_barras") or "",
                )
            except ValueError:
                fail(422, "Confira os campos da linha " + str(i) + ".")
            ids.append(save_product(db, school.id, product).id)
        if not ids:
            fail(422, "Arquivo sem produtos.")
        return {"ids": ids}

    return execute(db, school, user, request, "product-csv", data, run)

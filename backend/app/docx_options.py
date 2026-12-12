"""Parâmetros de campos do modelo em propriedades OOXML editáveis pelo Word.

Não transportar IDs da instalação, conteúdo preenchido ou dados de assinatura.
A leitura só aceita as chaves ainda presentes no texto e os tipos locais.
"""
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

from lxml import etree as xml
from pydantic import ValidationError

from .contract_fields import FieldOptions
from .docx_layout import archive
from .docx_letterhead import REL
from .security import fail

CUSTOM = 'http://schemas.openxmlformats.org/officeDocument/2006/custom-properties'
VT = 'http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes'
TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types'
PACKAGE = 'http://schemas.openxmlformats.org/package/2006/relationships'
PATH = 'docProps/custom.xml'
KEY = 'PIGE360.campo.'


def field_options(z, names):
    if PATH not in z.namelist():
        return {}
    root = xml.fromstring(z.read(PATH))
    selected = {}
    for prop in root.findall('{' + CUSTOM + '}property'):
        key = prop.get('name', '')
        if not key.startswith(KEY) or key[len(KEY):] not in names:
            continue
        value = prop.findtext('{' + VT + '}lpwstr') or ''
        required, _, kind = value.partition('/')
        if required not in ('obrigatorio', 'opcional'):
            continue
        try:
            opt = FieldOptions(required=required == 'obrigatorio', input_type=kind or None)
        except ValidationError:
            continue
        selected[key[len(KEY):]] = opt.model_dump(exclude_none=True)
    return selected


def add_field_options(content, options):
    if options is None:
        return content
    with archive(content) as z:
        if not options and PATH not in z.namelist():
            return content
        if PATH in z.namelist():
            props = xml.fromstring(z.read(PATH))
            for child in props.findall('{' + CUSTOM + '}property'):
                if child.get('name', '').startswith(KEY):
                    props.remove(child)
        else:
            props = xml.Element('{' + CUSTOM + '}Properties', nsmap={None: CUSTOM, 'vt': VT})
        ids = {p.get('pid') for p in props}
        pid = 2
        for key, opt in options.items():
            while str(pid) in ids:
                pid += 1
            prop = xml.SubElement(props, '{' + CUSTOM + '}property', name=KEY + key,
                                  fmtid='{D5CDD505-2E9C-101B-9397-08002B2CF9AE}', pid=str(pid))
            value = 'obrigatorio' if opt.required else 'opcional'
            xml.SubElement(prop, '{' + VT + '}lpwstr').text = value + '/' + (opt.input_type or '')
            pid += 1
        changes = {PATH: props}
        if PATH not in z.namelist():
            if not {'_rels/.rels', '[Content_Types].xml'} <= set(z.namelist()):
                fail(422, 'O Word não possui os relacionamentos necessários para exportar os parâmetros.')
            rels = xml.fromstring(z.read('_rels/.rels'))
            ids = {r.get('Id') for r in rels}
            index = 1
            while 'rId' + str(index) in ids:
                index += 1
            xml.SubElement(rels, '{' + PACKAGE + '}Relationship', Id='rId' + str(index),
                           Type=REL + '/custom-properties', Target=PATH)
            types = xml.fromstring(z.read('[Content_Types].xml'))
            xml.SubElement(types, '{' + TYPES + '}Override', PartName='/' + PATH,
                           ContentType='application/vnd.openxmlformats-officedocument.custom-properties+xml')
            changes.update({'_rels/.rels': rels, '[Content_Types].xml': types})
        output = BytesIO()
        with ZipFile(output, 'w', ZIP_DEFLATED) as result:
            for item in z.infolist():
                if item.filename not in changes:
                    result.writestr(item.filename, z.read(item))
            for name, node in changes.items():
                result.writestr(name, xml.tostring(node, xml_declaration=True, encoding='UTF-8', standalone=True))
        return output.getvalue()

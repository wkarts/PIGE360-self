"""Timbre integral do Word para uma cópia editável com fundo A4 único."""
from base64 import b64encode
from dataclasses import dataclass
from io import BytesIO
from pathlib import PurePosixPath
import re
from zipfile import ZIP_DEFLATED, ZipFile

from fastapi import HTTPException
from lxml import etree as ET
from PIL import Image

from .documents import validate_upload


REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
NS = {
    'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'wp': 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'r': REL,
}


@dataclass(frozen=True)
class Letterhead:
    content: bytes
    mime: str

    @property
    def url(self) -> str:
        return f'data:{self.mime};base64,' + b64encode(self.content).decode('ascii')

    @property
    def filename(self) -> str:
        return 'timbrado.png' if self.mime == 'image/png' else 'timbrado.jpg'


def _xml(z, part):
    return ET.fromstring(z.read(part), ET.XMLParser(resolve_entities=False, no_network=True))


def _related(z, part, identifier, kind):
    # O DOCX já passou por docx_layout.archive. Consultar apenas relações internas explícitas.
    rels = _xml(z, 'word/_rels/' + PurePosixPath(part).name + '.rels')
    matches = [r for r in rels if r.get('Id') == identifier]
    if len(matches) != 1 or matches[0].get('Type') != REL + '/' + kind:
        return ''
    rel = matches[0]
    if not identifier or rel.get('TargetMode', 'Internal') != 'Internal':
        return ''
    target = rel.get('Target', '')
    return target[1:] if target.startswith('/') else 'word/' + target


def _common_header(z):
    doc = _xml(z, 'word/document.xml')
    sections = doc.findall('.//w:sectPr', NS)
    if not sections:
        return ''
    if 'word/settings.xml' in z.namelist():
        if _xml(z, 'word/settings.xml').find('w:evenAndOddHeaders', NS) is not None:
            return ''
    active = None
    for section in sections:
        # Uma seção sem referência herda o cabeçalho anterior. Não generalizar a primeira página.
        # O Writer também grava referências não utilizadas de primeira e páginas pares.
        refs = [r for r in section.findall('w:headerReference', NS)
                if r.get('{' + NS['w'] + '}type') not in ('first', 'even')]
        if section.find('w:titlePg', NS) is not None or len(refs) > 1:
            return ''
        if refs:
            ref = refs[0]
            key = ref.get('{' + REL + '}id')
            if ref.get('{' + NS['w'] + '}type') != 'default' or (active and active != key):
                return ''
            active = key
        size = section.find('w:pgSz', NS)
        if not active or size is None:
            return ''
        # As dimensões de página do Word estão em vigésimos de ponto.
        for name, twips in [('w', 11906), ('h', 16838)]:
            if abs(int(size.get('{' + NS['w'] + '}' + name, '0')) - twips) > 120:
                return ''
    return _related(z, 'word/document.xml', active, 'header')


def _artwork(z, header):
    if not re.fullmatch(r'word/header\d+\.xml', header):
        return ''
    root = _xml(z, header)
    # Uma marca d'água menor pode coexistir com o papel de página inteira.
    candidates = [target for frame in root.findall('.//wp:anchor', NS)
                  if (target := _page_image(z, header, frame))]
    return candidates[0] if len(candidates) == 1 else ''


def _page_image(z, header, anchor):
    if anchor.get('behindDoc') not in ('1', 'true'):
        return ''
    extent = anchor.find('wp:extent', NS)
    if extent is None or anchor.get('simplePos') in ('true', '1'):
        return ''
    # O Word mede o desenho em EMU. Aceitar pequenos arredondamentos de conversores.
    for position, attribute, mm in [('positionH', 'cx', 210), ('positionV', 'cy', 297)]:
        axis = anchor.find('wp:' + position, NS)
        if axis is None or axis.get('relativeFrom') != 'page':
            return ''
        offset = axis.findtext('wp:posOffset', namespaces=NS)
        if offset is None or abs(int(offset)) > 2 * 36000:
            return ''
        if abs(int(extent.get(attribute, '0')) - mm * 36000) > 3 * 36000:
            return ''
    images = anchor.findall('.//a:blip', NS)
    if len(images) != 1 or len(images[0]) or anchor.find('.//a:srcRect', NS) is not None:
        return ''
    transform = anchor.find('.//a:xfrm', NS)
    if transform is not None and any(transform.get(k) for k in ('rot', 'flipH', 'flipV')):
        return ''
    return _related(z, header, images[0].get('{' + REL + '}embed'), 'image')


def extract_letterhead(z: ZipFile) -> Letterhead | None:
    """Recebe um arquivo já validado. Uma arte ambígua fica apenas no original."""
    try:
        image = _artwork(z, _common_header(z))
        if not re.fullmatch(r'word/media/[^/]+\.(?:png|jpe?g)', image, re.I):
            return None
        if z.getinfo(image).file_size > 2 * 1024 * 1024:
            return None
        data = z.read(image)
        mime = validate_upload(data, image)
        with Image.open(BytesIO(data)) as bitmap:
            if getattr(bitmap, 'is_animated', False) or abs(bitmap.width / bitmap.height - 210 / 297) > .025:
                return None
            bitmap.load()
        return Letterhead(data, mime)
    except (KeyError, ValueError, OSError, HTTPException):
        return None


def writer_watermark(data: bytes) -> bytes:
    """O Writer pode ignorar alphaModFix. Aplicar o alfa só na via temporária do conversor."""
    from .docx_layout import archive
    header = 'word/header1.xml'
    rel_path = 'word/_rels/header1.xml.rels'
    target = 'word/media/pige-watermark.png'
    with archive(data) as z:
        # Adaptar apenas o desenho de fundo gerado pelo editor, sem modificar
        # imagens compartilhadas, o arquivo de origem ou o DOCX para download.
        if (target in z.namelist() or not {header, rel_path, 'word/styles.xml'} <= set(z.namelist())
                or b'PIGE360' not in z.read('word/styles.xml')):
            return data
        root = _xml(z, header)
        effects = root.findall('.//wp:anchor[@behindDoc="1"]//a:blip/a:alphaModFix', NS)
        if len(effects) != 1:
            return data
        effect = effects[0]
        blip = effect.getparent()
        part = _related(z, header, blip.get('{' + REL + '}embed'), 'image')
        amount = effect.get('amt', '')
        if (not re.fullmatch(r'word/media/[^/]+\.(?:png|jpe?g)', part, re.I)
                or part not in z.namelist() or z.getinfo(part).file_size > 512 * 1024
                or not re.fullmatch(r'[0-9]{1,5}', amount)):
            return data
        try:
            with Image.open(BytesIO(z.read(part)), formats=['JPEG', 'PNG']) as original:
                if original.width * original.height > 4_000_000:
                    return data
                bitmap = original.convert('RGBA')
        except (OSError, Image.DecompressionBombError, ValueError):
            return data
        bitmap.putalpha(bitmap.getchannel('A').point(lambda value: value * int(amount) / 100000))
        output = BytesIO()
        bitmap.save(output, 'PNG')
        rels = _xml(z, rel_path)
        key = 'rIdMarcaPige'
        if any(rel.get('Id') == key for rel in rels):
            return data
        ET.SubElement(rels, '{http://schemas.openxmlformats.org/package/2006/relationships}Relationship',
                      Id=key, Type=REL + '/image', Target=target.removeprefix('word/'))
        blip.set('{' + REL + '}embed', key)
        blip.remove(effect)
        changes = {header: ET.tostring(root, encoding='UTF-8'), rel_path: ET.tostring(rels, encoding='UTF-8')}
        result = BytesIO()
        with ZipFile(result, 'w', ZIP_DEFLATED) as doc:
            for item in z.infolist():
                doc.writestr(item.filename, changes.get(item.filename) or z.read(item))
            doc.writestr(target, output.getvalue())
        return result.getvalue()

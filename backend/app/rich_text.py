"""Estilos v1 do editor escolar. O texto oficial continua sendo a fonte de conteúdo."""
from bisect import bisect_right
from html import escape
from pathlib import Path
import re

from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.fonts import ps2tt, tt2ps
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, Paragraph, Spacer


_ALIGN = {'left': TA_LEFT, 'center': TA_CENTER, 'right': TA_RIGHT, 'justify': TA_JUSTIFY}
_FAMILY = {'sans': 'helvetica', 'serif': 'times', 'mono': 'courier'}
_FLAGS = ('bold', 'italic', 'underline')
_RUN_KEYS = {'text', 'font', 'color', 'size', *_FLAGS}
_MARKER = re.compile(r'\{\{[^{}]*\}\}')
_COLOR = re.compile(r'#[0-9A-Fa-f]{6}')
_INVALID = re.compile(r'[\x00-\x08\x0b-\x1f\ud800-\udfff\ufffe\uffff]')
# Medidas do Word em vigésimos de ponto, restritas ao corpo editável.
WORD_LIMITS = {
    'top': (600, 6000), 'bottom': (600, 3200), 'left': (400, 2800), 'right': (400, 2800),
    'line': (20, 1800), 'before': (0, 2400), 'after': (0, 2400), 'indent': (0, 4000),
    'size': (160, 720),
}
_PARAGRAPH_KEYS = {'align', 'runs', 'page_break_before', 'word_layout', 'image'}


def paragraph_text(paragraph: dict) -> str:
    return ''.join(run['text'] for run in paragraph['runs'])


def plain_text(value: dict) -> str:
    return '\n'.join(paragraph_text(p) for p in value['paragraphs'])


def _check(value, *, rendered=False, allow_page_breaks=False, allow_images=False, media_budget=None):
    """Sem HTML, estilos livres ou URLs externas. Apenas contratos admitem imagens validadas."""
    root = {'version', 'paragraphs'}
    allowed = root | ({'page_margins'} if allow_page_breaks else set())
    if allow_images and allow_page_breaks:
        allowed.add('watermark')
    if (not isinstance(value, dict) or not root <= value.keys() <= allowed
            or type(value['version']) is not int or value['version'] != 1):
        raise ValueError('Formato de documento inválido. Use a versão 1 do editor.')
    if 'page_margins' in value:
        margins = value['page_margins']
        if (not isinstance(margins, dict) or margins.keys() != {'top', 'right', 'bottom', 'left'}
                or any(type(v) is not int or not WORD_LIMITS[k][0] <= v <= WORD_LIMITS[k][1]
                       for k, v in margins.items())):
            raise ValueError('Confira as quatro margens da página.')
    if allow_images:
        from .contract_media import MediaBudget
        budget = media_budget or MediaBudget()
        if 'watermark' in value:
            budget.add(value['watermark'], watermark=True, rendered=rendered)
    paragraphs = value['paragraphs']
    if not isinstance(paragraphs, list) or (not rendered and len(paragraphs) > 10_000):
        raise ValueError('Informe uma lista de até 10.000 parágrafos.')
    run_count = 0
    for p in paragraphs:
        if (not isinstance(p, dict) or not {'align', 'runs'} <= p.keys() <= _PARAGRAPH_KEYS
                or not isinstance(p['align'], str) or p['align'] not in _ALIGN
                or not isinstance(p['runs'], list)):
            raise ValueError('Confira o alinhamento e os trechos do parágrafo.')
        if 'page_break_before' in p and (not allow_page_breaks or p['page_break_before'] is not True):
            raise ValueError('Quebra de página inválida. Insira quebras apenas no corpo do contrato.')
        if 'word_layout' in p:
            layout = p['word_layout']
            if (not allow_page_breaks or not isinstance(layout, dict) or not layout
                    or not layout.keys() <= WORD_LIMITS.keys()
                    or any(type(v) is not int or not WORD_LIMITS[k][0] <= v <= WORD_LIMITS[k][1]
                           for k, v in layout.items())):
                raise ValueError('Confira as medidas do parágrafo.')
        run_count += len(p['runs'])
        if not rendered and run_count > 20_000:
            raise ValueError('O documento admite até 20.000 trechos formatados.')
        for run in p['runs']:
            if (not isinstance(run, dict) or not run.keys() <= _RUN_KEYS
                    or not isinstance(run.get('text'), str)):
                raise ValueError('Trecho de texto com propriedades inválidas.')
            if not rendered and (_INVALID.search(run['text']) or '\n' in run['text']):
                raise ValueError('Use um parágrafo por linha e remova caracteres de controle.')
            if any(key in run and run[key] is not True for key in _FLAGS):
                raise ValueError('Estilo de texto inválido.')
            if 'font' in run and (not isinstance(run['font'], str) or run['font'] not in _FAMILY):
                raise ValueError('Selecione uma fonte disponível no editor.')
            if 'size' in run and (type(run['size']) is not int or not 8 <= run['size'] <= 36):
                raise ValueError('O tamanho da fonte deve ser inteiro, de 8 a 36 pontos.')
            if 'color' in run and (not isinstance(run['color'], str) or not _COLOR.fullmatch(run['color'])):
                raise ValueError('A cor do texto deve seguir o formato #RRGGBB.')
        if 'image' in p:
            if not allow_images or paragraph_text(p) != '[[imagem]]':
                raise ValueError('Insira cada imagem em um parágrafo próprio do contrato.')
            budget.add(p['image'], rendered=rendered)


def apply_edits(paragraph: dict, edits) -> dict:
    """Aplica intervalos [início,fim) do original com o estilo do primeiro caractere.

    As posições contam caracteres do texto Python, como as correspondências do modelo.
    Não modifica os trechos da revisão armazenada.
    """
    runs = [r for r in paragraph['runs'] if r['text']]
    ends, length = [], 0
    for run in runs:
        length += len(run['text'])
        ends.append(length)

    output = []
    chunks = []
    last_style = None

    def append(text, source):
        nonlocal last_style
        if not text:
            return
        style = {k: v for k, v in source.items() if k != 'text'}
        if style != last_style:
            if chunks:
                output.append({**last_style, 'text': ''.join(chunks)})
                chunks.clear()
            last_style = style
        chunks.append(text)

    def keep(start, end):
        i = bisect_right(ends, start)
        while start < end:
            base = ends[i - 1] if i else 0
            stop = min(ends[i], end)
            append(runs[i]['text'][start-base:stop-base], runs[i])
            start = stop
            i += 1

    cursor = 0
    for start, end, replacement in sorted(edits, key=lambda item: item[0]):
        if not cursor <= start <= end <= length:
            raise ValueError('Intervalo de substituição inválido ou sobreposto.')
        keep(cursor, start)
        first = min(bisect_right(ends, start), len(runs)-1)
        append(replacement, runs[first] if runs else {})
        cursor = end
    keep(cursor, length)
    if chunks:
        output.append({**last_style, 'text': ''.join(chunks)})
    return {**paragraph, 'runs': output}


def validate_rich_text(value: dict | None, plain_text: str, *, allow_page_breaks=False,
                       allow_images=False, media_budget=None) -> dict | None:
    """Recusa qualquer divergência do texto oficial, exceto o trim já feito pelo formulário."""
    if value is None:
        return None
    _check(value, allow_page_breaks=allow_page_breaks, allow_images=allow_images, media_budget=media_budget)
    raw = '\n'.join(paragraph_text(p) for p in value['paragraphs'])
    if raw == plain_text:
        return value
    if raw.strip() != plain_text:
        raise ValueError('A formatação não corresponde ao texto do documento. Confira o conteúdo.')
    return trim_document(value)


def trim_document(value: dict) -> dict:
    """Apara apenas as extremidades, inclusive após o preenchimento de variáveis."""
    paragraphs = value['paragraphs']
    lines = [paragraph_text(p) for p in paragraphs]
    indexes = [i for i, line in enumerate(lines) if line.strip()]
    if not indexes:
        return {**value, 'paragraphs': []}
    first, last = indexes[0], indexes[-1]
    kept = paragraphs[first:last+1]
    leading = len(lines[first]) - len(lines[first].lstrip())
    if leading:
        kept[0] = apply_edits(kept[0], [(0, leading, '')])
    tail = paragraph_text(kept[-1])
    if tail.rstrip() != tail:
        kept[-1] = apply_edits(kept[-1], [(len(tail.rstrip()), len(tail), '')])
    return {**value, 'paragraphs': kept}


def _word_face(family, bold, italic):
    base = {'sans': 'LiberationSans', 'serif': 'LiberationSerif', 'mono': 'LiberationMono'}[family]
    variant = ('Bold' if bold else '') + ('Italic' if italic else '') or 'Regular'
    face = base + '-' + variant
    if face not in pdfmetrics.getRegisteredFontNames():
        for folder in ('liberation2', 'liberation'):
            source = Path('/usr/share/fonts/truetype') / folder / (face + '.ttf')
            if source.is_file():
                pdfmetrics.registerFont(TTFont(face, str(source)))
                pdfmetrics.registerFontFamily(face, normal=face)
                break
        else:
            return tt2ps(_FAMILY[family], bold, italic)
    return face


def _face(run, default, word=False):
    bold, italic = int(run.get('bold', False)), int(run.get('italic', False))
    if 'font' in run:
        if word:
            return _word_face(run['font'], bold, italic)
        return tt2ps(_FAMILY[run['font']], bold, italic)
    if not bold and not italic:
        return default
    family = ps2tt(default)[0]
    face = tt2ps(family, bold, italic)
    # Algumas fontes da escola só registram o arquivo regular nas quatro variantes.
    if ((bold and face == tt2ps(family, 0, italic)) or
            (italic and face == tt2ps(family, bold, 0))):
        fallback = 'times' if 'serif' in family else 'helvetica'
        return tt2ps(fallback, bold, italic)
    return face


def _fragment(run, style, word=False):
    # Só a aplicação produz tags. O parser do ReportLab nunca interpreta o
    # conteúdo digitado nem os valores vindos de cadastros como marcação.
    text = run['text'].replace('\r\n', '\n').replace('\r', '\n').replace('\t', '    ')
    content = escape(_INVALID.sub('', text), quote=False).replace('\n', '<br/>')
    # A limpeza inicial do ReportLab compacta sequências de espaços.
    content = re.sub(' {2,}', lambda m: '\u00a0'*(len(m[0])-1) + ' ', content)
    if run.get('underline'):
        content = '<u>' + content + '</u>'
    attrs = []
    if any(key in run for key in ('font', 'bold', 'italic')):
        attrs.append('name="' + escape(_face(run, style.fontName, word), quote=True) + '"')
    for key in ('size', 'color'):
        if key in run:
            attrs.append(f'{key}="{run[key]}"')
    return '<font ' + ' '.join(attrs) + '>' + content + '</font>' if attrs else content


def rich_paragraphs(value: dict | None, style: ParagraphStyle, substitute=None, *,
                    allow_page_breaks=False, word_margins=None, image_height=None, special_block=None) -> list:
    """Produz elementos pagináveis a partir de texto validado ou já preenchido.

    O callback opcional recebe cada marcador completo. Modelos com regras de
    omissão usam apply_edits antes desta etapa, para remover também os rótulos.
    """
    if value is None:
        return []
    _check(value, rendered=True, allow_page_breaks=allow_page_breaks, allow_images=image_height is not None)
    flow = []
    pending_break = has_content = False
    for paragraph in value['paragraphs']:
        # Omitir quebras iniciais e finais ou antes de um campo que ficou vazio.
        pending_break |= paragraph.get('page_break_before', False) and has_content
        if substitute:
            source = paragraph_text(paragraph)
            edits = [(m.start(), m.end(), substitute(m[0])) for m in _MARKER.finditer(source)]
            if edits:
                paragraph = apply_edits(paragraph, edits)
                if not paragraph_text(paragraph).strip():
                    continue
        runs = [r for r in paragraph['runs'] if r['text']]
        layout = paragraph.get('word_layout', {})
        starts_page = pending_break or not has_content
        if pending_break:
            if not paragraph_text(paragraph).strip():
                continue
            flow.append(PageBreak())
            pending_break = False
        if not runs:
            flow.append(Spacer(1, layout.get('line', style.leading * 20) / 20))
            continue
        if layout and word_margins and starts_page and not value.get('page_margins'):
            offset = layout.get('top', 0) / 20 - word_margins['top']
            if offset > 0:
                flow.append(Spacer(1, offset))
        has_content |= bool(paragraph_text(paragraph).strip())
        if special_block and (special := special_block(paragraph_text(paragraph), paragraph['align'])):
            flow.append(special)
            continue
        if 'image' in paragraph:
            from .contract_media import ContractImage
            flow.append(ContractImage(paragraph['image'], paragraph['align'], image_height))
            continue
        # O seletor do editor usa inteiros. Conservar os meios pontos do Word
        # até que o operador escolha outro tamanho para o trecho.
        if 'size' in layout:
            original = layout['size'] / 20
            runs = [dict(r, size=original) if r.get('size') == int(original + 0.5) else r for r in runs]
        size = max(run.get('size', style.fontSize) for run in runs)
        block = ParagraphStyle('Editor', parent=style, alignment=_ALIGN[paragraph['align']],
                               leading=max(style.leading, size*1.25), splitLongWords=True)
        # A régua também pode recuar parágrafos nativos, sem trocar fonte ou espaçamento.
        if 'indent' in layout:
            block.leftIndent = layout['indent'] / 20
        word = bool(layout.keys() - {'indent'})
        if word:
            if 'line' in layout:
                block.leading = max(layout['line'] / 20, size * 1.15)
            block.spaceBefore = layout.get('before', 0) / 20
            block.spaceAfter = layout.get('after', 0) / 20
            if word_margins and not value.get('page_margins'):
                block.leftIndent += max(0, layout.get('left', 0) / 20 - word_margins['left'])
                block.rightIndent = max(0, layout.get('right', 0) / 20 - word_margins['right'])
        flow.append(Paragraph(''.join(_fragment(run, block, word) for run in runs), block))
    return flow

"""Posições de assinatura no contrato nativo, antes de qualquer assinatura digital."""
from dataclasses import dataclass, field
from io import BytesIO
import re

from pypdf import PdfReader
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Flowable

from .rich_text import paragraph_text

SCHOOL_FIELD = 'Assinatura_da_escola'
GUARDIAN_FIELD = 'Responsavel'
MARK = re.compile(r'\[\[assinatura\.(escola|escola_todas|escola_ultima|manual|govbr)\]\]')
SIGNATURE_PREFIX = '[[assinatura.'
SCHOOL_HEIGHT = 60
Box = tuple[int, int, int, int]


def markers(header, body, footer, *, native_contract):
    """A posição pertence ao modelo e nunca ao conteúdo enviado pela família."""
    school = None
    guardians = []
    if not any(SIGNATURE_PREFIX in text for text in (header, body, footer)):
        return None
    if not native_contract:
        raise ValueError('Use carimbos em um contrato editável. Para Word, crie uma cópia editável.')
    for section, text in [('header', header), ('body', body), ('footer', footer)]:
        for line in text.split('\n'):
            if SIGNATURE_PREFIX not in line:
                continue
            match = MARK.fullmatch(line.strip())
            if not match:
                raise ValueError('Coloque cada carimbo de assinatura em um parágrafo próprio.')
            mode = match.group(1)
            if section == 'header' or (section == 'footer' and not mode.startswith('escola')):
                raise ValueError('Insira assinaturas no corpo. O rodapé aceita o carimbo A1 da escola.')
            if mode.startswith('escola'):
                if school:
                    raise ValueError('Escolha uma única posição para o carimbo A1 da escola.')
                school = 'escola_todas' if mode == 'escola' and section == 'footer' else mode
            else:
                guardians.append(mode)
                if len(guardians) > 8:
                    raise ValueError('Insira no máximo oito espaços para responsáveis.')
    if not any(line.strip() and not MARK.fullmatch(line.strip()) for line in body.split('\n')):
        raise ValueError('Inclua o texto do contrato antes das assinaturas.')
    return school, guardians


class SignatureSpace(Flowable):
    """O ReportLab resolve a página e a posição após preencher e repaginar o texto."""
    def __init__(self, layout, mode, align):
        super().__init__()
        self.layout = layout
        self.mode = mode
        self.hAlign = {'center': 'CENTER', 'right': 'RIGHT'}.get(align, 'LEFT')

    def wrap(self, availWidth, availHeight):
        self.width, self.height = min(360, availWidth), 72
        return self.width, self.height

    def draw(self):
        x, y = self.canv.absolutePosition(0, 0)
        box = (round(x), round(y + 6), round(x + self.width), round(y + 66))
        self.layout.positions.append((self.mode, self.canv.getPageNumber() - 1, box))


@dataclass
class SignatureLayout:
    school: str | None
    guardians: list[str]
    company: str
    document: str
    positions: list[tuple[str, int, Box]] = field(default_factory=list)
    footer_box: Box | None = None
    notes: list[str] = field(default_factory=list)
    notes_origin: tuple[int, int] | None = None

    @property
    def needs_sheet(self):
        return not (self.school and self.guardians)

    @property
    def repeated(self):
        return self.school == 'escola_todas'

    def content(self, preview):
        """Diretivas de rodapé não ocupam uma linha nem produzem páginas vazias."""
        result = dict(preview)
        for section, key in [('content', 'rich_text'), ('footer', 'footer_rich_text')]:
            def keep(line):
                match = MARK.fullmatch(line.strip())
                return not match or (section == 'content' and match.group(1) in ('manual', 'govbr', 'escola'))
            result[section] = '\n'.join(line for line in preview[section].split('\n') if keep(line))
            if doc := preview.get(key):
                result[key] = {**doc, 'paragraphs': [
                    p for p in doc['paragraphs'] if keep(paragraph_text(p))]}
        return result

    def reserve(self, options):
        """Manter o A4 e o rodapé da escola. As faixas ficam entre texto e rodapé."""
        left = round(options['leftMargin'] + 6)
        right = round(A4[0] - options['rightMargin'] - 6)
        bottom = round(options['bottomMargin'] + 6)
        if self.school in ('escola_todas', 'escola_ultima'):
            self.footer_box = (left, bottom, right, bottom + SCHOOL_HEIGHT - 4)
            bottom += SCHOOL_HEIGHT
            options['bottomMargin'] += SCHOOL_HEIGHT
        if self.notes:
            self.notes_origin = (left, bottom + 4)
            options['bottomMargin'] += 12 * len(self.notes) + 4

    def block(self, text, align='left'):
        match = MARK.fullmatch(text.strip())
        return SignatureSpace(self, match.group(1), align) if match else None

    def decorate(self, writer, number, revision, issue_revision):
        """Desenha indicações neutras. A aparência assinada só existe ao aplicar o A1."""
        last = len(writer.pages) - 1
        positions = list(self.positions)
        if self.footer_box:
            pages = range(last + 1) if self.repeated else [last]
            positions.extend(('escola', index, self.footer_box) for index in pages)
        if self.notes:
            positions.append(('notas', last, None))
        fields = {}
        for mode, index, box in positions:
            overlay = BytesIO()
            canvas = Canvas(overlay, pagesize=A4)
            if mode == 'notas':
                x, y = self.notes_origin
                canvas.setFont('Helvetica', 8)
                for line in reversed(self.notes):
                    canvas.drawString(x, y, line)
                    y += 12
            elif mode == 'escola':
                x, y, right, top = box
                canvas.setStrokeColorRGB(.72, .76, .78)
                canvas.roundRect(x, y, right - x, top - y, 4)
                name = ' '.join(self.company.split())
                document = re.sub(r'\D', '', self.document)
                if len(document) == 14:
                    name += f'  |  CNPJ {document[:2]}.{document[2:5]}.{document[5:8]}/{document[8:12]}-{document[12:]}'
                width = right - x - 14
                if canvas.stringWidth(name, 'Helvetica-Bold', 7) > width:
                    # Razões sociais extensas em margens estreitas ocupam duas linhas.
                    middle = len(name) // 2
                    split = name.rfind(' ', middle - 10, middle + 10)
                    split = split if split > 0 else middle
                    _caption(canvas, name[:split], x + 7, top - 8, width, size=7)
                    _caption(canvas, name[split:].lstrip(), x + 7, top - 16, width, size=7)
                else:
                    _caption(canvas, name, x + 7, top - 12, width)
                canvas.setFont('Helvetica-Bold', 8)
                canvas.drawString(x + 7, y + 27, 'Certificado A1 da escola')
                canvas.setFont('Helvetica', 7)
                canvas.drawString(x + 7, y + 16, f'{number}  |  Rev. {revision}  |  Via {issue_revision}')
                canvas.drawString(x + 7, y + 6, 'Confira a assinatura no leitor PDF.')
                # Uma única assinatura PAdES cobre todas as folhas. A anotação fica
                # na última e as demais exibem a identificação da mesma assinatura.
                if not self.repeated or index == last:
                    fields[SCHOOL_FIELD] = (index, (x + 125, y + 3, right - 5, top - 16))
            else:
                x, y, right, top = box
                canvas.setLineWidth(.5)
                canvas.line(x, y + 14, right, y + 14)
                caption = 'Assinatura manual do responsável' if mode == 'manual' else 'Assinatura do responsável via GOV.BR'
                _caption(canvas, caption, x, y + 3, right - x)
                if mode == 'govbr' or 'govbr' not in self.guardians:
                    fields.setdefault(GUARDIAN_FIELD, (index, (x, y + 16, right, top)))
            canvas.save()
            writer.pages[index].merge_page(PdfReader(overlay).pages[0])
        return fields


def _caption(canvas, text, x, y, width, size=8.5):
    size = min(size, width / max(canvas.stringWidth(text, 'Helvetica-Bold', 1), 1))
    canvas.setFont('Helvetica-Bold', size)
    canvas.drawString(x, y, text)

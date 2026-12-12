"""OOXML local: original privado, âncoras revisáveis e substituição sem achatar runs."""
import io
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from lxml import etree as ET
from .security import fail

MAX_UPLOAD=8*1024*1024
NS={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
# Ler primeiro a máscara inteira. Partir um CPF em três campos deixava pontuação
# e dígitos de exemplo no documento mesmo depois da substituição.
TOKEN = re.compile(
    r'\{\{\s*([a-z][a-z0-9_.]{0,79})\s*\}\}'
    r'|(?<!\w)(?:[X_]{3}\.[X_]{3}\.[X_]{3}-[X_]{2}'
    r'|[X_]{2}/[X_]{2}/[X_]{4}|[X_]{2}\.[X_]{3}-[X_]{3}'
    r'|[X_]{5,6}-[X_]{2,3}|X{2,})(?!\w)'
    r'|_{3,}', re.I)


# O padrão do Writer pode recodificar timbres e marcas d'água em JPEG.
PDF_FILTER = ('pdf:writer_pdf_Export:{"UseLosslessCompression":{"type":"boolean","value":"true"},'
              '"ReduceImageResolution":{"type":"boolean","value":"false"}}')


def archive(data):
    if not data or len(data)>MAX_UPLOAD:fail(413,'O DOCX deve ter até 8 MB.')
    try:
        z=zipfile.ZipFile(io.BytesIO(data));info=z.infolist();names=z.namelist()
        if len(info)>1500 or len(names)!=len(set(names)) or sum(i.file_size for i in info)>40*1024*1024 or 'word/document.xml' not in names:raise ValueError()
        for item in info:
            name=item.filename
            if item.flag_bits&1 or name.startswith('/') or '..' in Path(name).parts or '\\' in name:raise ValueError()
            if any(token in name.lower() for token in ('vbaproject','activex/','embeddings/')):raise ValueError()
            if name.endswith(('.xml','.rels')):
                content=z.read(name)
                if b'<!DOCTYPE' in content or b'<!ENTITY' in content:raise ValueError()
                root=ET.fromstring(content,ET.XMLParser(resolve_entities=False,no_network=True))
                if root.getroottree().docinfo.doctype:
                    raise ValueError()
                if name.endswith('.rels'):
                    for rel in root:
                        if any(part in rel.get('Type','').lower() for part in ('vbaproject','activex','oleobject','afchunk')):raise ValueError()
                        if rel.get('TargetMode')=='External' and not rel.get('Type','').endswith('/hyperlink'):raise ValueError()
                if name.startswith('word/'):
                    instructions=[''.join(n.text or '' for n in root.findall('.//w:instrText',NS))]+[n.get('{'+NS['w']+'}instr','') for n in root.findall('.//w:fldSimple',NS)]
                    if root.find('.//w:altChunk',NS) is not None or any(re.search(r'\b(?:INCLUDETEXT|INCLUDEPICTURE|DDEAUTO|DDE|LINK|DATABASE)\b',value,re.I) for value in instructions):raise ValueError()
        return z
    except (zipfile.BadZipFile,ET.XMLSyntaxError,ValueError,RuntimeError,KeyError):fail(422,'DOCX inválido, ativo, com referência externa não permitida ou acima do limite descompactado.')


def parts(z):return sorted(n for n in z.namelist() if re.fullmatch(r'word/(document|header\d+|footer\d+)\.xml',n))


_ROLES = re.compile(r'\b(contratante\s+(?:ii?|[12])|dados\s+d[oa]\s+alun[oa]|testemunhas)\b', re.I)
_LABEL = re.compile(
    r'\b(nome(?:\s+completo)?|nascimento|cpf|cep|endere[çc]o|bairro|cidade|uf|e-?mail|'
    r's[ée]rie|turma|turno|ano letivo|contratante)\b(?:\s+(ii?|[12]))?\s*[:–-]?\s*$', re.I)
_ENROLLMENT = {'série': 'serie', 'serie': 'serie', 'turma': 'turma', 'turno': 'turno', 'ano letivo': 'ano_letivo'}


def _docx_role(prefix, role):
    for match in _ROLES.finditer(prefix):
        label = match.group().lower()
        if label.startswith('contratante'):
            role = 'contratante2' if label.endswith(('ii', '2')) else 'contratante1'
        else:
            role = 'aluno' if label.startswith('dados') else 'testemunhas'
    return role


def _field_hint(prefix, role, position):
    label = _LABEL.search(prefix)
    if not label:
        return ''
    name, ordinal = label.groups()
    name = ' '.join(name.lower().split()).replace('ç', 'c').replace('-', '')
    if name in _ENROLLMENT:
        return 'matricula.' + _ENROLLMENT[name]
    if not role:
        return ''
    if name in ('nome completo', 'contratante'):
        name = 'nome'
    if role == 'testemunhas':
        # No quadro de testemunhas, os CPFs costumam estar na linha seguinte,
        # sem repetir os números I e II que aparecem acima dos respectivos nomes.
        if name not in ('nome', 'cpf'):
            return ''
        if ordinal:
            position = 1 if ordinal.lower() in ('i', '1') else 2
        if position not in (1, 2):
            return ''
        role = 'testemunha' + str(position)
    if role == 'aluno' and name not in ('nome', 'cpf', 'nascimento'):
        return ''
    return role + '.' + name


def suggest(data):
    suggestions = []
    with archive(data) as z:
        for part in parts(z):
            root = ET.fromstring(z.read(part))
            role = carry = ''
            for index, p in enumerate(root.findall('.//w:p', NS)):
                text = ''.join(n.text or '' for n in p.findall('.//w:t', NS))
                if re.match(r'\s*(?:cl[áa]usula\b|§)', text, re.I):
                    role = ''
                # Alguns DOCX exportados de formulários quebram a linha após o rótulo.
                # Guardar apenas o rótulo, sem mudar offsets do parágrafo original.
                previous = carry
                carry = ''
                separator = not text.strip(' _\t.-–—|')
                last = 0
                for pos, match in enumerate(TOKEN.finditer(text), 1):
                    prefix = text[last:match.start()]
                    role = _docx_role(prefix, role)
                    continuation = last == 0 and bool(previous) and not prefix.strip()
                    if continuation:
                        prefix = previous
                    last = match.end()
                    explicit = match.group(1)
                    field = explicit or _field_hint(prefix, role, pos)
                    if not explicit:
                        # Linhas de assinatura, divisórias, tamanhos de roupa e
                        # números romanos não exigem confirmação como dados.
                        if match.group().lower() == 'xx' and not field.endswith('.uf'):
                            continue
                        if re.search(r'\b(?:assinatura|tamanho|art\.?|cl[áa]usula)\s*:?\s*$', prefix, re.I):
                            continue
                        if not field and separator:
                            continue
                    context = text[max(0, match.start()-70):min(len(text), match.end()+50)]
                    if continuation:
                        context = prefix + ' ' + context
                    suggestions.append({
                        'id': len(suggestions), 'part': part, 'paragraph': index,
                        'start': match.start(), 'end': match.end(), 'original': match.group(),
                        'context': context, 'field': field, 'confidence': 'explicit' if explicit else 'review',
                        'required': True, 'accepted': bool(explicit),
                    })
                role = _docx_role(text[last:], role)
                label = _LABEL.search(text[-80:])
                if label and text.rstrip().endswith(':'):
                    carry = label.group().strip()
    return suggestions


def replace_ranges(p,replacements):
    nodes=p.findall('.//w:t',NS)
    text=''.join(n.text or '' for n in nodes)
    for start,end,value in sorted(replacements,reverse=True):
        cursor=0;inserted=False
        for n in nodes:
            original=n.text or '';left=cursor;right=left+len(original);cursor=right
            if start==end and left<=start<=right:
                offset=start-left;n.text=original[:offset]+value+original[offset:]
                n.set('{http://www.w3.org/XML/1998/namespace}space','preserve');inserted=True
                break
            if right<=start or left>=end:continue
            begin=max(0,start-left);finish=min(len(original),end-left)
            n.text=original[:begin]+(value if not inserted else '')+original[finish:]
            n.set('{http://www.w3.org/XML/1998/namespace}space','preserve');inserted=True
        if not inserted:fail(409,'A posição do campo não corresponde ao documento original.')
    return text


def mapped(data,mapping):
    by_part={}
    for item in mapping:
        if not isinstance(item,dict):fail(422,'Mapeamento inválido.')
        if not item.get('accepted'):continue
        if not all(key in item for key in ('field','part','paragraph','start','end','original')):fail(422,'Mapeamento incompleto.')
        if not isinstance(item['field'],str) or not isinstance(item['part'],str) or not isinstance(item['paragraph'],int) or not isinstance(item['start'],int) or not isinstance(item['end'],int) or not isinstance(item['original'],str):fail(422,'Tipos de mapeamento inválidos.')
        if not re.fullmatch(r'[a-z][a-z0-9_.]{0,79}',item.get('field','')):fail(422,'Escolha um campo válido para cada região aceita.')
        by_part.setdefault(item['part'],{}).setdefault(item['paragraph'],[]).append(item)
    output=io.BytesIO()
    changed = False
    with archive(data) as z,zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as out:
        if not by_part:
            return data
        if set(by_part)-set(parts(z)):fail(422,'Parte do documento não reconhecida.')
        for member in z.infolist():
            content=z.read(member.filename)
            if member.filename in by_part:
                root=ET.fromstring(content);paragraphs=root.findall('.//w:p',NS)
                part_changed = False
                for index,items in by_part[member.filename].items():
                    if not isinstance(index,int) or index<0 or index>=len(paragraphs):fail(422,'Parágrafo inválido.')
                    p=paragraphs[index];text=''.join(n.text or '' for n in p.findall('.//w:t',NS));ranges=[];last=-1
                    for item in sorted(items,key=lambda i:i['start']):
                        start,end=item['start'],item['end']
                        if not isinstance(start,int) or not isinstance(end,int) or start<last or start<0 or end<=start or text[start:end]!=item['original']:fail(409,'Mapeamento desatualizado ou com regiões sobrepostas.')
                        last = end
                        marker = '{{' + item['field'] + '}}'
                        # O campo já existe no Word. Não achatá-lo em um único trecho
                        # nem perder os estilos que o autor editou no documento.
                        if marker != item['original']:
                            ranges.append((start, end, marker))
                    if ranges:
                        replace_ranges(p, ranges)
                        part_changed = changed = True
                if part_changed:
                    content=ET.tostring(root,xml_declaration=True,encoding='UTF-8',standalone=True)
            out.writestr(member,content)
    return output.getvalue() if changed else data


def _carries_layout(element):
    # Uma quebra de seção também define os cabeçalhos e rodapés das páginas seguintes.
    return any(element.find('.//w:' + tag, NS) is not None for tag in (
        'sectPr', 'drawing', 'pict', 'br', 'pageBreakBefore', 'fldSimple', 'fldChar',
    ))


def _fill_part(content, values):
    from .contract_fields import TOKEN as field_token, empty_heading, paragraph_edits, render_text

    root = ET.fromstring(content)
    emptied_rows = set()
    changed = False
    for p in root.findall('.//w:p', NS):
        nodes = p.findall('.//w:t', NS)
        text = ''.join(n.text or '' for n in nodes)
        # Texto fixo pode usar espaços significativos para alinhar datas e assinaturas.
        if '{{' not in text and '}}' not in text and not empty_heading(text, values, values.keys()):
            continue
        try:
            rendered = render_text(text, values, values.keys())
        except ValueError as exc:
            fail(422, str(exc))
        changed = True
        if rendered:
            rendered = text[:len(text) - len(text.lstrip())] + rendered + text[len(text.rstrip()):]
        # Aplicar a substituição no estilo do início do campo, mesmo se o nome
        # do aluno tiver letras em comum com o marcador em um run de outra cor.
        edits = [(m.start(), m.end(), str(values.get(m.group(1)) or '').strip())
                 for m in field_token.finditer(text)]
        if edits:
            replace_ranges(p, edits)
        replaced = ''.join(n.text or '' for n in nodes)
        if replaced != rendered:
            replace_ranges(p, paragraph_edits(replaced, rendered))
        if text.strip() and not rendered.strip():
            emptied_rows.update(p.iterancestors('{' + NS['w'] + '}tr'))
            parent = p.getparent()
            # A célula do Word precisa manter pelo menos um parágrafo.
            if not _carries_layout(p) and (parent.tag != '{'+NS['w']+'}tc' or len(parent.findall('w:p', NS)) > 1):
                parent.remove(p)
    if not changed:
        return content
    for row in emptied_rows:
        if not ''.join(row.itertext()).strip() and not _carries_layout(row):
            table = row.getparent()
            table.remove(row)
            if not table.findall('w:tr', NS) and table.tag == '{'+NS['w']+'}tbl':
                table.getparent().remove(table)
    return ET.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)


def fill(data,values):
    output=io.BytesIO()
    changed = False
    with archive(data) as z,zipfile.ZipFile(output,'w',zipfile.ZIP_DEFLATED) as out:
        selected=parts(z)
        for item in z.infolist():
            content=z.read(item.filename)
            if item.filename in selected:
                rendered = _fill_part(content, values)
                changed |= rendered != content
                content = rendered
            out.writestr(item,content)
    return output.getvalue() if changed else data


def pdf(data):
    from .docx_letterhead import writer_watermark
    executable=shutil.which('soffice') or shutil.which('libreoffice')
    if not executable:fail(503,'Conversor de documentos indisponível. O original permanece preservado; instale o componente LibreOffice para conferir o layout.')
    with tempfile.TemporaryDirectory(prefix='pige-docx-') as folder:
        root=Path(folder);source=root/'document.docx';source.write_bytes(writer_watermark(data))
        profile=root/'profile';profile.mkdir()
        # Perfil isolado, macros proibidas e atualizações externas desabilitadas.
        (profile/'user').mkdir()
        (profile/'user/registrymodifications.xcu').write_text('''<?xml version="1.0"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item><item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>2</value></prop></item></oor:items>''')
        try:
            result=subprocess.run([executable,'-env:UserInstallation='+profile.as_uri(),'--headless','--nologo','--nodefault','--nofirststartwizard','--convert-to',PDF_FILTER,'--outdir',str(root),str(source)],capture_output=True,timeout=60)
        except (OSError,subprocess.TimeoutExpired):fail(422,'Não foi possível renderizar o documento dentro do limite. Original preservado.')
        target=root/'document.pdf'
        if result.returncode or not target.exists():fail(422,'Falha de renderização. Confira o documento original antes de publicar.')
        content=target.read_bytes()
        if not content.startswith(b'%PDF') or len(content)>40*1024*1024:fail(422,'PDF de saída inválido ou acima do limite.')
        return content

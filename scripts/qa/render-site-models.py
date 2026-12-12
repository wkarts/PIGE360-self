#!/usr/bin/env python3
"""Render self-contained public-model fixtures for screenshot review, never publish.

Usage: python scripts/qa/render-site-models.py /path/outside/repository
Uses generic generated/licensed demonstration photos and fictional identity, not tenant data.
"""
import argparse
import base64
import sys
import json
from pathlib import Path
import re

ROOT=Path(__file__).resolve().parents[2]

sys.path.insert(0, str(ROOT / "backend"))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    args=parser.parse_args();out=args.output.resolve()
    if out==ROOT or ROOT in out.parents:
        parser.error('Use a directory outside the repository for generated artifacts.')
    out.mkdir(parents=True,exist_ok=True)
    from app import website_models as models, website_render as renderer
    manifest=[]
    for model in models.catalog()['items']:
        site=model['website']
        data={'school':{'name':'SUA ESCOLA','address':'Endereço ilustrativo — substitua no PIGE','email':'','phone':''},
              'identity':{'display_name':'SUA ESCOLA','primary_color':'#A68B52','secondary_color':'#17334B','font_family':'system'},
              'website':site,'posts':[]}
        if model['id'] in {'revista', 'asas', 'patio', 'farol'}:
            # Fixture only. The actual catalog never seeds posts, dates or tenant URLs.
            data['identity'].update(display_name='Escola Horizonte', primary_color='#B87830', secondary_color='#113D42')
            data['school'].update(name='Escola Horizonte', address='', email='secretaria@horizonte.example.test')
            site.update(admission_url='https://matricula.example.test/', portal_url='https://familia.example.test/')
            data['posts'] = [
                dict(kind='news', title='Clube de leitura abre a biblioteca às famílias', image=models.image('library'),
                     summary='Toda sexta-feira, as crianças escolhem um livro para ler em casa.',
                     content='Os empréstimos podem ser feitos com a equipe da biblioteca na saída da aula.'),
                dict(kind='news', title='Da horta para a merenda', image=models.image('garden'),
                     summary='A turma do 4º ano colheu as primeiras hortaliças da estação.',
                     content='Os estudantes acompanharam o crescimento das plantas e registraram as observações no diário da turma.'),
                dict(kind='event', title='Mostra de robótica', location='Laboratório de ciências',
                     event_start='2027-03-12T09:00:00-03:00', content='As turmas apresentam os projetos às famílias às 9h.'),
                dict(kind='event', title='Encontro de famílias', location='Pátio da escola',
                     event_start='2027-03-20T10:00:00-03:00', content='Roda de conversa sobre as atividades do semestre às 10h.'),
            ]
        if not model['legacy']:
            folder = out / model['id'] / 'site/agendar-visita'
            folder.mkdir(parents=True, exist_ok=True)
            (folder/'index.html').write_text('<p>Agenda de demonstração</p><a href="/">Início</a>')
        variants=[('',None)]+[(page['slug'],page) for page in site['design']['pages']]
        routes=[]
        for slug,site_page in variants:
            document=renderer.render({**data,**({'page':site_page} if site_page else {})})
            for name in models.ASSET_NAMES:
                url=models.ASSET_PREFIX+name+'.jpg'
                encoded=base64.b64encode((models.ASSET_ROOT/(name+'.jpg')).read_bytes()).decode()
                document=document.replace(url,'data:image/jpeg;base64,'+encoded)
            document=re.sub(r'<link[^>]*>', '',document)
            directory=out/model['id']/slug
            directory.mkdir(parents=True,exist_ok=True)
            (directory/'index.html').write_text(document)
            routes.append({'slug':slug,'title':site_page['title'] if site_page else site['headline']})
        document=(out/model['id']/'index.html').read_text()
        # Asset inlining is confined to this QA artifact; public renderer still rejects data URLs.
        for name in models.ASSET_NAMES:
            url=models.ASSET_PREFIX+name+'.jpg'
            encoded=base64.b64encode((models.ASSET_ROOT/(name+'.jpg')).read_bytes()).decode()
            document=document.replace(url,'data:image/jpeg;base64,'+encoded)
        document=re.sub(r'<link[^>]*>', '',document)
        path=out/(model['id']+'.html');path.write_text(document)
        manifest.append({'theme':model['id'],'file':path.name,'fixture':'fictional, AI and licensed demonstration photos','widths':[390,1440],'routes':routes})
    (out/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False))
    print(json.dumps({'output':str(out),'models':len(manifest),'screenshots':'pending real browser'},ensure_ascii=False))

if __name__=='__main__':main()

import json
from pathlib import Path
import pytest
from app.website_models import catalog, ASSET_NAMES, ASSET_ROOT
from app.website_design import WebsiteDesign, validate_page_links
from app.school_website import WebsiteInput, website_values
from test_school_website_domains import website


def saved_websites():
    """Synthetic, serialized pre-retirement snapshots. Never imported by the application."""
    return json.loads((Path(__file__).parent / 'fixtures/saved_websites.json').read_text())


def test_catalog_complete_editable_safe_and_fresh():
    entries = catalog()['items']
    assert [entry['id'] for entry in entries] == ['asas', 'patio', 'farol', 'travessia', 'almanaque', 'mosaico']
    for entry in entries:
        value = WebsiteInput(**entry['website'])
        d = value.design
        assert d.composition_version == 2 and not d.demonstration and d.configured
        assert len(d.sections) >= 4 and len(d.menu) == 4 and d.primary_action
        assert all(link.url.startswith(('/', '#')) for link in d.menu)
        assert all(page.sections and page.published for page in d.pages)
        validate_page_links(d.model_dump())
        assert 'brand' not in entry['website'] and 'public_url' not in entry['website']
        assert 'legacy' not in entry and 'Navegantes' not in str(entry)
    entries[0]['website']['design']['sections'].clear()
    assert catalog()['items'][0]['website']['design']['sections']
    assert WebsiteDesign().composition_version==1 and not WebsiteDesign().demonstration
    for name in ASSET_NAMES:assert (ASSET_ROOT/(name+'.jpg')).stat().st_size<250000


def test_catalog_read_does_not_write_and_needs_auth(api,client):
    before=api.get('/website')
    assert [e['id'] for e in api.get('/website/models')['items']] == ['asas','patio','farol','travessia','almanaque','mosaico']
    assert api.get('/website')==before
    response=client.get(api.base+'/website/models')
    assert response.status_code in (401,403)


def test_local_cover_font(client, tmp_path, monkeypatch):
    from app.config import settings
    monkeypatch.setattr(settings(), 'frontend_path', tmp_path)
    assert client.get('/api/v1/public/website-model-assets/caveat-bold.woff2').status_code == 404
    (tmp_path / 'vendor').mkdir()
    (tmp_path / 'vendor' / 'caveat-bold.woff2').write_bytes(b'wOF2test')
    font = client.get('/api/v1/public/website-model-assets/caveat-bold.woff2')
    assert font.status_code == 200 and font.headers['content-type'] == 'font/woff2'
    assert font.content == b'wOF2test'


def test_demo_assets_allowlist_and_mime(client):
    for name in ASSET_NAMES:
        r=client.get('/api/v1/public/website-model-assets/'+name+'.jpg')
        assert r.status_code==200 and r.headers['content-type']=='image/jpeg'
        assert r.headers['x-content-type-options']=='nosniff' and r.content.startswith(b'\xff\xd8')
    for name in ['private.woff2','secret.jpg','garden.png','garden.jpg.bak','..%2Fschool_website.py']:
        assert client.get('/api/v1/public/website-model-assets/'+name).status_code in (404,400)


def test_catalog_photos_preview_publish_and_legacy_put(api,client):
    config={**website('Escola teste','models.example.test'),**catalog()['items'][1]['website']}
    original=api.call('PUT','/website',website('Original','models.example.test'))
    config['design']['demonstration']=True  # Stored by prior versions.
    draft=api.call('PUT','/website/draft',{**config,'version':original['version']})
    preview=api.post('/website/preview',config,200)
    assert 'data:image/jpeg;base64,' in preview['html']
    assert 'Modelo demonstrativo' not in preview['html']
    assert api.get('/website')['configuration']['headline']=='Original'
    result=api.post('/website/publish',{'version':draft['version']},200)
    assert not result['design']['demonstration'] and result['draft'] is None
    assert 'confirm_demonstration' not in result
    published=client.get('/api/v1/public/schools/'+api.school['id']+'/website').json()
    assert published['posts']==[]
    assert config['design']['hero_image']['url'] in published['html']
    assert 'Modelo demonstrativo' not in published['html']
    assert 'demonstration' not in published['website']['design']
    assert 'Novas histórias serão publicadas aqui.' in published['html']
    assert 'Consulte a escola para os próximos encontros.' in published['html']
    legacy=api.call('PUT','/website',{**config,'version':result['version'],'enabled':True})
    assert legacy['enabled'] and not legacy['design']['demonstration']


def test_saved_model_keeps_artwork_without_republication(api,client):
    from sqlalchemy import select
    from app.db import SessionLocal
    from app.school_website import SchoolWebsite

    config={**website('Escola teste','saved-site.example.test'),**catalog()['items'][0]['website']}
    api.call('PUT','/website',config)
    with SessionLocal() as db:
        row=db.scalar(select(SchoolWebsite).where(SchoolWebsite.school_id==api.school['id']))
        row.design={**row.design,'demonstration':True}
        db.commit()
    before=api.get('/website')['configuration']
    assert before['design']['demonstration']
    base='/api/v1/public/schools/'+api.school['id']+'/website'
    for url in (base,base+'?page=matriculas'):
        published=client.get(url).json()
        assert 'demonstration' not in published['website']['design']
        assert 'Modelo demonstrativo' not in published['html']
        if url==base:
            assert 'class="asas-lettering"' in published['html']
            assert config['design']['hero_image']['url'] in published['html']
    assert api.get('/website')['configuration']==before


def test_legacy_photo_confirmation_is_accepted_but_not_required():
    value=catalog()['items'][0]['website']
    value['design']['demonstration']=True
    values=website_values(WebsiteInput(**value,confirm_demonstration=True))
    assert not values['design']['demonstration']
    assert 'confirm_demonstration' not in values


@pytest.mark.parametrize("entry",catalog()['items'],ids=lambda entry:entry['id'])
def test_edit_cover_on_previously_published_model(entry):
    from app.website_render import render
    site=WebsiteInput(**entry['website']).model_dump()
    site['design']['demonstration']=True
    payload=dict(website=site,school=dict(name='Escola'),identity={},posts=[])
    original=render(payload)
    assert 'Modelo demonstrativo' not in original and 'demonstration-banner' not in original
    if entry['id']=='asas':
        assert 'class="asas-lettering"' in original
        site['headline']='Aprender é\nganhar asas.'
        assert 'class="asas-lettering"' in render(payload)
    site.update(headline='Descobrir & criar\nnovas <ideias>',introduction='Um subtítulo & uma nova escola')
    custom=render(payload)
    assert 'Descobrir &amp; criar' in custom and 'novas &lt;ideias&gt;' in custom
    assert 'Um subtítulo &amp; uma nova escola' in custom.split('<body',1)[1]
    assert site['design']['hero_image']['url'] in custom
    if entry['id']=='asas':
        assert '<span class="asas-highlight">novas &lt;ideias&gt;</span>' in custom
        assert 'class="asas-lettering"' not in custom
        site['headline']='Uma nova escola'
        assert '<h1>Uma nova escola</h1>' in render(payload)


def test_catalog_permission_and_school_scope(api):
    from test_school_community import role_api
    teacher=role_api(api,'teacher')
    teacher.call('GET','/website/models',expect=403)
    outsider=role_api(api,'teacher',linked=False)
    outsider.call('GET','/website/models',expect=403)


def test_unknown_demo_asset_is_rejected_in_draft(api):
    config=catalog()['items'][0]['website']
    config['design']['hero_image']['url']='/api/v1/public/website-model-assets/secret.jpg'
    api.call('PUT','/website/draft',config,expect=422)


def test_apply_checkpoint_reload_repeated_restore_preserves_published(api,client):
    config=website('Publicado original','checkpoint.example.test')
    row=api.call('PUT','/website',config)
    editor={**config,'version':row['version'],'headline':'Edição ainda não salva',
        'design':{'header_sticky':True,'mobile_actions':True,'pages':[{'slug':'historia','title':'Nossa história','sections':[]}]}}
    applied=api.post('/website/apply-model',{'model_id':'patio','website':editor},200)
    assert applied['has_checkpoint'] and 'model_checkpoint' not in applied
    assert applied['enabled'] and applied['headline']=='Publicado original'
    assert applied['draft']['headline']!=editor['headline']
    assert applied['draft']['design']['pages'][:1]==WebsiteDesign(**editor['design']).model_dump()['pages']
    assert len(applied['draft']['design']['pages'])==8
    assert applied['draft']['public_url']==editor['public_url']
    assert applied['draft']['design']['header_sticky'] and applied['draft']['design']['mobile_actions']
    assert api.get('/website')['configuration']['has_checkpoint']
    api.post('/website/apply-model',{'model_id':'farol','website':editor},409)
    repeated=api.post('/website/apply-model',{'model_id':'farol','website':{**applied['draft'],'version':applied['version']}},200)
    api.post('/website/restore-model',{'version':applied['version']},409)
    restored=api.post('/website/restore-model',{'version':repeated['version']},200)
    assert restored['draft']['headline']=='Edição ainda não salva'
    assert not restored['has_checkpoint']
    public=client.get('/api/v1/public/schools/'+api.school['id']+'/website').json()
    assert public['website']['headline']=='Publicado original'
    assert 'model_checkpoint' not in str(public)
    assert api.get('/website')['configuration']['draft']['headline']=='Edição ainda não salva'
    api.post('/website/restore-model',{'version':restored['version']},409)


def test_checkpoint_first_application_and_rollback_scope(api,client):
    from test_school_community import role_api
    teacher=role_api(api,'teacher')
    payload={'model_id':'asas','website':{'headline':'Antes do primeiro modelo'}}
    teacher.post('/website/apply-model',payload,403)
    teacher.post('/website/restore-model',{'version':1},403)
    outsider=role_api(api,'teacher',linked=False)
    outsider.post('/website/apply-model',payload,403)
    assert api.get('/website')['configuration'] is None
    row=api.post('/website/apply-model',payload,200)
    assert not row['enabled'] and row['has_checkpoint']
    from conftest import API
    from test_school_website_domains import another_school
    other=API(client,api.headers,another_school(client,api.headers))
    other.post('/website/restore-model',{'version':row['version']},409)
    bad={**row['draft'],'version':row['version']}
    bad['design']['hero_image']['url']='/api/v1/public/website-model-assets/secret.jpg'
    api.post('/website/apply-model',{'model_id':'farol','website':bad},422)
    assert api.get('/website')['configuration']['version']==row['version']
    restored=api.post('/website/restore-model',{'version':row['version']},200)
    assert restored['draft']['headline']=='Antes do primeiro modelo'


def test_checkpoint_references_protect_private_asset(api,client):
    from test_website_design import image_file
    uploaded=client.post(api.base+'/website/assets',headers=api.headers,files={'image':image_file('blue')}).json()
    photo={key:value for key,value in uploaded.items() if key!='id'}
    row=api.post('/website/apply-model',{'model_id':'asas','website':{'design':{'hero_image':photo}}},200)
    api.call('DELETE','/website/assets/'+uploaded['id'],expect=409)
    assert client.get(photo['url']).status_code==404
    restored=api.post('/website/restore-model',{'version':row['version']},200)
    assert restored['draft']['design']['hero_image']==photo


def test_checkpoint_migration_upgrade_downgrade_preserves_existing_content(tmp_path):
    import json
    import os
    import subprocess
    import sys
    from pathlib import Path
    root=Path(__file__).resolve().parents[1]
    script=r'''
import json, sqlite3, os
from alembic import command
from alembic.config import Config
path=os.environ['MIGRATION_TEST_DB']
con=sqlite3.connect(path)
con.execute('CREATE TABLE school_websites (id TEXT PRIMARY KEY, enabled BOOLEAN, design JSON, draft JSON)')
con.execute('INSERT INTO school_websites VALUES (?,?,?,?)',('school-site',1,json.dumps({'sections':[{'id':'real','title':'Conteúdo real'}]}),json.dumps({'headline':'Rascunho anterior'})))
con.commit();con.close()
cfg=Config('alembic.ini')
command.stamp(cfg,'0054_website_design')
command.upgrade(cfg,'0055_website_model_checkpoint')
con=sqlite3.connect(path)
row=con.execute('SELECT enabled,design,draft,model_checkpoint FROM school_websites').fetchone()
assert row[0]==1 and json.loads(row[1])['sections'][0]['title']=='Conteúdo real'
assert json.loads(row[2])['headline']=='Rascunho anterior' and row[3] is None
con.execute('UPDATE school_websites SET model_checkpoint=?',(json.dumps({'headline':'Cópia anterior'}),));con.commit();con.close()
command.downgrade(cfg,'0054_website_design')
con=sqlite3.connect(path)
assert con.execute('SELECT enabled,design,draft FROM school_websites').fetchone()==row[:3]
assert 'model_checkpoint' not in [x[1] for x in con.execute('PRAGMA table_info(school_websites)')]
con.close()
'''
    db=tmp_path/'migration.db'
    result=subprocess.run([sys.executable,'-c',script],cwd=root,env={**os.environ,'DATABASE_URL':'sqlite:///'+str(db),'MIGRATION_TEST_DB':str(db)},capture_output=True,text=True)
    assert result.returncode==0,result.stdout+result.stderr


def test_model_page_merge_preview_apply_routes_and_restore(api,client):
    current=website('Página pública anterior','multipage-model.example.test')
    original_page={'slug':'escola','title':'Minha escola original','published':False,'sections':[{'id':'original','kind':'text','text':'Texto confidencial do rascunho'}]}
    current['design']={'pages':[original_page]}
    row=api.call('PUT','/website',current)
    editor={**current,'version':row['version']}
    preview=api.post('/website/preview-model',{'model_id':'asas','website':editor},200)
    resolved=preview['website'];pages=resolved['design']['pages']
    assert pages[0]==WebsiteDesign(pages=[original_page]).model_dump()['pages'][0]
    assert pages[1]['slug']=='escola-2' and resolved['design']['menu'][0]['url']=='/escola-2'
    assert api.get('/website')['configuration']['version']==row['version']
    assert not api.get('/website')['configuration']['has_checkpoint']
    base='/api/v1/public/schools/'+api.school['id']+'/website'
    assert client.get(base,params={'page':'escola-2'}).status_code==404
    applied=api.post('/website/apply-model',{'model_id':'asas','website':editor},200)
    assert applied['draft']==resolved
    assert client.get(base,params={'page':'escola-2'}).status_code==404
    published=api.post('/website/publish',{'version':applied['version']},200)
    for page in pages[1:]:
        response=client.get(base,params={'page':page['slug']})
        assert response.status_code==200 and response.json()['page']['title']==page['title']
    assert client.get(base,params={'page':'escola'}).status_code==404
    restored=api.post('/website/restore-model',{'version':published['version']},200)
    assert restored['draft']['design']['pages']==WebsiteDesign(pages=[original_page]).model_dump()['pages']
    assert client.get(base,params={'page':'escola-2'}).status_code==200 # restore is draft-only


def test_model_page_limit_and_collisions_are_atomic(api):
    pages=[{'slug':'escola' if i==0 else 'escola-'+str(i+1),'title':'Página '+str(i),'published':bool(i%2),'sections':[]} for i in range(15)]
    row=api.call('PUT','/website/draft',{'headline':'Antes','design':{'pages':pages}})
    payload={'model_id':'asas','website':{**row['draft'],'version':row['version']}}
    api.post('/website/preview-model',payload,422)
    api.post('/website/apply-model',payload,422)
    after=api.get('/website')['configuration']
    assert after['version']==row['version'] and after['draft']==row['draft'] and not after['has_checkpoint']
    payload['website']['design']['pages']=pages[:13]
    preview=api.post('/website/preview-model',payload,200)['website']
    assert len(preview['design']['pages'])==20
    assert preview['design']['pages'][13]['slug']=='escola-14'
    assert preview['design']['menu'][0]['url']=='/escola-14'
    assert preview['design']['pages'][:13]==WebsiteDesign(pages=pages[:13]).model_dump()['pages']


def test_model_reapplication_is_idempotent_preserves_edits_and_draft_flag(api):
    row=api.post('/website/apply-model',{'model_id':'asas','website':{}},200)
    editor={**row['draft'],'version':row['version']}
    page=editor['design']['pages'][0]
    page.update(slug='minha-escola',title='Título editado')
    page['sections'][0]['text']='Texto que não pode ser substituído'
    preview=api.post('/website/preview-model',{'model_id':'asas','website':editor},200)['website']
    assert len(preview['design']['pages'])==7
    assert preview['design']['pages'][0]==page
    assert preview['design']['menu'][0]['url']=='/minha-escola'
    applied=api.post('/website/apply-model',{'model_id':'asas','website':editor},200)
    assert applied['draft']==preview
    editor={**applied['draft'],'version':applied['version']}
    editor['design']['pages'][0]['published']=False
    api.post('/website/preview-model',{'model_id':'asas','website':editor},422)
    api.post('/website/apply-model',{'model_id':'asas','website':editor},422)
    assert api.get('/website')['configuration']['version']==applied['version']


def test_community_news_and_agenda_are_real_feed_sections():
    model=saved_websites()['campus']
    pages={p['slug']:p for p in model['design']['pages']}
    assert pages['noticias']['sections'][0]['kind']=='news'
    assert pages['agenda']['sections'][0]['kind']=='agenda'
    assert pages['agenda']['sections'][0]['title']==pages['noticias']['sections'][0]['title']==''
    assert not pages['agenda']['sections'][0]['items']
    assert pages['contato']['show_contact_details'] is True


def test_opt_in_directions_keep_distinct_home_compositions_and_existing_models():
    models=saved_websites()
    assert {models[key]['design']['direction'] for key in ('horizon','editorial','culture','campus','familias')}=={'standard'}
    assert models['atelier']['theme']=='horizon' and models['atelier']['design']['direction']=='atelier'
    assert models['rota']['theme']=='editorial' and models['rota']['design']['direction']=='rota'
    assert models['nucleo']['theme']=='campus' and models['nucleo']['design']['direction']=='nucleo'
    assert models['atelier']['design']['sections'][0]['id']=='pilares'
    assert models['rota']['design']['pages'][0]['sections'][0]['id']=='jornada'
    assert models['nucleo']['design']['sections'][0]['id']=='historias'
    assert all(page['published'] for key in ('atelier','rota','nucleo') for page in models[key]['design']['pages'])


def test_home_summaries_are_compact_and_editorial_discoveries_are_age_appropriate():
    models={key:site['design'] for key,site in saved_websites().items()}
    for theme in ('horizon','editorial','culture'):
        summary=next(s for s in models[theme]['sections'] if s['id']=='explore')
        assert len(summary['items'])==3
        assert all(card['image'] is None for card in summary['items'])
        assert len({card['text'] for card in summary['items']})==3
        pages={p['slug']:p for p in models[theme]['pages']}
        assert all(card['text']==pages[card['action']['url'][1:]]['introduction'] for card in summary['items'])
    assert models['horizon']['sections'][0]['layout']=='pillars'
    assert len(models['editorial']['sections'])==1
    feature=models['culture']['sections'][0]
    assert feature['layout']=='feature' and feature['image']['url'].endswith('/lab.jpg')
    assert feature['action']=={'label':'Conheça o projeto','url':'/projetos'}
    assert len(models['culture']['sections'])==2 and not feature['items']
    discoveries=next(p for p in models['editorial']['pages'] if p['slug']=='descobertas')
    assert [card['image']['url'].split('/')[-1] for card in discoveries['sections'][0]['items']]==['preschool.jpg','garden.jpg','community.jpg']
    assert models['campus']['sections'][0]['layout']=='magazine'


@pytest.mark.parametrize('existing_checkpoint',[False,True])
def test_resulting_model_size_limit_is_422_without_any_mutation(api,client,existing_checkpoint):
    from copy import deepcopy
    from sqlalchemy import select
    from app.db import SessionLocal
    from app.school_website import SchoolWebsite

    config=website('Publicado preservado','model-size-'+str(existing_checkpoint).lower()+'.example.test')
    row=api.call('PUT','/website',config)
    if existing_checkpoint:
        row=api.post('/website/apply-model',{'model_id':'farol','website':{**config,'version':row['version']}},200)
    pages=[{'slug':'original-'+str(i),'sections':[{'id':'bloco-'+str(j),'kind':'text','text':'x'*10000} for j in range(20)]} for i in range(5)]
    pages.append({'slug':'final','sections':[{'id':'fim-'+str(j),'kind':'text','text':'y'*10000} for j in range(3)]})
    editor={**config,'version':row['version'],'design':{'pages':pages}}
    WebsiteInput(**editor) # The submitted content is valid; only the resolved merge exceeds 1 MB.
    row=api.call('PUT','/website/draft',editor)
    before=api.get('/website')['configuration']
    public_path='/api/v1/public/schools/'+api.school['id']+'/website'
    public_before=client.get(public_path).json()
    def checkpoint():
        with SessionLocal() as db:
            return deepcopy(db.scalar(select(SchoolWebsite).where(SchoolWebsite.school_id==api.school['id'])).model_checkpoint)
    checkpoint_before=checkpoint()
    assert bool(checkpoint_before) is existing_checkpoint
    payload={'model_id':'asas','website':{**row['draft'],'version':row['version']}}
    for route in ('preview-model','apply-model'):
        result=api.post('/website/'+route,payload,422)
        assert '1 MB' in result['detail'] and 'Nenhum conteúdo foi alterado' in result['detail']
        assert 'xxxxxxxx' not in str(result) and len(str(result))<500
        assert api.get('/website')['configuration']==before
        assert checkpoint()==checkpoint_before
        assert client.get(public_path).json()==public_before


def test_family_services_use_school_links_only_when_configured():
    from app.website_render import render

    site = saved_websites()['familias']
    pages = {page['slug']: page for page in site['design']['pages']}
    assert set(pages) == {'escola', 'ensino', 'matriculas', 'agenda', 'noticias', 'contato'}
    data = {'school': {'name': 'Colégio de teste'}, 'identity': {}, 'website': site, 'page': pages['matriculas']}
    assert 'Acessar matrícula online<span' not in render(data)
    site.update(admission_url='https://ingresso.example.test/online', portal_url='https://familia.example.test/')
    page = render(data)
    assert 'href="https://ingresso.example.test/online">Acessar matrícula online<span' in page
    assert 'href="https://familia.example.test/">Portal da família<span' in page
    assert 'Acessar matrícula online<span' not in render({**data, 'page': pages['ensino']})


def test_directions_keep_their_own_pages_when_applied_over_parent_theme():
    from app.school_website import resolve_website_model
    models = saved_websites()
    for model_id, theme in [('asas','horizon'), ('patio','editorial'), ('farol','campus')]:
        original = website_values(WebsiteInput(**models[theme]), exclude_enabled=True)
        result = resolve_website_model(model_id, original)
        pages = result['design']['pages']
        assert pages[:6] == original['design']['pages']
        assert len(pages) == (11 if model_id == 'farol' else 13)
        own_pages = {p['slug'] for p in pages if p['model_origin'].startswith(model_id + ':')}
        assert {link['url'][1:] for link in result['design']['menu'] if link['url'].startswith('/')} <= own_pages
        validate_page_links(result['design'])
        assert resolve_website_model(model_id, result)['design']['pages'] == pages
    assert [s['kind'] for s in models['atelier']['design']['sections']] == ['split', 'gallery']
    assert [s['kind'] for s in models['rota']['design']['sections']] == ['steps', 'split']
    assert [s['kind'] for s in models['nucleo']['design']['sections']] == ['news', 'agenda']

@pytest.mark.parametrize("key,count", [("asas",7), ("patio",7), ("farol",5), ("travessia",7), ("almanaque",7), ("mosaico",7)])
def test_institutional_sites_follow_brand_and_have_working_routes(key, count):
    from app.website_render import render
    entry = next(e for e in catalog()['items'] if e['id'] == key)
    site = WebsiteInput(**entry['website']).model_dump()
    design = site['design']
    assert design['direction'] == key and not design['demonstration']
    assert len(design['pages']) == count and len(design['menu']) == 4
    assert len({page['slug'] for page in design['pages']}) == count
    assert all(page['sections'] and page['published'] for page in design['pages'])
    validate_page_links(design)
    assert not any(word in str(entry) for word in ('Navegantes', 'logo_url', 'primary_color', 'secondary_color'))
    for name, primary, secondary, letter in [('Colégio Azul','#5288ca','#073045','a'), ('Escola Terra','#603212','#3f2412','b')]:
        logo = '/api/v1/institution/assets/' + letter*64 + '.png'
        brand = dict(display_name=name, primary_color=primary, secondary_color=secondary, logo_url=logo)
        payload = dict(website=site, school=dict(name='Instituição'), identity=brand, posts=[])
        home=render(payload)
        assert name in home and logo in home and 'direction-'+key in home
        assert '--brand:'+primary+';--ink:'+secondary+';--font:var(--institution-font' in home
        assert 'href="/site/agendar-visita"' in home and home.count('href="/matriculas"') >= 2
        for page in design['pages']:
            html=render({**payload,'page':page})
            assert 'class="wordmark" href="/"' in html and page['title'] in html
        site_with_links={**site, 'admission_url':'https://inscricao.example.test/', 'font_override':'georgia'}
        custom=render({**payload,'website':site_with_links})
        assert custom.count('href="https://inscricao.example.test/"')>=2
        assert '--font:Georgia,serif' in custom

@pytest.mark.parametrize('key', list(saved_websites()))
def test_retired_design_survives_but_is_not_a_new_choice(api, client, key):
    old = saved_websites()[key]
    design = WebsiteInput(**old).design
    assert len(design.pages) == 6 and len(design.menu) == 6
    assert 1 <= len(design.sections) <= 2 and all(p.published and p.sections for p in design.pages)
    validate_page_links(design.model_dump())
    config = {**website('Publicado', key + '.example.test'), **old, 'confirm_demonstration': True}
    original = api.call('PUT','/website',config)
    url = '/api/v1/public/schools/' + api.school['id'] + '/website'
    before = client.get(url).json()['html']
    editor = {**config, 'headline':'Rascunho com conteúdo próprio', 'version':original['version']}
    row = api.call('PUT', '/website/draft', editor)
    saved = api.get('/website')['configuration']
    assert saved['draft']['headline'] == editor['headline']
    assert saved['draft']['design'] == original['design']
    source = {**saved['draft'], 'version':row['version']}
    for route in ('preview-model', 'apply-model'):
        api.post('/website/' + route, {'model_id':key, 'website':source}, 422)
    assert api.get('/website')['configuration'] == saved
    applied = api.post('/website/apply-model', {'model_id':'patio','website':source}, 200)
    assert applied['draft']['design']['pages'][:6] == saved['draft']['design']['pages']
    restored = api.post('/website/restore-model', {'version':applied['version']}, 200)
    assert restored['draft'] == saved['draft']
    assert client.get(url).json()['html'] == before
    api.post('/website/publish', {'version':restored['version'],'confirm_demonstration':True},200)
    assert editor['headline'] in client.get(url).json()['html']

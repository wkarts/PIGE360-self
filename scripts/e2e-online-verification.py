#!/usr/bin/env python3
"""Real HTTP/browser regression; synthetic accounts only, no external delivery."""
import base64, io, json, os, socket, subprocess, sys, tempfile, time
from pathlib import Path
from datetime import timedelta
ROOT=Path(__file__).resolve().parents[1]
TEMP=Path(tempfile.mkdtemp(prefix='pige-online-verification-'))
OUT=Path(os.environ.get('PIGE_E2E_EVIDENCE_DIR',str(TEMP/'evidence')));OUT.mkdir(parents=True,exist_ok=True)
with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
URL=f'http://127.0.0.1:{port}'
os.environ.update({'DATABASE_URL':'sqlite:///'+str(TEMP/'db.sqlite'),'ALLOW_SQLITE':'true','APP_ENV':'test','APP_URL':URL,'ALLOWED_HOSTS':'127.0.0.1,localhost','APP_SECRET_KEY':'synthetic-online-verification-secret-0123456789','SETUP_TOKEN':'synthetic-setup-token-0123456789','STORAGE_PATH':str(TEMP/'files'),'FRONTEND_PATH':str(ROOT/'frontend/dist'),'COOKIE_SECURE':'false','INTEGRATION_ENCRYPTION_KEY':base64.urlsafe_b64encode(b'0'*32).decode(),'CONNECT_API_BASE_URL':'https://connect.example.test','CONNECT_API_KEY':'synthetic-connect-key','CONNECT_ALLOWED_HOSTS':'connect.example.test'})
sys.path.insert(0,str(ROOT/'backend'))
from app.config import settings
from app.db import SessionLocal,now
from app import models as m
from app.integration_core import unseal
from sqlalchemy import select
from app.portal_access import today
import httpx
from PIL import Image
from pypdf import PdfReader
from playwright.sync_api import sync_playwright,expect
password='Synthetic-Only-Password-2026!'
env={**os.environ,'PYTHONPATH':str(ROOT/'backend')}
subprocess.run([sys.executable,'-m','alembic','upgrade','head'],cwd=ROOT/'backend',env=env,check=True,stdout=subprocess.DEVNULL)
log=(OUT/'server.log').open('w');proc=subprocess.Popen([sys.executable,'-m','uvicorn','app.main:app','--host','127.0.0.1','--port',str(port)],cwd=ROOT/'backend',env=env,stdout=log,stderr=log)
try:
 client=httpx.Client(base_url=URL,timeout=30,trust_env=False)
 for _ in range(100):
  try:
   if client.get('/health/ready').status_code==200:break
  except httpx.HTTPError:pass
  time.sleep(.1)
 r=client.post('/api/v1/setup',headers={'X-Setup-Token':env['SETUP_TOKEN']},json={'admin_name':'Secretaria Teste','admin_email':'secretaria@example.com','admin_password':password,'company_name':'Mantenedora Exemplo','school_name':'Escola Exemplo','academic_year':2027});assert r.status_code==201,r.text
 token=client.post('/api/v1/auth/login',json={'email':'secretaria@example.com','password':password}).json()['access_token'];headers={'Authorization':'Bearer '+token}
 school=client.get('/api/v1/schools',headers=headers).json()[0];base='/api/v1/schools/'+school['id']
 def post(path,data):
  r=client.post(base+path,headers=headers,json=data);assert r.is_success,(path,r.text);return r.json()
 unit=post('/units',{'name':'Unidade Centro'})
 year=post('/academic-years',{'name':'2028','starts_on':'2028-01-01','ends_on':'2028-12-31'})
 grade=post('/grades',{'name':'Etapa Exemplo'});shift=post('/shifts',{'name':'Matutino'})
 group=post('/class-groups',{'name':'Turma Exemplo','unit_id':unit['id'],'academic_year_id':year['id'],'grade_id':grade['id'],'shift_id':shift['id'],'capacity':10})
 campaign=post('/admission-campaigns',{'slug':'matriculas-e2e','title':'Matrículas Exemplo','academic_year_id':year['id'],'class_group_ids':[group['id']],'opens_on':str(today()-timedelta(days=1)),'closes_on':str(today()+timedelta(days=30)),'active':True,'require_verified_contact':True,'privacy_notice':'Dados sintéticos usados somente para verificar o processo de matrícula da escola.'})
 r=client.post('/api/v1/portal/register',headers={'X-CSRF-Protection':'1'},json={'campaign_slug':campaign['slug'],'name':'Responsável Exemplo','email':'responsavel@example.com','password':password,'phone':'75999990000','accept_privacy':True,'terms_version':'1'});assert r.status_code==201,r.text
 with SessionLocal() as db:
  instance=m.ConnectInstance(company_id=school['company_id'],school_id=school['id'],name='shared-existing-hub',source='adopted',status='open',primary=True)
  db.add(instance);db.flush();db.add(m.ConnectSchoolBinding(school_id=school['id'],instance_id=instance.id,updated_at=now()));db.commit()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,args=['--no-sandbox'],executable_path=os.getenv('CHROMIUM_PATH'));page=browser.new_page(viewport={'width':390,'height':844})
  errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
  page.goto(URL+'/online.html?campaign='+campaign['slug']);page.get_by_label('E-mail',exact=True).fill('responsavel@example.com');page.get_by_label('Senha',exact=True).fill(password);page.get_by_role('button',name='Entrar no portal',exact=True).click()
  expect(page.get_by_role('button',name='Enviar código por WhatsApp',exact=True)).to_be_enabled()
  page.get_by_role('button',name='Nova pré-matrícula',exact=True).click()
  page.get_by_label('Nome completo do aluno *',exact=True).fill('Aluno Exemplo');page.get_by_label('Data de nascimento *',exact=True).fill('2017-03-10');page.get_by_role('button',name='Continuar',exact=True).click()
  page.get_by_label('Turma pretendida *').select_option(group['id']);page.get_by_role('button',name='Continuar',exact=True).click();page.get_by_role('button',name='Salvar e enviar documentos',exact=True).click()
  expect(page.get_by_role('button',name='Enviar documento manualmente',exact=True)).to_be_visible()
  image=io.BytesIO();Image.new('RGB',(30,30)).save(image,'PNG')
  for name in ('certidao.png','comprovante.png'):
   page.get_by_label('Arquivo',exact=True).set_input_files({'name':name,'mimeType':'image/png','buffer':image.getvalue()})
   page.get_by_role('button',name='Enviar documento manualmente',exact=True).click();expect(page.get_by_text(name,exact=True)).to_be_visible()
  page.get_by_role('button',name='Enviar código por WhatsApp',exact=True).click();expect(page.get_by_text('Código solicitado por WhatsApp. O código vale por 10 minutos.',exact=True)).to_be_visible()
  with SessionLocal() as db:
   job=db.scalar(select(m.ConnectMessageJob));payload=unseal(job.encrypted_payload)
   import re
   code=re.search(r'\b\d{6}\b',payload['text'])[0]
  page.get_by_label('Código recebido',exact=True).fill(code);page.get_by_role('button',name='Confirmar contato',exact=True).click()
  expect(page.get_by_role('button',name='Enviar documento manualmente',exact=True)).to_be_visible()
  for label in page.get_by_role('checkbox').all():
   if label.is_visible():label.check()
  page.get_by_role('button',name='Enviar pré-matrícula',exact=True).click()
  expect(page.get_by_text('Inscrição enviada. Acompanhe a análise nesta página.',exact=True)).to_be_visible()
  responsive={}
  for width in (320,390,768,1440):
   page.set_viewport_size({'width':width,'height':900});page.screenshot(path=str(OUT/f'online-{width}.png'),full_page=True)
   responsive[str(width)]=page.evaluate('document.documentElement.scrollWidth<=innerWidth');assert responsive[str(width)]
  assert not errors,errors
  data=client.get('/api/v1/portal/admissions').json()['items'][0];assert data['status']=='submitted' and len(data['attachments'])==2
  first=post('/document-templates',{'name':'Contrato inicial da matrícula','kind':'educational_contract','body':'Contrato inicial de {{aluno.nome}} com {{escola.nome}}.','require_signature':True})
  other=post('/document-templates',{'name':'Contrato alternativo da matrícula','kind':'educational_contract','body':'Contrato alternativo de {{aluno.nome}} com {{escola.nome}}.','require_signature':True})
  admin=browser.new_page(viewport={'width':1440,'height':1000});admin.on('pageerror',lambda error:errors.append(str(error)))
  admin.goto(URL+'/');admin.get_by_label('E-mail',exact=True).fill('secretaria@example.com');admin.get_by_label('Senha',exact=True).fill(password);admin.get_by_role('button',name='Entrar na aplicação').click()
  expect(admin.get_by_role('heading',name='Visão geral',exact=True)).to_be_visible();admin.goto(URL+'/#/online')
  admin.locator('.x-record',has_text='Aluno Exemplo').click()
  admin.get_by_label('Justificativa / parecer para a próxima ação',exact=True).fill('Identidade e documentação sintéticas conferidas pela Direção.')
  admin.get_by_label('Conferi a identidade, os documentos e a legitimidade',exact=False).check();admin.get_by_role('button',name='Aprovar e criar matrícula em preparação',exact=True).click()
  admin.get_by_role('button',name='3 · Contrato',exact=True).click()
  admin.get_by_text('Atualizar versão ou trocar modelo',exact=True).click()
  choice=admin.get_by_role('form',name='Alterar contrato vinculado')
  expect(choice).to_be_visible()
  def choose_contract(ident,reason):
   details=admin.locator('.admission-model-settings')
   if not details.evaluate('(element)=>element.open'):details.locator('summary').click()
   choice.get_by_label('Contrato a vincular').select_option(ident)
   choice.get_by_label('Justificativa da alteração do contrato',exact=True).fill(reason)
   choice.get_by_role('button',name='Confirmar alteração do contrato',exact=True).click()
   expect(admin.get_by_text('Nova revisão vinculada.',exact=False)).to_be_visible()
  def issue_contract():
   admin.get_by_role('button',name='Preparar contrato',exact=True).click()
   issue_button=admin.get_by_role('button',name='Emitir contrato da revisão aprovada',exact=True)
   expect(issue_button).to_be_disabled()
   admin.get_by_role('checkbox',name='Confirmo a emissão sem valores informados',exact=True).check()
   issue_button.click()
   expect(admin.get_by_text('Contrato emitido da revisão aprovada.',exact=False)).to_be_visible()
  choose_contract(first['id'],'Vincular contrato conferido para esta matrícula sintética.')
  issue_contract()
  a=client.get(base+'/admissions/'+data['id'],headers=headers).json();old_id=a['contract']['issued_document_id']
  portal_issued='/api/v1/portal/admissions/'+data['id']+'/issued/'
  original=client.get(portal_issued+old_id)
  assert original.status_code==200 and original.content.startswith(b'%PDF-')
  response=client.patch(base+'/document-templates/'+first['id'],headers=headers,json={'version':first['version'],'body':'Contrato inicial atualizado de {{aluno.nome}} com {{escola.nome}}.'});assert response.is_success,response.text
  if not admin.locator('.admission-model-settings').evaluate('(element)=>element.open'):admin.get_by_text('Atualizar versão ou trocar modelo',exact=True).click()
  admin.get_by_role('button',name='Atualizar modelos disponíveis',exact=True).click()
  expect(admin.get_by_text('Modelos e revisões atualizados.',exact=False)).to_be_visible()
  choose_contract(first['id'],'Atualizar o vínculo para a revisão mais recente do modelo.')
  a=client.get(base+'/admissions/'+data['id'],headers=headers).json();assert a['contract_template_version']==2 and not a['contract']['issued_document_id']
  issue_contract()
  choose_contract(other['id'],'Trocar explicitamente o modelo do contrato desta matrícula.')
  a=client.get(base+'/admissions/'+data['id'],headers=headers).json();assert a['contract_template_id']==other['id'] and a['contract_template_version']==1
  issue_contract()
  a=client.get(base+'/admissions/'+data['id'],headers=headers).json();assert len([d for d in a['issued_documents'] if d['kind']=='template'])==3
  historical=next(doc for doc in a['issued_documents'] if doc['id']==old_id)
  assert historical['superseded'] and not historical['downloadable']
  blocked=client.get(portal_issued+old_id)
  assert blocked.status_code==409 and 'substituída' in blocked.json()['detail']
  current=client.get(portal_issued+a['contract']['issued_document_id'])
  assert current.status_code==200 and current.content.startswith(b'%PDF-') and current.content!=original.content
  assert client.get(base+'/admission-campaigns',headers=headers).json()[0]['contract_template_id'] is None
  admin.get_by_text('Histórico de contratos emitidos',exact=True).click()
  expect(admin.get_by_text('Via substituída · histórico',exact=False)).to_have_count(2)
  for width in (390,1440):
   admin.set_viewport_size({'width':width,'height':1000});assert admin.evaluate('document.documentElement.scrollWidth<=innerWidth')
   admin.screenshot(path=str(OUT/f'contract-choice-{width}.png'),full_page=True)
  # Configure variable requirements through the actual editor, then resume a saved contract.
  admin.goto(URL+'/#/contracts')
  admin.get_by_role('button',name='+ Novo modelo',exact=True).click()
  expect(admin.get_by_label('Cláusulas e conteúdo',exact=True)).to_be_visible()
  expect(admin.get_by_label('Selecionar DOCX de até 8 MB',exact=True)).to_be_visible()
  admin.get_by_label('Nome do modelo',exact=True).fill('Contrato parametrizado da inscrição')
  expect(admin.get_by_role('tab',name='Editar',exact=True)).to_have_attribute('aria-selected','true')
  editor=admin.get_by_role('textbox',name='Cláusulas e conteúdo',exact=True)
  expect(editor).to_have_attribute('contenteditable','true')
  editor.click()
  lines=['Aluno: {{aluno.nome}}','Data: {{assinatura.data}}','Valor: R$ {{financeiro.valor_parcela}}',
         'UF: {{assinatura.uf}}','CONTRATANTE II','Nome: {{contratante2.nome}}','CPF: {{contratante2.cpf}}',
         'TESTEMUNHAS','Nome: {{testemunha1.nome}} · CPF: {{testemunha1.cpf}}']
  for index,line in enumerate(lines):
   if index: editor.press('Enter')
   admin.keyboard.insert_text(line)
  expect(editor.locator('p')).to_have_text(lines)
  text_before=editor.inner_text()
  admin.get_by_role('tab',name='Prévia',exact=True).click()
  expect(editor).not_to_be_visible()
  pages=admin.locator('.contract-proof-pages img')
  expect(pages.first).to_be_visible(timeout=30000)
  assert pages.first.evaluate('async image => { await image.decode(); return image.naturalWidth > 0; }')
  with admin.expect_download() as draft_download:
   admin.get_by_role('button',name='Baixar PDF',exact=True).click()
  draft=PdfReader(draft_download.value.path())
  expect(pages).to_have_count(len(draft.pages))
  draft_text=' '.join(p.extract_text() or '' for p in draft.pages)
  assert 'CONTRATANTE II' in draft_text and '[Nome do aluno]' in draft_text and '{{' not in draft_text
  admin.get_by_role('tab',name='Editar',exact=True).click()
  expect(editor).to_be_visible()
  assert editor.inner_text()==text_before
  admin.get_by_role('button',name='Inserir campo',exact=True).click()
  admin.get_by_label('Buscar campo',exact=True).fill('nome do aluno')
  expect(admin.get_by_role('button',name='Nome do aluno',exact=True)).to_be_visible()
  for width in (390,1440):
   admin.set_viewport_size({'width':width,'height':850})
   assert admin.evaluate('document.documentElement.scrollWidth<=innerWidth')
   admin.get_by_role('region',name='Editor do modelo').screenshot(path=str(OUT/f'contract-editor-{width}.png'))
  admin.get_by_role('tab',name='Campos',exact=True).click()
  parameters=admin.get_by_role('region',name='Parâmetros das variáveis do contrato')
  parameters.locator('article',has_text='assinatura.data').get_by_label('Obrigatória',exact=True).check()
  admin.get_by_role('button',name='Salvar modelo',exact=True).click()
  expect(admin.get_by_text('Modelo salvo.',exact=False)).to_be_visible()
  models=client.get(base+'/document-templates?include_inactive=true',headers=headers).json()['items'];parameterized=next(t for t in models if t['name']=='Contrato parametrizado da inscrição')
  assert parameterized['field_options']['assinatura.data']['required'] is True
  assert not parameterized['field_options']['contratante2.nome']['required']
  admin.get_by_role('tab',name='Inscrições online',exact=True).click()
  choice_details=admin.locator('details').filter(has=admin.get_by_text('Atualizar versão ou trocar modelo',exact=True)).last
  if choice_details.get_attribute('open') is None:
   admin.get_by_text('Atualizar versão ou trocar modelo',exact=True).click()
  admin.get_by_role('button',name='Atualizar modelos disponíveis',exact=True).click()
  choose_contract(parameterized['id'],'Modelo parametrizado e conferido para a matrícula de teste.')
  admin.get_by_role('button',name='Preparar contrato',exact=True).click()
  date_input=admin.get_by_label('Data da assinatura',exact=True)
  expect(date_input).to_have_attribute('type','date')
  expect(admin.get_by_label('UF da assinatura',exact=True)).to_have_js_property('tagName','SELECT')
  expect(admin.get_by_role('button',name='Conferir PDF timbrado',exact=True)).to_be_disabled()
  date_input.fill('2027-02-10');admin.get_by_label('Valor da parcela',exact=True).fill('950,00')
  back_to_queue=admin.get_by_role('button',name='Voltar à fila',exact=False)
  close_admission=admin.get_by_role('dialog',name='Voltar à fila de inscrições?')
  back_to_queue.click()
  expect(close_admission).to_be_visible()
  close_admission.get_by_role('button',name='Continuar editando',exact=True).click()
  expect(close_admission).to_have_count(0)
  expect(date_input).to_have_value('2027-02-10')
  expect(admin.get_by_label('Valor da parcela',exact=True)).to_have_value('950,00')
  admin.get_by_role('button',name='Salvar rascunho',exact=True).click()
  expect(admin.get_by_text('Rascunho salvo nesta matrícula e revisão.',exact=False)).to_be_visible()
  admin.reload();admin.locator('.x-record',has_text='Aluno Exemplo').click()
  admin.get_by_role('button',name='Preparar contrato',exact=True).click()
  expect(admin.get_by_label('Data da assinatura',exact=True)).to_have_value('2027-02-10')
  expect(admin.get_by_label('Valor da parcela',exact=True)).to_have_value('950,00')
  admin.get_by_label('Valor da parcela',exact=True).fill('975,00')
  back_to_queue.click()
  close_admission.get_by_role('button',name='Descartar e voltar',exact=True).click()
  expect(close_admission).to_have_count(0)
  admin.locator('.x-record',has_text='Aluno Exemplo').click()
  admin.get_by_role('button',name='Preparar contrato',exact=True).click()
  expect(admin.get_by_label('Valor da parcela',exact=True)).to_have_value('950,00')
  with admin.expect_download() as download:
   admin.get_by_role('button',name='Conferir PDF timbrado',exact=True).click()
  pdf_text='\n'.join(p.extract_text() or '' for p in PdfReader(download.value.path()).pages)
  assert '{{' not in pdf_text and '}}' not in pdf_text
  assert '950,00' in pdf_text and '10/02/2027' in pdf_text
  assert all(label not in pdf_text for label in ('CONTRATANTE II','TESTEMUNHAS','CPF:','UF:'))
  for width in (320,390,768,1024,1440,1920,2560):
   admin.set_viewport_size({'width':width,'height':1000})
   assert admin.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
   admin.screenshot(path=str(OUT/f'contract-workspace-{width}.png'),full_page=True)
   responsive['contract_'+str(width)]=admin.evaluate('document.documentElement.scrollWidth<=innerWidth')
  issue_button=admin.get_by_role('button',name='Emitir contrato da revisão aprovada',exact=True)
  expect(issue_button).to_be_enabled()
  expect(admin.get_by_role('checkbox',name='Confirmo a emissão sem valores informados',exact=True)).to_have_count(0)
  issue_button.click()
  expect(admin.get_by_text('Contrato emitido da revisão aprovada.',exact=False)).to_be_visible()
  admin.get_by_role('button',name='4 · Efetivação',exact=True).click()
  expect(admin.get_by_role('heading',name='Efetivação da matrícula',exact=True)).to_be_visible()
  expect(admin.get_by_role('button',name='Efetivar matrícula e emitir comprovante',exact=True)).to_be_disabled()
  assert not errors,errors
  result={'status':'passed','checks':['Instância preexistente compartilhada selecionada sem integração legada','Botão WhatsApp disponível no fluxo da matrícula','Dois documentos anexados manualmente sem catálogo','Confirmação de código mantém inscrição aberta','Inscrição concluída pela interface com contato confirmado','Contrato vinculado na análise sem alterar campanha','Revisão atualizada pela interface após recarregar modelos','Troca para outro modelo v1 preserva três registros e permite baixar a via vigente','Obrigatoriedade configurada por variável no editor real','Rascunho retomado após recarregar a aplicação','Cancelar conserva os campos do contrato e descartar volta à fila sem alterar o rascunho salvo','Calendário e seletor UF conforme o campo','PDF real sem marcadores, rótulos vazios ou contratantes inventados','Efetivação mostra os requisitos restantes na mesma matrícula'],'responsive':responsive,'javascript_errors':errors,'browser':browser.version,'external_delivery':'Não executada; código sintético da fila usado na confirmação','database':'SQLite temporário'}
  (OUT/'results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False));browser.close()
finally:
 proc.terminate();proc.wait(timeout=10);log.close()

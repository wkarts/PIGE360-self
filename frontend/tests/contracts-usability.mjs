/** Biblioteca, revisão e emissão com o Vue compilado, sem usar pessoas, PDFs ou notificações reais. */
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

let focused='';
const sandbox={
  console,crypto:webcrypto,URL,URLSearchParams,Intl,Headers,FormData,File,Blob,Event,CustomEvent,
  AbortController,AbortSignal,setTimeout,clearTimeout,addEventListener(){},
  location:{pathname:'/',hash:'',origin:'http://test',search:''},navigator:{onLine:true},
  history:{replaceState(){}},localStorage:{getItem:()=>null,setItem(){}},
  document:{createElement:()=>({}),querySelector:()=>null,querySelectorAll:()=>[],getElementById:id=>({
    focus(){focused=id;},scrollIntoView(){},querySelector:()=>({focus(){focused=id;}}),
  })},
  fetch(){throw new Error('Rede desabilitada no teste de contratos.');},
};
sandbox.window=sandbox;
vm.createContext(sandbox);
const load=file=>vm.runInContext(readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),sandbox,{filename:file});
load('vendor/vue-3.5.13.global.prod.js');load('renders.js');
sandbox.Vue.onMounted=()=>{};
sandbox.Vue.onUnmounted=()=>{};
sandbox.Vue.createApp=()=>({mount(){}});
load('app.js');
const component=sandbox.PigeContracts.component;
const permissions=['academic.write','documents.read','documents.generate','admissions.write'];
const create=(access=permissions)=>component.setup({schoolId:'s',permissions:access,role:'admin'});
const ctx=create(),s=ctx.state;
const render=()=>component.render.call(ctx,ctx,[]);
function nodes(node){
  return node&&typeof node==='object'?[node,...(Array.isArray(node.children)?node.children.flatMap(nodes):[])]:[];
}
const button=label=>nodes(render()).find(n=>n.type==='button'&&n.children===label);
const model={id:'t',name:'Prestação de serviços',kind:'educational_contract',academic_year_id:'2027',version:1,active:true};
const general={...model,id:'g',name:'Modelo geral',kind:'declaration',academic_year_id:null};
const archive={...model,id:'a',academic_year_id:'2026',active:false};
const student={id:'m',number:'123',student_name:'Aluno de teste',year_name:'2027',status:'active'};
const current={id:'via',version:1,template_id:'t',template_name:model.name,issue_revision:1,can_notify_family:true};
let available=[model],notices=0,issues=0,draftValues={};
sandbox.PigeAPI.request=async url=>{
  if(url==='/schools/s/document-templates?include_inactive=true')return {items:[model,general,archive]};
  if(url==='/schools/s/document-templates/fields')return {fields:[]};
  if(url==='/schools/s/academic-years')return [{id:'2027',name:'2027'},{id:'2026',name:'2026'}];
  if(url==='/schools/s/document-templates?enrollment_id=m')return {items:available};
  if(url==='/schools/s/enrollments/m/contracts')return {items:[{...current,can_notify_family:!notices}],preparations:[]};
  if(url.startsWith('/schools/s/document-templates/t/preparation?'))return {version:2,values:{...draftValues},issue_revision:1};
  if(url.startsWith('/schools/s/enrollments?page_size=20'))return {items:[]};
  throw new Error('Consulta inesperada '+url);
};
sandbox.PigeAPI.post=async(url,payload)=>{
  if(url.endsWith('/preview')&&payload.values['financeiro.valor_parcela']==='inválido')throw Object.assign(new Error('Valor inválido'),{status:422});
  if(url==='/schools/s/issued-documents/via/notify-family'){notices++;return {noticed:true};}
  if(url==='/schools/s/document-templates/t/preview')return {
    template_version:1,variables:{'assinatura.data':payload.values['assinatura.data']||'','testemunha1.nome':'','financeiro.valor_parcela':payload.values['financeiro.valor_parcela']||''},
    missing_fields:payload.values['assinatura.data']?[]:['assinatura.data'],
    field_meta:{'assinatura.data':{required:true,automatic:false,label:'Data da assinatura'}},
    financial_review:{without_values:true,rows:[]},
  };
  if(url.endsWith('/issue'))issues++;
  throw new Error('Alteração inesperada '+url);
};

await ctx.load();
assert.equal(s.error,'');
s.librarySearch='SERVICOS 2027';
assert.deepEqual(Array.from(ctx.pageTemplates(),t=>t.id),['t']);
s.libraryStatus='inactive';
assert.equal(ctx.pageTemplates().length,0);
assert.ok(button('Limpar filtros'));
ctx.resetFilters();
s.libraryYear='2027';
assert.deepEqual(Array.from(ctx.pageTemplates(),t=>t.id),['t','g'],'O ano inclui modelos de uso geral');
assert.equal(ctx.validity(general),'Sem limite de datas');
await ctx.startIssue(general);
s.enrollmentSearch='sem resultado';
await ctx.searchEnrollments();
assert.ok(nodes(render()).some(n=>n.props?.role==='status'&&/Nenhuma matrícula/.test(n.children)));
await ctx.chooseEnrollment(student);
assert.equal(s.templateId,'','Sem aplicação no ano ou vigência, não selecionar por conta própria');
assert.match(s.notice,/vigência/);
await ctx.clearEnrollment();
await ctx.startIssue(model);
await ctx.chooseEnrollment(student);
assert.equal(s.templateId,'t');
assert.equal(s.templateVersion,1);
await ctx.preview();
assert.deepEqual(Array.from(ctx.missingValues()),['assinatura.data']);
button('Ir ao primeiro pendente').props.onClick();
assert.equal(focused,ctx.editorId+'-field-assinatura.data');
ctx.setFieldValue('assinatura.data','2027-01-01');
assert.equal(ctx.missingValues().length,0);
assert.equal(ctx.previewBlocked(),true,'Edição invalida a prévia até atualizar');
await ctx.preview();
assert.equal(ctx.previewBlocked(),false);
assert.equal(ctx.needsFinancialConfirmation(),true);
await ctx.issue();
assert.equal(issues,0);
assert.match(s.error,/Confirme a emissão sem valores/);

available=[{...model,version:2}];
await ctx.load();
assert.ok(ctx.templateChanged());
assert.equal(ctx.previewBlocked(),true);
assert.equal(s.values['assinatura.data'],'2027-01-01');
assert.equal(s.draftDirty,true);
sandbox.PigeDialogs.confirm=async()=>false;
await ctx.selectTemplate({target:{value:'t'}});
assert.equal(s.templateVersion,1,'Cancelar a troca conserva o rascunho da revisão anterior');
sandbox.PigeDialogs.confirm=async()=>true;
await ctx.selectTemplate({target:{value:'t'}});
assert.equal(s.templateVersion,2);
assert.equal(s.preview,null);
assert.equal(s.draftDirty,false);

const doc=s.contractRecords[0];
assert.equal(create(['documents.read']).canNotify(doc),false);
assert.equal(ctx.canNotify({...doc,superseded:true}),false);
sandbox.PigeDialogs.confirm=async()=>false;
await ctx.notifyContract(doc);
assert.equal(notices,0);
let decide;
sandbox.PigeDialogs.confirm=()=>new Promise(resolve=>{decide=resolve;});
const cancelled=ctx.notifyContract(doc);
s.contractRecords=[];
decide(true);await cancelled;
assert.equal(notices,0,'Mudança de contexto invalida a confirmação');
await ctx.loadContracts();
const pending=ctx.notifyContract(s.contractRecords[0]);
await ctx.notifyContract(s.contractRecords[0]);
decide(true);await pending;
assert.equal(notices,1,'Um aviso após confirmação, mesmo com duplo clique');
assert.equal(button('Notificar família'),undefined);

// Um dado incompleto salvo deve continuar acessível para correção, sem apresentar uma prévia como válida.
const correction=component.setup({schoolId:'s',role:'admin',permissions,enrollmentId:'anterior',issuedId:'via-anterior'});
assert.equal(correction.hasDocumentContext(),true);
await correction.clearEnrollment();
assert.equal(correction.hasDocumentContext(),false);
await correction.chooseEnrollment(student);
assert.equal(correction.state.documentEnrollmentId,student.id);
assert.equal(correction.state.documentIssuedId,'');
await correction.startIssue(available[0]);
draftValues={'financeiro.valor_parcela':'inválido'};
await correction.preview();
assert.match(correction.state.error,/Valor inválido/);
assert.equal(correction.state.values['financeiro.valor_parcela'],'inválido');
assert.ok(correction.state.preview);
assert.equal(correction.previewBlocked(),true);
correction.setFieldValue('financeiro.valor_parcela','120,00');
correction.setFieldValue('assinatura.data','2027-01-01');
await correction.preview();
assert.equal(correction.previewBlocked(),false);

await ctx.beginNew();
s.draft.source_docx_file_id='arquivo';
s.draft.docx_mapping=[{id:0,field:'aluno.nome',accepted:true,confidence:'review'},{id:1,accepted:false,preserve:true,confidence:'review'}];
s.docxPreviewed=true;s.draft.docx_reviewed=true;
assert.equal(ctx.pendingMappings().length,0);
ctx.changeMappingField(s.draft.docx_mapping[0]);
assert.equal(ctx.pendingMappings().length,1);
assert.equal(s.docxPreviewed,false);
assert.equal(s.draft.docx_reviewed,false);
assert.equal(s.draft.active,false);
button('Ir ao primeiro pendente').props.onClick();
await sandbox.Vue.nextTick();
assert.equal(focused,ctx.editorId+'-mapping-0');

// A cópia editável conserva o modelo Word existente e os parâmetros não podem vazar entre as duas revisões.
const word={...model,id:'word',source_docx_file_id:'arquivo'};
s.selected=word;s.draft.name='Documento do Word';s.draft.field_options={'aluno.nome':{required:true}};
const text='Nome do aluno {{aluno.nome}}';
const rich={version:1,paragraphs:[{align:'right',runs:[{text,bold:true}]}]};
const captured=[];
const request=sandbox.PigeAPI.request;
sandbox.PigeAPI.request=async (url,options)=>{
  if(url.endsWith('/preview-pages')){
    if(url.includes('document-templates'))captured.push({url,data:JSON.parse(options.body)});
    return {page_count:1,pages:['data:image/jpeg;base64,QQ=='],pdf_base64:'JVBERi0='};
  }
  return request(url,options);
};
sandbox.PigeAPI.post=async(url,data)=>{
  if(url.endsWith('/document-sources/prepare'))return {body:text,rich_text:rich,has_letterhead:true,letterhead_url:'data:image/png;base64,QQ=='};
  if(url==='/schools/s/document-templates'){captured.push({url,data});return {...model,...data,id:'novo'};}
  throw new Error('Alteração inesperada '+url);
};
sandbox.PigeAPI.patch=()=>{throw new Error('A cópia não pode atualizar o modelo do Word.');};
sandbox.PigeAPI.downloadPost=async(url,data,file)=>{captured.push({url,data,file});};
sandbox.PigeDialogs.confirm=async()=>true;
await ctx.makeEditableCopy();
assert.equal(s.selected,null);
assert.equal(s.draft.source_docx_file_id,null);
assert.equal(s.draft.active,false);
assert.equal(s.draft.rich_text.paragraphs[0].runs[0].bold,true);
ctx.variableOptions('aluno.nome').required=false;
await ctx.restoreWord();
assert.equal(s.selected.id,word.id);
assert.equal(s.draft.source_docx_file_id,'arquivo');
assert.equal(s.draft.field_options['aluno.nome'].required,true);
assert.equal(s.draft.rich_text,null);
await ctx.makeEditableCopy();
s.fields=[{label:'Nome do aluno',key:'aluno.nome'}];
assert.equal(ctx.documentVariables()[0].token,'{{aluno.nome}}');
const edited={version:1,paragraphs:[{align:'center',runs:[{text,italic:true,color:'#2255aa',size:14}]}]};
ctx.changeDocument({text,rich_text:edited});
render();
await ctx.previewModel();
assert.equal(captured.length,1);
assert.equal(captured[0].url,'/schools/s/document-templates/preview-pages');
assert.equal(captured[0].data.letterhead_source_id,'arquivo');
assert.equal(s.editorPane,'preview');
assert.equal(s.proofPages.length,1);
await ctx.openPane('edit');
assert.equal(s.proofPages.length,0);
assert.equal(s.draft.body,text);
assert.equal(captured[0].data.template_id,undefined);
assert.equal(ctx.editorDirty(),true,'Prévia mantém o rascunho sem gravar');
await ctx.save();
assert.equal(s.error,'');
assert.equal(captured.length,2);
assert.equal(captured[1].url,'/schools/s/document-templates');
assert.equal(captured[1].data.body,text);
assert.equal(captured[1].data.letterhead_source_id,'arquivo');
assert.equal(s.copyLetterhead,'');
assert.deepEqual(JSON.parse(JSON.stringify(captured[1].data.rich_text)),edited);
assert.equal(ctx.editorDirty(),false);
assert.equal(s.selected.id,'novo');
assert.equal(s.editableCopy,false);
const reader=create(['documents.read']);
reader.changeDocument({text,rich_text:edited});
assert.equal(reader.state.draft.body,'');
await reader.previewModel();await reader.save();
assert.equal(captured.length,2);
console.log('Contratos validados em biblioteca, elegibilidade, pendências, revisão, rascunho, aviso simulado, cópia do Word e editor visual.');

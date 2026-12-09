/** Exercita reabertura e retomada pelos handlers e templates entregues ao navegador. */
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const dist = new URL('../dist/', import.meta.url);
const school = '/schools/school-1';
const copy = value => JSON.parse(JSON.stringify(value));
const tick = () => new Promise(resolve => setImmediate(resolve));
function nodes(node) {
  return node && typeof node === 'object'
    ? [node, ...(Array.isArray(node.children) ? node.children.flatMap(nodes) : [])] : [];
}
function label(node) {
  if (!node || typeof node !== 'object') return typeof node === 'string' ? node : '';
  return typeof node.children === 'string' ? node.children
    : Array.isArray(node.children) ? node.children.map(label).join('') : '';
}
function runtime() {
  const sandbox = {console, crypto:webcrypto,
    document:{createElement:()=>({}),querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null},
    navigator:{onLine:true},location:{pathname:'/',hash:'',search:'',origin:'http://test'},
    history:{replaceState(){}}, localStorage:{getItem:()=>null,setItem(){}},
    URL,URLSearchParams,Intl,Headers,FormData,File,Blob,Event,CustomEvent,
    setTimeout,clearTimeout,AbortController,AbortSignal,addEventListener(){}};
  sandbox.window=sandbox;
  sandbox.fetch=()=>{throw new Error('O teste não deve acessar a rede.');};
  vm.createContext(sandbox);
  for (const file of ['vendor/vue-3.5.13.global.prod.js','renders.js']) {
    vm.runInContext(readFileSync(new URL(file,dist),'utf8'),sandbox,{filename:file});
  }
  sandbox.Vue.onMounted=()=>{};
  sandbox.Vue.onUnmounted=()=>{};
  sandbox.Vue.createApp=()=>({mount(){}});
  vm.runInContext(readFileSync(new URL('app.js',dist),'utf8'),sandbox,{filename:'app.js'});
  return sandbox;
}
const permissions=['documents.read','documents.generate','admissions.read','admissions.write','enrollments.write'];
const enrollment={id:'enrollment-1',version:2,student_id:'student-1',student_name:'Aluno sintético',number:'MAT-1',year_name:'2027',status:'active'};
const oldDocument={id:'document-1',version:7,file_id:'file-1',template_id:'template-1',template_version:'3',issue_revision:1,
  template_name:'Contrato sintético',signature_status:'verified',superseded:false,can_reopen:true,downloadable:true};
const initialPreparation={template_id:'template-1',template_version:3,issue_revision:2,template_name:'Contrato sintético',
  version:2,values:{'financeiro.valor_total':'1000.00'}};
const preview=payload=>({template_version:3,issue_revision:payload.issue_revision,variables:payload.values,
  missing_fields:[],omitted_fields:[],field_meta:{},header:'',content:'Prévia sintética',footer:''});

async function contractScenario() {
  const sandbox=runtime(), requests=[];
  let reopened=false,issued=false,draft=copy(initialPreparation);
  const send=async(method,url,payload)=>{
    requests.push({method,url,payload:payload===undefined?undefined:copy(payload)});
    if(method==='GET'&&url.startsWith(school+'/document-templates?enrollment_id='))return {items:[]};
    if(method==='GET'&&url===school+'/enrollments/enrollment-1/contracts')return copy({
      items:[{...oldDocument,superseded:reopened,can_reopen:!reopened,correction_pending:reopened&&!issued}],
      preparations:reopened&&!issued?[draft]:[]});
    if(method==='POST'&&url===school+'/issued-documents/document-1/reopen'){
      reopened=true;return copy({...draft,enrollment_id:enrollment.id,document_id:oldDocument.id});
    }
    if(method==='GET'&&url.startsWith(school+'/document-templates/template-1/preparation?')){
      assert.equal(new URL(url,'http://test').searchParams.get('template_version'),'3');return copy(draft);
    }
    if(method==='PUT'&&url===school+'/document-templates/template-1/preparation'){
      assert.equal(payload.version,draft.version);draft={...draft,version:draft.version+1,values:copy(payload.values)};return copy(draft);
    }
    if(method==='POST'&&url===school+'/document-templates/template-1/preview')return preview(payload);
    if(method==='POST'&&url===school+'/document-templates/template-1/issue'){
      issued=true;return {...oldDocument,id:'document-2',file_id:'file-2',version:1,issue_revision:2,signature_status:'unsigned'};
    }
    throw new Error('Requisição inesperada: '+method+' '+url);
  };
  sandbox.PigeAPI.request=(url,options={})=>send(options.method||'GET',url,options.body?JSON.parse(options.body):undefined);
  sandbox.PigeAPI.post=(url,payload)=>send('POST',url,payload);
  const downloads=[];
  sandbox.PigeAPI.download=async(...args)=>{downloads.push(args);};
  const component=sandbox.PigeContracts.component;
  const create=()=>component.setup({schoolId:'school-1',permissions,role:'admin'});
  const context=create();context.state.tab='issue';
  context.state.templates=[{id:'template-1',version:4,name:'Modelo atualizado e inativo',active:false}];
  await context.chooseEnrollment(enrollment);
  assert.equal(context.state.error,'');
  const render=()=>component.render.call(context,context,[]);
  const button=nodes(render()).find(node=>node.type==='button'&&label(node)==='Reabrir contrato');
  assert.ok(button,'Reabertura disponível no contrato existente mesmo sem modelo ativo para nova emissão');
  button.props.onClick();context.state.reopenReason='  Corrigir valor digitado por engano.  ';
  sandbox.PigeDialogs.confirm=async()=>false;
  await context.reopenContract();
  assert.equal(requests.filter(r=>r.method==='POST').length,0,'Cancelar preserva o contrato sem chamada de mutação');
  let decide,confirmations=0;
  sandbox.PigeDialogs.confirm=()=>{confirmations++;return new Promise(resolve=>{decide=resolve;});};
  const pending=context.reopenContract();
  await tick();
  assert.equal(context.state.busy,true);
  await context.reopenContract();
  assert.equal(confirmations,1,'Duplo clique aguarda a mesma operação');
  decide(true);await pending;
  assert.equal(context.state.error,'');
  const reopening=requests.filter(r=>r.url.endsWith('/reopen')&&r.method==='POST');
  assert.equal(reopening.length,1);
  assert.deepEqual(reopening[0].payload,{version:7,reason:'Corrigir valor digitado por engano.'});
  assert.equal(context.state.templateVersion,3,'Correção mantém a revisão originalmente emitida');
  assert.equal(context.state.issueRevision,2);
  assert.equal(context.state.correctionMode,true);
  assert.ok(nodes(render()).some(node=>node.type==='button'&&label(node)==='Continuar correção'));
  context.setFieldValue('financeiro.valor_total','1200.00');
  await context.preview();await context.savePreparation();
  assert.equal(context.state.error,'');
  assert.equal(draft.values['financeiro.valor_total'],'1200.00');
  // Uma nova abertura da tela deve localizar a correção e recuperar o rascunho persistido.
  const restored=create();restored.state.tab='issue';await restored.chooseEnrollment(enrollment);
  await restored.resumePreparation(restored.state.preparations[0]);
  assert.equal(restored.state.error,'');
  assert.equal(restored.state.values['financeiro.valor_total'],'1200.00');
  assert.equal(restored.state.templateVersion,3);
  await restored.issue();
  assert.equal(restored.state.error,'');
  const writes=requests.filter(r=>r.method==='POST'&&(r.url.endsWith('/preview')||r.url.endsWith('/issue'))||r.method==='PUT');
  assert.ok(writes.length>=4);
  for(const request of writes){
    assert.equal(request.payload.template_version,3,request.url+' mantém o modelo vinculado');
    assert.equal(request.payload.issue_revision,2,request.url+' leva a versão de emissão para concorrência');
  }
  assert.equal(downloads.length,1);
  assert.equal(downloads[0][0],school+'/files/file-2/download');
  assert.equal(restored.state.preparations.length,0,'A via emitida deixa a lista de correções pendentes');
}

function admission(status='enrolled') {
  return {id:'admission-1',version:5,number:'PRE-1',campaign_id:'campaign-1',campaign_title:'Matrícula 2027',
    class_group_id:'class-1',class_name:'Turma sintética',student_data:{name:'Aluno sintético'},guardian_snapshot:{},
    consent:{},relationship:'Responsável',notes:'',attachments:[],document_types:[],messages:[],issued_documents:[],
    student_id:'student-1',enrollment_id:enrollment.id,enrollment:copy(enrollment),status,status_label:status,
    contract_template_id:'template-1',contract_template_version:3,contract_correction_open:false,
    contract:{required:true,template_id:'template-1',template_version:3,issue_revision:1,issued_document_id:'document-1',
      issued_document_version:7,signature_status:'verified',signing_order:'applicant_first'}};
}
async function admissionScenario() {
  const sandbox=runtime(),requests=[];let current=admission();
  const send=async(method,url,payload)=>{
    requests.push({method,url,payload:payload===undefined?undefined:copy(payload)});
    if(method==='GET'&&url===school+'/admissions/admission-1/readiness')return {ready:true,enrolled:false,checks:[]};
    if(method==='GET'&&url.startsWith(school+'/admissions?'))return {items:[copy(current)],total:1};
    if(method==='GET'&&url===school+'/admissions-summary')return {counts:{[current.status]:1}};
    if(method==='POST'&&url===school+'/admissions/admission-1/contract-reopen'){
      current={...current,status:'approved',status_label:'Em correção',version:current.version+1,contract_correction_open:true,
        contract:{...current.contract,issued_document_id:null,issued_document_version:null,issue_revision:2,signature_status:'awaiting_school',correction_pending:true}};
      return copy(current);
    }
    if(method==='POST'&&url===school+'/admissions/admission-1/reopen'){
      const correction=current.status==='enrolled';
      current={...current,status:correction?'approved':'changes_requested',version:current.version+1,contract_correction_open:correction};
      return copy(current);
    }
    if(method==='GET'&&url.startsWith(school+'/document-templates/template-1/preparation?'))return copy(initialPreparation);
    if(method==='POST'&&url===school+'/document-templates/template-1/preview')return {...preview(payload),
      can_notify_family:true,financial_review:{without_values:true,rows:[]}};
    if(method==='POST'&&url===school+'/document-templates/template-1/issue'){
      current={...current,contract:{...current.contract,issued_document_id:'document-2',issue_revision:2}};
      return {id:'document-2'};
    }
    if(method==='GET'&&url===school+'/admissions/admission-1')return copy(current);
    throw new Error('Requisição inesperada: '+method+' '+url);
  };
  sandbox.PigeAPI.request=(url,options={})=>send(options.method||'GET',url,options.body?JSON.parse(options.body):undefined);
  sandbox.PigeAPI.post=(url,payload)=>send('POST',url,payload);
  sandbox.PigeDialogs.confirm=async()=>true;
  const component=sandbox.PigeExpansion.component;
  const create=(role='admin',access=permissions)=>component.setup({schoolId:'school-1',page:'online',permissions:access,role},{emit(){}});
  const reader=create('secretary',['admissions.read']);reader.s.selected=admission('rejected');
  assert.equal(reader.canReopenAdmission(),false);
  for(const status of ['rejected','withdrawn']){
    current=admission(status);const secretary=create('secretary');secretary.s.selected=copy(current);
    assert.equal(secretary.canReopenAdmission(),true,status+' permite corrigir o encerramento humano');
    secretary.s.admissionReopenReason='  Encerrada por engano.  ';
    await secretary.reopenAdmission(false);
    assert.equal(secretary.s.error,'');
    assert.equal(secretary.s.selected.status,'changes_requested');
    assert.equal(secretary.s.admissionStage,'documents');
    assert.equal(requests.findLast(r=>r.method==='POST').payload.reason,'Encerrada por engano.');
  }
  const secretary=create('secretary');secretary.s.selected=admission();
  assert.equal(secretary.canReopenAdmission(),false,'Perfil sem autoridade de efetivação não reabre matrícula concluída');
  assert.equal(secretary.canReopenAdmissionContract(),false);
  const noEnrollmentPermission=create('admin',permissions.filter(p=>p!=='enrollments.write'));
  noEnrollmentPermission.s.selected=admission();assert.equal(noEnrollmentPermission.canReopenAdmission(),false);
  current=admission();const processManager=create();processManager.s.selected=copy(current);
  processManager.s.admissionReopenReason='Efetivada antes da conferência final.';
  await processManager.reopenAdmission(false);
  assert.equal(processManager.s.error,'');
  assert.equal(processManager.s.selected.status,'approved');
  assert.equal(processManager.s.selected.contract_correction_open,true);
  assert.deepEqual(copy(processManager.s.selected.enrollment),enrollment,'Reabrir processo preserva o vínculo acadêmico');
  assert.equal(processManager.s.selected.contract.issued_document_id,oldDocument.id,'Reabrir processo preserva o contrato até pedir sua correção');
  current=admission();const manager=create();manager.s.selected=copy(current);
  assert.equal(manager.canReopenAdmission(),true);
  assert.equal(manager.canReopenAdmissionContract(),true);
  manager.s.contractDraftKey='template-1:3:enrollment-1:1';manager.s.contractDraftVersion=12;
  manager.s.contractPreview={template_version:3,variables:{old:'old'},missing_fields:[]};manager.s.contractValues={old:'old'};
  manager.s.contractReopenReason='Corrigir o contrato encerrado por engano.';
  await manager.reopenAdmission(true);
  assert.equal(manager.s.error,'');
  assert.equal(manager.s.selected.contract_template_version,3,'Não precisa criar uma versão global do modelo');
  assert.equal(manager.s.selected.contract.issue_revision,2);
  assert.equal(manager.s.contractDraftKey,'','Reabertura invalida o cache mesmo mantendo template_version');
  assert.equal(manager.s.contractPreview,null);
  assert.deepEqual(copy(manager.s.contractValues),{});
  assert.equal(manager.s.selected.enrollment.status,'active');
  assert.equal(manager.canChangeContract(),true,'Correção contratual disponível com matrícula ativa preservada');
  manager.s.admissionStage='finalize';
  const tree=component.render.call(manager,manager,[]);
  assert.ok(nodes(tree).some(node=>node.type==='button'&&label(node)==='Concluir correção'));
  await manager.previewFrozenContract();
  assert.equal(manager.s.error,'');
  const rendered=requests.findLast(r=>r.url.endsWith('/preview'));
  assert.equal(rendered.payload.issue_revision,2);
  assert.equal(rendered.payload.template_version,3);
  assert.equal(manager.s.contractValues['financeiro.valor_total'],'1000.00');
  await manager.issueFrozenContract(false);
  assert.match(manager.s.error,/Confirme a emissão sem valores/);
  assert.equal(requests.filter(r=>r.url.endsWith('/issue')).length,0);
  manager.s.confirmFrozenWithoutValues=true;
  await manager.issueFrozenContract(false);
  assert.equal(manager.s.error,'');
  const issued=requests.findLast(r=>r.url.endsWith('/issue'));
  assert.equal(issued.payload.confirm_without_values,true);
  assert.equal(issued.payload.notify_family,false);
  assert.equal(manager.s.confirmFrozenWithoutValues,false);
}
await contractScenario();
await admissionScenario();
console.log('Reabertura: confirmação, concorrência, permissões, correção da mesma revisão e retomada do rascunho verificadas.');

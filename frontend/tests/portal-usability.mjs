/** Fluxo do responsável com render Vue, respostas sintéticas e sem tráfego externo. */
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const base='/api/v1/portal';
const campaign={id:'processo',slug:'rematricula',school_id:'escola',title:'Matrícula 2027',accepting:true,
  active:true,terms_version:'1',require_documents:true,require_verified_contact:true,
  groups:[{id:'turma',grade:'Série',name:'A',unit:'Unidade',year:'2027',shift:'Manhã',vacancies:0}]};
const account={id:'conta',name:'Família Exemplo',email_verified:false,phone_verified:false,school_id:'escola'};
const record={id:'id',number:'PRE-1',student_data:{name:'Aluno Exemplo',birth_date:'2018-10-01'},
  class_group_id:'turma',relationship:'Mãe',status:'draft',version:2,notes:'',messages:[],issued_documents:[],
  document_types:[{id:'opt',name:'Outro',required:false},{id:'doc',name:'Certidão',required:true}],
  attachments:[{id:'arq',document_type_id:'doc',original_name:'arquivo.pdf',review_status:'rejected'}]};
const calls=[];
const events={};
let focused='',details={open:false};
const sandbox={
  console,crypto:webcrypto,URL,URLSearchParams,Intl,Headers,FormData,File,Blob,setTimeout,clearTimeout,
  location:{pathname:'/online',origin:'https://portal.example.test',search:''},navigator:{onLine:true},
  addEventListener(name,callback){events[name]=callback;},
  document:{createElement:()=>({}),querySelectorAll:()=>[],querySelector(selector){
    return {focus(){focused=selector;},closest:()=>selector==='#admission-disability'?details:null,scrollIntoView(){}};
  }},
  async fetch(url,options={}){
    const path=url.slice(base.length),method=options.method||'GET';
    calls.push({method,path,body:options.body});
    if(path==='/me')return Response.json(account);
    if(path==='/diary/access-consent')return Response.json({});
    if(path==='/diary/access')return Response.json({students:[]});
    if(path==='/verification/channels')return Response.json({});
    if(path==='/admissions/id')return Response.json(record);
    if(path==='/admissions/id/campaign')return Response.json(campaign);
    if(path==='/admissions/id/charges')return Response.json([]);
    if(path==='/admissions?page=1')return Response.json({items:[record],total:1});
    if(path==='/admissions/id/withdraw'){
      record.status='withdrawn';record.version++;
      return Response.json(record);
    }
    throw new Error('Requisição inesperada '+path);
  }
};
sandbox.window=sandbox;
vm.createContext(sandbox);
const load=file=>vm.runInContext(readFileSync(new URL('../dist/'+file,import.meta.url),'utf8'),sandbox,{filename:file});
load('vendor/vue-3.5.13.global.prod.js');
load('renders.js');
let component;
sandbox.Vue.createApp=options=>({mount(){component=options;}});
sandbox.Vue.onMounted=()=>{};
load('portal.js');
sandbox.PigeSupport.load=async()=>{};
const ctx=component.setup(),state=ctx.state;
const nodes=n=>n&&typeof n==='object'?[n,...(Array.isArray(n.children)?n.children.flatMap(nodes):[])]:[];
const tree=()=>nodes(component.render.call(ctx,ctx,[]));
const text=n=>typeof n?.children==='string'?n.children:Array.isArray(n?.children)?n.children.map(text).join(''):'';
const button=title=>tree().find(n=>n.type==='button'&&(n.props?.['aria-label']||text(n))===title);
const tick=()=>sandbox.Vue.nextTick();
Object.assign(state,{ready:true,schoolId:'escola',campaign,account,campaigns:[campaign]});
ctx.newAdmission();
await ctx.nextStep();
assert.equal(focused,'#admission-name');
assert.equal(tree().find(n=>n.props?.id==='admission-name').props['aria-invalid'],'true');
Object.assign(state.form.student,{name:'Aluno Exemplo',birth_date:'2018-02-30'});
await ctx.nextStep();
assert.equal(focused,'#admission-birth');
Object.assign(state.form.student,{birth_date:'2018-10-01',cpf:'11111111111'});
await ctx.nextStep();
assert.equal(focused,'#admission-cpf');
state.form.student.cpf='';
await ctx.nextStep();
await ctx.nextStep();
assert.equal(focused,'#admission-group');
state.form.class_group_id='turma';
const profile=state.form.student_profile.enrollment_details;
profile.has_disability=false;profile.disabilities=['low_vision'];
await ctx.nextStep();
assert.equal(state.step,1);
assert.equal(focused,'#admission-disability');
assert.equal(details.open,true);
assert.equal(profile.disabilities[0],'low_vision');
profile.has_disability=true;
await ctx.nextStep();
assert.equal(state.step,2);
button('Voltar para Aluno').props.onClick();
assert.equal(state.step,0);
assert.equal(state.form.class_group_id,'turma');
await button('Voltar às inscrições').props.onClick();
assert.equal(ctx.wizard.discard,true);
button('Continuar editando').props.onClick();
assert.equal(ctx.wizard.discard,false);
let blocked=false;
events.beforeunload({preventDefault(){blocked=true;}});
assert.equal(blocked,true);
await ctx.backToAdmissions();
await button('Descartar alterações').props.onClick();
assert.equal(state.editing,false);
assert.equal(calls.length,0,'Alterações descartadas não geram inscrição');

await ctx.view('id');
assert.equal(state.error,'');
assert.equal(state.documentType,'doc','Anexo obrigatório rejeitado tem prioridade sobre o opcional');
assert.equal(button('Enviar pré-matrícula').props.disabled,true);
button('Enviar documento pendente').props.onClick();
await tick();
assert.equal(focused,'#admission-file');
assert.ok(ctx.submissionIssues().some(issue=>issue.includes('Certidão')));
ctx.edit();state.form.student.name='Aluno Corrigido';
ctx.selectSection('account');
await ctx.refresh();
assert.equal(state.error,'');
button('Retomar inscrição').props.onClick();
assert.equal(state.editing,true);
assert.equal(state.form.student.name,'Aluno Corrigido');
await ctx.backToAdmissions(true);
await ctx.view('id');
state.selected.attachments[0].review_status='pending';
state.account.phone_verified=true;
assert.equal(ctx.submissionIssues().length,0);
state.campaign.accepting=false;
assert.equal(ctx.submissionIssues().length,1);
state.selected.status='changes_requested';
assert.equal(ctx.submissionIssues().length,0,'Correção solicitada segue disponível após o prazo');
state.campaign.active=false;
assert.equal(ctx.submissionIssues().length,1);
state.campaign.active=true;
await ctx.submit();
assert.match(state.error,/declarações/);
state.message='Dúvida sobre horário';
sandbox.PigeDialogs.prompt=async()=>null;
await button('Desistir da inscrição').props.onClick();
assert.equal(state.message,'Dúvida sobre horário');
assert.ok(calls.every(row=>row.method==='GET'),'Confirmação recusada não modifica a inscrição');
sandbox.PigeDialogs.prompt=async()=>'Motivo específico';
await ctx.withdraw();
assert.equal(state.error,'');
const posts=calls.filter(row=>row.method==='POST');
assert.equal(posts.length,1);
assert.equal(posts[0].path,'/admissions/id/withdraw');
assert.deepEqual(JSON.parse(posts[0].body),{reason:'Motivo específico',version:2});
assert.equal(button('Desistir da inscrição'),undefined);
assert.equal(tree().some(n=>n.props?.['aria-label']==='Andamento da matrícula'),false);
console.log('Portal do responsável validado com navegação, correções, pendências, revisão e desistência independente.');

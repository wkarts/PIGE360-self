/** Fila e processos do Gestor com Vue e respostas sintéticas, sem conexão externa. */
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const copy=value=>JSON.parse(JSON.stringify(value));
const runtime={
  console,crypto:webcrypto,URLSearchParams,URL,Intl,Headers,FormData,File,Blob,Event,CustomEvent,
  AbortController,AbortSignal,setTimeout,clearTimeout,addEventListener(){},
  document:{createElement:()=>({}),querySelector:()=>null,getElementById:()=>null},
  navigator:{onLine:true},location:{origin:'https://escola.test',pathname:'/',hash:'',search:''},
  history:{replaceState(){}},localStorage:{getItem:()=>null,setItem(){}},
  fetch(){throw Error('O teste de inscrições não deve acessar a rede.');}
};
runtime.window=runtime;
vm.createContext(runtime);
function load(name){
  vm.runInContext(readFileSync(new URL('../dist/'+name,import.meta.url),'utf8'),runtime,{filename:name});
}
load('vendor/vue-3.5.13.global.prod.js');
load('renders.js');
runtime.Vue.onMounted=runtime.Vue.onUnmounted=()=>{};
runtime.Vue.createApp=()=>({mount(){}});
load('app.js');
runtime.PigeDialogs.confirm=async()=>false;
const nodes=v=>v&&typeof v==='object'?[v,...(Array.isArray(v.children)?v.children.flatMap(nodes):[])]:[];
const text=v=>typeof v==='string'?v:typeof v?.children==='string'?v.children:Array.isArray(v?.children)?v.children.map(text).join(' '):'';
const component=runtime.PigeExpansion.component;
const setup=permissions=>component.setup({page:'online',schoolId:'escola',permissions});
const buttons=ctx=>nodes(component.render.call(ctx,ctx,[])).filter(n=>n.type==='button').map(text);
const requests=[],pages=[],writes=[];
let total=32,summaryFailure=false,queueFailure=false;
const catalog={
  'admission-readiness':{server_date:'2027-01-02',ready:false,issues:[],campaigns:[{id:'c1',title:'Matrículas',ready:false,reasons:['not_published','closed']}]},
  'admission-campaigns':[{id:'c1',title:'Matrículas',slug:'matriculas',groups:[],terms_version:'1'}],
  'academic-years':[{id:'y1',name:'2027',status:'active'},{id:'y2',name:'2028',status:'active'}],
  'class-groups':[
    {id:'g1',name:'Turma A',unit_id:'u1',academic_year_id:'y1',active:true,available:0},
    {id:'g2',name:'Turma B',unit_id:'u1',academic_year_id:'y1',active:true,available:1},
    {id:'g3',name:'Turma C',unit_id:'u1',academic_year_id:'y2',active:true,available:10},
    {id:'g4',name:'Inativa',unit_id:'u1',academic_year_id:'y1',active:false}
  ],
  units:[{id:'u1',name:'Sede',active:true}],
  'document-templates':{items:[{id:'t1',name:'Contrato',academic_year_id:'y1',active:true,require_signature:true,kind:'educational_contract'}]},
  'document-templates/fields':{fields:[]},
  'admission-fee-accounts':{items:[{id:'acc1',environment:'sandbox'}]}
};
runtime.PigeAPI={
  async request(path){
    assert.ok(path.startsWith('/schools/escola/'));
    const [name,args]=path.slice('/schools/escola/'.length).split('?');
    requests.push(name);
    if(name==='admissions'){
      const filters=Object.fromEntries(new URLSearchParams(args));
      pages.push(filters);
      if(queueFailure)throw Error('Fila indisponível');
      return {items:[{id:'a1',student_data:{name:'Estudante de teste'},status_label:'Enviada'}],page:Number(filters.page),page_size:30,total};
    }
    if(name==='admissions-summary'){
      if(summaryFailure)throw Error('Totais indisponíveis');
      return {counts:{submitted:7}};
    }
    if(name in catalog)return copy(catalog[name]);
    throw Error('Consulta inesperada '+name);
  },
  async post(path,data){writes.push(['POST',path,copy(data)]);},
  async patch(path,data){writes.push(['PATCH',path,copy(data)]);}
};

const reader=setup(['admissions.read']);
await reader.load();
assert.deepEqual(requests.sort(),['admission-campaigns','admission-readiness','admissions','admissions-summary']);
assert.ok(buttons(reader).includes('Inscrições recebidas'));
assert.ok(!buttons(reader).includes('Abrir campanhas de atividades'));
reader.newCampaign();
assert.equal(reader.s.editingCampaign,false);
reader.s.tab='campaigns';
assert.ok(!buttons(reader).includes('+ Novo processo'));

const ctx=setup(['admissions.read','admissions.manage','workshops.read','academic.read','documents.read']);
const {s,admissions}=ctx;
await ctx.load();
assert.ok(buttons(ctx).includes('Abrir campanhas de atividades'));
assert.equal(ctx.availability('c1'),'Não publicado · Prazo encerrado');
Object.assign(admissions.filter,{q:'  Ana & Luís  ',academic_year_id:'y1',campaign_id:'c1',unit_id:'u1'});
await ctx.filterStatus('submitted');
assert.deepEqual(pages.at(-1),{page:'1',q:'Ana & Luís',status:'submitted',campaign_id:'c1',academic_year_id:'y1',unit_id:'u1'});
assert.equal(s.counts.submitted,7);
admissions.filter.q='outra busca';
await ctx.queuePage(1);
assert.equal(pages.at(-1).q,'Ana & Luís','Paginação deve usar os filtros aplicados.');
assert.equal(s.page,2);assert.equal(ctx.filterPending(),true);
total=30;summaryFailure=true;
await ctx.load();
assert.equal(s.page,1,'Retorna à última página válida quando a fila diminui.');
assert.equal(admissions.summaryLoaded,false);assert.equal(s.rows.length,1);
queueFailure=true;
await ctx.searchAdmissions();
assert.match(s.error,/Fila indisponível/);
assert.equal(admissions.applied.q,'Ana & Luís');
queueFailure=false;
await ctx.campaignQueue('c1');
assert.deepEqual(pages.at(-1),{page:'1',campaign_id:'c1'});
await ctx.searchAdmissions(ctx.emptyFilters());
assert.equal(ctx.filterActive(),false);
ctx.newCampaign();
assert.equal(ctx.campaignDirty(),false);
assert.ok(buttons(ctx).includes('Salvar processo'));
const form=s.campaignForm;
assert.equal(form.opens_on,'2027-01-02');
Object.assign(form,{academic_year_id:'y1',title:'Inscrições de verão',closes_on:'2027-02-01'});
ctx.campaignSlug();ctx.changeCampaignYear();
assert.equal(form.slug,'inscricoes-de-verao');
assert.equal(runtime.PigeExpansion.hasUnsavedChanges(),true);
admissions.groupSearch='turma A';ctx.chooseVisibleGroups(true);
admissions.groupSearch='turma B';ctx.chooseVisibleGroups(true);ctx.chooseVisibleGroups(false);
assert.deepEqual(copy(form.class_group_ids),['g1'],'Desmarcar exibidas deve preservar a seleção filtrada.');
form.contract_template_id='t1';
form.academic_year_id='y2';ctx.changeCampaignYear();ctx.chooseVisibleGroups(true);
assert.deepEqual(copy(form.class_group_ids),['g3']);
assert.equal(form.contract_template_id,'t1');
assert.equal(ctx.templateMismatch(),true);
await ctx.saveCampaign();
assert.match(s.error,/contrato ativo/);assert.equal(writes.length,0);
form.academic_year_id='y1';ctx.changeCampaignYear();
assert.deepEqual(copy(form.class_group_ids),['g1']);
form.class_group_ids.push('g4','arquivada');
assert.equal(ctx.unavailableGroupIds().length,2);
ctx.removeUnavailableGroups();
await ctx.closeCampaign();
assert.equal(s.editingCampaign,true,'Cancelar o descarte preserva o processo.');
form.active=true;form.opens_on='2027-01-03';
assert.match(ctx.publicationHint(),/Abertura prevista/);
await ctx.saveCampaign();
assert.equal(writes.length,1);assert.equal(writes[0][0],'POST');
assert.deepEqual(writes[0][2].class_group_ids,['g1']);
assert.equal(writes[0][2].contract_template_id,'t1');
assert.equal(writes[0][2].fee_enabled,false);
assert.equal(ctx.campaignDirty(),false);

ctx.editCampaign({...writes[0][2],id:'c1',version:2});
s.campaignForm.privacy_notice+=' Atualização.';
await ctx.saveCampaign();
assert.match(s.error,/versão dos termos/);assert.equal(writes.length,1);
s.campaignForm.terms_version='2';
s.campaignForm.require_payment_before_enrollment=true;
await ctx.saveCampaign();
assert.match(s.error,/prazo de reserva/);
s.campaignForm.payment_reservation_hours=24;
await ctx.saveCampaign();
assert.deepEqual(writes.at(-1).slice(0,2),['PATCH','/schools/escola/admission-campaigns/c1']);
assert.equal(writes.at(-1)[2].version,2);
assert.equal(writes.at(-1)[2].payment_reservation_hours,24);
console.log('Inscrições · fila, filtros, permissões, turmas, contratos, edição e publicação OK.');

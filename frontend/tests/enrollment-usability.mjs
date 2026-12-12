/** Executa os assistentes Vue com dados sintéticos, sem chamar a API da escola. */
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source=file=>fs.readFileSync(new URL('../'+file, import.meta.url),'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
const sandbox={crypto:webcrypto,console,Intl,PigeContracts:{component:{}},PigeDialogs:{confirm:async()=>true,confirmDiscard:async()=>true},
  document:{createElement(){return {get innerHTML(){return this.textContent;},set innerHTML(value){
    this.textContent=value.replaceAll('&amp;','&');this.children=[{getAttribute:()=>this.textContent.slice(10,-2)}];
  }};}}};
vm.createContext(sandbox);
vm.runInContext(source('vendor/vue-3.5.13.global.prod.js'),sandbox);
const {Vue}=sandbox;
Vue.onMounted=Vue.onBeforeUnmount=()=>{};
sandbox.PigeRenders={};
for(const name of ['enrollmentWorkflow','academicPreparation']){
  const errors=[];
  sandbox.PigeRenders[name]=Vue.compile(source('templates/'+name+'.html'),{hoistStatic:false,onError:e=>errors.push(String(e))});
  assert.deepEqual(errors,[]);
}
for(const name of ['online-types','enrollment-workflow','academic-preparation']){
  const file='src/'+name+'.ts';
  vm.runInContext(ts.transpileModule(source(file),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText,sandbox,{filename:file});
}
const nodes=v=>v&&typeof v==='object'?[v,...(Array.isArray(v.children)?v.children.flatMap(nodes):[])]:[];
const text=v=>typeof v==='string'?v:typeof v?.children==='string'?v.children:Array.isArray(v?.children)?v.children.map(text).join(' '):'';
const schoolId='escola',events=[],writes=[];
const ctx={emit:(...args)=>events.push(args)};
const years=[
  {id:'a',name:'2026',status:'active',starts_on:'2026-01-02',ends_on:'2026-12-15'},
  {id:'b',name:'2027',status:'active',starts_on:'2027-01-02',ends_on:'2027-12-15'}
];
const groups=years.map((y,i)=>({id:'g'+i,academic_year_id:y.id,grade_id:'grade',name:'Turma '+i,available:1,active:true}));
const students=Array.from({length:101},(_,i)=>({id:'s'+i,number:'AL-'+i,person:{id:'p'+i,name:'Aluno '+i,birth_date:'2000-01-01'}}));
const batch={id:'lote',status:'pending',results:[],payload:{items:[{student_id:'s0'}]}};
const current={id:'m0',student_id:'s0',student_name:'Aluno 0',number:'MAT-0',status:'draft',actions:['activate'],version:1,checklist:[{name:'Foto',complete:false,required:true}]};
const charge={id:'c0',enrollment_id:'m0',amount:'10.00',due_on:'2027-01-08',status:'pending',version:1,collection_mode:'manual'};
let interrupted=false;
sandbox.PigeAPI={
  async request(path){
    const url=path.split('/schools/escola/')[1];
    if(url==='academic-years')return years;
    if(url==='grades')return [{id:'grade',name:'Série',active:true}];
    if(url==='class-groups')return groups;
    if(url.startsWith('students?'))return {items:students.slice(0,15),total:students.length};
    if(url.startsWith('students/')&&url.endsWith('/documents'))return {issued:[{id:'doc',enrollment_id:'m0',signature_status:'unsigned'}]};
    if(url.startsWith('students/'))return {guardians:[{person_id:'p2',active:true,financial:true},{person_id:'p4',active:false,financial:false}]};
    if(url.startsWith('persons?'))return {items:students.slice(0,5).map(st=>st.person)};
    if(url==='enrollment-batches')return {items:[copy(batch)]};
    if(url==='enrollment-batches/other')return {...copy(batch),id:'other',results:[{status:'completed',index:0,enrollment_id:'m1'}]};
    if(url==='enrollments/m0')return copy(current);
    if(url==='enrollments/m1')return {...copy(current),student_id:'s1',student_name:'Aluno 1',id:'m1',status:'active',actions:['transfer']};
    if(url.startsWith('bank-charges?'))return {items:url.includes('=m0&')?[copy(charge)]:[]};
    throw Error('Consulta inesperada '+path);
  },
  async post(path,data){
    writes.push([path,copy(data)]);
    if(path.endsWith('/enrollment-batches/preview'))return {preview_hash:'hash',eligible:data.items.length,blocked:0,rows:data.items.map((item,index)=>({index,student_name:item.student_id,status:'eligible',warnings:[]}))};
    if(path.endsWith('/enrollment-batches'))return copy(batch);
    if(path.endsWith('/process')){
      if(!interrupted){interrupted=true;throw Error('Interrupção simulada');}
      return {...copy(batch),status:'completed',results:[{index:0,student_id:'s0',status:'completed',enrollment_id:'m0'}]};
    }
    throw Error('Gravação inesperada '+path);
  }
};
const props={schoolId,role:'admin',permissions:['enrollments.write','people.write','documents.read','banking.read','banking.write']};
const workflow=sandbox.PigeEnrollmentWorkflow.component;
const f=workflow.setup(props,ctx),s=f.s;
const render=()=>workflow.render.call(f,f,[]);
const button=title=>nodes(render()).find(v=>v.type==='button'&&text(v)===title);
await f.start('batch');
assert.equal(s.error,'');
assert.equal(button('Avançar').props.disabled,true);
assert.equal(button('Simular matrículas'),undefined);
s.year='a';s.date='2026-02-02';s.group='g0';f.selectPage();f.selectPage();
assert.equal(s.selected.length,15,'A seleção da página não duplica alunos');
f.advance();assert.equal(s.step,2);
f.back();assert.equal(s.step,1);assert.equal(s.selected.length,15);
f.advance();assert.equal(s.group,'g0');
assert.match(text(render()),/15 selecionados para 1 vaga/);
assert.equal(button('Simular matrículas').props.disabled,false,'A simulação continua disponível mesmo sem vaga para efetivar');
s.grade='grade';f.changeGrade();
assert.ok(s.selected.every(row=>row.group==='g0'),'A troca do filtro não apaga turmas individuais do lote');
s.year='b';f.changeYear();
assert.equal(s.selected.length,15);
assert.equal(s.selected.every(row=>row.group===''),true);
assert.equal(button('Simular matrículas').props.disabled,true,'A turma anterior não acompanha o aluno em novo período');
f.remove('s3');
assert.equal(s.selected.length,14);
for(const student of students.slice(15))await f.select(student);
assert.equal(s.selected.length,100);
await f.select(students[3]);assert.match(s.error,/100 alunos/);
assert.equal(s.selected.length,100);

s.q='anterior';s.page=5;s.importedOnly=true;
await f.start('single');
assert.equal(s.q,'');assert.equal(s.page,1);assert.equal(s.importedOnly,false);
s.year='a';s.group='g0';s.date='2026-02-01';
await f.select(students[0]);await f.searchPersons();
assert.deepEqual(copy(s.persons.map(p=>p.id)),['p1','p3'],'Excluir o próprio aluno e vínculos já cadastrados');
s.link.person_id='p3';s.link.relationship='Pai';await f.select(students[1]);
assert.equal(s.link.person_id,'');assert.equal(s.persons.length,0);
await f.select(students[0]);s.selected[0].financial='p2';
s.grade='grade';f.changeGrade();
assert.equal(s.selected[0].group,'','Não simular com turma oculta, de um filtro anterior');
s.group='g0';f.assignGroup();
f.advance();await f.preview();assert.equal(s.step,3);assert.match(text(render()),/1 elegível/);
assert.equal(writes[0][1].activate,false);
s.date='2026-02-02';await f.confirm();
assert.equal(writes.length,1,'Prévia anterior não pode confirmar outra data');
await f.preview();await f.confirm();
assert.equal(s.step,4);assert.match(s.error,/Interrupção simulada/);
assert.ok(button('Retentar itens não concluídos'));
await f.run(f.process);
assert.equal(s.error,'');assert.equal(s.current.id,'m0');
assert.ok(button('Conferir e efetivar matrícula'));assert.match(text(render()),/Foto/);
assert.equal(writes.filter(([path])=>path.endsWith('/enrollment-batches')).length,1,'Retentar não recria o lote');
assert.deepEqual(events,[['changed']]);
button('Consultar matrícula').props.onClick();
assert.deepEqual(events.at(-1),['view-enrollment','m0']);
assert.ok(button('Contratos e fichas'));
await button('Financeiro').props.onClick();
assert.equal(s.resultTab,'finance');
s.finance.required=true;s.finance.installments=2;s.finance.amount='10.25';
assert.equal(f.total(),'R$ 20,50');assert.equal(button('Registrar parcelas pendentes').props.disabled,true);
const before=writes.length;await f.finance();assert.equal(writes.length,before);
f.beginReceipt(s.charges[0]);assert.equal(s.receiptCharge.id,'c0');
s.receipt.reference='Comprovante';s.collectionMode='provider';s.billingType='BOLETO';
await f.resume({id:'other'});
assert.equal(s.current.id,'m1');assert.equal(s.receiptCharge,null);assert.equal(s.receipt.reference,'');
assert.equal(s.finance.amount,'');assert.equal(s.collectionMode,'manual');assert.equal(s.billingType,'PIX');
assert.equal(s.documents.length,0);assert.equal(s.charges.length,0);
assert.equal(button('Conferir e efetivar matrícula'),undefined);
f.beginReceipt(charge);await f.receive();await f.activate();
assert.equal(writes.length,before,'Não efetivar novamente nem aceitar pagamento da matrícula anterior');
props.permissions=['enrollments.write'];
assert.equal(button('Financeiro'),undefined);assert.equal(button('Contratos e fichas'),undefined);

const preparation=sandbox.PigeAcademicPreparation.component;
const year=preparation.setup({schoolId,years},ctx);
const fields=year.s,preview=()=>preparation.render.call(year,year,[]);
year.start();fields.source='a';year.nextStep();fields.targetId='b';year.targetChanged();
assert.equal(fields.starts,years[1].starts_on);
fields.source='b';year.sourceChanged();assert.equal(fields.targetId,'','A origem nunca pode continuar como destino oculto');
fields.name='2027';assert.match(year.pending(),/diferente/);
fields.name='2026';assert.match(year.pending(),/já existe/);
fields.name='2028';fields.starts='2028-12-01';fields.ends='2028-02-01';
assert.match(year.pending(),/datas/);await year.preview();assert.equal(writes.length,before);
fields.starts='2028-01-01';
let conflict=true;
sandbox.PigeAPI.post=async(path,data)=>{
  writes.push([path,copy(data)]);
  if(path.endsWith('/preview'))return {
    source_name:'2027',preview_hash:'ano',conflicts:conflict?['B']:[],create_count:1,reuse_count:0,
    rows:[{source_id:'1',name:'Turma A',action:'create'},{source_id:'2',name:'Turma B',action:conflict?'conflict':'reuse'}]};
  assert.equal(data.preview_hash,'ano');return {created:1,reused:1};
};
await year.preview();assert.equal(fields.onlyConflicts,true);
assert.match(text(preview()),/Turma B/);assert.doesNotMatch(text(preview()),/Turma A/);
fields.onlyConflicts=false;assert.match(text(preview()),/Turma A/);
await year.apply();assert.equal(writes.length,before+1);
year.back();assert.equal(fields.step,2);assert.equal(fields.name,'2028');
conflict=false;await year.preview();fields.name='2029';await year.apply();
assert.equal(writes.length,before+2,'Não aplicar prévia de outro destino');
await Vue.nextTick();assert.equal(fields.plan,null);
await year.preview();await year.apply();
assert.equal(fields.open,false);assert.deepEqual(events.at(-1),['prepared',fields.notice]);assert.match(fields.notice,/2029/);
console.log('Assistentes validados com seleção, simulação, retomada, permissões e prévia do ano letivo.');

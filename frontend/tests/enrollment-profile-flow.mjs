/** Executa os handlers de cadastro e os controles Vue da ficha de matrícula sem rede. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const root=new URL('../',import.meta.url);
const copy=value=>JSON.parse(JSON.stringify(value));
const read=file=>fs.readFileSync(new URL(file,root),'utf8');
const decode=value=>value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,entity)=>entity[0]==='#'?String.fromCodePoint(entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10)):({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:'\u00a0'})[entity.toLowerCase()]);
const sandbox={console,FormData,File,Blob,setTimeout,clearTimeout,URLSearchParams,Intl,
  document:{createElement(){return {textContent:'',get innerHTML(){return this.textContent},set innerHTML(value){this.textContent=decode(value);this.children=[{getAttribute(){return decode(value.slice(10,-2))}}]}}}}};
vm.createContext(sandbox);
vm.runInContext(read('vendor/vue-3.5.13.global.prod.js'),sandbox);
sandbox.Vue.onMounted=()=>{};
sandbox.Vue.onBeforeUnmount=()=>{};
const evaluate=file=>vm.runInContext(ts.transpileModule(read(file),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.None}}).outputText,sandbox,{filename:file});
evaluate('src/dossiers.ts');
const {PigeDossier:D}=sandbox;
const defaults=D.enrollmentDetails(undefined);
for(const key of ['has_health_plan','continuous_medication','has_allergies','has_disability','has_learning_disorder','image_authorization'])assert.equal(defaults[key],null,key+' não pode assumir uma resposta');
assert.deepEqual(copy(defaults.disabilities),[]);
assert.deepEqual(copy(defaults.learning_disorders),[]);
const source={has_health_plan:false,has_disability:true,disabilities:['autism','giftedness'],has_learning_disorder:null,learning_disorders:['dyslexia'],religion:'Informada',resides_with:'other',resides_with_other:'Avó',image_authorization:false};
const details=D.enrollmentDetails(source);
details.disabilities.push('physical_disability');
assert.deepEqual(source.disabilities,['autism','giftedness'],'Editar os tipos não altera o cadastro carregado antes de salvar');
assert.equal(details.has_health_plan,false);
assert.equal(details.image_authorization,false);
assert.equal(D.enrollmentDetailsError({...details,has_disability:false}).includes('Desmarque'),true);
assert.equal(D.enrollmentDetailsError({...details,has_disability:null}), '');
assert.equal(D.enrollmentDetailsError({...details,has_learning_disorder:false}).includes('aprendizagem'),true);

// O mesmo formulário funciona no cadastro de aluno e no perfil Aluno do Cadastro Único.
const person={id:'person-1',version:4,name:'Aluno de teste',person_types:['student'],birth_date:'2020-03-04'};
const profile={id:'student-1',version:6,previous_school:'Escola anterior',health_plan:'Plano já cadastrado',medications:'Medicação informada',enrollment_details:copy(source)};
let posted;
sandbox.PigeAPI={request:async()=>({person:copy(person),profiles:{student:copy(profile)},family:{items:[],page:1,total:0}}),post:async(path,payload)=>{posted=copy(payload);return {person,profiles:posted.profiles,family:{items:[],page:1,total:0}};}};
for(const kind of ['student-edit','person']){
  const dossier=D.create(),prefix=kind==='person'?'student__':'';
  const form={name:'Aluno de teste',person_types:['student'],[prefix+'previous_school']:'',[prefix+'health_plan']:'',[prefix+'medications']:'',[prefix+'enrollment_details']:D.enrollmentDetails()};
  await dossier.start('/schools/school',kind,form,kind==='person'?person:{...profile,person});
  const current=form[prefix+'enrollment_details'];
  assert.equal(current.has_health_plan,false);
  assert.equal(current.image_authorization,false);
  assert.deepEqual(copy(current.disabilities),source.disabilities);
  current.preferred_hospital='Hospital de preferência';
  current.disabilities.push('physical_disability');
  assert.deepEqual(copy(dossier.state.profiles.student.enrollment_details.disabilities),source.disabilities,'Rascunho e snapshot são independentes');
  await dossier.save(kind,form,null);
  assert.equal(posted.profiles.student.version,6);
  assert.equal(posted.profiles.student.data.health_plan,profile.health_plan);
  assert.equal(posted.profiles.student.data.medications,profile.medications);
  assert.equal(posted.profiles.student.data.enrollment_details.preferred_hospital,'Hospital de preferência');
  assert.equal(posted.profiles.student.data.enrollment_details.image_authorization,false);
  assert.equal(posted.person.enrollment_details,undefined);
  assert.equal(posted.person.student__enrollment_details,undefined);
  current.has_disability=false;
  const previous=posted;
  await assert.rejects(dossier.save(kind,form,null),/Desmarque os tipos/);
  assert.equal(posted,previous,'Contradição é explicada antes de enviar');
  current.disabilities=[];
  await dossier.save(kind,form,null);
  assert.equal(posted.profiles.student.data.enrollment_details.has_disability,false);
  assert.deepEqual(posted.profiles.student.data.enrollment_details.disabilities,[]);
}

// Dados antigos sem JSON abrem como Não informado e não criam alterações no perfil.
const legacy=D.create();
sandbox.PigeAPI.request=async()=>({person,profiles:{student:{id:'student-1',version:2,previous_school:'Legado'}},family:{items:[],page:1,total:0}});
const legacyForm={name:person.name,person_types:['student'],previous_school:'',enrollment_details:D.enrollmentDetails()};
await legacy.start('/schools/school','student-edit',legacyForm,{person});
await legacy.save('student-edit',legacyForm,null);
assert.equal(legacyForm.enrollment_details.image_authorization,null);
assert.equal(posted.profiles.student,undefined,'Abrir e salvar legado sem alteração não transforma Não informado em Não');

// Estado civil, ocupação e autorização de retirada seguem a pessoa e o vínculo nativos.
const family=D.create();await family.start('/schools/school','student',{},null);
family.begin(true);Object.assign(family.state.draft,{newMode:true,name:'Responsável de teste',marital_status:'married',occupation:'Professora',pickup:true});family.stage();
await family.save('student',{name:person.name,person_types:['student'],enrollment_details:D.enrollmentDetails()},null);
assert.equal(posted.family[0].new_person.marital_status,'married');
assert.equal(posted.family[0].new_person.occupation,'Professora');
assert.equal(posted.family[0].pickup,true);
assert.equal(posted.profiles.student.data.enrollment_details.pickup,undefined);

function nodes(node){return node&&typeof node==='object'?[node,...(Array.isArray(node.children)?node.children.flatMap(nodes):[])]:[];}
function label(node){return typeof node==='string'?node:typeof node?.children==='string'?node.children:Array.isArray(node?.children)?node.children.map(label).join(''):'';}
const errors=[];
const render=sandbox.Vue.compile(read('templates/form-fields.html'),{hoistStatic:false,onError:error=>errors.push(String(error))});
assert.deepEqual(errors,[]);
const formState={enrollment_details:D.enrollmentDetails()};
const ctx={fieldGroup:[{key:'enrollment_details',label:'Informações da ficha de matrícula',type:'enrollment-details',wide:true}],state:{modal:{form:formState}},modalFieldLabel:f=>f.label,selectedPersonTypes:()=>['student'],disabilityChoices:D.disabilityChoices,learningDisorderChoices:D.learningDisorderChoices,enrollmentDetailsError:D.enrollmentDetailsError};
const tree=()=>nodes(render.call(ctx,ctx,[]));
const selectFor=text=>nodes(tree().find(node=>node.type==='label'&&label(node).startsWith(text))).find(node=>node.type==='select');
let controls=tree();
assert.equal(controls.filter(node=>node.type==='select').length,7);
for(const node of controls.filter(node=>node.type==='select'&&node.props?.['onUpdate:modelValue'])){
  if(nodes(node).some(option=>option.type==='option'&&option.props?.value===true)){
    assert.ok(nodes(node).some(option=>option.type==='option'&&option.props?.value===null));
    assert.ok(nodes(node).some(option=>option.type==='option'&&option.props?.value===false));
  }
}
selectFor('Aluno com deficiência')['props']['onUpdate:modelValue'](true);
assert.equal(tree().filter(node=>node.type==='input'&&node.props?.type==='checkbox').length,10);
let autism=tree().find(node=>node.type==='input'&&node.props?.value==='autism');
autism.props['onUpdate:modelValue'](['autism']);
selectFor('Aluno com deficiência')['props']['onUpdate:modelValue'](false);
assert.deepEqual(copy(formState.enrollment_details.disabilities),['autism'],'Mudar a resposta não descarta a seleção');
assert.ok(tree().some(node=>node.props?.role==='alert'&&label(node).includes('Desmarque')));
assert.equal(tree().filter(node=>node.type==='input'&&node.props?.type==='checkbox').length,10,'Seleções continuam acessíveis para correção');
selectFor('Possui transtornos')['props']['onUpdate:modelValue'](true);
assert.equal(tree().filter(node=>node.type==='input'&&node.props?.type==='checkbox').length,17);
selectFor('Autoriza o uso')['props']['onUpdate:modelValue'](false);
assert.equal(formState.enrollment_details.image_authorization,false);

// Preferências mantêm versão e demais padrões; declaração vazia legada continua vazia.
sandbox.PigeRenders={reports:()=>{}};
evaluate('src/reports.ts');
let savedPreferences;
const prefs={version:9,bulletin:'integrated',color:'',font_family:'inherit',student:'portrait',employee:'portrait',teacher:'portrait',watermark_documents:['records']};
sandbox.PigeAPI.request=async(path,options)=>{assert.equal(path,'/schools/school/report-preferences');if(options){savedPreferences=JSON.parse(options.body);return {...savedPreferences,version:10};}return copy(prefs);};
const reports=sandbox.PigeReports.component.setup({schoolId:'school',canConfigure:true,canIssue:false,canSign:false,catalogs:{}});
await reports.openKit({currentTarget:{open:true}});
assert.equal(reports.kit.prefs.enrollment_declarations,'');
reports.kit.prefs.enrollment_declarations='Declaro que conferi os dados.\nAssinatura do responsável.';
await reports.savePreferences();
assert.equal(savedPreferences.enrollment_declarations,reports.kit.prefs.enrollment_declarations);
assert.equal(savedPreferences.version,9);
assert.deepEqual(savedPreferences.watermark_documents,['records']);
assert.equal(reports.kit.prefs.version,10);
console.log('Ficha de matrícula: respostas não informadas, tipos selecionáveis, dados preservados, vínculos nativos e declarações editáveis conferidos.');

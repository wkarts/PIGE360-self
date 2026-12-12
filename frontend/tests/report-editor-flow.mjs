/** A edição usa a preferência versionada da unidade e a prévia não grava o rascunho. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const copy=value=>JSON.parse(JSON.stringify(value));
const sandbox={console,URLSearchParams,Intl,document:{
  querySelector:()=>null,createElement:()=>({textContent:'',set innerHTML(text){
    this.textContent=text;
    this.children=[{getAttribute:()=>text.slice(10,-2)}];
  }})
}};
vm.createContext(sandbox);
vm.runInContext(read('vendor/vue-3.5.13.global.prod.js'),sandbox);
const vue=sandbox.Vue;
vue.onMounted=vue.onBeforeUnmount=()=>{};
const render=vue.compile(read('templates/reports.html'),{hoistStatic:false,onError:e=>{throw e;}});
sandbox.PigeRenders={reports:render};
vm.runInContext(ts.transpileModule(read('src/reports.ts'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}
}).outputText,sandbox);
const initial={version:7,enrollment_declarations:'Conteúdo anterior',bulletin:'integrated',color:'',
  font_family:'inherit',student:'portrait',employee:'portrait',teacher:'landscape',watermark_documents:['diary']};
let saved=copy(initial),writes=0,preview;
sandbox.PigeAPI={
  async request(path,options={}){
    assert.equal(path,'/schools/escola/report-preferences');
    if(options.method==='PUT'){
      const body=JSON.parse(options.body);
      assert.equal(body.version,saved.version);
      saved={...body,version:body.version+1};writes++;
    }
    return copy(saved);
  },
  async downloadPost(path,payload){
    assert.equal(path,'/schools/escola/report-preferences/preview.pdf');
    preview=copy(payload);
  }
};
function nodes(node){
  return node&&typeof node==='object'?[node,...(Array.isArray(node.children)?node.children.flatMap(nodes):[])]:[];
}
const create=canConfigure=>sandbox.PigeReports.component.setup({schoolId:'escola',catalogs:{},canConfigure});
const tree=ctx=>nodes(render.call(ctx,ctx,[]));
const launch=ctx=>tree(ctx).find(n=>n.type==='button'&&n.children==='Editar modelos de relatórios');
const editor=ctx=>tree(ctx).find(n=>n.props?.id==='report-text-editor')?.props;
const block=text=>({text,rich_text:{version:1,paragraphs:[{align:'center',runs:[{text,bold:true}]}]}});
const viewer=create(false);
assert.equal(launch(viewer),undefined);
await viewer.openDesigner();
assert.equal(viewer.designer.active,false);

const ctx=create(true);
await launch(ctx).props.onClick();
assert.equal(ctx.designer.model,'management');
assert.equal(editor(ctx).text,'');
assert.equal(ctx.preferencesDirty,false);
const start=block('Relatório de {{escola.nome}}');
editor(ctx).onChange(start);
assert.equal(ctx.preferencesDirty,true);
tree(ctx).find(n=>n.type==='button'&&n.children==='Encerramento').props.onClick();
const end=block('Encerramento');
editor(ctx).onChange(end);
await editor(ctx).onPreview();
assert.equal(preview.family,'management');
assert.deepEqual(preview.preferences.report_texts.management,{opening:start,closing:end});
assert.equal(writes,0);
ctx.closeDesigner();
await ctx.openDesigner('enrollment');
assert.equal(editor(ctx).text,'Conteúdo anterior');
assert.ok(editor(ctx).variables.some(v=>v.token==='{{aluno.nome}}'));
assert.equal(editor(ctx)['max-length'],12000);
const declaration=block('Conferi os dados de {{aluno.nome}}.');
editor(ctx).onChange(declaration);
await editor(ctx).onSave();
assert.equal(ctx.state.error,'');
assert.equal(writes,1);
assert.equal(saved.version,8);
assert.equal(ctx.preferencesDirty,false);
assert.deepEqual(saved.report_texts.management,{opening:start,closing:end});
assert.equal(saved.enrollment_declarations,declaration.text);
assert.deepEqual(saved.enrollment_declarations_rich_text,declaration.rich_text);
assert.deepEqual(saved.watermark_documents,initial.watermark_documents);
const reopened=create(true);
await reopened.openDesigner('management');
assert.equal(editor(reopened).text,start.text);
assert.deepEqual(copy(editor(reopened)['rich-text']),start.rich_text);
await reopened.openDesigner('diary');
assert.equal(editor(reopened).text,'');
console.log('Editor de relatórios validado em abertura, encerramento, prévia sem gravação e declarações com formatação.');

const consultation=create(false);
consultation.state.catalog=[
  {id:'students',module:'Cadastros',title:'Alunos cadastrados',description:'Dados de alunos.'},
  {id:'attendance',module:'Diário escolar',title:'Frequência escolar',description:'Presenças e faltas.'}
];
consultation.state.catalogSearch='FREQUENCIA presencas';
assert.deepEqual(Array.from(consultation.matches,r=>r.id),['attendance']);
consultation.state.area='Cadastros';
assert.equal(consultation.matches.length,0);
consultation.clearCatalog();
assert.equal(consultation.matches.length,2);
consultation.chooseReport('students');
consultation.state.classGroup='antiga';
consultation.chooseReport('attendance');
assert.equal(consultation.state.classGroup,'');
consultation.chooseReport('fora-do-catalogo');
assert.equal(consultation.state.kind,'attendance');
consultation.state.unit='unidade';
consultation.state.q='  nome  ';
assert.equal(consultation.extraCount(),2);
consultation.clearFilters();
assert.equal(consultation.extraCount(),0);
assert.equal(consultation.state.kind,'attendance');
assert.equal(consultation.state.preset,'last-three');
let requests=0;
sandbox.PigeAPI.request=async path=>{
  assert.match(path,/\/reports\/management\/attendance\?date_from=.*&page=1&page_size=30$/);
  requests++;
  return {period:{date_from:'2026-01-01',date_to:'2026-01-31'}};
};
await consultation.generate();
assert.equal(requests,1);
assert.equal(consultation.changed(),false);
consultation.state.q='outro recorte';
assert.equal(consultation.changed(),true);
await consultation.download('pdf');
assert.match(consultation.state.error,/Atualize o relatório/);
consultation.showCatalog();
assert.equal(consultation.state.result,null);
await consultation.openKit();
assert.equal(consultation.kit.active,false);

const access={schoolId:'escola',catalogs:{},canIssue:true,canSign:true,canConfigure:false};
const issuance=sandbox.PigeReports.component.setup(access);
await issuance.openKit();
assert.equal(issuance.kit.active,true);
issuance.kit.recipients=[{id:'pendente'},{id:'assinado',last_revision:1}];
issuance.selectPage({target:{checked:true}});
assert.deepEqual(Array.from(issuance.selectedRecipients(),r=>r.id),['pendente']);
assert.equal(issuance.kit.recipients[1].checked,undefined);
issuance.selectPage({target:{checked:false}});
assert.equal(issuance.selectedRecipients().length,0);
access.canSign=false;
issuance.selectPage({target:{checked:true}});
assert.equal(issuance.selectedRecipients().length,0);
issuance.openReports();
assert.equal(issuance.kit.active,false);
console.log('Catálogo, filtros, exportação de consulta atualizada e seleção de boletins pendentes validados.');

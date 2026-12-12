/** Executable site editor workflow against compiled Vue code, without network. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=process.env.PIGE_EDITOR_DIST||path.join(root,'dist');
// Keep the label separate from option text: exact accessible-name queries must
// remain stable as the six model pages and their titles change.
const communityTemplate=fs.readFileSync(path.join(root,'templates/community.html'),'utf8');
assert.match(communityTemplate,/<label :for="'website-model-preview-page-'\+props\.schoolId">Página da prévia do modelo<\/label><select :id="'website-model-preview-page-'\+props\.schoolId"/);

const sandbox={console,document:{querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({})},navigator:{onLine:true},location:{hash:'',pathname:'/',origin:'https://school.test'},history:{replaceState(){}},localStorage:{getItem:()=>null,setItem(){}},URLSearchParams,URL,Intl,Headers,FormData,Blob,File,Event,CustomEvent,AbortController,AbortSignal,setTimeout,clearTimeout};
sandbox.window=sandbox;sandbox.addEventListener=()=>{};
let decide=async()=>true;
vm.createContext(sandbox);
for(const name of ['vendor/vue-3.5.13.global.prod.js','renders.js'])vm.runInContext(fs.readFileSync(path.join(dist,name),'utf8'),sandbox);
sandbox.Vue.onMounted=()=>{};sandbox.Vue.createApp=()=>({mount(){}});
vm.runInContext(fs.readFileSync(path.join(dist,'app.js'),'utf8'),sandbox);
sandbox.PigeDialogs.confirm=(...args)=>decide(...args);
const pageSlugs=['historia','ensino','espacos','noticias','agenda','contato'];
const modernIds=['asas','patio','farol','travessia','almanaque','mosaico'];
const models=modernIds.map(id=>({id,name:id,description:'Composição completa',website:{theme:'horizon',headline:'Exemplo '+id,design:{direction:id,configured:true,composition_version:2,demonstration:true,sections:[{id:'exemplo',kind:'cards',layout:'default',visible:true,title:'Exemplo preenchido',text:'Conteúdo demonstrativo',image:null,action:null,items:[]}],menu:pageSlugs.map(slug=>({label:slug,url:'/'+slug})),pages:pageSlugs.map(slug=>({slug,title:'Página '+slug,published:true,show_contact_details:slug==='contato',sections:[{id:'conteudo-'+slug,kind:slug==='noticias'?'news':slug==='agenda'?'agenda':'text',title:'Conteúdo '+slug,text:'Texto demonstrativo',visible:true,items:[]}]}))}}}));
const previousIds=['horizon','editorial','culture','campus','familias','atelier','rota','nucleo','revista','praca','caderno'];
const priorCatalog=previousIds.map(id=>({id,name:id,legacy:true,website:{}}));
const resolveModel=input=>{
 const preset=structuredClone(models.find(m=>m.id===input.model_id).website);
 const pages=structuredClone(input.website.design.pages);const mapped={};
 for(const page of preset.design.pages){const original=page.slug;let n=2;while(pages.some(p=>p.slug===page.slug))page.slug=original+'-'+n++;mapped['/'+original]='/'+page.slug;pages.push(page);}
 preset.design.menu=preset.design.menu.map(link=>({...link,url:mapped[link.url]||link.url}));
 return {...input.website,...preset,design:{...input.website.design,...preset.design,header_sticky:input.website.design.header_sticky,mobile_actions:input.website.design.mobile_actions,pages}};
};
const calls=[];let saved=null;let version=1;let checkpoint=null;let failModelPreview=false;let readinessOpen=true;
const request=async(url,options={})=>{
 calls.push({url,options});
 if(url.includes('/community-posts?'))return {items:[],total:0,page:1,page_size:12};
 if(url.endsWith('/admission-readiness'))return {ready:readinessOpen,campaigns:[{id:'campaign-1',title:'Matrículas 2027',slug:'matriculas-2027',opens_on:'2027-01-01',closes_on:'2027-12-31',ready:readinessOpen,reasons:readinessOpen?[]:['closed']}],issues:readinessOpen?[]:[{code:'no_open_campaigns',message:'Nenhum processo disponível.'}]};
 if(url.endsWith('/website/draft')){saved=JSON.parse(options.body);return {version:++version};}
 if(url.endsWith('/website/models'))return {items:models};
 if(url.endsWith('/website/preview-model')){if(failModelPreview)throw Error('Prévia indisponível');return {website:resolveModel(JSON.parse(options.body)),html:'<p>Model preview</p>'};}
 if(url.endsWith('/website/apply-model')){const input=JSON.parse(options.body);checkpoint??=structuredClone(input.website);saved=resolveModel(input);return {};}
 if(url.endsWith('/website/restore-model')){saved=checkpoint;checkpoint=null;return {};}
 if(url.endsWith('/website/publish'))return {};
 if(url.includes('/website/preview'))return {html:'<p>Preview</p>'};
 if(url.endsWith('/website'))return {configuration:{...saved,version:++version,draft:saved,enabled:false,model_checkpoint:checkpoint,has_checkpoint:Boolean(checkpoint)}};
 throw Error('Unexpected '+url);
};
const postRequests=[];
const postEditor=sandbox.PigeCommunity.component.setup({schoolId:'test',permissions:['schools.manage'],request:async(url,opts)=>{
 postRequests.push({url,opts});return {items:[],total:0};
}});
const published={...postEditor.s.form,id:'ad',version:5,status:'published',title:'Matrículas',content:'Inscrições abertas',publish_at:null,expires_at:null};
postEditor.edit(published);
postEditor.prepareUnpublish();
assert.equal(postEditor.s.editorStep,'publish');
assert.equal(postEditor.postSaveLabel(),'Confirmar despublicação');
assert.equal(postEditor.canDeleteDraft(),false);
assert.equal(postRequests.length,0);
await postEditor.save();
assert.equal(postRequests[0].opts.method,'PATCH');
assert.equal(JSON.parse(postRequests[0].opts.body).status,'draft');
postEditor.edit({...published,version:6,status:'draft'});
assert.equal(postEditor.canDeleteDraft(),true);
decide=async()=>false;await postEditor.remove();assert.equal(postRequests.length,2);
decide=async()=>true;await postEditor.remove();
assert.equal(postRequests[2].opts.method,'DELETE');
assert.match(postRequests[2].url,/version=6$/);
const ctx=sandbox.PigeCommunity.component.setup({schoolId:'school-test',permissions:['schools.manage','admissions.read'],request});
const render=()=>sandbox.PigeRenders.community.call(ctx,ctx,[]);
assert.match(communityTemplate,/class="editor-steps"/);assert.match(communityTemplate,/aria-label="Estado da publicação e matrícula"/);
ctx.edit();assert.equal(ctx.s.editorStep,'content');ctx.nextEditorStep();assert.equal(ctx.s.editorStep,'media');ctx.nextEditorStep();assert.equal(ctx.s.editorStep,'publish');ctx.previousEditorStep();assert.equal(ctx.s.editorStep,'media');await ctx.closeEditor();
render();await ctx.toggleWebsite();render();
await ctx.loadSiteModels();assert.equal(ctx.s.modelChoice,'','Opening the catalog does not select a parent theme');
assert.deepEqual(Array.from(ctx.s.models,m=>m.id),modernIds);
assert.equal(ctx.currentModelId(ctx.s.website),'asas');
assert.equal(ctx.s.website.design.demonstration,undefined);
assert.equal(ctx.s.website.design.show_cnpj,false);
assert.doesNotMatch(communityTemplate,/modelo Infância/);
assert.equal(ctx.coverPhotoLimit(),0);
const originalDesign=ctx.s.website.design;
for(const direction of modernIds.slice(1)){
 const routes={id:'percursos',kind:'cards',visible:true,items:[{},{},{},{}]};
 ctx.s.website.design={...originalDesign,direction,sections:[routes]};
 assert.equal(ctx.coverPhotoLimit(),direction==='travessia'?2:3);
 if(direction==='travessia'){
   routes.items.length=2;assert.equal(ctx.coverPhotoLimit(),1);
   routes.visible=false;assert.equal(ctx.coverPhotoLimit(),0);
 }
}
ctx.s.website.design=originalDesign;render();
assert.doesNotMatch(communityTemplate,/Versões anteriores|site-model-legacy|v-model="s.website.theme"/);
// Servidores antigos podem manter itens descontinuados com ou sem a marcação.
const future={...models[0],id:'modelo_2027-v2',name:'Futuro'};
const malformed=['../site','foo?teste','Foo','texto#outro','%2F','',null,123,'a'.repeat(65)];
const mixed=sandbox.PigeCommunity.component.setup({schoolId:'test',permissions:['schools.manage'],request:async url=>{
 assert.ok(url.endsWith('/website/models'));
 return {items:[...priorCatalog, future, ...models.slice().reverse(), ...[...previousIds,...malformed].map(id=>({id})),models[0]]};
}});
await mixed.toggleWebsite();
assert.deepEqual(Array.from(mixed.s.models,m=>m.id),[future.id,...modernIds.slice().reverse()]);
mixed.s.modelChoice=future.id;
assert.equal(mixed.selectedModel()?.name,future.name);
mixed.missingThumbnails.add(future.id);
sandbox.PigeRenders.community.call(mixed,mixed,[]);
assert.equal(mixed.selectedModel()?.name,future.name);
for(const id of previousIds){
 const design={direction:['horizon','editorial','culture','campus','familias'].includes(id)?'standard':id,
               configured:true,pages:id==='familias'?[{model_origin:'familias:contato'}]:[]};
 const current=mixed.currentModelId({theme:id==='familias'?'horizon':id,design});
 assert.equal(current,id);
 assert.ok(mixed.modelName(current));
 mixed.s.modelChoice=id;
 assert.equal(mixed.selectedModel(),undefined);
 assert.equal(mixed.modelReady(),false);
 await mixed.applyModel();assert.match(mixed.s.error,/escolha um modelo/);
}
await mixed.loadSiteModels();assert.equal(mixed.s.modelChoice,'');
await ctx.loadAdmissionReadiness();assert.equal(ctx.s.admissionReadiness.ready,true);readinessOpen=false;await ctx.loadAdmissionReadiness();assert.equal(ctx.s.admissionReadiness.campaigns[0].ready,false);assert.deepEqual(ctx.s.admissionReadiness.campaigns[0].reasons,['closed']);readinessOpen=true;
ctx.s.website.design.header_sticky=true;ctx.s.website.design.mobile_actions=true;ctx.s.website.headline='Conteúdo original';ctx.s.website.public_url='https://school.test';ctx.s.website.design.pages=[{slug:'historia',title:'História existente',published:true,sections:[]}];
for(const theme of modernIds){ctx.s.modelChoice=theme;const before=JSON.stringify(ctx.s.website);await ctx.previewModel();const previewBody=JSON.parse(calls.at(-1).options.body);assert.equal(calls.at(-1).url.endsWith('/website/preview-model'),true);assert.equal(previewBody.website.design.header_sticky,true);assert.equal(previewBody.website.design.mobile_actions,true);assert.equal(ctx.s.resolvedModel.design.pages.length,7);assert.equal(ctx.modelNewPages().length,6);assert.equal(ctx.modelRenames()[0],'/historia → /historia-2');assert.equal(ctx.s.resolvedModel.design.menu[0].url,'/historia-2');assert.equal(ctx.s.resolvedModel.design.pages.at(-1).show_contact_details,true);let onPreviewClick;ctx.bindPreviewLinks({currentTarget:{contentDocument:{querySelector:()=>null,getElementById:()=>null,addEventListener(name,handler){assert.equal(name,'click');onPreviewClick=handler;}}}});let prevented=false;onPreviewClick({button:0,target:{closest:()=>({getAttribute:()=>'/historia-2'})},preventDefault(){prevented=true;}});while(ctx.s.busy)await new Promise(resolve=>setTimeout(resolve,0));assert.equal(prevented,true);assert.equal(ctx.s.modelPreviewPage,'historia-2');for(const target of ['/site/agendar-visita','#contato','/#contato','https://other.test','/unknown','/historia-2?x=1']){let intercepted=false;onPreviewClick({button:0,target:{closest:()=>({getAttribute:()=>target})},preventDefault(){intercepted=true;}});assert.equal(intercepted,true,target);while(ctx.s.busy)await new Promise(resolve=>setTimeout(resolve,0));}ctx.s.modelPreviewPage='historia-2';await ctx.previewModelPage();assert.ok(calls.at(-1).url.endsWith('/website/preview?page=historia-2'));assert.equal(JSON.parse(calls.at(-1).options.body).design.pages.length,7);render();assert.deepEqual(JSON.parse(JSON.stringify(ctx.s.website)),JSON.parse(before),'Catalog preview never mutates editor');decide=async()=>false;await ctx.applyModel();assert.deepEqual(JSON.parse(JSON.stringify(ctx.s.website)),JSON.parse(before),'Cancel never overwrites');decide=async()=>true;await ctx.applyModel();assert.equal(ctx.currentModelId(ctx.s.website),theme);assert.equal(ctx.s.website.design.composition_version,2);assert.equal(ctx.s.website.design.sections[0].title,'Exemplo preenchido');assert.equal(ctx.s.website.public_url,'https://school.test');assert.equal(ctx.s.website.design.pages[0].slug,'historia');assert.equal(ctx.s.website.design.pages.length,7);assert.equal(ctx.s.website.design.menu[0].url,'/historia-2');assert.equal(ctx.s.website.design.demonstration,true);render();await ctx.restoreModelCheckpoint();assert.equal(ctx.s.website.headline,JSON.parse(before).headline);assert.equal(ctx.s.website.design.pages[0].slug,'historia');assert.equal(ctx.s.hasModelCheckpoint,false);}
// Uma publicação e um rascunho de modelos retirados podem ser revisados e salvos.
const olderConfig={theme:'campus',version:10,enabled:true,headline:'Escola',public_url:'https://escola.test',
 design:{direction:'revista',configured:true,pages:[]},draft:{theme:'editorial',headline:'Rascunho existente',design:{direction:'rota',configured:true,pages:[]}}};
let oldMount,oldPayload;
const footer={address:'Rua das Letras, 27',cnpj:'12.345.678/0001-95',map_url:'https://mapa.example.test/escola'};
sandbox.Vue.onMounted=fn=>{oldMount=fn;};
const prior=sandbox.PigeCommunity.component.setup({schoolId:'existing',permissions:['schools.manage'],siteOnly:true,request:async(url,options={})=>{
 if(url.endsWith('/website'))return {configuration:olderConfig,footer};
 if(url.endsWith('/website/models'))return {items:models};
 if(url.endsWith('/website/draft')){oldPayload=JSON.parse(options.body);olderConfig.draft=oldPayload;return {};}
 if(url.endsWith('/website/preview'))return {html:JSON.parse(options.body).design.direction};
 throw Error('Unexpected request '+url);
}});
oldMount();await new Promise(resolve=>setTimeout(resolve,0));
sandbox.Vue.onMounted=()=>{};
assert.equal(prior.modelName(prior.s.publishedModel),'Revista escolar');
assert.equal(prior.modelName(prior.currentModelId(prior.s.website)),'Rota');
assert.deepEqual(Array.from(prior.s.models,m=>m.id),modernIds);
assert.deepEqual({...prior.footer},footer);
assert.equal(prior.s.website.design.show_cnpj,false);
prior.s.website.design.show_cnpj=true;
prior.s.website.headline='Rascunho editado';
await prior.saveWebsite();
assert.equal(oldPayload.design.direction,'rota');
assert.equal(oldPayload.theme,'editorial');
assert.equal(oldPayload.design.show_cnpj,true);
assert.equal(prior.s.website.design.show_cnpj,true);
for(const value of Object.values(footer))assert.ok(!JSON.stringify(oldPayload).includes(value));
assert.equal(oldPayload.headline,'Rascunho editado');
await prior.previewWebsite();
assert.equal(prior.s.previewHtml,'rota');
assert.equal(prior.s.publishedModel,'revista');

await ctx.previewModel();ctx.s.website.headline='Alteração após a prévia';assert.equal(ctx.modelReady(),false);const writesBefore=calls.filter(c=>c.url.endsWith('/website/apply-model')).length;await ctx.applyModel();assert.equal(calls.filter(c=>c.url.endsWith('/website/apply-model')).length,writesBefore,'Changed content must be previewed again, not applied silently');ctx.clearModelPreview();
const beforeFailure=JSON.stringify(ctx.s.website);failModelPreview=true;await ctx.previewModel();assert.match(ctx.s.error,/Prévia indisponível/);assert.equal(ctx.modelReady(),false);assert.equal(ctx.s.resolvedModel,null);assert.equal(JSON.stringify(ctx.s.website),beforeFailure);failModelPreview=false;
ctx.s.website.design.pages=Array.from({length:20},(_,i)=>({slug:'p-'+i,title:'Página',published:false,sections:[]}));ctx.addSitePage();assert.equal(ctx.s.website.design.pages.length,20);
ctx.s.website.design.pages=[];
assert.doesNotMatch(communityTemplate,/demoConfirmed|markDemoReplaced|faixa demonstrativa/);
assert.match(communityTemplate,/Slogan da capa<textarea v-model="s.website.headline"/);
assert.match(communityTemplate,/Subtítulo da capa<textarea v-model="s.website.introduction"/);
ctx.s.website.design.sections=[];ctx.s.sectionKind='gallery';ctx.addSection();ctx.addSection();assert.notEqual(ctx.s.website.design.sections[0].id,ctx.s.website.design.sections[1].id);
const first=ctx.s.website.design.sections[0];ctx.move(ctx.s.website.design.sections,0,1);assert.equal(ctx.s.website.design.sections[1],first);ctx.move(ctx.s.website.design.sections,1,1);assert.equal(ctx.s.website.design.sections[1],first);
first.image=ctx.newImage();first.image.url='https://images.test/example.png';first.image.alt='Espaço escolar';first.image.focal_x=70;first.action=ctx.newLink();first.action.label='Conheça';first.action.url='#contato';first.items.push(ctx.newItem());first.items[0].image=ctx.newImage();render();
ctx.s.website.design.header_sticky=true;ctx.s.website.design.mobile_actions=false;ctx.s.website.design.menu.push({label:'Espaços',url:'#'+first.id});ctx.s.website.headline='Escola teste';ctx.s.website.public_url='https://school.test';
await ctx.saveWebsite();assert.equal(ctx.s.error,'');assert.equal(saved.design.header_sticky,true);assert.equal(saved.design.mobile_actions,false);assert.equal(saved.design.sections[1].image.focal_x,70);assert.equal(ctx.s.website.design.menu[0].label,'Espaços');
await ctx.previewWebsite();assert.equal(ctx.s.previewHtml,'<p>Preview</p>');
ctx.addSitePage();assert.equal(ctx.s.sitePageIndex,0);ctx.editingPage().title='A escola';ctx.editingPage().slug='sobre';ctx.editingPage().image=ctx.newImage();ctx.editingPage().image.url='https://images.test/internal.png';ctx.addSection();ctx.contentSections()[0].title='Nossa história';assert.equal(ctx.s.website.design.sections.length,2,'Internal sections do not overwrite homepage');ctx.addPageToMenu();render();
await ctx.saveWebsite();assert.equal(ctx.s.error,'');assert.equal(saved.design.pages[0].sections[0].title,'Nossa história');assert.equal(ctx.editingPage().image.url,'https://images.test/internal.png');await ctx.previewWebsite();assert.ok(calls.some(c=>c.url.endsWith('/website/preview?page=sobre')));
// Follow an internal link from the actual draft without changing the page being edited.
let followDraftLink;
ctx.bindPreviewLinks({currentTarget:{contentDocument:{querySelector:()=>null,getElementById:()=>null,addEventListener(_,handler){followDraftLink=handler;}}}});
let heldInFrame=false;
followDraftLink({button:0,target:{closest:()=>({getAttribute:()=>'/sobre'})},preventDefault(){heldInFrame=true;}});
while(ctx.s.busy)await new Promise(resolve=>setTimeout(resolve,0));
assert.ok(heldInFrame);
assert.ok(calls.at(-1).url.endsWith('/website/preview?page=sobre'));
assert.equal(JSON.parse(calls.at(-1).options.body).headline,'Escola teste');
assert.equal(ctx.s.modelPreviewActive,false);
ctx.addSitePage();ctx.editingPage().title='Contato';ctx.moveSitePage(-1);assert.equal(ctx.s.sitePageIndex,0);ctx.editingPage().published=false;ctx.addPageToMenu();assert.match(ctx.s.error,/Marque a página/);ctx.s.error='';
let resolveDeletion;
decide=()=>new Promise(resolve=>{resolveDeletion=resolve;});
const pendingDeletion=ctx.removeSitePage();
const activeIndex=ctx.s.sitePageIndex;
ctx.s.sitePageIndex=activeIndex===0?1:0;
resolveDeletion(true);
await pendingDeletion;
assert.equal(ctx.s.website.design.pages.length,2,'Uma nova seleção invalida a remoção autorizada para a página anterior.');
ctx.s.sitePageIndex=activeIndex;
decide=async()=>false;await ctx.removeSitePage();assert.equal(ctx.s.website.design.pages.length,2);decide=async()=>true;await ctx.removeSitePage();assert.equal(ctx.s.sitePageIndex,-1);ctx.s.sitePageIndex=0;await ctx.removeSitePage();assert.equal(ctx.s.website.design.pages.length,0);assert.equal(ctx.s.website.design.menu.some(link=>link.url==='/sobre'),false);
decide=async()=>false;await ctx.removeSiteItem(ctx.s.website.design.sections,0);assert.equal(ctx.s.website.design.sections.length,2);ctx.s.website.headline='Alterado';await ctx.toggleWebsite();assert.equal(ctx.s.websiteOpen,true);
decide=async()=>true;await ctx.removeSiteItem(ctx.s.website.design.sections,0);assert.equal(ctx.s.website.design.sections.length,1);await ctx.toggleWebsite();assert.equal(ctx.s.websiteOpen,false);
ctx.s.website.headline='Preservado após recarregar';ctx.s.modelChoice='patio';await ctx.applyModel();assert.equal(checkpoint,null,'First click only prepares preview when stale');await ctx.applyModel();assert.ok(checkpoint);
let mounted; sandbox.Vue.onMounted=fn=>{mounted=fn};
const reloaded=sandbox.PigeCommunity.component.setup({schoolId:'school-test',permissions:['schools.manage'],request});
mounted();while(reloaded.s.busy)await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(reloaded.s.website.design.direction,'patio');assert.equal(reloaded.s.hasModelCheckpoint,true);
await reloaded.restoreModelCheckpoint();assert.equal(reloaded.s.website.headline,'Preservado após recarregar');assert.equal(reloaded.s.hasModelCheckpoint,false);
sandbox.Vue.onMounted=()=>{};for(const access of [{publicMode:true},{portalMode:true},{permissions:[]}]){const reader=sandbox.PigeCommunity.component.setup({schoolId:'school-test',permissions:['schools.manage'],request,...access});assert.equal(reader.manage(),false);assert.equal(reader.s.websiteOpen,false);sandbox.PigeRenders.community.call(reader,reader,[]);}
assert.equal(calls.filter(c=>c.url.endsWith('/publish')).length,0,'Editing, complete-model application, restoration and draft save never publish');
// Cover shortcuts always preview the home page, keeping the current internal page selected.
const poster=sandbox.PigeCommunity.component.setup({schoolId:'school-test',permissions:['schools.manage'],request});
await poster.toggleWebsite();
const focused=[];
const shortcut={currentTarget:{closest:()=>({querySelector:selector=>({focus:()=>focused.push(selector),scrollIntoView(){}})})}};
await poster.editCover(shortcut);
assert.equal(poster.s.siteGuide,'identity');
assert.deepEqual(focused,['[data-cover-title]']);
poster.s.website.headline='Crescer é\nvoar juntos.';
poster.s.website.introduction='Uma escola para a comunidade.';
poster.s.website.design.demonstration=true; // Existing draft with a catalog image.
poster.s.website.design.hero_image={url:'/api/v1/public/website-model-assets/aviao.jpg',alt:'Avião',focal_x:69,focal_y:45};
poster.addSitePage();
await poster.previewCover(shortcut);
assert.equal(poster.s.sitePageIndex,0);
assert.equal(focused.at(-1),'.website-preview');
assert.ok(calls.at(-1).url.endsWith('/website/preview'));
assert.equal(JSON.parse(calls.at(-1).options.body).headline,poster.s.website.headline);
const beforePublish=calls.length;
decide=async()=>false;
await poster.publishWebsite();
assert.equal(calls.length,beforePublish);
decide=async()=>true;
await poster.publishWebsite();
assert.equal(poster.s.error,'');
assert.match(poster.s.notice,/publicado com sucesso/);
assert.equal(saved.design.hero_image.url,'/api/v1/public/website-model-assets/aviao.jpg');
const publication=calls.find(call=>call.url.endsWith('/website/publish'));
assert.deepEqual(Object.keys(JSON.parse(publication.options.body)),['version']);
poster.editingPage().published=false;
poster.addPageToMenu();
assert.match(poster.s.error,/publicação/);
assert.equal(poster.s.notice,'');
// A transport may ignore AbortSignal: late results/errors must still be discarded.
const pending=[];
const race=sandbox.PigeCommunity.component.setup({schoolId:'preview-race',permissions:['schools.manage'],request:(url,options)=>new Promise((resolve,reject)=>pending.push({url,options,resolve,reject}))});
race.s.previewHtml='<h1>Current</h1>';
function findClosePreview(node){
 if(!node||typeof node!=='object')return null;
 if(node.type==='button'&&node.children==='Fechar prévia')return node;
 for(const child of Array.isArray(node.children)?node.children:[]){const match=findClosePreview(child);if(match)return match;}
 return null;
}
const renderRace=()=>sandbox.PigeRenders.community.call(race,race,[]);
const firstPreview=race.previewWebsite();assert.equal(race.s.busy,true);
const closeButton=findClosePreview(renderRace());assert.ok(closeButton);assert.notEqual(closeButton.props.disabled,true);
closeButton.props.onClick();assert.equal(pending[0].options.signal.aborted,true);assert.equal(race.s.previewHtml,'');assert.equal(race.s.busy,false);
pending[0].resolve({html:'<h1>Late closed response</h1>'});await firstPreview;assert.equal(race.s.previewHtml,'');
const oldPreview=race.previewWebsite();race.closePreview();const newPreview=race.previewWebsite();
assert.equal(race.s.busy,true);pending[1].resolve({html:'<h1>Old response during new request</h1>'});await oldPreview;
assert.equal(race.s.previewHtml,'');assert.equal(race.s.busy,true,'Old finally must not unlock the new preview');
pending[2].resolve({html:'<h1>New preview</h1>'});await newPreview;assert.equal(race.s.previewHtml,'<h1>New preview</h1>');assert.equal(race.s.busy,false);
const failedOld=race.previewWebsite();race.closePreview();const newer=race.previewWebsite();pending[4].resolve({html:'<h1>Latest preview</h1>'});await newer;
pending[3].reject(Error('Stale failure'));await failedOld;assert.equal(race.s.error,'');assert.equal(race.s.previewHtml,'<h1>Latest preview</h1>');
const olderSuccess=race.previewWebsite();race.closePreview();const newestSuccess=race.previewWebsite();pending[6].resolve({html:'<h1>Newest completed preview</h1>'});await newestSuccess;
pending[5].resolve({html:'<h1>Too late old success</h1>'});await olderSuccess;assert.equal(race.s.previewHtml,'<h1>Newest completed preview</h1>');assert.equal(race.s.busy,false);
let finishNonPreview;const nonPreview=race.run(()=>new Promise(resolve=>{finishNonPreview=resolve;}));race.closePreview();assert.equal(race.s.busy,true,'Close must not unlock save/apply/restore or another non-preview operation');finishNonPreview();await nonPreview;assert.equal(race.s.busy,false);
// Deterministic initial-load race: the editor must not advertise a clickable
// toggle while its handler intentionally ignores clicks during pending reads.
let mountReadiness; sandbox.Vue.onMounted=fn=>{mountReadiness=fn;};
const delayed=[];
const readiness=sandbox.PigeCommunity.component.setup({schoolId:'readiness-test',permissions:['schools.manage'],request:(url)=>new Promise((resolve,reject)=>delayed.push({url,resolve,reject}))});
function findWebsiteToggle(node){
 if(!node||typeof node!=='object')return null;
 if(node.type==='button'&&['Configurar site','Fechar configuração'].includes(node.children))return node;
 for(const child of Array.isArray(node.children)?node.children:[]){const found=findWebsiteToggle(child);if(found)return found;}
 return null;
}
const toggleNode=()=>findWebsiteToggle(sandbox.PigeRenders.community.call(readiness,readiness,[]));
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
mountReadiness();assert.equal(readiness.s.busy,true);
// Calling the handler demonstrates why an enabled button would lose a click.
toggleNode().props.onClick();assert.equal(readiness.s.websiteOpen,false);
assert.equal(toggleNode().props.disabled,true,'Configurar site must be disabled while initial data is pending');
assert.equal(delayed.length,1);delayed[0].resolve({items:[],total:0});await tick();
assert.equal(delayed.length,2);assert.ok(delayed[1].url.endsWith('/website'));
assert.equal(toggleNode().props.disabled,true,'Remain disabled until website configuration resolves');
delayed[1].resolve({configuration:null});await tick();
assert.equal(readiness.s.busy,false);assert.equal(toggleNode().props.disabled,false);
toggleNode().props.onClick();assert.equal(readiness.s.websiteOpen,true);
assert.ok(delayed[2].url.endsWith('/website/models'));delayed[2].resolve({items:models});await tick();
toggleNode().props.onClick();assert.equal(readiness.s.websiteOpen,false,'Close remains available once idle');
sandbox.Vue.onMounted=()=>{};

// A agenda não altera o rascunho. Um pedido novo exige a versão e o contexto da confirmação.
const visitCalls=[];
const visitSlot={id:'slot',version:2,starts_at:'2099-01-10T12:15:00Z',status:'pending',
 request:{name:'Pessoa de teste',phone:'5571999992027',email:'visita@example.com',stage:'Infantil'}};
const visitProps=sandbox.Vue.reactive({schoolId:'escola-a',permissions:['schools.manage'],request:async(url,opts={})=>{
 visitCalls.push({url,body:opts.body?JSON.parse(opts.body):null});
 if(!opts.body)return {slots:[{...visitSlot,id:'old',starts_at:'2020-01-10T12:15:00Z'},visitSlot]};
 if(url.endsWith('/visits'))return {id:'new',version:1,status:'available',starts_at:JSON.parse(opts.body).starts_at,request:null};
 return {...visitSlot,status:'confirmed',version:3,notifications:{email:'completed',whatsapp:'unavailable'}};
}});
const visitEditor=sandbox.PigeCommunity.component.setup(visitProps);
visitEditor.s.websiteOpen=true;
const agenda=visitEditor.visits;
visitEditor.configureVisitLink();
assert.equal(visitEditor.s.website.design.primary_action.url,'/site/agendar-visita');
const beforeAgenda=JSON.stringify(visitEditor.s.website);
await visitEditor.chooseSiteGuide('visits');
assert.equal(visitCalls[0].url,'/schools/escola-a/website/visits');
assert.equal(agenda.pendingCount(),2);
assert.equal(agenda.canConfirm(agenda.rows()[1]),false);
assert.equal(agenda.canCancel(agenda.rows()[1]),true);
agenda.start();agenda.state.day='2001-01-01';agenda.state.time='10:30';await agenda.create();
assert.equal(visitCalls.length,1);
assert.match(agenda.state.error,/futuros/);
agenda.state.day='2099-01-16';await agenda.create();
assert.deepEqual(visitCalls[1].body,{starts_at:'2099-01-16T10:30:00-03:00'});
assert.equal(agenda.count(),3);
agenda.state.filterDay='2099-01-10';
assert.equal(agenda.count(),1);
assert.equal(agenda.rows()[0].id,'slot');
decide=async()=>false;
await agenda.change(agenda.rows()[0],'confirm');
assert.equal(visitCalls.length,2);
decide=async()=>true;
await agenda.change(agenda.rows()[0],'confirm');
assert.deepEqual(visitCalls[2],{url:'/schools/escola-a/website/visits/slot',body:{action:'confirm',version:2}});
assert.equal(agenda.notification(agenda.rows()[0],'email'),'Aceito para envio');
assert.equal(agenda.notification(agenda.rows()[0],'whatsapp'),'Canal indisponível');
sandbox.PigeRenders.community.call(visitEditor,visitEditor,[]);
let releaseVisit;
decide=()=>new Promise(resolve=>{releaseVisit=resolve;});
const cancelling=agenda.change(agenda.rows()[0],'cancel');
visitProps.schoolId='escola-b';
releaseVisit(true);await cancelling;await tick();
assert.equal(visitCalls.length,3);
assert.equal(agenda.count(),0);
assert.equal(visitEditor.s.siteGuide,'models');
assert.equal(JSON.stringify(visitEditor.s.website),beforeAgenda);
visitProps.permissions=[];await visitEditor.chooseSiteGuide('visits');
assert.equal(visitCalls.length,3);
console.log('Site da escola, catálogo atual, edição de sites anteriores, prévia privada, rascunho, restauração e agenda de visitas OK.');

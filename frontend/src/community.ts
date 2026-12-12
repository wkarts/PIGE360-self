/// <reference path="./websiteVisits.ts" />
/** Notícias e agenda com transporte compartilhável entre gestão, portal e página pública. */
namespace PigeCommunity {
  export type Post={image?:SiteImage|null;id:string;school_id:string;version?:number;title:string;summary:string;content:string;kind:'news'|'event';audience:string;status?:string;pinned:boolean;publish_at:string|null;expires_at:string|null;event_start:string|null;event_end:string|null;location:string};
  type Page={items:Post[];total:number;page:number;page_size:number};
  type Transport=(path:string,options?:RequestInit)=>Promise<unknown>;
  type Props={schoolId:string;permissions?:string[];publicMode?:boolean;portalMode?:boolean;request?:Transport;compact?:boolean;websiteRequest?:number;siteOnly?:boolean};
  const audienceLabels:Record<string,string>={public:'Público — qualquer visitante',authenticated:'Comunidade escolar autenticada',students:'Alunos',guardians:'Pais e responsáveis',teachers:'Professores'};
  const statusLabels:Record<string,string>={draft:'Rascunho',published:'Publicado',archived:'Arquivado'};
  const empty=()=>({image:null as SiteImage|null,id:'',version:1,title:'',summary:'',content:'',kind:'news' as 'news'|'event',audience:'authenticated',status:'draft',pinned:false,publish_at:'',expires_at:'',event_start:'',event_end:'',location:''});
  export async function request(path:string,options:RequestInit={}):Promise<unknown>{
    const response=await fetch('/api/v1'+path,{...options,credentials:'same-origin',cache:'no-store',headers:{...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),'X-CSRF-Protection':'1',...options.headers}});
    const payload=await response.json();
    if(!response.ok)throw new Error(payload.errors?.map((item:{message:string})=>item.message).join(' ')||payload.detail||'Não foi possível carregar as publicações.');
    return payload;
  }
  function date(value:string|null|undefined,withTime=false):string{return value?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',day:'2-digit',month:'short',year:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit'}:{})}).format(new Date(value)):'—';}
  function local(value:string|null):string{
    if(!value)return '';
    const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
    return parts.replace(' ','T');
  }
  interface SiteImage {caption?:string;url:string;alt:string;focal_x:number;focal_y:number}
  interface SiteLink {label:string;url:string}
  interface SiteItem {eyebrow?:string;title:string;text:string;image:SiteImage|null;action:SiteLink|null}
  interface SiteSection {layout?:string;id:string;kind:string;visible:boolean;eyebrow:string;title:string;text:string;image:SiteImage|null;action:SiteLink|null;items:SiteItem[]}
  interface SitePage {model_origin?:string;show_contact_details?:boolean;show_family_links?:boolean;slug:string;title:string;introduction:string;image:SiteImage|null;published:boolean;sections:SiteSection[]}
  interface SiteDesign {composition_version?:number;direction?:string;heading_style?:string;topline?:string;hero_caption?:string;demonstration?:boolean;pages:SitePage[];configured:boolean;header_sticky:boolean;mobile_actions:boolean;show_cnpj:boolean;eyebrow:string;hero_image:SiteImage|null;hero_gallery:SiteImage[];primary_action:SiteLink|null;secondary_action:SiteLink|null;menu:SiteLink[];footer_text:string;sections:SiteSection[]}
  const newImage=():SiteImage=>({url:'',alt:'',focal_x:50,focal_y:50});
  const newLink=():SiteLink=>({label:'',url:''});
  const newItem=():SiteItem=>({title:'',text:'',image:null,action:null});
  const newDesign=():SiteDesign=>({pages:[],configured:false,header_sticky:false,mobile_actions:false,show_cnpj:false,eyebrow:'',hero_image:null,hero_gallery:[],primary_action:null,secondary_action:null,menu:[],footer_text:'',sections:[]});
  const sectionLabels:Record<string,string>={cards:'Etapas e cartões',split:'Texto e fotografia',gallery:'Galeria de imagens',steps:'Jornada e passos',cta:'Convite e botão',news:'Notícias publicadas',agenda:'Agenda publicada',text:'Texto de conteúdo'};
  interface Website {has_checkpoint?:boolean;design?:SiteDesign;admission_url?:string;brand?:{display_name:string;primary_color:string;secondary_color:string;font_family:string};draft?:Record<string,unknown>|null;published_version?:number;version?:number;enabled:boolean;theme:string;headline:string;introduction:string;about:string;public_url:string;portal_url:string;notice:string}
  interface AdmissionReadiness {ready:boolean;campaigns:Array<{id:string;title:string;slug:string;opens_on:string;closes_on:string;ready:boolean;reasons:string[]}>;issues:Array<{code:string;message:string}>}
  type FooterInfo={address:string;cnpj:string;map_url:string};
  const emptyFooter=():FooterInfo=>({address:'',cnpj:'',map_url:''});
  interface SiteModel {id:string;name:string;description:string;website:Partial<Website>}
  // Apenas para identificar conteúdo salvo, inclusive quando a API já não oferece o modelo.
  const savedModelNames=new Map([
    ['horizon','Institucional'],['editorial','Infância'],['culture','Projetos'],['campus','Comunidade'],
    ['familias','Central das famílias'],['atelier','Ateliê'],['rota','Rota'],['nucleo','Núcleo'],
    ['praca','Praça da escola'],['caderno','Caderno de campo'],['revista','Revista escolar']
  ]);
  export const component={props:['schoolId','permissions','publicMode','portalMode','request','compact','websiteRequest','siteOnly'],render:PigeRenders.community,setup(props:Props){
    type EditorStep='content'|'media'|'publish';
    const editorSteps:ReadonlyArray<{id:EditorStep;number:string;label:string;description:string}>=[
      {id:'content',number:'1',label:'Conteúdo',description:'Defina o tipo, público, título, resumo e texto da publicação.'},
      {id:'media',number:'2',label:'Imagem',description:'Adicione uma fotografia acessível ou reutilize uma imagem da biblioteca.'},
      {id:'publish',number:'3',label:'Publicação',description:'Escolha o período, destaque e situação da publicação antes de salvar.'},
    ];
    const missingThumbnails=Vue.reactive(new Set<string>());
    const s=Vue.reactive({siteGuide:'models',publishedModel:'',models:[] as SiteModel[],modelChoice:'',resolvedModel:null as Website|null,modelPreviewInput:'',modelPreviewPage:'',modelPreviewActive:false,hasModelCheckpoint:false,demoConfirmed:false,sitePageIndex:-1,assets:[] as {id:string;url:string;sha256:string;created_at:string;thumbnail?:string}[],admissionReadiness:null as AdmissionReadiness|null,websiteInitial:'',sectionKind:'cards',previewHtml:'',previewWidth:'100%',publishedVersion:0,publishedUrl:'',published:false,hasDraft:false,website:{design:{...newDesign(),direction:'asas'},enabled:false,theme:'horizon',headline:'',introduction:'',about:'',public_url:'',portal_url:'',notice:'',admission_url:'',brand:{display_name:'',primary_color:'',secondary_color:'',font_family:''}} as Website,websiteOpen:false,busy:false,error:'',notice:'',items:[] as Post[],page:1,total:0,q:'',kind:'',status:'',upcoming:false,selected:null as Post|null,editing:false,savedPostStatus:'',editorStep:'content' as EditorStep,initial:'',form:empty()});
    const manage=()=>!props.publicMode&&!props.portalMode&&Boolean(props.permissions?.includes('schools.manage'));
    const endpoint=()=>props.portalMode?'/portal/community-feed':props.publicMode?'/public/schools/'+props.schoolId+'/community-feed':'/schools/'+props.schoolId+(manage()?'/community-posts':'/community-feed');
    const transport=(path:string,options?:RequestInit)=>(props.request||request)(path,options);
    async function run(action:()=>Promise<void>):Promise<void>{if(s.busy)return;s.busy=true;s.error='';s.notice='';try{await action();}catch(error){s.error=error instanceof Error?error.message:String(error);}finally{s.busy=false;}}
    let previewAnchor='';
    let previewEpoch=0;
    let previewController:AbortController|null=null;
    function closePreview():void{
      s.previewHtml='';s.modelPreviewActive=false;previewAnchor='';
      if(previewController){const controller=previewController;previewController=null;previewEpoch++;controller.abort();s.busy=false;}
    }
    async function runPreview(action:(signal:AbortSignal,current:()=>boolean)=>Promise<void>):Promise<void>{
      if(s.busy)return;
      const epoch=++previewEpoch,controller=new AbortController();previewController=controller;
      const current=()=>previewEpoch===epoch&&previewController===controller;
      s.busy=true;s.error='';s.notice='';
      try{await action(controller.signal,current);}catch(error){if(current()&&!controller.signal.aborted)s.error=error instanceof Error?error.message:String(error);}
      finally{if(current()){previewController=null;s.busy=false;}}
    }
    async function load():Promise<void>{
      if(!props.schoolId&&!props.portalMode)return;
      const params=new URLSearchParams({page:String(s.page),page_size:props.compact?'4':'12',q:s.q,kind:s.kind,...(manage()?{status:s.status}:{upcoming:String(s.upcoming)})});
      const result=await transport(endpoint()+'?'+params) as Page;s.items=result.items;s.total=result.total;
    }
    // Os dados cadastrais ficam fora do rascunho e nunca são enviados como parte do modelo.
    const footer=Vue.reactive(emptyFooter());
    async function loadWebsite():Promise<void>{
      if(!manage()||props.compact)return;
      const school=props.schoolId;
      const data=await transport('/schools/'+school+'/website') as {configuration:Website|null;footer?:FooterInfo};
      if(disposed||school!==props.schoolId||!manage()||props.compact)return;
      Object.assign(footer,emptyFooter(),data.footer);
      if(!footer.address||!/^https:\/\//i.test(footer.map_url))footer.map_url='';
      const c=data.configuration;
      if(!c)return;
      s.published=c.enabled;
      s.publishedModel=c.enabled?currentModelId(c):'';
      s.publishedVersion=c.published_version||0;
      s.publishedUrl=c.public_url;
      s.hasDraft=Boolean(c.draft);
      s.website={...s.website,...c,design:c.design||newDesign(),...(c.draft||{}),version:c.version};
      s.website.brand={display_name:'',primary_color:'',secondary_color:'',font_family:'',...s.website.brand};
      s.website.design={...newDesign(),...s.website.design};
      s.hasModelCheckpoint=Boolean(c.has_checkpoint);
      s.websiteInitial=JSON.stringify(websitePayload());
    }
    function websitePayload():Website{const {version,enabled,theme,headline,introduction,about,public_url,portal_url,notice,admission_url,brand,design}=s.website;return {version,enabled,theme,headline,introduction,about,public_url,portal_url,notice,admission_url,brand,design};}
    let disposed=false;
    const visits=PigeWebsiteVisits.agenda({
      school:()=>!disposed&&manage()&&!props.compact&&s.websiteOpen&&s.siteGuide==='visits'?props.schoolId:'',
      transport,formatDate:date,localDate:local
    });
    Vue.onUnmounted(()=>{disposed=true;visits.reset();});
    Vue.watch(()=>[props.schoolId,manage(),props.compact] as const,(scope,previous)=>{
      if(scope.some((item,index)=>item!==previous[index])){
        visits.reset();Object.assign(footer,emptyFooter());
        if(s.siteGuide==='visits')s.siteGuide='models';
      }
    });
    function hasUnsavedChanges():boolean {
      return (s.editing && JSON.stringify(s.form)!==s.initial) ||
        Boolean(s.websiteInitial && JSON.stringify(websitePayload())!==s.websiteInitial);
    }
    async function confirmWebsite(message:string, confirmLabel:string, destructive=false):Promise<boolean> {
      if(disposed || s.busy || !manage())return false;
      const current=()=>JSON.stringify([props.schoolId,websitePayload(),s.sitePageIndex,s.modelChoice,
        s.demoConfirmed,s.websiteOpen,s.modelPreviewInput,s.hasModelCheckpoint]);
      const expected=current();
      const accepted=await PigeDialogs.confirm(message,{title:'Site institucional',confirmLabel,cancelLabel:'Voltar',destructive});
      return accepted && !disposed && !s.busy && manage() && current()===expected;
    }
    async function loadSiteAssets():Promise<void>{await run(async()=>{const data=await transport('/schools/'+props.schoolId+'/website/assets') as {items:typeof s.assets};s.assets=data.items;});}
    async function loadAdmissionReadiness():Promise<void>{if(!manage()||!props.permissions?.includes('admissions.read'))return;await run(async()=>{s.admissionReadiness=await transport('/schools/'+props.schoolId+'/admission-readiness') as AdmissionReadiness;s.notice='Situação da matrícula atualizada. O CTA continua apontando para o endereço configurado, sem criar outro processo.';});}
    async function removeSiteAsset(asset:{id:string}):Promise<void>{if(!await confirmWebsite('Excluir esta fotografia da biblioteca? Somente fotos sem uso em rascunhos, sites ou publicações podem ser excluídas.', 'Excluir fotografia', true))return;if(!s.assets.some(item=>item.id===asset.id))return;await run(async()=>{await transport('/schools/'+props.schoolId+'/website/assets/'+asset.id,{method:'DELETE'});s.assets=s.assets.filter(x=>x.id!==asset.id);s.notice='Fotografia sem uso excluída.';});}
    async function uploadSiteImage(event:Event,target:SiteImage):Promise<void>{const input=event.target as HTMLInputElement;const file=input.files?.[0];if(!file)return;await run(async()=>{if(file.size>3*1024*1024)throw new Error('Escolha uma imagem de até 3 MB.');if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Use uma fotografia JPEG, PNG ou WebP.');const body=new FormData();body.append('image',file);const asset=await transport('/schools/'+props.schoolId+'/website/assets',{method:'POST',body}) as SiteImage;target.url=asset.url;s.previewHtml='';s.notice='Fotografia enviada. Ela só ficará pública quando estiver em um site ou uma publicação pública.';});input.value='';}
    const siteGuides=[{id:'models',label:'Modelos'},{id:'identity',label:'Identidade e textos'},{id:'navigation',label:'Menu e capa'},{id:'pages',label:'Páginas e seções'},{id:'photos',label:'Fotografias'},{id:'visits',label:'Visitas'}];
    async function chooseSiteGuide(id:string):Promise<void>{
      if(!s.websiteOpen||!manage()||s.busy||visits.state.busy)return;
      if(s.siteGuide==='visits'&&id!=='visits')visits.reset();
      s.siteGuide=id;
      if(id==='visits'){
        closePreview();s.error='';s.notice='';
        await visits.load();
      }
    }
    function visitUrl():string{
      if(!s.published||!s.publishedUrl)return '';
      try{
        const origin=new URL(s.publishedUrl);
        return origin.protocol==='https:'?origin.origin+'/site/agendar-visita':'';
      }catch{return '';}
    }
    function configureVisitLink():void{
      const design=s.website.design;
      if(!design||s.busy||!manage())return;
      const label=design.primary_action?.label||'';
      design.primary_action={label:/visita/i.test(label)?label:'Agende uma visita',url:'/site/agendar-visita'};
      s.previewHtml='';
    }
    async function openModelPreview(event:Event):Promise<void>{
      const editor=(event.currentTarget as HTMLElement).closest('.community-page');
      await previewModel();
      if(!s.previewHtml||!s.modelPreviewActive)return;
      await Vue.nextTick();
      editor?.querySelector<HTMLElement>('.website-preview')?.focus();
    }
    function revealInvalidSiteField(event:Event):void{
      const field=event.target as HTMLElement;
      const group=field.closest<HTMLElement>('[data-site-guide]');
      if(group?.dataset.siteGuide)s.siteGuide=group.dataset.siteGuide;
      for(let node=field.parentElement;node;node=node.parentElement)if(node instanceof HTMLDetailsElement)node.open=true;
      void Vue.nextTick(()=>field.focus());
    }
    async function toggleWebsite():Promise<void>{if(s.busy||visits.state.busy)return;if(s.websiteOpen&&s.websiteInitial&&JSON.stringify(websitePayload())!==s.websiteInitial&&!await confirmWebsite('Fechar a configuração com alterações ainda não salvas? Os campos permanecem nesta tela, mas serão perdidos ao sair.', 'Fechar configuração'))return;if(s.siteGuide==='visits'){visits.reset();s.siteGuide='models';}s.websiteOpen=!s.websiteOpen;if(s.websiteOpen&&!s.models.length)await loadSiteModels();if(s.websiteOpen&&!s.websiteInitial)s.websiteInitial=JSON.stringify(websitePayload());}
    function move<T>(items:T[],index:number,delta:number):void{const target=index+delta;if(target<0||target>=items.length)return;[items[index],items[target]]=[items[target],items[index]];s.previewHtml='';}
    async function removeSiteItem<T>(items:T[],index:number):Promise<void>{const target=items[index];if(target===undefined)return;if(!await confirmWebsite('Remover este item do rascunho? A publicação atual não será alterada até você publicar.', 'Remover item', true))return;if(items[index]!==target)return;items.splice(index,1);s.previewHtml='';}
    async function loadSiteModels():Promise<void>{
      await run(async()=>{
        const result=await transport('/schools/'+props.schoolId+'/website/models') as {items:SiteModel[]};
        // Durante a atualização, uma API anterior ainda pode devolver o catálogo completo.
        const seen=new Set<string>();
        s.models=result.items.filter(({id})=>{
          if(typeof id!=='string'||!/^[a-z][a-z0-9_-]{0,63}$/.test(id)||savedModelNames.has(id)||seen.has(id))return false;
          seen.add(id);
          return true;
        });
        missingThumbnails.clear();
        if(!selectedModel()){
          s.modelChoice='';
          if(s.resolvedModel)clearModelPreview();
        }
      });
    }
    function currentModelId(website:Website):string{
      const design=website.design;
      if(design?.direction&&design.direction!=='standard')return design.direction;
      return design?.pages?.some(page=>page.model_origin?.startsWith('familias:'))?'familias':website.theme;
    }
    function coverPhotoLimit():number{
      const design=s.website.design;
      if(!design||design.direction==='asas')return 0;
      if(design.direction!=='travessia')return 3;
      // The first chapter uses the main image. Only the next two routes have photo overrides.
      const routes=design.sections.find(section=>section.id==='percursos'&&section.kind==='cards'&&section.visible!==false);
      return Math.min(2,Math.max(0,(routes?.items.length||0)-1));
    }
    function modelName(id:string):string{
      return s.models.find(model=>model.id===id)?.name||savedModelNames.get(id)||'';
    }
    async function selectModel(model:SiteModel,event:Event):Promise<void>{
      if(s.busy||!manage()||!s.models.some(item=>item.id===model.id))return;
      s.modelChoice=model.id;
      await openModelPreview(event);
    }
    function selectedModel():SiteModel|undefined{return s.models.find(model=>model.id===s.modelChoice);}
    function modelInput():string{return JSON.stringify({model_id:s.modelChoice,website:websitePayload()});}
    function modelReady():boolean{return Boolean(selectedModel()&&s.resolvedModel&&s.modelPreviewInput===modelInput());}
    function clearModelPreview():void{previewAnchor='';s.resolvedModel=null;s.modelPreviewInput='';s.modelPreviewPage='';s.modelPreviewActive=false;s.previewHtml='';}
    function modelNewPages():SitePage[]{const existing=new Set(s.website.design?.pages.map(page=>page.slug)||[]);return s.resolvedModel?.design?.pages.filter(page=>!existing.has(page.slug))||[];}
    function modelRenames():string[]{const proposed=selectedModel()?.website.design?.menu||[];const resolved=s.resolvedModel?.design?.menu||[];return proposed.flatMap((link,index)=>resolved[index]&&link.url!==resolved[index].url?[link.url+' → '+resolved[index].url]:[]);}
    async function previewModel():Promise<void>{if(!selectedModel()){s.error='Carregue e escolha um modelo completo.';return;}await runPreview(async(signal,current)=>{clearModelPreview();const input=modelInput();const result=await transport('/schools/'+props.schoolId+'/website/preview-model',{method:'POST',signal,body:input}) as {website:Website;html:string};if(!current())return;s.resolvedModel=result.website;s.modelPreviewInput=input;s.modelPreviewActive=true;s.previewHtml=result.html;s.notice='Confira a capa, as páginas e o menu. Seu rascunho permanece inalterado.';});}
    async function previewPage(slug:string,model:boolean):Promise<void>{
      if(model&&!modelReady()){s.error='Gere novamente a prévia do modelo após editar o rascunho.';return;}
      await runPreview(async(signal,current)=>{
        editorialCheck();
        const website=model?s.resolvedModel:websitePayload();
        const path='/schools/'+props.schoolId+'/website/preview'+(slug?'?page='+encodeURIComponent(slug):'');
        const result=await transport(path,{method:'POST',signal,body:JSON.stringify(website)}) as {html:string};
        if(!current())return;
        s.modelPreviewActive=model;
        s.modelPreviewPage=slug;
        s.previewHtml=result.html;
      });
    }
    function previewDraftPage(event:Event):Promise<void>{
      return previewPage((event.target as HTMLSelectElement).value,false);
    }
    function previewModelPage():Promise<void>{return previewPage(s.modelPreviewPage,true);}
    function bindPreviewLinks(event:Event):void{
      let frameDoc:Document|null;
      try{frameDoc=(event.currentTarget as HTMLIFrameElement).contentDocument;}catch{return;}
      if(!frameDoc)return;
      if(previewAnchor){frameDoc.getElementById(previewAnchor)?.scrollIntoView();previewAnchor='';}
      frameDoc.addEventListener('click',(click:MouseEvent)=>{
        if(click.defaultPrevented||click.button!==0)return;
        const href=(click.target as Element)?.closest?.('a[href]')?.getAttribute('href');
        if(!href)return;
        click.preventDefault();
        if(s.busy)return;
        frameDoc.querySelector('details.mobile-menu[open]')?.removeAttribute('open');
        if(href==='/site/agendar-visita'){
          s.notice='A prévia não envia pedidos. Cadastre horários em Visitas e use o domínio publicado para abrir o formulário.';
          return;
        }
        if(href.startsWith('#')){frameDoc.getElementById(href.slice(1))?.scrollIntoView();return;}
        const match=/^\/([a-z][a-z0-9-]{0,59})?(?:#([a-zA-Z0-9_-]+))?$/.exec(href);
        const website=s.modelPreviewActive?s.resolvedModel:s.website;
        if(!match||(match[1]&&!website?.design?.pages.some(page=>page.slug===match[1]))){
          s.notice='Este destino está fora das páginas da prévia privada.';
          return;
        }
        previewAnchor=match[2]||'';
        if((match[1]||'')===s.modelPreviewPage){
          if(previewAnchor)frameDoc.getElementById(previewAnchor)?.scrollIntoView();
          else frameDoc.defaultView?.scrollTo(0,0);
          previewAnchor='';
          return;
        }
        void previewPage(match[1]||'',s.modelPreviewActive);
      });
    }
    async function applyModel():Promise<void>{if(!modelReady()){await previewModel();if(modelReady())s.notice='Confira o mapa e as páginas na prévia. Depois clique novamente em Aplicar para confirmar o rascunho.';return;}const added=modelNewPages();const renamed=modelRenames();if(!await confirmWebsite('Aplicar ao rascunho a página inicial, '+added.length+' novas páginas completas e o novo menu? Todas as páginas atuais, identidade e endereços serão preservados.'+(renamed.length?' Endereços ajustados para evitar colisões: '+renamed.join(', ')+'.':'')+' O site publicado NÃO muda. As páginas marcadas para inclusão só entrarão no ar após a ação Publicar site. A cópia original antes de testar modelos ficará salva na plataforma, inclusive após sair desta tela.', 'Aplicar modelo'))return;await run(async()=>{await transport('/schools/'+props.schoolId+'/website/apply-model',{method:'POST',body:modelInput()});await loadWebsite();s.sitePageIndex=-1;s.demoConfirmed=false;clearModelPreview();s.notice='Página inicial, novas páginas e menu salvos somente em rascunho. Páginas anteriores preservadas; cópia original durável disponível. Nada foi publicado.';});}
    async function restoreModelCheckpoint():Promise<void>{if(!s.hasModelCheckpoint||!await confirmWebsite('Restaurar a cópia original antes de testar modelos no rascunho? O site publicado não muda.', 'Restaurar rascunho', true))return;await run(async()=>{await transport('/schools/'+props.schoolId+'/website/restore-model',{method:'POST',body:JSON.stringify({version:s.website.version})});await loadWebsite();clearModelPreview();s.sitePageIndex=-1;s.demoConfirmed=false;s.notice='Cópia original restaurada e salva no rascunho.';});}
    async function markDemoReplaced():Promise<void>{if(!s.website.design||!await confirmWebsite('Você revisou todos os textos e substituiu as fotografias demonstrativas? A publicação ainda exigirá a ação Publicar site.', 'Concluir revisão'))return;const hasDemoAssets=JSON.stringify(s.website.design).includes('/public/website-model-assets/');if(hasDemoAssets){s.error='Ainda há imagens demonstrativas. Substitua-as antes de concluir a revisão.';return;}s.website.design.demonstration=false;s.demoConfirmed=false;s.previewHtml='';}
    function editingPage():SitePage|null{return s.website.design?.pages[s.sitePageIndex]||null;}
    function contentSections():SiteSection[]{return editingPage()?.sections||s.website.design?.sections||[];}
    function selectSitePage():void{s.previewHtml='';}
    function addSitePage():void{const d=s.website.design;if(!d||d.pages.length>=20)return;let n=1;while(d.pages.some(p=>p.slug==='pagina-'+n))n++;d.pages.push({slug:'pagina-'+n,title:'Nova página',introduction:'',image:null,published:true,sections:[]});s.sitePageIndex=d.pages.length-1;s.previewHtml='';}
    function moveSitePage(delta:number):void{const pages=s.website.design?.pages;if(!pages)return;const page=editingPage();move(pages,s.sitePageIndex,delta);s.sitePageIndex=page?pages.indexOf(page):-1;}
    async function removeSitePage():Promise<void>{const d=s.website.design,p=editingPage();if(!d||!p||!await confirmWebsite('Remover esta página do rascunho? Links do menu para ela também serão retirados. Revise botões e outros links antes de publicar.', 'Remover página', true))return;d.pages.splice(s.sitePageIndex,1);d.menu=d.menu.filter(link=>link.url.split(/[?#]/)[0]!=='/'+p.slug);s.sitePageIndex=-1;s.previewHtml='';}
    function addPageToMenu():void{const d=s.website.design,p=editingPage();if(!d||!p||d.menu.length>=8)return;if(!p.published){s.error='Marque a página para publicação antes de adicioná-la ao menu.';return;}if(!d.menu.some(link=>link.url==='/'+p.slug))d.menu.push({label:p.title.slice(0,80),url:'/'+p.slug});s.previewHtml='';}
    function addSection():void{const d=s.website.design,sections=contentSections();if(!d||sections.length>=20)return;if(!editingPage())d.configured=true;let n=1;while(sections.some(x=>x.id==='secao-'+n))n++;sections.push({id:'secao-'+n,kind:s.sectionKind,visible:true,eyebrow:'',title:'',text:'',image:null,action:null,items:[]});s.previewHtml='';}
    async function inheritBrand():Promise<void>{if(!await confirmWebsite('Restaurar a identidade herdada do PIGE neste rascunho?', 'Restaurar identidade'))return;s.website.brand={display_name:'',primary_color:'',secondary_color:'',font_family:''};s.previewHtml='';}
    function editorialCheck():void{if(/^(https?:\/\/|www\.)/i.test(s.website.headline.trim()))throw new Error('Use um título na chamada principal. Informe a URL no endereço do botão.');}
    function admissionReasonLabel(reason:string):string{return ({not_published:'não publicado',not_started:'abertura futura',closed:'prazo encerrado',no_active_groups:'sem turma ativa',inactive_school:'unidade inativa'} as Record<string,string>)[reason]||reason;}
    async function saveWebsite():Promise<void>{await run(async()=>{await transport('/schools/'+props.schoolId+'/website/draft',{method:'PUT',body:JSON.stringify(websitePayload())});await loadWebsite();s.notice='Rascunho salvo. A versão pública permanece a mesma até você publicar.';});}
    async function publishWebsite():Promise<void>{
      if(s.website.design?.demonstration&&!s.demoConfirmed){s.error='Confirme explicitamente a publicação de conteúdo demonstrativo ou substitua e revise os exemplos.';return;}
      if(!await confirmWebsite(s.website.design?.demonstration?'Publicar exemplos demonstrativos com identificação visível?':'Publicar este conteúdo no site da escola?', 'Publicar site'))return;
      const schoolId=props.schoolId, path='/schools/'+schoolId+'/website';
      const confirmDemonstration=s.demoConfirmed;
      await run(async()=>{
        editorialCheck();
        const saved=await transport(path+'/draft',{method:'PUT',body:JSON.stringify(websitePayload())}) as {version:number};
        if(disposed || props.schoolId!==schoolId || !manage())return;
        await transport(path+'/publish',{method:'POST',body:JSON.stringify({version:saved.version,confirm_demonstration:confirmDemonstration})});
        await loadWebsite();
        s.notice='Site publicado com sucesso.';
      });
    }
    function previewWebsite():Promise<void>{previewAnchor='';return previewPage(editingPage()?.slug||'',false);}
    async function unpublishWebsite():Promise<void>{if(!await confirmWebsite('Retirar o site do ar? O conteúdo será preservado em rascunho.', 'Retirar do ar', true))return;await run(async()=>{await transport('/schools/'+props.schoolId+'/website/unpublish',{method:'POST',body:JSON.stringify(websitePayload())});await loadWebsite();s.notice='Site retirado da publicação. Rascunho preservado.';});}
    async function search():Promise<void>{if(s.busy)return;s.page=1;await run(load);}
    async function clearFilters():Promise<void>{
      if(s.busy)return;
      s.q='';s.kind='';s.status='';s.upcoming=false;
      await search();
    }
    async function page(delta:number):Promise<void>{s.page+=delta;await run(load);}
    function open(post:Post):void{s.selected=post;s.error='';}
    function editorStepSummary():string{return editorSteps.find(step=>step.id===s.editorStep)?.description||'';}
    function setEditorStep(step:EditorStep):void{
      if(!editorSteps.some(item=>item.id===step))return;
      s.editorStep=step;
      void Vue.nextTick(()=>{const field=document.querySelector<HTMLElement>('.community-editor [data-editor-step="'+step+'"]');field?.scrollIntoView?.({block:'start'});});
    }
    function nextEditorStep():void{const index=editorSteps.findIndex(step=>step.id===s.editorStep);if(index<editorSteps.length-1)setEditorStep(editorSteps[index+1].id);}
    function previousEditorStep():void{const index=editorSteps.findIndex(step=>step.id===s.editorStep);if(index>0)setEditorStep(editorSteps[index-1].id);}
    function edit(post?:Post):void{
      s.form=post?{image:post.image?{...post.image}:null,id:post.id,version:post.version||1,title:post.title,summary:post.summary,content:post.content,kind:post.kind,audience:post.audience,status:post.status||'draft',pinned:post.pinned,publish_at:local(post.publish_at),expires_at:local(post.expires_at),event_start:local(post.event_start),event_end:local(post.event_end),location:post.location}:empty();
      s.savedPostStatus=post?.status||'';s.initial=JSON.stringify(s.form);s.editing=true;s.editorStep='content';s.selected=null;s.error='';
    }
    function prepareUnpublish():void{
      if(s.busy||s.savedPostStatus!=='published')return;
      s.form.status='draft';
      setEditorStep('publish');
    }
    function canDeleteDraft():boolean{
      return Boolean(s.form.id)&&s.savedPostStatus==='draft'&&s.form.status==='draft';
    }
    function postSaveLabel():string{
      if(s.form.status==='published')return 'Salvar e publicar';
      if(s.form.status==='archived')return 'Salvar como arquivado';
      if(s.savedPostStatus==='published')return 'Confirmar despublicação';
      return 'Salvar publicação';
    }
    function revealInvalidPostField(event:Event):void{
      const field=event.target as HTMLElement;
      const panel=field.closest<HTMLElement>('[data-editor-step]');
      const step=editorSteps.find(item=>item.id===panel?.dataset.editorStep);
      if(step){setEditorStep(step.id);void Vue.nextTick(()=>field.focus());}
    }
    async function confirmPost(message:string,title:string,confirmLabel:string):Promise<boolean>{
      const form=s.form, expected=JSON.stringify(form), schoolId=props.schoolId;
      if(disposed || s.busy || !s.editing || !manage())return false;
      const accepted=await PigeDialogs.confirm(message,{title,confirmLabel,cancelLabel:'Continuar editando',destructive:true});
      return accepted && !disposed && !s.busy && s.editing && manage() && props.schoolId===schoolId &&
        s.form===form && JSON.stringify(form)===expected;
    }
    async function closeEditor():Promise<void>{
      if(s.busy)return;
      const form=s.form, expected=JSON.stringify(form), schoolId=props.schoolId;
      if(expected!==s.initial && !await PigeDialogs.confirmDiscard())return;
      if(!disposed&&!s.busy&&s.editing&&manage()&&props.schoolId===schoolId&&s.form===form&&JSON.stringify(form)===expected)s.editing=false;
    }
    async function save():Promise<void>{
      if(s.savedPostStatus==='published' && s.form.status==='draft' &&
        !await confirmPost('A notícia ou evento será retirado do mural e continuará disponível em rascunho.','Despublicar este conteúdo?','Confirmar despublicação'))return;
      await run(async()=>{
      const {id,version,...form}=s.form;const stamp=(value:string)=>value?value+':00-03:00':null;
      const payload={...form,publish_at:stamp(form.publish_at),expires_at:stamp(form.expires_at),event_start:form.kind==='event'?stamp(form.event_start):null,event_end:form.kind==='event'?stamp(form.event_end):null,location:form.kind==='event'?form.location:'',...(id?{version}:{})};
      await transport('/schools/'+props.schoolId+'/community-posts'+(id?'/'+id:''),{method:id?'PATCH':'POST',body:JSON.stringify(payload)});
      s.editing=false;await load();s.notice=form.status==='published'?(form.publish_at&&new Date(payload.publish_at as string)>new Date()?'Publicação agendada.':'Publicação disponível para o público selecionado.'):form.status==='archived'?'Publicação arquivada.':'Rascunho salvo.';
    });}
    async function remove():Promise<void>{
      if(!canDeleteDraft() || !await confirmPost('O rascunho desta publicação será excluído definitivamente.','Excluir rascunho?','Confirmar exclusão'))return;
      await run(async()=>{await transport('/schools/'+props.schoolId+'/community-posts/'+s.form.id+'?version='+s.form.version,{method:'DELETE'});s.editing=false;await load();s.notice='Rascunho excluído.';});}
    const scheduled=(post:Post)=>post.status==='published'&&Boolean(post.publish_at)&&new Date(post.publish_at as string)>new Date();
    const expired=(post:Post)=>Boolean(post.expires_at)&&new Date(post.expires_at as string)<=new Date();
    const paragraphs=(value:string)=>value.split(/\n\s*\n/).filter(Boolean);
    let handledRequest=0;
    function openRequestedSite():void{
      const request=props.websiteRequest||(props.siteOnly?1:0);
      if(!manage()||!request||request===handledRequest||s.busy)return;
      handledRequest=request;
      if(!s.websiteOpen)void toggleWebsite();
    }
    Vue.watch(()=>props.websiteRequest,openRequestedSite);
    Vue.watch(()=>s.busy,openRequestedSite);
    Vue.onMounted(()=>{void run(async()=>{if(!props.siteOnly)await load();await loadWebsite();}).then(openRequestedSite);});
    return {coverPhotoLimit,footer,visits,visitUrl,configureVisitLink,chooseSiteGuide,selectModel,missingThumbnails,currentModelId,modelName,hasUnsavedChanges,dialogTarget:Vue.inject<HTMLElement|string>('school-dialog-host','body')||'body',siteGuides,editorSteps,openModelPreview,revealInvalidSiteField,s,props,manage,run,load,toggleWebsite,loadSiteAssets,loadAdmissionReadiness,removeSiteAsset,uploadSiteImage,move,removeSiteItem,addSection,loadSiteModels,selectedModel,modelReady,clearModelPreview,modelNewPages,modelRenames,previewModel,previewDraftPage,previewModelPage,previewPage,bindPreviewLinks,closePreview,applyModel,restoreModelCheckpoint,markDemoReplaced,editingPage,contentSections,selectSitePage,addSitePage,moveSitePage,removeSitePage,addPageToMenu,inheritBrand,newImage,newLink,newItem,sectionLabels,saveWebsite,publishWebsite,previewWebsite,unpublishWebsite,search,clearFilters,page,open,edit,closeEditor,save,remove,date,audienceLabels,statusLabels,scheduled,expired,paragraphs,prepareUnpublish,canDeleteDraft,postSaveLabel,revealInvalidPostField,admissionReasonLabel,editorStepSummary,setEditorStep,nextEditorStep,previousEditorStep};
  }};
}

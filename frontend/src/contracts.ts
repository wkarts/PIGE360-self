namespace PigeContracts {
  export let hasUnsavedChanges=():boolean=>false;
  type Row=PigeAPI.Row;
  type Mapping={id:number;part:string;paragraph:number;start:number;end:number;original:string;context:string;field:string;confidence:string;required:boolean;accepted:boolean;preserve?:boolean};
  type RichText=PigeDocumentEditor.RichText;
  type Margins={header_rich_text?:RichText|null;footer_rich_text?:RichText|null};
  type Source=Margins&{source_docx_file_id:string|null;docx_mapping:Mapping[];docx_reviewed:boolean;rich_text:RichText|null};
  type Template=Row&Partial<Source>&{field_options?:Record<string,PigeContractFields.Options>;name:string;kind:string;header:string;body:string;footer:string;academic_year_id?:string|null;valid_from?:string|null;valid_until?:string|null;active:boolean;require_signature?:boolean;created_at?:string;letterhead_file_id?:string|null};
  type Field={key:string;label:string;source:string};
  type Preview=PigeContractFields.Preview&Margins&{rich_text?:RichText|null};
  type ImportResult=Margins&{source_body?:string;source_header?:string;source_footer?:string;field_options?:Draft["field_options"];name:string;has_letterhead?:boolean;letterhead_url?:string;header?:string;body:string;footer?:string;warnings:string[];placeholders:string[];rich_text?:RichText|null};
  type Enrollment=Row&{student_id:string;student_name:string;number:string;year_name:string;status:string};
  type IssuedContract=Row&{file_id?:string;template_id:string;template_version:string;issue_revision:number;template_name:string;signature_status:string;superseded:boolean;can_reopen:boolean;correction_pending?:boolean;downloadable?:boolean;can_notify_family?:boolean};
  type Preparation={template_id:string;template_version:number;issue_revision:number;template_name:string;version:number;values:Record<string,string>};
  type ContractList={items:IssuedContract[];preparations:Preparation[]};
  type Props={schoolId:string;movementYear?:string;permissions:string[];role:string;enrollmentId?:string;issuedId?:string};
  type Draft=Source&{field_options:Record<string,PigeContractFields.Options>;name:string;kind:string;header:string;body:string;footer:string;academic_year_id:string;valid_from:string;valid_until:string;active:boolean;require_signature:boolean};
  const margins=(source:Margins={})=>({header_rich_text:source.header_rich_text??null,footer_rich_text:source.footer_rich_text??null});
  const emptyDraft=():Draft=>({...margins(),field_options:{},source_docx_file_id:null,docx_mapping:[],docx_reviewed:false,rich_text:null,name:'',kind:'educational_contract',header:'',body:'',footer:'',academic_year_id:'',valid_from:'',valid_until:'',active:true,require_signature:true});
  const contractKind=(kind:string):boolean=>kind.split('_').some(token=>['contract','contracts','contrato','contratos'].includes(token));
  const str=(value:unknown):string=>value==null?'':String(value);
  const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
  const kindLabel=(kind:string)=>({educational_contract:'Contrato educacional',declaration:'Declaração',authorization:'Autorização',contract:'Contrato'} as Record<string,string>)[kind]||kind.replaceAll('_',' ');
  const enrollmentLabel=(status:string)=>({draft:'Rascunho',active:'Ativa',suspended:'Suspensa',transferred:'Transferida',cancelled:'Cancelada',completed:'Concluída'} as Record<string,string>)[status]||status;
  const date=(value:unknown):string=>{const raw=str(value);return raw?new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'}).format(new Date(raw.length===10?raw+'T12:00:00Z':raw)):'—';};
  function validity(template:Template):string{
    if(template.valid_from&&template.valid_until)return date(template.valid_from)+' a '+date(template.valid_until);
    if(template.valid_from)return 'Desde '+date(template.valid_from);
    return template.valid_until?'Até '+date(template.valid_until):'Sem limite de datas';
  }
  let editorSequence=0;
  export const component={get components(){return {'contract-value-field':PigeContractFields.component,'signing-panel':PigeSigning.component};},props:['schoolId','permissions','role','enrollmentId','issuedId','movementYear'],render:PigeRenders.contracts,setup(props:Props){
    const editorId='contract-editor-'+(++editorSequence);
    let pendingFocus='';
    function reveal(section:string):void{
      if(state.busy){pendingFocus=section;return;}
      if(['kind','until','activation'].includes(section)){resetProof();state.editorPane='options';}
      if(section==='review'||section==='body'||section.startsWith('mapping-')){
        resetProof();state.editorPane='edit';state.reviewFilter='';state.pendingOnly=false;
      }
      void Vue.nextTick(()=>{
        const target=document.getElementById?.(editorId+'-'+section);
        if(section!=='body')target?.scrollIntoView({block:'nearest'});
        target?.focus({preventScroll:true});
      });
    }
    const state=Vue.reactive({
      busy:false,loading:false,error:'',notice:'',tab:props.issuedId?'signatures':'templates',
      templates:[] as Template[],applicable:[] as Template[],years:[] as Row[],fields:[] as Field[],
      librarySearch:'',libraryStatus:'',libraryYear:props.movementYear||'',preferredId:'',searchedEnrollment:'',
      selected:null as Template|null,editing:false,draft:emptyDraft(),savedDraft:'',editorPane:'edit',editableCopy:false,
      proofLoading:false,proofPages:[] as string[],proofError:'',showOriginal:false,proofPage:1,proofZoom:100,
      reviewFilter:'',pendingOnly:false,copyLetterhead:'',
      docxPrepared:false,docxPreviewed:false,importWarnings:[] as string[],importFileName:'',letterheadName:'',letterheadUrl:'',
      enrollmentSearch:'',enrollmentChoices:[] as Enrollment[],enrollment:null as Enrollment|null,
      documentEnrollmentId:props.enrollmentId||'',documentIssuedId:props.issuedId||'',
      templateId:'',values:{} as Record<string,string>,preview:null as Preview|null,identificationFooter:false,previewStale:false,
      draftVersion:0,issueRevision:1,templateVersion:0,correctionMode:false,contractRecords:[] as IssuedContract[],preparations:[] as Preparation[],contractsError:'',reopenTarget:null as IssuedContract|null,reopenReason:'',draftDirty:false,previewVisible:false,confirmWithoutValues:false,issued:null as (Row&{file_id:string;template_name?:string})|null
    });
    Vue.watch(()=>props.movementYear,id=>{state.libraryYear=id||'';});
    const identity=PigeInstitution.state;
    let originalWord:{selected:Template|null;draft:Draft;savedDraft:string;previewed:boolean}|null=null;
    let letterheadFile:File|null=null;
    let preparedTemplateId='';
    const base=()=>'/schools/'+props.schoolId;
    const can=(permission:string)=>props.permissions.includes(permission);
    const filtered=Vue.computed(()=>{
      const words=normalize(state.librarySearch).split(/\s+/).filter(Boolean);
      return state.templates.filter(template=>{
        if(state.libraryStatus && template.active!==(state.libraryStatus==='active'))return false;
        if(state.libraryYear && template.academic_year_id && template.academic_year_id!==state.libraryYear)return false;
        if(!words.length)return true;
        const content=normalize([template.name,kindLabel(template.kind),template.kind,yearName(template.academic_year_id)].join(' '));
        return words.every(word=>content.includes(word));
      });
    });
    function pageTemplates():Template[]{return filtered.value;}
    function resetFilters():void{state.librarySearch='';state.libraryStatus='';state.libraryYear='';}
    function preferredTemplate(){return state.templates.find(t=>t.id===state.preferredId);}
    function templateChanged():boolean{
      if(state.correctionMode||!state.templateId)return false;
      return !state.applicable.some(t=>t.id===state.templateId&&t.active&&(!state.templateVersion||t.version===state.templateVersion));
    }
    const changedDraft=Vue.computed(()=>state.editing&&JSON.stringify(state.draft)!==state.savedDraft);
    const textDirty=()=>changedDraft.value;
    const editorDirty=()=>textDirty()||Boolean(letterheadFile);
    hasUnsavedChanges=()=>editorDirty()||state.draftDirty;
    let disposed=false;
    async function confirmChange(message:string,confirmLabel='Descartar alterações'):Promise<boolean> {
      if(disposed || state.busy)return false;
      const file=letterheadFile;
      const context=()=>JSON.stringify([props.schoolId,props.permissions,state.selected?.id,state.selected?.version,state.editing,
        state.tab,state.draft,state.savedDraft,state.enrollment?.id,state.templateId,state.draftVersion,state.values,preparedTemplateId]);
      const expected=context();
      const accepted=await PigeDialogs.confirm(message,{title:'Modelos e contratos',confirmLabel,cancelLabel:'Voltar',destructive:true});
      return accepted && !disposed && !state.busy && file===letterheadFile && expected===context();
    }
    const templatesResponse=(data:{items?:Template[]}|Template[]):Template[]=>Array.isArray(data)?data:data.items||[];
    async function run(action:()=>Promise<void>):Promise<void>{
      if(state.busy||disposed)return;
      state.busy=true;state.error='';state.notice='';
      try{await action();}catch(error){state.error=error instanceof Error?error.message:String(error);}
      finally{
        state.busy=false;
        if(!disposed&&pendingFocus){reveal(pendingFocus);pendingFocus='';}
      }
    }
    async function load():Promise<void>{state.loading=true;state.error='';try{
      const [templates,years,fields]=await Promise.all([
        PigeAPI.request<{items:Template[]}>(base()+'/document-templates?include_inactive=true'),
        PigeAPI.request<Row[]>(base()+'/academic-years'),
        PigeAPI.request<{fields:Field[]}>(base()+'/document-templates/fields')
      ]);
      state.templates=templatesResponse(templates);state.years=years;state.fields=fields.fields||[];
      if(state.enrollment){await loadApplicable();await loadContracts();}
    }catch(error){state.error=error instanceof Error?error.message:String(error);}finally{state.loading=false;}}
    async function loadApplicable():Promise<void>{const enrollment=state.enrollment;if(!enrollment){state.applicable=[];return;}
      const data=await PigeAPI.request<{items:Template[]}>(base()+'/document-templates?enrollment_id='+encodeURIComponent(enrollment.id));
      if(state.enrollment?.id!==enrollment.id)return;
      // Uma atualização da biblioteca nunca substitui os dados da revisão já aberta.
      state.applicable=templatesResponse(data);
      if(state.preferredId){
        const applicable=state.applicable.find(item=>item.id===state.preferredId);
        if(applicable)activateTemplate(applicable);
        else state.notice='O modelo escolhido não atende ao ano ou à vigência desta matrícula. Selecione outro modelo válido.';
        state.preferredId='';
      }
    }
    async function loadContracts():Promise<void>{
      const enrollment=state.enrollment;
      if(!enrollment){state.contractRecords=[];state.preparations=[];return;}
      state.contractsError='';
      try{
        const result=await PigeAPI.request<ContractList>(base()+'/enrollments/'+enrollment.id+'/contracts');
        if(disposed||state.enrollment?.id!==enrollment.id)return;
        state.contractRecords=result.items||[];state.preparations=result.preparations||[];
      }catch(error){state.contractsError=error instanceof Error?error.message:String(error);}
    }
    function beginReopenContract(item:IssuedContract):void{
      if(state.busy||!item.can_reopen||!can('documents.generate'))return;
      state.reopenTarget=item;state.reopenReason='';
    }
    async function prepareCorrection(preparation:Preparation):Promise<void>{
      const enrollment=state.enrollment;if(!enrollment)return;
      state.tab='issue';state.templateId=preparation.template_id;state.templateVersion=preparation.template_version;
      state.issueRevision=preparation.issue_revision;state.correctionMode=true;state.preview=null;state.issued=null;
      const draft=await PigeAPI.request<{version:number;issue_revision:number;values:Record<string,string>}>(base()+'/document-templates/'+preparation.template_id+'/preparation?'+new URLSearchParams({enrollment_id:enrollment.id,template_version:String(preparation.template_version)}));
      if(disposed||state.enrollment?.id!==enrollment.id)return;
      state.draftVersion=draft.version;state.issueRevision=draft.issue_revision||preparation.issue_revision;state.values=draft.values||{};state.draftDirty=false;preparedTemplateId=preparation.template_id;
      await updatePreview();
    }
    async function leaveCorrection():Promise<void>{
      if(state.busy||disposed)return;
      if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo para escolher outro modelo?'))return;
      activateTemplate();
    }
    async function resumePreparation(preparation:Preparation):Promise<void>{
      if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo para retomar este contrato?'))return;
      await run(async()=>{await prepareCorrection(preparation);state.notice='Rascunho reaberto carregado. Corrija os dados, salve e emita a via corrigida.';});
    }
    async function reopenContract():Promise<void>{await run(async()=>{
      const item=state.reopenTarget,enrollment=state.enrollment,school=props.schoolId,reason=state.reopenReason.trim();
      if(!item||!enrollment||!item.can_reopen||!can('documents.generate')||!can('documents.read'))return;
      if(reason.length<3||reason.length>1000)throw new Error('Informe o motivo da reabertura entre 3 e 1000 caracteres.');
      const notice='O contrato voltará ao preenchimento. A via anterior e suas assinaturas ficarão no histórico. A via corrigida deverá ser assinada novamente.'+(state.draftDirty?' O preenchimento ainda não salvo será substituído pelo rascunho recuperado.':'');
      if(!await PigeDialogs.confirm(notice,{title:'Reabrir contrato?',confirmLabel:'Reabrir contrato',cancelLabel:'Voltar'}))return;
      if(disposed||props.schoolId!==school||state.enrollment?.id!==enrollment.id||state.reopenTarget!==item)return;
      const result=await PigeAPI.post<{template_id:string;template_version:number;issue_revision:number;values:Record<string,string>}>(base()+'/issued-documents/'+item.id+'/reopen',{version:item.version,reason});
      state.reopenTarget=null;state.reopenReason='';
      await loadContracts();
      await prepareCorrection({...result,template_name:item.template_name,version:0});
      state.notice='Contrato reaberto. Corrija o preenchimento e emita a nova via. O histórico e as assinaturas anteriores foram preservados.';
    });}
    const renderContext=()=>({enrollment_id:state.enrollment!.id,template_version:state.templateVersion||state.preview?.template_version,issue_revision:state.issueRevision,values:state.values});
    const contractStatus=(status:string):string=>({unsigned:'Sem assinatura',company_signed:'Assinado pela escola',pending_validation:'Assinatura em conferência',verified:'Assinatura conferida',rejected:'Devolvido para correção'} as Record<string,string>)[status]||status;
    async function downloadContract(item:IssuedContract):Promise<void>{await run(async()=>{
      const details=await PigeAPI.request<{file_id:string}>(base()+'/issued-documents/'+item.id+'/signatures');
      await PigeAPI.download(base()+'/files/'+details.file_id+'/download','contrato-via-'+item.issue_revision+'.pdf');
    });}
    async function beginNew():Promise<boolean>{if(state.busy || disposed)return false;if(editorDirty()&&!await confirmChange('Descartar alterações não salvas?'))return false;
      resetEditor();return true;
    }
    function resetEditor():void{
      clearLetterhead();resetPanels();clearWordCopy();state.selected=null;state.draft=emptyDraft();placeholders().forEach(key=>variableOptions(key));state.savedDraft=JSON.stringify(state.draft);state.importWarnings=[];state.importFileName='';state.editing=true;state.tab='templates';state.error='';state.notice='';
    }
    async function useBuiltin():Promise<void>{
      if(!await beginNew())return;
      await run(async()=>{const result=await PigeAPI.request<{items:Template[]}>(base()+'/document-template-models');
        const model=result.items[0];if(!model)throw new Error('Modelo indisponível. Tente novamente.');
        state.draft={...emptyDraft(),...margins(model),rich_text:model.rich_text||null,name:model.name,kind:model.kind,header:model.header,body:model.body,footer:model.footer,active:false,require_signature:true};
        state.notice='Modelo carregado. Selecione o ano letivo, confira os dados e salve. Os campos da escola, aluno e responsáveis são preenchidos a partir da matrícula; condições financeiras e testemunhas são informadas na emissão.';
      });
    }
    async function beginEdit(item:Template):Promise<void>{if(editorDirty()&&!await confirmChange('Descartar alterações não salvas?'))return;
      await run(async()=>{
        const template=await PigeAPI.request<Template>(base()+'/document-templates/'+item.id);
        resetPanels();clearWordCopy();state.selected=template;state.docxPrepared=true;state.docxPreviewed=Boolean(template.docx_reviewed);state.draft={...margins(template),rich_text:template.rich_text||null,field_options:template.field_options||{},source_docx_file_id:template.source_docx_file_id||null,docx_mapping:template.docx_mapping||[],docx_reviewed:Boolean(template.docx_reviewed),name:template.name,kind:template.kind,header:str(template.header),body:template.body,footer:str(template.footer),academic_year_id:str(template.academic_year_id),valid_from:str(template.valid_from),valid_until:str(template.valid_until),active:Boolean(template.active),require_signature:Boolean(template.require_signature)||contractKind(template.kind)};
        placeholders().forEach(key=>variableOptions(key));state.savedDraft=JSON.stringify(state.draft);state.importWarnings=[];state.importFileName='';state.editing=true;state.tab='templates';
        if(template.source_docx_file_id&&can('academic.write'))void showProof();
        else await hydrateLetterhead(template);
      });
    }
    async function cancelEdit():Promise<void>{if(editorDirty()&&!await confirmChange('Descartar alterações não salvas?'))return;state.editing=false;state.selected=null;resetPanels();clearWordCopy();state.importWarnings=[];state.importFileName='';clearLetterhead();}
    function clearLetterhead():void{if(state.letterheadUrl)URL.revokeObjectURL(state.letterheadUrl);state.letterheadUrl='';state.letterheadName='';letterheadFile=null;}
    async function hydrateLetterhead(template:Template):Promise<void>{clearLetterhead();if(template.letterhead_file_id)state.letterheadUrl=await PigeAPI.objectUrl(base()+'/files/'+template.letterhead_file_id+'/download');}
    function letterheadChanged(event:Event):void{letterheadFile=(event.target as HTMLInputElement).files?.[0]||null;state.letterheadName=letterheadFile?.name||'';}
    async function uploadLetterhead():Promise<void>{if(!state.selected||!letterheadFile)return;
      if(textDirty()){state.error='Salve primeiro as alterações do texto para vincular o timbrado à versão atual.';return;}
      if(!/^image\/(png|jpeg)$/.test(letterheadFile.type)||letterheadFile.size>2*1024*1024){state.error='Use PNG ou JPEG de até 2 MB para o papel timbrado.';return;}
      await run(async()=>{const body=new FormData();body.append('file',letterheadFile!);
        const saved=await PigeAPI.request<Template>(base()+'/document-templates/'+state.selected!.id+'/letterhead',{method:'POST',body});
        state.selected=saved;state.templates=state.templates.map(template=>template.id===saved.id?saved:template);
        await hydrateLetterhead(saved);state.notice='Papel timbrado armazenado no modelo. A nova versão será usada nas próximas emissões.';
      });
    }
    async function removeLetterhead():Promise<void>{if(!state.selected?.letterhead_file_id||!await confirmChange('Remover o papel timbrado deste modelo para as próximas emissões?','Remover timbrado'))return;
      if(textDirty()){state.error='Salve primeiro as alterações do texto para modificar o papel timbrado.';return;}
      await run(async()=>{const saved=await PigeAPI.request<Template>(base()+'/document-templates/'+state.selected!.id+'/letterhead',{method:'DELETE'});
        state.selected=saved;state.templates=state.templates.map(template=>template.id===saved.id?saved:template);clearLetterhead();state.notice='Papel timbrado removido para as próximas emissões.';
      });
    }
    function yearName(id:unknown):string{return id?str(state.years.find(year=>year.id===id)?.name)||'Ano indisponível':'Todos os períodos';}
    function syncContractSignature():void{if(contractKind(state.draft.kind))state.draft.require_signature=true;}
    function changeDocument(change:PigeDocumentEditor.Change):void{
      if(state.busy||!can('academic.write')||state.draft.source_docx_file_id)return;
      state.draft.body=change.text;
      state.draft.rich_text=change.rich_text;
      state.notice='';
    }
    function validateContent():void{
      const draft=state.draft;
      if(draft.body.trim().length<10||draft.body.length>100000){
        reveal(draft.source_docx_file_id?'review':'body');
        throw new Error('Escreva entre 10 e 100 mil caracteres no conteúdo do modelo.');
      }
      if(draft.header.length>500||draft.footer.length>500){
        reveal('body');
        throw new Error((draft.header.length>500?'O cabeçalho':'O rodapé')+' aceita até 500 caracteres.');
      }
    }
    function validateDraft():void{const draft=state.draft;
      if(draft.name.trim().length<2){reveal('ident');throw new Error('Informe o nome do modelo com pelo menos dois caracteres.');}
      if(!/^[a-z][a-z0-9_]{1,39}$/.test(draft.kind)){reveal('kind');throw new Error('A categoria deve começar com letra minúscula e conter apenas letras, números e sublinhado (2 a 40 caracteres).');}
      validateContent();
      if(draft.valid_from&&draft.valid_until&&draft.valid_from>draft.valid_until){reveal('until');throw new Error('A data final não pode ser anterior à inicial.');}
    }
    function modelData(){
      const draft=state.draft;
      const field_options=Object.fromEntries(placeholders().map(key=>[key,variableOptions(key)]));
      return {...draft,...(state.copyLetterhead&&!state.selected?{letterhead_source_id:state.copyLetterhead}:{}),
        field_options,name:draft.name.trim(),kind:draft.kind.trim(),require_signature:draft.require_signature||contractKind(draft.kind),
        academic_year_id:draft.academic_year_id||null,valid_from:draft.valid_from||null,valid_until:draft.valid_until||null};
    }
    // O editor permanece montado ao trocar de guia. A prévia é transitória e nunca entra no rascunho.
    let pendingPreview:AbortController|null=null;
    let proofFile='';
    function resetProof():void{
      pendingPreview?.abort();pendingPreview=null;
      state.proofLoading=false;state.proofPages=[];state.proofError='';proofFile='';
      state.proofPage=1;state.showOriginal=false;
    }
    function resetPanels():void{
      resetProof();state.editorPane='edit';state.reviewFilter='';state.pendingOnly=false;
      state.proofZoom=100;state.copyLetterhead='';
    }
    function proofInput(original:boolean){
      if(state.draft.source_docx_file_id){
        return {resource:'/document-sources',payload:{...sourcePayload(),...(original?{mapping:[]}:{})},
          filename:original?'original.pdf':'previa-mapeada.pdf'};
      }
      validateContent();
      const data=modelData();
      return {resource:'/document-templates',payload:{...data,name:data.name||undefined,template_id:state.selected?.id},
        filename:'previa-modelo.pdf'};
    }
    async function showProof(original=false):Promise<void>{
      if(!can('academic.write')||disposed)return;
      resetProof();
      state.editorPane='preview';state.showOriginal=original;state.notice='';state.error='';
      const task=new AbortController();
      pendingPreview=task;state.proofLoading=true;
      try{
        const {resource,payload}=proofInput(original);
        const data=await PigeAPI.request<{pages:string[];page_count:number;pdf_base64:string}>(
          base()+resource+'/preview-pages',{method:'POST',body:JSON.stringify(payload),signal:task.signal});
        if(task.signal.aborted||disposed)return;
        if(!data.pages?.length||data.pages.length!==data.page_count||!data.pdf_base64)
          throw new Error('A prévia está incompleta. Baixe o PDF para conferir o documento.');
        proofFile=data.pdf_base64;
        state.proofPages=data.pages;
        if(!original&&state.draft.source_docx_file_id)state.docxPreviewed=true;
      }catch(error){
        if(task.signal.aborted||disposed)return;
        state.proofError=error instanceof Error?error.message:String(error);
      }finally{
        if(pendingPreview===task){pendingPreview=null;state.proofLoading=false;}
      }
    }
    async function exportWord():Promise<void>{
      if(!can('academic.write'))return;
      await run(async()=>{
        if(state.draft.source_docx_file_id&&!state.docxPrepared)await prepareSource();
        const {resource,payload}=proofInput(false);
        const name=state.draft.name.replace(/[^a-z0-9À-ÿ _-]+/gi,'').trim()||'Modelo';
        await PigeAPI.downloadPost(base()+resource+'/export.docx',{...payload,field_options:modelData().field_options},name+'.docx');
      });
    }
    async function downloadProof():Promise<void>{
      if(!can('academic.write')||state.proofLoading)return;
      await run(async()=>{
        const {resource,payload,filename}=proofInput(state.showOriginal);
        if(proofFile){
          // Baixar o próprio PDF que gerou as páginas, sem renderizar novamente no servidor.
          const bytes=Uint8Array.from(atob(proofFile),char=>char.charCodeAt(0));
          const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
          const anchor=document.createElement('a');
          anchor.href=url;anchor.download=filename;anchor.click();
          setTimeout(()=>URL.revokeObjectURL(url),10000);
        }else{
          await PigeAPI.downloadPost(base()+resource+'/preview.pdf',payload,filename);
          if(!state.showOriginal&&state.draft.source_docx_file_id)state.docxPreviewed=true;
        }
      });
    }
    function proofScroll(event:Event):void{
      const viewport=event.currentTarget as HTMLElement;
      const middle=viewport.getBoundingClientRect().top+viewport.clientHeight/2;
      const pages=Array.from(viewport.querySelectorAll('img'));
      const index=pages.findIndex(image=>image.getBoundingClientRect().bottom>middle);
      state.proofPage=index<0?pages.length:index+1;
    }
    function resizeProof(){
      const index=state.proofPage;
      void Vue.nextTick(()=>goToPage(index));
    }
    function goToPage(index:number):void{
      const pane=document.getElementById(editorId+'-proof');
      const page=pane?.querySelectorAll('img')[index-1];
      if(!pane||!page)return;
      pane.scrollTop+=page.getBoundingClientRect().top-pane.getBoundingClientRect().top-12;
      state.proofPage=index;
    }
    const panes=()=>[
      {id:'edit',name:state.draft.source_docx_file_id?'Vínculos':'Editar'},
      ...(can('academic.write')?[{id:'preview',name:'Prévia'}]:[]),
      {id:'fields',name:'Campos'},{id:'options',name:'Opções'}
    ];
    async function openPane(pane:string):Promise<void>{
      if(state.busy||disposed)return;
      if(pane===state.editorPane)return;
      if(pane==='preview'){await showProof();return;}
      resetProof();state.error='';state.notice='';
      if(pane==='fields'&&state.draft.source_docx_file_id&&!state.docxPrepared){
        await run(prepareSource);
        if(state.error)return;
      }
      state.editorPane=pane;
    }
    function switchPane(event:KeyboardEvent):void{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const tabs=panes(),index=tabs.findIndex(t=>t.id===state.editorPane);
      const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:
        (index+tabs.length+(event.key==='ArrowRight'?1:-1))%tabs.length;
      document.getElementById(editorId+'-tab-'+tabs[next].id)?.focus();
      void openPane(tabs[next].id);
    }
    const isPending=(item:Mapping)=>!(item.accepted&&item.field)&&!(item.preserve&&item.confidence!=='explicit');
    function reviewItems(){
      const query=normalize(state.reviewFilter);
      return state.draft.docx_mapping.filter(item=>(!state.pendingOnly||isPending(item))&&
        (!query||normalize(item.context+' '+fieldLabel(item.field)+' '+item.field).includes(query)));
    }
    const remaining=()=>pendingMappings().filter(item=>item.confidence!=='explicit');
    async function keepRemaining():Promise<void>{
      const items=remaining();
      if(!items.length||!await confirmChange('Manter os '+items.length+' trechos pendentes como estão no Word? As lacunas desses trechos continuarão impressas no contrato.','Manter texto original'))return;
      for(const item of items){item.accepted=false;item.preserve=true;}
      mappingChanged();state.pendingOnly=false;
    }
    function previewModel(){return showProof();}
    async function save():Promise<void>{if(!can('academic.write'))return;await run(async()=>{
      if(state.draft.source_docx_file_id){
        if(state.draft.active&&pendingMappings().length){firstMapping();throw new Error('Revise os trechos pendentes do Word antes de ativar o modelo.');}
        if(state.draft.active&&!state.draft.docx_reviewed){reveal('review');throw new Error('Confira o PDF e confirme a revisão antes de ativar.');}
        await prepareSource();
      }
      validateDraft();
      const data=modelData();
      const saved=state.selected
        ?await PigeAPI.patch<Template>(base()+'/document-templates/'+state.selected.id,{...data,version:state.selected.version})
        :await PigeAPI.post<Template>(base()+'/document-templates',data);
      clearWordCopy();state.copyLetterhead='';state.draft.field_options=data.field_options;state.selected=saved;placeholders().forEach(key=>variableOptions(key));state.savedDraft=JSON.stringify(state.draft);state.importWarnings=[];state.importFileName='';
      const result=await PigeAPI.request<{items:Template[]}>(base()+'/document-templates?include_inactive=true');state.templates=templatesResponse(result);
      if(state.enrollment)await loadApplicable();state.notice='Modelo salvo. A versão anterior dos documentos já emitidos continua preservada.';
    });}
    async function importDocx(event:Event):Promise<void>{const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file)return;
      if(!/\.docx$/i.test(file.name)){state.error=/\.doc$/i.test(file.name)?'Este arquivo é .doc (Word antigo). No Word, use Salvar como → Documento do Word (.docx) e importe de novo.':'Escolha um documento Word no formato .docx.';return;}
      if(file.size>8*1024*1024){state.error='O Word excede 8 MB. Reduza as imagens no documento e tente novamente.';return;}
      if(!state.editing&&!await beginNew())return;
      if(state.draft.body.trim()&&!await confirmChange('Importar outro original e revisar o mapeamento deste modelo?','Importar original'))return;
      await run(async()=>{const body=new FormData();body.append('file',file);
        const source=await PigeAPI.request<{source_file_id:string;name:string;suggestions:Mapping[]}>(base()+'/document-sources/inspect',{method:'POST',body});
        const prepared=await PigeAPI.post<ImportResult>(base()+'/document-sources/prepare',{source_file_id:source.source_file_id,mapping:source.suggestions});
        clearWordCopy();clearLetterhead();resetPanels();
        state.draft={...state.draft,...margins(),rich_text:null,
          body:prepared.source_body??prepared.body,header:prepared.source_header??prepared.header??'',footer:prepared.source_footer??prepared.footer??'',
          field_options:{...prepared.field_options},name:state.draft.name||source.name,source_docx_file_id:source.source_file_id,docx_mapping:source.suggestions,docx_reviewed:false,active:false};
        mappingChanged();state.docxPrepared=true;state.importWarnings=prepared.warnings||[];state.importFileName=file.name;void showProof();
      });
    }
    function clearWordCopy():void{originalWord=null;state.editableCopy=false;}
    async function makeEditableCopy():Promise<void>{
      if(!can('academic.write')||!state.draft.source_docx_file_id)return;
      await run(async()=>{
        const prepared=await PigeAPI.post<ImportResult>(base()+'/document-sources/prepare',sourcePayload());
        if(disposed)return;
        if(!prepared.body.trim()||prepared.body.length>100000)throw new Error('O Word precisa ter texto editável e até 100 mil caracteres.');
        // A cópia é sempre um novo modelo. Nunca gravar a conversão por cima do DOCX vinculado.
        originalWord={selected:state.selected,draft:state.draft,savedDraft:state.savedDraft,previewed:state.docxPreviewed};
        state.draft={...state.draft,name:(state.draft.name.slice(0,142)+' (cópia editável)').trim(),
          field_options:Object.fromEntries(Object.entries(state.draft.field_options).map(([key,options])=>[key,{...options}])),source_docx_file_id:null,docx_mapping:[],docx_reviewed:false,
          body:prepared.body,header:prepared.header||'',footer:prepared.footer||'',...margins(prepared),rich_text:prepared.rich_text||null,active:false};
        state.selected=null;state.editableCopy=true;state.savedDraft=JSON.stringify(emptyDraft());resetPanels();
        clearLetterhead();
        if(prepared.has_letterhead&&prepared.letterhead_url){
          state.letterheadUrl=prepared.letterhead_url;
          state.copyLetterhead=originalWord.draft.source_docx_file_id||'';
        }
        state.importWarnings=prepared.warnings||[];
        const parts=[prepared.header&&'cabeçalho',prepared.footer&&'rodapé',state.copyLetterhead&&'timbre',prepared.rich_text?.watermark&&'marca d’água'].filter(Boolean);
        state.notice=(prepared.rich_text?'Cópia editável':'Cópia em texto simples')+(parts.length?' com '+parts.join(', '):'')+'. Confira a prévia.';
        reveal('body');
      });
    }
    async function restoreWord():Promise<void>{
      if(!originalWord||!await confirmChange('Descartar as alterações da cópia e voltar ao Word original?','Voltar ao Word'))return;
      const original=originalWord;
      await run(async()=>{
        state.selected=original.selected;state.draft=original.draft;state.savedDraft=original.savedDraft;state.docxPreviewed=original.previewed;
        clearWordCopy();clearLetterhead();resetPanels();
        void showProof();
      });
    }
    function mappingChanged():void{resetProof();state.docxPrepared=false;state.docxPreviewed=false;state.draft.docx_reviewed=false;state.draft.active=false;}
    function changeMappingField(item:Mapping):void{
      item.accepted=false;item.preserve=false;mappingChanged();
    }
    function pendingMappings():Mapping[]{
      return state.draft.docx_mapping.filter(isPending);
    }
    function firstMapping():void{
      const next=pendingMappings()[0];
      if(next)reveal('mapping-'+next.id);
    }
    const sourcePayload=()=>({source_file_id:state.draft.source_docx_file_id,mapping:state.draft.docx_mapping});
    async function prepareSource():Promise<void>{const result=await PigeAPI.post<ImportResult>(base()+'/document-sources/prepare',sourcePayload());state.draft.body=result.source_body??result.body;state.draft.header=result.source_header??result.header??'';
      state.draft.footer=result.source_footer??result.footer??'';state.importWarnings=result.warnings||[];state.docxPrepared=true;}
    async function downloadOriginal():Promise<void>{await run(()=>PigeAPI.download(base()+'/files/'+state.draft.source_docx_file_id+'/download','original.docx'));}
    async function importJson(event:Event):Promise<void>{const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file)return;
      if(!/\.json$/i.test(file.name)||file.size>1024*1024){state.error='Selecione um modelo JSON de até 1 MB.';return;}
      if(!state.editing&&!await beginNew())return;
      if(state.draft.body.trim()&&!await confirmChange('Substituir o conteúdo atual pelo modelo JSON?','Substituir conteúdo'))return;
      await run(async()=>{
        let parsed:unknown;try{parsed=JSON.parse(await file.text());}catch{throw new Error('O arquivo JSON está inválido.');}
        const outer=parsed as Record<string,unknown>;
        const raw=outer&&typeof outer==='object'&&!Array.isArray(outer)&&outer.template&&typeof outer.template==='object'?outer.template as Record<string,unknown>:outer;
        if(!raw||typeof raw!=='object'||Array.isArray(raw)||typeof raw.name!=='string'||typeof raw.body!=='string'||!raw.body.trim())throw new Error('O modelo JSON precisa conter name e body de texto.');
        if(raw.body.length>100000||str(raw.header).length>500||str(raw.footer).length>500)throw new Error('O texto do modelo excede o limite do editor.');
        if(!state.editing)resetEditor();
        const requestedYear=str(raw.academic_year||outer?.academic_year||file.name.match(/20\d{2}/)?.[0]);
        const year=requestedYear?state.years.find(item=>String(item.name).includes(requestedYear)):undefined;
        const kind=typeof raw.kind==='string'?raw.kind:'educational_contract',needsA1=contractKind(kind);
        clearWordCopy();clearLetterhead();resetPanels();
        state.draft={...margins(),rich_text:null,field_options:raw.field_options&&typeof raw.field_options==='object'&&!Array.isArray(raw.field_options)?raw.field_options as Record<string,PigeContractFields.Options>:{},source_docx_file_id:null,docx_mapping:[],docx_reviewed:false,name:raw.name.slice(0,160),kind,header:str(raw.header),body:raw.body,footer:str(raw.footer),academic_year_id:str(year?.id)||'',valid_from:typeof raw.valid_from==='string'?raw.valid_from:'',valid_until:typeof raw.valid_until==='string'?raw.valid_until:'',active:false,require_signature:needsA1||Boolean(raw.require_signature)};
        state.importFileName=file.name;state.importWarnings=needsA1&&raw.require_signature===false?['Este é um contrato: a assinatura A1 da escola foi ativada para cumprir a regra de emissão.']:[];
        state.notice='Modelo JSON carregado somente no editor. Confira o ano letivo e o texto; após salvar, envie o timbrado e ative quando estiver revisado.';reveal('body');
      });
    }
    function changeMargin(section:'header'|'footer',change:PigeDocumentEditor.Change):void{
      if(state.busy||!can('academic.write')||state.draft.source_docx_file_id)return;
      state.draft[section]=change.text;
      state.draft[section==='header'?'header_rich_text':'footer_rich_text']=change.text?change.rich_text:null;
    }
    function previewBlocks(doc:Draft|Preview){
      return [
        {key:'header',text:doc.header,rich:doc.header_rich_text},
        {key:'body',text:'body' in doc?doc.body||'O texto do documento aparecerá aqui.':doc.content,rich:doc.rich_text},
        {key:'footer',text:doc.footer,rich:doc.footer_rich_text}
      ].filter(block=>block.text);
    }
    const category=(key:string):string=>key.startsWith('aluno.')?'Aluno':key.startsWith('contratante')||key.startsWith('responsavel.')?'Responsáveis':key.startsWith('financeiro.')?'Financeiro':key.startsWith('escola.')?'Escola':key.startsWith('matricula.')?'Matrícula':key.startsWith('assinatura.')||key.startsWith('testemunha')?'Assinaturas':'Outros';
    const variableList=Vue.computed(()=>state.fields.map(field=>({label:field.label,token:'{{'+field.key+'}}',group:category(field.key),required:!!state.draft.field_options[field.key]?.required})));
    const documentVariables=()=>variableList.value;
    function placeholders():string[]{
      const {header,body,footer,source_docx_file_id,docx_mapping}=state.draft;
      const matches=[header,body,footer].join('\n').matchAll(/\{\{\s*([a-z][a-z0-9_.]*)\s*\}\}/gi);
      const fields=new Set(Array.from(matches,m=>m[1]));
      // O resumo do Word não contém todos os cabeçalhos e rodapés alternativos.
      if(source_docx_file_id)for(const item of docx_mapping){
        if(item.accepted&&item.field)fields.add(item.field);
      }
      return Array.from(fields);
    }
    const requiredKeys=()=>placeholders().filter(key=>state.draft.field_options[key]?.required);
    function fieldLabel(key:string):string{return state.fields.find(field=>field.key===key)?.label||key;}
    function clearSearchResults():void{state.enrollmentChoices=[];state.searchedEnrollment='';}
    async function searchEnrollments():Promise<void>{
      const q=state.enrollmentSearch.trim();
      clearSearchResults();
      if(q.length<2)return;
      await run(async()=>{
        const result=await PigeAPI.request<PigeAPI.Page<Enrollment>>(base()+'/enrollments?page_size=20&q='+encodeURIComponent(q));
        if(disposed||q!==state.enrollmentSearch.trim())return;
        state.searchedEnrollment=q;state.enrollmentChoices=result.items;
      });
    }
    async function chooseEnrollment(enrollment:Enrollment):Promise<void>{
      if(state.busy||disposed)return;
      if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo desta matrícula?'))return;
      activateTemplate();state.enrollment=enrollment;state.enrollmentSearch='';clearSearchResults();
      if(state.documentEnrollmentId!==enrollment.id)state.documentIssuedId='';
      state.documentEnrollmentId=enrollment.id;
      state.applicable=[];state.reopenTarget=null;state.reopenReason='';state.contractRecords=[];state.preparations=[];
      await run(async()=>{await loadApplicable();await loadContracts();});
    }
    async function clearEnrollment():Promise<void>{
      if(state.busy||disposed)return;
      if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo desta matrícula?'))return;
      activateTemplate();state.enrollment=null;state.applicable=[];state.preferredId='';clearSearchResults();
      state.documentEnrollmentId='';state.documentIssuedId='';
      state.reopenTarget=null;state.reopenReason='';state.contractRecords=[];state.preparations=[];state.error='';state.notice='';
    }
    function activateTemplate(template?:Template):void{
      state.templateId=template?.id||'';state.templateVersion=template?.version||0;preparedTemplateId=state.templateId;
      state.issueRevision=1;state.correctionMode=false;state.preview=null;state.values={};state.issued=null;
      state.draftVersion=0;state.draftDirty=false;state.previewStale=false;state.confirmWithoutValues=false;
    }
    async function startIssue(item:Template):Promise<void>{
      if(disposed||state.busy||state.loading||!item.active||!can('documents.read'))return;
      if(!state.enrollment){
        state.preferredId=item.id;state.tab='issue';state.notice='';state.error='';reveal('student');return;
      }
      const applicable=state.applicable.find(t=>t.id===item.id&&t.active);
      if(!applicable){
        state.error='Este modelo não se aplica à matrícula selecionada. Troque a matrícula ou escolha outro modelo em Preencher e emitir.';
        return;
      }
      if(item.id!==state.templateId||templateChanged()||state.correctionMode){
        if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo para escolher este modelo?'))return;
        activateTemplate(applicable);
      }
      state.error='';state.notice='';state.tab='issue';reveal('model');
    }
    async function selectTemplate(event:Event):Promise<void>{
      const select=event.target as HTMLSelectElement;
      const next=select.value;
      select.value=templateChanged()?'':state.templateId;
      if((next===state.templateId&&!templateChanged())||state.busy||state.loading||disposed)return;
      const template=state.applicable.find(item=>item.id===next);
      if(next&&!template)return;
      if(state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo deste modelo?'))return;
      activateTemplate(template);select.value=next;state.error='';state.notice='';
    }
    function previewKeys():string[]{return state.preview?Array.from(new Set([...Object.keys(state.preview.variables||{}),...(state.preview.missing_fields||[])])):[];}
    function displayValue(key:string):string{return Object.prototype.hasOwnProperty.call(state.values,key)?state.values[key]:str(state.preview?.variables?.[key]);}
    function automaticValue(key:string):boolean{return fieldMeta(key).automatic;}
    function setValue(key:string,event:Event):void{setFieldValue(key,(event.target as HTMLInputElement).value);}
    function setFieldValue(key:string,value:string):void{
      if(state.busy)return;
      state.confirmWithoutValues=false;state.values[key]=value;state.previewStale=true;state.draftDirty=true;state.issued=null;
    }
    function missingValues():string[]{
      return previewKeys().filter(key=>fieldMeta(key).required&&!displayValue(key).trim());
    }
    function firstMissing():void{
      const key=missingValues()[0];
      const input=document.getElementById(editorId+'-field-'+key)?.querySelector<HTMLElement>('input,select');
      input?.focus();
    }
    function fieldMeta(key:string):PigeContractFields.Meta{return PigeContractFields.meta(state.preview,key,fieldLabel(key));}
    function groupKeys(name:string,automatic=false):string[]{return previewKeys().filter(key=>PigeContractFields.group(key)===name&&automaticValue(key)===automatic);}
    function variableOptions(key:string):PigeContractFields.Options{return state.draft.field_options[key]||(state.draft.field_options[key]={required:false,input_type:PigeContractFields.infer(key)});}
    async function savePreparation():Promise<void>{if(!state.enrollment||!state.templateId||!can('documents.generate'))return;await run(async()=>{const result=await PigeAPI.request<{version:number}>(base()+'/document-templates/'+state.templateId+'/preparation',{method:'PUT',body:JSON.stringify({...renderContext(),version:state.draftVersion})});state.draftVersion=result.version;state.draftDirty=false;state.notice='Rascunho salvo nesta matrícula e revisão.';});}
    async function updatePreview():Promise<void>{
      const url=base()+'/document-templates/'+state.templateId+'/preview';
      state.confirmWithoutValues=false;
      try{
        state.preview=await PigeAPI.post<Preview>(url,renderContext());
        state.previewStale=false;state.issued=null;
      }catch(error){
        // O rascunho pode conter dados incompletos. Recupere os controles, sem trocar os valores nem liberar a emissão.
        if(!disposed&&!state.preview&&(error as {status?:number})?.status===422&&Object.keys(state.values).length){
          state.previewStale=true;
          state.preview=await PigeAPI.post<Preview>(url,{...renderContext(),values:{}});
        }
        throw error;
      }
    }
    async function preview():Promise<void>{if(!state.templateId||!state.enrollment||templateChanged())return;await run(async()=>{
      if(!state.preview){const draft=await PigeAPI.request<{version:number;issue_revision:number;values:Record<string,string>}>(base()+'/document-templates/'+state.templateId+'/preparation?'+new URLSearchParams({enrollment_id:state.enrollment!.id,...(state.templateVersion?{template_version:String(state.templateVersion)}:{})}));state.draftVersion=draft.version;state.issueRevision=draft.issue_revision||1;state.values=draft.values||{};}
      await updatePreview();
    });}
    function previewBlocked():boolean{
      return state.busy||state.loading||templateChanged()||!state.preview||state.previewStale||!!state.preview.missing_fields.length;
    }
    function needsFinancialConfirmation():boolean{return Boolean(state.preview?.financial_review?.without_values&&!state.confirmWithoutValues);}
    async function issue(notifyFamily=false):Promise<void>{if(!state.templateId||!state.enrollment||!state.preview||!can('documents.generate'))return;await run(async()=>{
      if(notifyFamily&&(!can('admissions.write')||!state.preview?.can_notify_family||!state.preview.financial_review))return;
      if(state.previewStale||state.preview?.missing_fields?.length){throw new Error('Preencha os campos pendentes e gere uma nova prévia antes de emitir.');}
      if(needsFinancialConfirmation())throw new Error('Confirme a emissão sem valores informados ou preencha os valores e atualize a prévia.');
      const template=state.applicable.find(item=>item.id===state.templateId);
      if(templateChanged())throw new Error('Selecione a versão vigente do modelo para esta matrícula.');
      const result=await PigeAPI.post<Row&{file_id:string;template_name?:string;signature_status?:string}>(base()+'/document-templates/'+state.templateId+'/issue',{...renderContext(),identification_footer:state.identificationFooter,confirm_without_values:state.confirmWithoutValues,notify_family:notifyFamily});
      state.issued=result;state.draftDirty=false;state.notice=notifyFamily?'Contrato publicado. O aviso foi registrado para a família.':'PDF emitido e preservado na ficha do aluno, sem aviso à família.';
      await loadContracts();
      await downloadIssuedFile(result,(result.template_name||template?.name||'contrato').replace(/[^a-z0-9_-]+/gi,'-')+'.pdf');
    });}
    async function downloadPdfPreview():Promise<void>{if(!state.templateId||!state.enrollment||previewBlocked())return;await run(()=>PigeAPI.downloadPost(base()+'/document-templates/'+state.templateId+'/preview.pdf',{...renderContext(),identification_footer:state.identificationFooter,confirm_without_values:state.confirmWithoutValues},'previa-documento.pdf'));}
    function canNotify(item:IssuedContract):boolean{
      return Boolean(item.can_notify_family&&!item.superseded&&can('documents.generate')&&can('admissions.write'));
    }
    async function notifyContract(item:IssuedContract):Promise<void>{await run(async()=>{
      const enrollment=state.enrollment,school=props.schoolId;
      if(disposed||!enrollment||!canNotify(item)||!state.contractRecords.includes(item))return;
      const approved=await PigeDialogs.confirm('Avisar a família sobre a via '+item.issue_revision+' de '+item.template_name+' para a matrícula '+enrollment.number+'?',{title:'Notificar família',confirmLabel:'Notificar',cancelLabel:'Voltar'});
      if(!approved||disposed||school!==props.schoolId||enrollment!==state.enrollment||!state.contractRecords.includes(item)||!canNotify(item))return;
      await PigeAPI.post(base()+'/issued-documents/'+item.id+'/notify-family',{});
      item.can_notify_family=false;
      state.notice='Aviso registrado para a família, sem reemitir o contrato.';await loadContracts();
    });}
    async function downloadIssuedFile(issued:Row&{file_id:string;signature_status?:string},name:string):Promise<void>{
      let fileId=issued.file_id;
      if(issued.signature_status&&issued.signature_status!=='unsigned'){
        const current=await PigeAPI.request<{file_id:string;cryptographic_valid:boolean|null}>(base()+'/issued-documents/'+issued.id+'/signatures');
        if(!current.cryptographic_valid)throw new Error('A via assinada não passou na verificação de integridade.');
        fileId=current.file_id;
      }
      await PigeAPI.download(base()+'/files/'+fileId+'/download',name);
    }
    async function downloadIssued():Promise<void>{if(!state.issued)return;await run(()=>downloadIssuedFile(state.issued!,'documento-emitido.pdf'));}
    async function activateEnrollment(id:string):Promise<void>{try{const enrollment=await PigeAPI.request<Enrollment>(base()+'/enrollments/'+id);if(state.editing)return;if(!props.issuedId)state.tab='issue';await chooseEnrollment(enrollment);}catch(error){state.error=error instanceof Error?error.message:String(error);}}
    Vue.onMounted(()=>{void load().then(()=>{if(props.enrollmentId)void activateEnrollment(props.enrollmentId);});});
    Vue.onUnmounted(()=>{disposed=true;resetProof();originalWord=null;hasUnsavedChanges=()=>false;clearLetterhead();});
    const hasDocumentContext=()=>Boolean(state.documentEnrollmentId||state.documentIssuedId);
    return{editorId,initialEnrollment:Boolean(props.enrollmentId),reveal,pageTemplates,resetFilters,preferredTemplate,templateChanged,kindLabel,enrollmentLabel,validity,startIssue,
      changeMappingField,pendingMappings,firstMapping,missingValues,firstMissing,previewBlocked,needsFinancialConfirmation,canNotify,clearSearchResults,
      hasDocumentContext,leaveCorrection,loadContracts,beginReopenContract,reopenContract,resumePreparation,contractStatus,downloadContract,state,identity,can,str,date,load,fieldKinds:PigeContractFields.kinds,fieldGroups:PigeContractFields.groups,variableOptions,fieldMeta,groupKeys,setFieldValue,savePreparation,beginNew,useBuiltin,beginEdit,cancelEdit,save,importDocx,showProof,exportWord,downloadProof,proofScroll,goToPage,resizeProof,panes,openPane,switchPane,reviewItems,keepRemaining,remaining,downloadOriginal,mappingChanged,importJson,changeMargin,previewBlocks,documentVariables,runStyle:PigeDocumentEditor.runStyle,changeDocument,previewModel,makeEditableCopy,restoreWord,yearName,contractKind,syncContractSignature,editorDirty,placeholders,requiredKeys,fieldLabel,automaticValue,searchEnrollments,chooseEnrollment,clearEnrollment,selectTemplate,previewKeys,displayValue,setValue,preview,issue,notifyContract,downloadPdfPreview,downloadIssued,letterheadChanged,uploadLetterhead,removeLetterhead};
  }};
}

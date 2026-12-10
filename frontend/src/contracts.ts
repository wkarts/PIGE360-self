namespace PigeContracts {
  export let hasUnsavedChanges=():boolean=>false;
  type Row=PigeAPI.Row;
  type Mapping={id:number;part:string;paragraph:number;start:number;end:number;original:string;context:string;field:string;confidence:string;required:boolean;accepted:boolean;preserve?:boolean};
  type Source={source_docx_file_id:string|null;docx_mapping:Mapping[];docx_reviewed:boolean};
  type Template=Row&Partial<Source>&{field_options?:Record<string,PigeContractFields.Options>;name:string;kind:string;header:string;body:string;footer:string;academic_year_id?:string|null;valid_from?:string|null;valid_until?:string|null;active:boolean;require_signature?:boolean;created_at?:string;letterhead_file_id?:string|null};
  type Field={key:string;label:string;source:string};
  type Preview=PigeContractFields.Preview;
  type ImportResult={name:string;header?:string;body:string;footer?:string;warnings:string[];placeholders:string[]};
  type Enrollment=Row&{student_id:string;student_name:string;number:string;year_name:string;status:string};
  type IssuedContract=Row&{file_id?:string;template_id:string;template_version:string;issue_revision:number;template_name:string;signature_status:string;superseded:boolean;can_reopen:boolean;correction_pending?:boolean;downloadable?:boolean;can_notify_family?:boolean};
  type Preparation={template_id:string;template_version:number;issue_revision:number;template_name:string;version:number;values:Record<string,string>};
  type ContractList={items:IssuedContract[];preparations:Preparation[]};
  type Props={schoolId:string;permissions:string[];role:string;enrollmentId?:string;issuedId?:string};
  type Draft=Source&{field_options:Record<string,PigeContractFields.Options>;name:string;kind:string;header:string;body:string;footer:string;academic_year_id:string;valid_from:string;valid_until:string;active:boolean;require_signature:boolean};
  const emptyDraft=():Draft=>({field_options:{},source_docx_file_id:null,docx_mapping:[],docx_reviewed:false,name:'',kind:'educational_contract',header:'',body:'',footer:'',academic_year_id:'',valid_from:'',valid_until:'',active:true,require_signature:true});
  const contractKind=(kind:string):boolean=>kind.split('_').some(token=>['contract','contracts','contrato','contratos'].includes(token));
  const str=(value:unknown):string=>value==null?'':String(value);
  const date=(value:unknown):string=>{const raw=str(value);return raw?new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC'}).format(new Date(raw.length===10?raw+'T12:00:00Z':raw)):'—';};
  let editorSequence=0;
  export const component={get components(){return {'contract-value-field':PigeContractFields.component,'signing-panel':PigeSigning.component};},props:['schoolId','permissions','role','enrollmentId','issuedId'],render:PigeRenders.contracts,setup(props:Props){
    const editorPanes=[{id:'ident',label:'Dados do modelo'},{id:'content',label:'Conteúdo'},{id:'source',label:'Arquivo'},{id:'variables',label:'Variáveis'},{id:'appearance',label:'Aparência'}] as const;
    type EditorPane=typeof editorPanes[number]['id'];
    const editorId='contract-editor-'+(++editorSequence);
    function editorTabKey(pane:EditorPane,event:KeyboardEvent):void{
      const index=editorPanes.findIndex(item=>item.id===pane),last=editorPanes.length-1;
      const next=event.key==='Home'?0:event.key==='End'?last:event.key==='ArrowLeft'?(index+last)%(last+1):event.key==='ArrowRight'?(index+1)%(last+1):-1;
      if(next<0)return;
      event.preventDefault();state.editorPane=editorPanes[next].id;
      void Vue.nextTick(()=>document.getElementById(editorId+'-tab-'+state.editorPane)?.focus());
    }
    const state=Vue.reactive({
      busy:false,loading:false,error:'',notice:'',tab:props.issuedId?'signatures':'templates',
      templates:[] as Template[],applicable:[] as Template[],years:[] as Row[],fields:[] as Field[],
      selected:null as Template|null,editing:false,draft:emptyDraft(),savedDraft:'',editorPane:'ident' as EditorPane,activeSection:'body',
      docxPrepared:false,docxPreviewed:false,importWarnings:[] as string[],importFileName:'',letterheadName:'',letterheadUrl:'',
      enrollmentSearch:'',enrollmentChoices:[] as Enrollment[],enrollment:null as Enrollment|null,
      templateId:'',values:{} as Record<string,string>,preview:null as Preview|null,identificationFooter:false,previewStale:false,
      draftVersion:0,issueRevision:1,templateVersion:0,correctionMode:false,contractRecords:[] as IssuedContract[],preparations:[] as Preparation[],contractsError:'',reopenTarget:null as IssuedContract|null,reopenReason:'',draftDirty:false,previewVisible:false,confirmWithoutValues:false,issued:null as (Row&{file_id:string;template_name?:string})|null
    });
    const identity=PigeInstitution.state;
    let letterheadFile:File|null=null;
    let preparedTemplateId='';
    const base=()=>'/schools/'+props.schoolId;
    const can=(permission:string)=>props.permissions.includes(permission);
    const textDirty=()=>state.editing&&JSON.stringify(state.draft)!==state.savedDraft;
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
    async function run(action:()=>Promise<void>):Promise<void>{if(state.busy)return;state.busy=true;state.error='';state.notice='';try{await action();}catch(error){state.error=error instanceof Error?error.message:String(error);}finally{state.busy=false;}}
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
      state.applicable=templatesResponse(data);if(!state.correctionMode&&!state.applicable.some(template=>template.id===state.templateId)){state.templateId='';state.preview=null;state.values={};}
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
      state.preview=await PigeAPI.post<Preview>(base()+'/document-templates/'+preparation.template_id+'/preview',renderContext());
      state.confirmWithoutValues=false;
      state.previewStale=false;
    }
    async function leaveCorrection():Promise<void>{
      if(state.busy||disposed)return;
      if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo para escolher outro modelo?'))return;
      state.correctionMode=false;state.templateId='';state.templateVersion=0;state.issueRevision=1;state.preview=null;state.values={};state.draftVersion=0;state.draftDirty=false;state.issued=null;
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
      clearLetterhead();state.editorPane='ident';state.activeSection='body';state.selected=null;state.draft=emptyDraft();placeholders().forEach(key=>variableOptions(key));state.savedDraft=JSON.stringify(state.draft);state.importWarnings=[];state.importFileName='';state.editing=true;state.tab='templates';state.error='';state.notice='';
    }
    async function useBuiltin():Promise<void>{
      if(!await beginNew())return;
      await run(async()=>{const result=await PigeAPI.request<{items:Template[]}>(base()+'/document-template-models');
        const model=result.items[0];if(!model)throw new Error('Modelo indisponível. Tente novamente.');
        state.draft={...emptyDraft(),name:model.name,kind:model.kind,header:model.header,body:model.body,footer:model.footer,active:false,require_signature:true};
        state.notice='Modelo carregado. Selecione o ano letivo, confira os dados e salve. Os campos da escola, aluno e responsáveis são preenchidos a partir da matrícula; condições financeiras e testemunhas são informadas na emissão.';
      });
    }
    async function beginEdit(item:Template):Promise<void>{if(editorDirty()&&!await confirmChange('Descartar alterações não salvas?'))return;
      await run(async()=>{
        const template=await PigeAPI.request<Template>(base()+'/document-templates/'+item.id);
        state.editorPane='ident';state.activeSection='body';state.selected=template;state.docxPrepared=true;state.docxPreviewed=Boolean(template.docx_reviewed);state.draft={field_options:template.field_options||{},source_docx_file_id:template.source_docx_file_id||null,docx_mapping:template.docx_mapping||[],docx_reviewed:Boolean(template.docx_reviewed),name:template.name,kind:template.kind,header:str(template.header),body:template.body,footer:str(template.footer),academic_year_id:str(template.academic_year_id),valid_from:str(template.valid_from),valid_until:str(template.valid_until),active:Boolean(template.active),require_signature:Boolean(template.require_signature)||contractKind(template.kind)};
        placeholders().forEach(key=>variableOptions(key));state.savedDraft=JSON.stringify(state.draft);state.importWarnings=[];state.importFileName='';state.editing=true;state.tab='templates';
        await hydrateLetterhead(template);
      });
    }
    async function cancelEdit():Promise<void>{if(editorDirty()&&!await confirmChange('Descartar alterações não salvas?'))return;state.editing=false;state.selected=null;state.importWarnings=[];state.importFileName='';clearLetterhead();}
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
    function yearName(id:unknown):string{return str(state.years.find(year=>year.id===id)?.name)||'Todos os períodos';}
    function syncContractSignature():void{if(contractKind(state.draft.kind))state.draft.require_signature=true;}
    function validateDraft():void{const draft=state.draft;
      if(!draft.name.trim()){state.editorPane='ident';throw new Error('Informe o nome do modelo.');}
      if(!/^[a-z][a-z0-9_]{1,39}$/.test(draft.kind)){state.editorPane='ident';throw new Error('A categoria deve começar com letra minúscula e conter apenas letras, números e sublinhado (2 a 40 caracteres).');}
      if(draft.body.trim().length<10||draft.body.length>100000||draft.header.length>500||draft.footer.length>500){state.editorPane=draft.source_docx_file_id?'source':'content';throw new Error('O conteúdo deve ter entre 10 e 100 mil caracteres; cabeçalho e rodapé até 500 caracteres.');}
      if(draft.valid_from&&draft.valid_until&&draft.valid_from>draft.valid_until){state.editorPane='ident';throw new Error('A validade final precisa ser posterior à inicial.');}
    }
    async function save():Promise<void>{await run(async()=>{
      if(state.draft.source_docx_file_id){await prepareSource();if(state.draft.active&&!state.draft.docx_reviewed){state.editorPane='source';throw new Error('Confira o PDF e confirme a revisão antes de ativar.');}}validateDraft();const draft=state.draft;
      draft.field_options=Object.fromEntries(placeholders().map(key=>[key,variableOptions(key)]));
      const data={...draft,name:draft.name.trim(),kind:draft.kind.trim(),require_signature:draft.require_signature||contractKind(draft.kind),academic_year_id:draft.academic_year_id||null,valid_from:draft.valid_from||null,valid_until:draft.valid_until||null};
      const saved=state.selected
        ?await PigeAPI.patch<Template>(base()+'/document-templates/'+state.selected.id,{...data,version:state.selected.version})
        :await PigeAPI.post<Template>(base()+'/document-templates',data);
      state.selected=saved;placeholders().forEach(key=>variableOptions(key));state.savedDraft=JSON.stringify(state.draft);state.importWarnings=[];state.importFileName='';
      const result=await PigeAPI.request<{items:Template[]}>(base()+'/document-templates?include_inactive=true');state.templates=templatesResponse(result);
      if(state.enrollment)await loadApplicable();state.notice='Modelo salvo. A versão anterior dos documentos já emitidos continua preservada.';
    });}
    async function importDocx(event:Event):Promise<void>{const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file)return;
      if(!/\.docx$/i.test(file.name)||file.size>8*1024*1024){state.error='Selecione um DOCX de até 8 MB.';return;}
      if(state.draft.body.trim()&&!await confirmChange('Importar outro original e revisar o mapeamento deste modelo?','Importar original'))return;
      await run(async()=>{const body=new FormData();body.append('file',file);
        const source=await PigeAPI.request<{source_file_id:string;name:string;suggestions:Mapping[]}>(base()+'/document-sources/inspect',{method:'POST',body});
        state.draft={...state.draft,name:state.draft.name||source.name,source_docx_file_id:source.source_file_id,docx_mapping:source.suggestions,docx_reviewed:false,active:false};
        mappingChanged();state.importFileName=file.name;await prepareSource();state.notice='Original privado preservado. Revise as sugestões, confira o PDF e ative somente após a revisão.';
      });
    }
    function mappingChanged():void{state.docxPrepared=false;state.docxPreviewed=false;state.draft.docx_reviewed=false;state.draft.active=false;}
    const sourcePayload=()=>({source_file_id:state.draft.source_docx_file_id,mapping:state.draft.docx_mapping});
    async function prepareSource():Promise<void>{const result=await PigeAPI.post<ImportResult>(base()+'/document-sources/prepare',sourcePayload());state.draft.body=result.body;state.draft.header=result.header||'';state.draft.footer=result.footer||'';state.docxPrepared=true;}
    async function previewSource(original=false):Promise<void>{await run(async()=>{await prepareSource();await PigeAPI.downloadPost(base()+'/document-sources/preview.pdf',{...sourcePayload(),...(original?{mapping:[]}:{})},original?'original.pdf':'previa-mapeada.pdf');if(!original)state.docxPreviewed=true;});}
    async function downloadOriginal():Promise<void>{await run(()=>PigeAPI.download(base()+'/files/'+state.draft.source_docx_file_id+'/download','original.docx'));}
    async function importJson(event:Event):Promise<void>{const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file)return;
      if(!/\.json$/i.test(file.name)||file.size>1024*1024){state.error='Selecione um modelo JSON de até 1 MB.';return;}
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
        state.draft={field_options:raw.field_options&&typeof raw.field_options==='object'&&!Array.isArray(raw.field_options)?raw.field_options as Record<string,PigeContractFields.Options>:{},source_docx_file_id:null,docx_mapping:[],docx_reviewed:false,name:raw.name.slice(0,160),kind,header:str(raw.header),body:raw.body,footer:str(raw.footer),academic_year_id:str(year?.id)||'',valid_from:typeof raw.valid_from==='string'?raw.valid_from:'',valid_until:typeof raw.valid_until==='string'?raw.valid_until:'',active:false,require_signature:needsA1||Boolean(raw.require_signature)};
        state.importFileName=file.name;state.importWarnings=needsA1&&raw.require_signature===false?['Este é um contrato: a assinatura A1 da escola foi ativada para cumprir a regra de emissão.']:[];
        state.notice='Modelo JSON carregado somente no editor. Confira o ano letivo e o texto; após salvar, envie o timbrado e ative quando estiver revisado.';
      });
    }
    function insertField(key:string,event:Event):void{
      const target=(event.currentTarget as HTMLElement|null)?.closest('.contract-editor')?.querySelector<HTMLTextAreaElement>('textarea[data-section="'+state.activeSection+'"]');
      if(!target)return;
      const section=target.dataset.section as 'header'|'body'|'footer';if(!['header','body','footer'].includes(section))return;
      const value=state.draft[section],start=target.selectionStart,end=target.selectionEnd,marker='{{'+key+'}}';
      state.draft[section]=value.slice(0,start)+marker+value.slice(end);
      void Vue.nextTick(()=>{target.focus();target.setSelectionRange(start+marker.length,start+marker.length);});
    }
    const category=(key:string):string=>key.startsWith('aluno.')?'Aluno':key.startsWith('contratante')||key.startsWith('responsavel.')?'Responsáveis':key.startsWith('financeiro.')?'Financeiro':key.startsWith('escola.')?'Escola':key.startsWith('matricula.')?'Matrícula':key.startsWith('assinatura.')||key.startsWith('testemunha')?'Assinaturas':'Outros';
    function categoryFields(name:string):Field[]{return state.fields.filter(field=>category(field.key)===name);}
    const categories=['Escola','Aluno','Responsáveis','Matrícula','Financeiro','Assinaturas','Outros'];
    function placeholders():string[]{const matches=(state.draft.header+'\n'+state.draft.body+'\n'+state.draft.footer).matchAll(/\{\{\s*([a-z][a-z0-9_.]*)\s*\}\}/gi);return Array.from(new Set(Array.from(matches,m=>m[1])));}
    function fieldLabel(key:string):string{return state.fields.find(field=>field.key===key)?.label||key;}
    async function searchEnrollments():Promise<void>{const q=state.enrollmentSearch.trim();if(q.length<2){state.enrollmentChoices=[];return;}
      await run(async()=>{const result=await PigeAPI.request<PigeAPI.Page<Enrollment>>(base()+'/enrollments?page_size=20&q='+encodeURIComponent(q));state.enrollmentChoices=result.items;});
    }
    async function chooseEnrollment(enrollment:Enrollment):Promise<void>{if(state.busy||disposed)return;if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo desta matrícula?'))return;state.draftDirty=false;state.draftVersion=0;preparedTemplateId='';state.enrollment=enrollment;state.enrollmentSearch='';state.enrollmentChoices=[];state.values={};state.preview=null;state.issued=null;state.templateId='';state.templateVersion=0;state.issueRevision=1;state.correctionMode=false;state.reopenTarget=null;state.reopenReason='';state.contractRecords=[];state.preparations=[];await run(async()=>{await loadApplicable();await loadContracts();});}
    async function clearEnrollment():Promise<void>{if(state.busy||disposed)return;if(state.draftDirty&&!await confirmChange('Descartar o preenchimento não salvo desta matrícula?'))return;state.draftDirty=false;state.draftVersion=0;preparedTemplateId='';state.enrollment=null;state.applicable=[];state.templateId='';state.preview=null;state.values={};state.issued=null;state.templateVersion=0;state.issueRevision=1;state.correctionMode=false;state.reopenTarget=null;state.reopenReason='';state.contractRecords=[];state.preparations=[];}
    async function selectTemplate(event:Event):Promise<void>{
      const select=event.target as HTMLSelectElement;
      const next=select.value;
      select.value=state.templateId;
      if(next===state.templateId || state.busy || disposed)return;
      if(state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo deste modelo?'))return;
      if(next && !state.applicable.some(item=>item.id===next))return;
      state.templateId=next;state.templateVersion=state.applicable.find(item=>item.id===next)?.version||0;state.issueRevision=1;state.correctionMode=false;preparedTemplateId=next;select.value=next;
      state.preview=null;state.values={};state.issued=null;state.draftVersion=0;state.draftDirty=false;
    }
    function previewKeys():string[]{return state.preview?Array.from(new Set([...Object.keys(state.preview.variables||{}),...(state.preview.missing_fields||[])])):[];}
    function displayValue(key:string):string{return Object.prototype.hasOwnProperty.call(state.values,key)?state.values[key]:str(state.preview?.variables?.[key]);}
    function automaticValue(key:string):boolean{return fieldMeta(key).automatic;}
    function setValue(key:string,event:Event):void{setFieldValue(key,(event.target as HTMLInputElement).value);}
    function setFieldValue(key:string,value:string):void{state.confirmWithoutValues=false;state.values[key]=value;state.previewStale=true;state.draftDirty=true;state.issued=null;}
    function fieldMeta(key:string):PigeContractFields.Meta{return PigeContractFields.meta(state.preview,key,fieldLabel(key));}
    function groupKeys(name:string,automatic=false):string[]{return previewKeys().filter(key=>PigeContractFields.group(key)===name&&automaticValue(key)===automatic);}
    function variableOptions(key:string):PigeContractFields.Options{return state.draft.field_options[key]||(state.draft.field_options[key]={required:false,input_type:PigeContractFields.infer(key)});}
    async function savePreparation():Promise<void>{if(!state.enrollment||!state.templateId)return;await run(async()=>{const result=await PigeAPI.request<{version:number}>(base()+'/document-templates/'+state.templateId+'/preparation',{method:'PUT',body:JSON.stringify({...renderContext(),version:state.draftVersion})});state.draftVersion=result.version;state.draftDirty=false;state.notice='Rascunho salvo nesta matrícula e revisão.';});}
    async function preview():Promise<void>{if(!state.templateId||!state.enrollment)return;await run(async()=>{
      if(!state.preview){const draft=await PigeAPI.request<{version:number;issue_revision:number;values:Record<string,string>}>(base()+'/document-templates/'+state.templateId+'/preparation?'+new URLSearchParams({enrollment_id:state.enrollment!.id,...(state.templateVersion?{template_version:String(state.templateVersion)}:{})}));state.draftVersion=draft.version;state.issueRevision=draft.issue_revision||1;state.values=draft.values||{};}
      state.confirmWithoutValues=false;
      state.preview=await PigeAPI.post<Preview>(base()+'/document-templates/'+state.templateId+'/preview',renderContext());
      state.previewStale=false;state.issued=null;
    });}
    async function issue(notifyFamily=false):Promise<void>{if(!state.templateId||!state.enrollment||!state.preview)return;await run(async()=>{
      if(state.previewStale||state.preview?.missing_fields?.length){throw new Error('Preencha os campos pendentes e gere uma nova prévia antes de emitir.');}
      const template=state.applicable.find(item=>item.id===state.templateId);
      if(!state.correctionMode&&(!template||!template.active))throw new Error('Selecione um modelo ativo para esta matrícula.');
      const result=await PigeAPI.post<Row&{file_id:string;template_name?:string;signature_status?:string}>(base()+'/document-templates/'+state.templateId+'/issue',{...renderContext(),identification_footer:state.identificationFooter,confirm_without_values:state.confirmWithoutValues,notify_family:notifyFamily});
      state.issued=result;state.notice=notifyFamily?'Contrato publicado. O aviso foi registrado para a família.':'PDF emitido e preservado na ficha do aluno, sem aviso à família.';
      await loadContracts();
      await downloadIssuedFile(result,(result.template_name||template?.name||'contrato').replace(/[^a-z0-9_-]+/gi,'-')+'.pdf');
    });}
    async function downloadPdfPreview():Promise<void>{if(!state.templateId||!state.enrollment)return;await run(()=>PigeAPI.downloadPost(base()+'/document-templates/'+state.templateId+'/preview.pdf',{...renderContext(),identification_footer:state.identificationFooter,confirm_without_values:state.confirmWithoutValues},'previa-documento.pdf'));}
    async function notifyContract(item:IssuedContract):Promise<void>{await run(async()=>{
      if(!await confirmChange('Registrar um aviso para a família sobre esta via do contrato?'))return;
      await PigeAPI.post(base()+'/issued-documents/'+item.id+'/notify-family',{});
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
    Vue.onUnmounted(()=>{disposed=true;hasUnsavedChanges=()=>false;clearLetterhead();});
    const hasDocumentContext=()=>Boolean(props.enrollmentId||props.issuedId||state.enrollment);
    return{editorId,editorPanes,editorTabKey,hasDocumentContext,leaveCorrection,loadContracts,beginReopenContract,reopenContract,resumePreparation,contractStatus,downloadContract,state,identity,can,str,date,load,fieldKinds:PigeContractFields.kinds,fieldGroups:PigeContractFields.groups,variableOptions,fieldMeta,groupKeys,setFieldValue,savePreparation,beginNew,useBuiltin,beginEdit,cancelEdit,save,importDocx,previewSource,downloadOriginal,mappingChanged,importJson,insertField,categories,categoryFields,yearName,contractKind,syncContractSignature,editorDirty,placeholders,fieldLabel,automaticValue,searchEnrollments,chooseEnrollment,clearEnrollment,selectTemplate,previewKeys,displayValue,setValue,preview,issue,notifyContract,downloadPdfPreview,downloadIssued,letterheadChanged,uploadLetterhead,removeLetterhead};
  }};
}

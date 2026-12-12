namespace PigeExpansion {
  export let hasUnsavedChanges=():boolean=>false;
  type Campaign=PigeOnline.Campaign;type Admission=PigeOnline.Admission;type Charge=PigeOnline.Charge&{collection_mode:'manual'|'provider';manual_paid_on?:string;manual_paid_amount?:string;manual_payment_method?:string;manual_reference?:string;last_synced_at?:string;issuance?:{status:string;error_code:string;attempts:number}|null};
  type BankingStatus={configured:boolean;enabled:boolean;environment:string;last_test_ok:boolean|null;last_test_at:string|null;webhook_registered:boolean;last_webhook_at:string|null;pending_jobs:number;failed_jobs:number;queue_delayed:boolean};
  type Props={schoolId:string;movementYear?:string;page:string;permissions:string[];role?:string};
  type ConnectInstance={id:string;version:number;name:string;display_name:string;document:string;primary:boolean;enabled:boolean;status:string;connection_state:string;external_id:string;phone:string;source:'pige360'|'adopted';last_error:string;last_synced_at:string|null;remote_configured:boolean;preferred_for_school:boolean;managed_by_pige360:boolean};
  type RemoteConnectInstance={name:string;state:string;integration:string;number:string;external_id:string;registered:boolean;local_id:string;source:string};
  type ConnectUnitPreference={id:string;name:string;preferred_instance_id:string};
  type ConnectJob={id:string;version:number;kind:string;status:string;attempts:number;error_code:string;delivery_status:string;remote_id:string;created_at:string};
  type ConnectQrResult={qrcode?:{base64?:string;code?:string;pairingCode?:string};base64?:string;code?:string;pairingCode?:string;instance?:ConnectInstance;connected?:boolean;pending?:boolean};
  type ConnectQrDisplay={instanceId:string;base64:string;code:string;pairingCode:string;pending:boolean;connected:boolean;kind:'qr'|'pairing'|'create'|''};
  type ContractTemplate=PigeAPI.Row&{name:string;kind:string;active:boolean;require_signature:boolean;academic_year_id:string|null;valid_from?:string|null;valid_until?:string|null};
  type ContractPreview=PigeContractFields.Preview;
  type EnrollmentReadiness={ready:boolean;enrolled:boolean;checks:{code:string;label:string;ready:boolean;message:string;stage:string;owner:string}[]};
  const defaultGuardianInstructions="Leia atentamente antes de iniciar a inscrição.\n\n1. Preencha os dados do aluno e do responsável exatamente como constam nos documentos oficiais.\n2. Informe e-mail e telefone atualizados, pois a instituição poderá utilizá-los para comunicações sobre a inscrição e a matrícula.\n3. Envie somente os documentos solicitados. Ao fotografar, enquadre o documento inteiro, com boa iluminação, sem reflexos e com os dados legíveis.\n4. Quando o sistema sugerir dados a partir da leitura de um documento, confira as informações antes de aplicá-las ao cadastro.\n5. Revise todos os dados antes de enviar a inscrição. Informações incompletas ou divergentes poderão exigir correção ou nova documentação.\n6. A inscrição online não garante vaga nem matrícula. A efetivação depende da análise da instituição, da disponibilidade de vaga e do cumprimento das etapas definidas para este processo.\n7. Acompanhe o andamento pelo Portal dos responsáveis e observe as mensagens, solicitações de ajuste, prazos e documentos pendentes.\n8. Em caso de dúvida ou dificuldade, entre em contato diretamente com a instituição pelos canais oficiais.";
  const defaultPrivacyNotice="A instituição é responsável pelo tratamento dos dados pessoais informados neste processo de inscrição e matrícula.\n\nOs dados do aluno e de seus responsáveis serão utilizados para receber e analisar a inscrição, conferir documentos, manter contato com a família, organizar o atendimento escolar, preparar e efetivar a matrícula quando aprovada, cumprir obrigações legais e regulatórias e proteger a segurança do processo.\n\nPoderão ser tratados dados de identificação, contato, endereço, informações acadêmicas e documentos necessários à inscrição. Dados pessoais sensíveis somente deverão ser solicitados e utilizados quando forem necessários ao atendimento educacional, à segurança, à acessibilidade, ao cumprimento de obrigação legal ou à proteção dos direitos do aluno, sempre considerando o seu melhor interesse.\n\nA instituição poderá utilizar prestadores indispensáveis à operação do serviço, como hospedagem, armazenamento, comunicação, meios de pagamento e suporte técnico, observando medidas de segurança e confidencialidade. Dados também poderão ser fornecidos a autoridades públicas quando houver obrigação legal ou determinação válida. Os dados não serão comercializados.\n\nAs informações serão mantidas pelo período necessário à análise da inscrição, à execução da relação escolar, ao cumprimento de obrigações legais e à preservação de direitos. Registros que não precisem mais ser mantidos deverão seguir a política de retenção da instituição.\n\nO responsável poderá solicitar à instituição informações sobre o tratamento, correção de dados inexatos e o exercício dos demais direitos aplicáveis previstos na legislação de proteção de dados, pelos canais oficiais de atendimento da escola.\n\nA instituição adota medidas técnicas e administrativas para proteger os dados contra acessos não autorizados, perda, alteração ou divulgação indevida. O envio de dados pela internet, entretanto, exige também que o responsável proteja suas credenciais de acesso e utilize dispositivos confiáveis.\n\nAutorizações opcionais, como o recebimento de comunicações por WhatsApp, devem ser apresentadas separadamente e podem ser alteradas conforme as opções disponibilizadas pela instituição.\n\nAo prosseguir, o responsável declara que leu este aviso e que as informações fornecidas são verdadeiras, sem que essa ciência substitua bases legais específicas exigidas para cada atividade de tratamento.";
  const emptyCampaign=()=>({fee_enabled:false,fee_amount:'',fee_billing_type:'PIX',fee_connection_id:'',fee_due_days:3,academic_year_id:'',id:'',version:1,slug:'',title:'',instructions:defaultGuardianInstructions,privacy_notice:defaultPrivacyNotice,terms_version:'1',class_group_ids:[] as string[],opens_on:new Date().toISOString().slice(0,10),closes_on:'',active:false,show_student_portal_button:true,require_verified_contact:true,require_documents:false,require_payment_before_enrollment:false,payment_reservation_hours:null as number|null,contract_template_id:''});
  interface BridgeConfig {id?:string;version?:number;enabled:boolean;base_url:string;issuer_id:string;account_id:string;environment:string;secret_configured?:boolean}
  interface BridgeExternal {provider:'asaas'|'banco_brasil';id:string;charge_id:string;status:string;attempts:number;error_code:string;receipt:Record<string,unknown>;last_command:{status?:string}}
  interface BridgeRequest {schema_version:number;id:string;charge_id:string;connection_id:string;status:string;error_code:string;request_id:string|null;attempts:number;receipt:Record<string,unknown>}
  const connectConfig=():PigeOnline.ConnectConfig=>({base_url:'',instance:'',send_text_path:'',connection_state_path:'',api_key_header:'apikey',auth_scheme:'',number_field:'number',text_field:'text',message_id_path:'key.id',contract_confirmed:false});
  export const component={get components(){return {'asaas-panel':PigeAsaas.component,'contract-value-field':PigeContractFields.component,'signing-panel':PigeSigning.component};},props:['schoolId','movementYear','page','permissions','role'],emits:['view-student','workshop-campaigns'],render:PigeRenders.expansion,setup(props:Props,context?:{emit:(name:string,id:string)=>void}){
    const s=Vue.reactive({
      bankApplied:'',bankFiltersOpen:false,
      bankTab:props.permissions.includes('banking.read')?'charges':props.permissions.includes('asaas.reports.read')?'reports':'monitor',identificationFooter:false,confirmFrozenWithoutValues:false,bridgeConfig:{enabled:false,base_url:'',issuer_id:'',account_id:'',environment:'sandbox'} as BridgeConfig,bridgeSecret:'',bridgeMessage:'',bridgeCharge:'',bridgeClient:'',bridgeInvoice:'',bridgePayer:'',bridgeBilling:'PIX',bridgeProvider:'asaas',bridgeBB:{payer_address:'',payer_district:'',payer_zip:'',payer_city:'',payer_state:'',species:'',acceptance:''},bridgeRecovery:{} as Record<string,string>,bridgeExternal:[] as BridgeExternal[],bridgeRequests:[] as BridgeRequest[],readiness:null as null|{ready:boolean;server_date:string;issues:{code:string;message:string}[];campaigns:{id:string;title:string;ready:boolean;reasons:string[]}[]},busy:false,error:'',notice:'',q:'',status:'',page:1,total:0,tab:'queue',rows:[] as Admission[],selected:null as Admission|null,campaigns:[] as Campaign[],campaignForm:emptyCampaign(),feeAccounts:[] as {id:string;environment:string}[],feeAccountsError:false,editingCampaign:false,groups:[] as PigeAPI.Row[],campaignYears:[] as PigeAPI.Row[],campaignUnits:[] as PigeAPI.Row[],admissionStage:'documents',contractDraftKey:'',contractDraftVersion:0,contractDraftIssueRevision:1,contractDraftDirty:false,finalReadiness:null as EnrollmentReadiness|null,contractTargetId:'',contractChangeReason:'',admissionReopenReason:'',contractReopenReason:'',contractTemplates:[] as ContractTemplate[],contractFields:[] as {key:string;label:string;source:string}[],contractPreview:null as ContractPreview|null,contractValues:{} as Record<string,string>,contractPreviewStale:false,counts:{} as Record<string,number>,reason:'',action:'review',identity:false,existingStudent:'',existingGuardian:'',financialPerson:'',eligiblePayers:[] as {id:string;name:string}[],matchQ:'',studentMatchQ:'',guardianMatchQ:'',matchWarnings:[] as string[],matchNotice:'',matchError:'',matchTruncated:false,reviewPreset:'',studentMatches:[] as PigeAPI.Student[],guardianMatches:[] as PigeAPI.Row[],message:'',internal:false,charges:[] as Charge[],bankSummary:[] as {status:string;count:number;amount:string}[],bankDueFrom:'',bankDueTo:'',bankingStatus:null as BankingStatus|null,webhookEmail:'',showBankOperations:false,selectedCharge:null as Charge|null,bankEvents:[] as (PigeOnline.BankEvent&{details?:{amount?:string;paid_on?:string;reference?:string}})[],receiptForm:{amount:'',paid_on:'',payment_method:'cash',reference:'',client_key:PigeOnline.newId()},bankReason:'',chargeOpen:false,chargeInitial:'',chargeForm:{admission_id:'',enrollment_id:'',amount:'',due_on:'',description:'',collection_mode:'manual',billing_type:'MANUAL',client_key:PigeOnline.newId(),installment_count:1,use_recurring_card:false,required_for_enrollment:false},enrollmentQ:'',enrollmentMatches:[] as PigeAPI.Row[],connections:[] as PigeOnline.Connection[],jobs:[] as PigeOnline.Job[],jobTotal:0,jobPage:1,jobStatus:'',provider:'asaas',connectionForm:{version:undefined as number|undefined,enabled:false,environment:'sandbox',api_key:'',webhook_token:'',config:connectConfig()},editingConnection:false,connect:{configured:false,base_url:'',api_key_configured:false,instance_prefix:'PG360',host_policy:'base_url',effective_host:''},connectInstances:[] as ConnectInstance[],connectTab:'instances',connectInstanceOpen:'',connectRemote:[] as RemoteConnectInstance[],connectInventoryLoaded:false,connectAdoptName:'',connectLegacyReview:false,connectLegacyReason:'',connectUnits:[] as ConnectUnitPreference[],connectJobs:[] as ConnectJob[],connectJobTotal:0,connectJobPage:1,connectJobStatus:'',connectLabel:'',connectPrimary:false,connectCreatePhone:'',connectPhoneDrafts:{} as Record<string,string>,connectOperation:{instanceId:'',kind:''},connectQr:{instanceId:'',base64:'',code:'',pairingCode:'',pending:false,connected:false,kind:''} as ConnectQrDisplay});
    let active=true;
    let initialCampaign=emptyCampaign();
    const campaignDirty=()=>s.editingCampaign && JSON.stringify(initialCampaign)!==JSON.stringify(s.campaignForm);
    const draftDirty=()=>s.contractDraftDirty || campaignDirty();
    if(props.page==='online')hasUnsavedChanges=draftDirty;
    const base=()=>'/schools/'+props.schoolId;
    const can=(p:string)=>props.permissions.includes(p);
    const str=(v:unknown)=>v==null?'':String(v);
    async function run(action:()=>Promise<void>):Promise<void>{if(s.busy)return;s.busy=true;s.error='';s.notice='';try{await action();}catch(e){s.error=e instanceof Error?e.message:String(e);}finally{s.busy=false;}}
    function campaignYearId():string{return s.campaignForm.academic_year_id;}
    const previousGroups=new Map<string,string[]>();
    let selectedYear='';
    function changeCampaignYear():void {
      const form=s.campaignForm;
      previousGroups.set(selectedYear,form.class_group_ids.slice());
      selectedYear=campaignYearId();
      form.class_group_ids=previousGroups.get(selectedYear)?.slice()||[];
      admissions.groupSearch='';admissions.groupError='';
      // Um contrato incompatível precisa de uma decisão explícita, nunca desvinculá-lo ao mudar o ano.
      s.error='';
    }
    function isSigningContract(template:ContractTemplate):boolean {
      return template.active && template.require_signature &&
        template.kind.split('_').some(part=>['contract','contracts','contrato','contratos'].includes(part));
    }
    function eligibleContractTemplates():ContractTemplate[] {
      const {academic_year_id, opens_on, closes_on}=s.campaignForm;
      return s.contractTemplates.filter(template=>isSigningContract(template) &&
        (!academic_year_id || !template.academic_year_id || template.academic_year_id===academic_year_id) &&
        (!closes_on || !template.valid_from || template.valid_from<=closes_on) &&
        (!opens_on || !template.valid_until || template.valid_until>=opens_on));
    }
    function templateName(id:unknown):string{return s.contractTemplates.find(template=>template.id===id)?.name||(id?'Modelo vinculado':'Nenhum contrato obrigatório');}
    function selectedContractVersion():number{return Number(s.selected?.contract_template_version||s.selected?.contract?.template_version||0);}
    function canChangeContract():boolean{return ['admin','direction'].includes(props.role||'')&&can('admissions.write')&&can('documents.generate')&&can('documents.read')&&s.selected?.status==='approved'&&(s.selected.contract_correction_open||['draft','cancelled'].includes(s.selected.enrollment?.status||''));}
    function canReopenAdmission():boolean {
      const admission=s.selected;
      return Boolean(admission&&can('admissions.write')&&(['rejected','withdrawn'].includes(admission.status)||
        (admission.status==='enrolled'&&['admin','direction'].includes(props.role||'')&&can('enrollments.write'))));
    }
    function canReopenAdmissionContract():boolean {
      return Boolean(s.selected?.contract.issued_document_id&&['approved','enrolled'].includes(s.selected.status)&&
        ['admin','direction'].includes(props.role||'')&&can('admissions.write')&&can('documents.generate')&&can('documents.read'));
    }
    async function reopenAdmission(contract=false):Promise<void>{await run(async()=>{
      const admission=s.selected;
      if(!admission||!(contract?canReopenAdmissionContract():canReopenAdmission()))return;
      const reason=(contract?s.contractReopenReason:s.admissionReopenReason).trim();
      if(reason.length<3||reason.length>1000)throw new Error('Informe o motivo da reabertura entre 3 e 1000 caracteres.');
      const message=contract
        ?'O contrato voltará ao preenchimento. A via anterior e suas assinaturas ficarão preservadas no histórico. A via corrigida deverá ser assinada novamente.'
        :admission.status==='enrolled'
          ?'A inscrição voltará à preparação para correção. A matrícula, a vaga e as cobranças existentes serão preservadas.'
          :'A inscrição voltará para correção e reenvio no portal, mantendo os dados e o histórico do atendimento.';
      if(!await PigeDialogs.confirm(message,{title:contract?'Reabrir contrato?':'Reabrir inscrição?',confirmLabel:contract?'Reabrir contrato':'Reabrir inscrição',cancelLabel:'Voltar'}))return;
      if(!active||s.selected?.id!==admission.id||s.selected.version!==admission.version)return;
      const updated=await PigeAPI.post<Admission>(base()+'/admissions/'+admission.id+(contract?'/contract-reopen':'/reopen'),{version:admission.version,reason});
      if(!active)return;
      if(!await openAdmission(admission.id,updated,true))return;
      s.admissionReopenReason='';s.contractReopenReason='';s.reason='';
      s.contractPreview=null;s.contractValues={};s.contractDraftKey='';s.contractDraftVersion=0;s.contractDraftIssueRevision=updated.contract?.issue_revision||1;s.contractDraftDirty=false;s.contractPreviewStale=false;
      s.admissionStage=contract?'contract':updated.contract_correction_open?(updated.contract?.required?'contract':'registry'):'documents';
      await queue();
      s.notice=contract?'Contrato reaberto. Prepare o rascunho, corrija os dados e emita a nova via. O histórico anterior foi preservado.':updated.contract_correction_open?'Inscrição reaberta para correção. A matrícula e as cobranças foram preservadas.':'Inscrição reaberta. O responsável pode corrigir os dados e reenviar pelo portal.';
    });}
    function admissionContractTemplates():ContractTemplate[]{const year=s.selected?.contract.academic_year_id;const today=s.readiness?.server_date||new Date().toISOString().slice(0,10);return s.contractTemplates.filter(t=>isSigningContract(t)&&(!t.academic_year_id||t.academic_year_id===year)&&(!t.valid_from||t.valid_from<=today)&&(!t.valid_until||t.valid_until>=today));}
    function contractChoiceChanged():boolean{const target=admissionContractTemplates().find(t=>t.id===s.contractTargetId);return Boolean(target&&(target.id!==s.selected?.contract.template_id||target.version!==selectedContractVersion()));}
    async function reloadContractTemplates():Promise<void>{
      await run(async()=>{
        const admission=s.selected;
        if(!admission)return;
        s.contractTemplates=(await PigeAPI.request<{items:ContractTemplate[]}>(base()+'/document-templates?include_inactive=true')).items;
        const fresh=await PigeAPI.request<Admission>(base()+'/admissions/'+admission.id);
        if(!active)return;
        if(contractChanged(admission,fresh)){
          if(!await openAdmission(admission.id,fresh))return;
        }else{s.selected=fresh;}
        s.notice='Modelos e revisões atualizados. Confira a seleção antes de aplicar.';
      });
    }
    async function changeContract(templateId:string,revision:number,reason:string):Promise<void>{
      const a=s.selected;
      if(!a)return;
      if(reason.trim().length<10)throw new Error('Informe uma justificativa de pelo menos 10 caracteres para a alteração do contrato.');
      if(s.contractDraftDirty && !await PigeDialogs.confirm(
        'Os preenchimentos ainda não salvos na revisão atual serão descartados.',
        {title:'Trocar a revisão do contrato?',confirmLabel:'Trocar revisão',cancelLabel:'Continuar editando',destructive:true}
      ))return;
      if(!active)return;
      await PigeAPI.post(base()+'/admissions/'+a.id+'/contract-revision',{version:a.version,template_id:templateId,template_version:revision,reason:reason.trim()});
      if(!active)return;
      await openAdmission(a.id,undefined,true);
      const settings=document.querySelector('.admission-model-settings') as HTMLDetailsElement|null;
      if(settings)settings.open=false;
      s.reason='';
      s.notice='Nova revisão vinculada. Prepare e emita a via corrigida; a família deverá assinar novamente. O histórico anterior foi preservado.';
    }
    async function applyContractChoice():Promise<void>{await run(async()=>{const target=admissionContractTemplates().find(t=>t.id===s.contractTargetId);if(!target)throw new Error('Selecione um modelo de contrato ativo e compatível com esta matrícula.');await changeContract(target.id,target.version,s.contractChangeReason);});}
    const contractHistoryPolicy=Vue.reactive({value:null as {allow_removal:boolean;can_manage:boolean}|null});
    async function loadContractHistoryPolicy():Promise<void>{await run(async()=>{contractHistoryPolicy.value=await PigeAPI.request(base()+'/contract-history/policy');});}
    async function setContractHistoryPolicy(allow:boolean):Promise<void>{if(!contractHistoryPolicy.value?.can_manage)return;await run(async()=>{contractHistoryPolicy.value=await PigeAPI.request(base()+'/contract-history/policy',{method:'PUT',body:JSON.stringify({allow_removal:allow})});});}
    async function removeContractHistory(id:string):Promise<void>{
      await run(async()=>{
        const a=s.selected;
        if(!a || !contractHistoryPolicy.value?.can_manage || !contractHistoryPolicy.value.allow_removal)return;
        const reason=await PigeDialogs.prompt(
          'Justifique a retirada desta via sem assinatura. O registro de auditoria será preservado.',
          {title:'Retirar via do histórico?',confirmLabel:'Retirar via',inputLabel:'Justificativa da retirada',minLength:10,maxLength:1000,destructive:true}
        );
        if(reason===null || !active)return;
        await PigeAPI.post(base()+'/admissions/'+a.id+'/issued/'+id+'/remove-history',{reason:reason.trim()});
        await openAdmission(a.id);
        s.notice='Via retirada do histórico operacional. A auditoria foi preservada.';
      });
    }
    async function downloadContractHistory(id:string):Promise<void>{await run(async()=>{const details=await PigeAPI.request<{file_id:string}>(base()+'/issued-documents/'+id+'/signatures');await PigeAPI.download(base()+'/files/'+details.file_id+'/download','contrato-historico.pdf');});}
    function contractStatus(status:unknown):string{return ({awaiting_school:'Aguardando emissão pela escola',company_signed:'Assinado pela escola · aguardando responsável',pending_validation:'Assinatura do responsável em revisão',verified:'Assinatura conferida',rejected:'Devolvido para correção',unsigned:'Sem assinatura'} as Record<string,string>)[str(status)]||str(status)||'—';}
    function contractPreviewKeys():string[]{const preview=s.contractPreview;return preview?Array.from(new Set([...Object.keys(preview.variables||{}),...(preview.missing_fields||[])])):[];}
    function contractFieldLabel(key:string):string{return s.contractFields.find(field=>field.key===key)?.label||key;}
    function contractValue(key:string):string{return Object.prototype.hasOwnProperty.call(s.contractValues,key)?s.contractValues[key]:str(s.contractPreview?.variables?.[key]);}
    function contractAutomatic(key:string):boolean{return contractFieldMeta(key).automatic;}
    function setContractValue(key:string,event:Event):void{setContractFieldValue(key,(event.target as HTMLInputElement).value);}
    function setContractFieldValue(key:string,value:string):void{s.confirmFrozenWithoutValues=false;s.contractValues[key]=value;s.contractPreviewStale=true;s.contractDraftDirty=true;}
    function contractFieldMeta(key:string):PigeContractFields.Meta{return PigeContractFields.meta(s.contractPreview,key,contractFieldLabel(key));}
    function contractGroupKeys(group:string,automatic=false):string[]{return contractPreviewKeys().filter(key=>PigeContractFields.group(key)===group&&contractAutomatic(key)===automatic);}
    async function refreshEnrollmentReadiness():Promise<void>{if(!s.selected)return;s.finalReadiness=await PigeAPI.request<EnrollmentReadiness>(base()+'/admissions/'+s.selected.id+'/readiness');}
    async function reloadContractRegistry():Promise<void>{await run(async()=>{const a=s.selected;if(!a?.enrollment_id||!a.contract?.template_id)return;const data={enrollment_id:a.enrollment_id,template_version:selectedContractVersion(),issue_revision:s.contractDraftIssueRevision};const fresh=await PigeAPI.post<ContractPreview>(base()+'/document-templates/'+a.contract.template_id+'/preview',data);s.contractValues=Object.fromEntries(Object.entries(s.contractValues).filter(([key])=>!fresh.field_meta?.[key]?.automatic));s.contractPreview=await PigeAPI.post<ContractPreview>(base()+'/document-templates/'+a.contract.template_id+'/preview',{...data,values:s.contractValues});s.contractPreviewStale=false;s.contractDraftDirty=true;s.notice='Dados cadastrais atualizados; campos manuais preservados. Salve o rascunho.';});}
    async function closeAdmission():Promise<void>{
      await run(async()=>{
        if(s.contractDraftDirty && !await PigeDialogs.confirm(
          'Os preenchimentos do contrato ainda não salvos serão descartados ao voltar à fila.',
          {title:'Voltar à fila de inscrições?',confirmLabel:'Descartar e voltar',cancelLabel:'Continuar editando',destructive:true}
        ))return;
        if(!active)return;
        s.selected=null;s.contractDraftDirty=false;s.contractDraftKey='';
      });
    }
    function revealAdmissions(selector:string):void{
      void Vue.nextTick(()=>{
        if(!active)return;
        const target=document.querySelector<HTMLElement>('.admissions-page '+selector);
        if(!target || !target.getClientRects().length)return;
        target.focus({preventScroll:true});
        target.scrollIntoView({block:'start',inline:'nearest'});
      });
    }
    async function selectAdmissionsTab(tab:'queue'|'campaigns'):Promise<void>{
      if(s.selected)await closeAdmission();
      if(!active||s.selected||s.editingCampaign||s.busy)return;
      s.tab=tab;
      revealAdmissions('.admissions-tabs button[aria-pressed=true]');
    }
    function openStudentRegistry():void{if(!s.selected?.student_id)return;if(s.contractDraftDirty){s.error='Salve o rascunho do contrato antes de abrir o cadastro.';return;}context?.emit('view-student',s.selected.student_id);}
    async function refreshAdmissionStatus():Promise<void>{await run(async()=>{if(s.selected)await openAdmission(s.selected.id);});}
    function showReadinessStage(stage:string):void{s.admissionStage=['registry','documents','contract','finalize'].includes(stage)?stage:'finalize';if(stage==='charges'){const target=document.getElementById('admission-charges') as HTMLDetailsElement|null;if(target){target.open=true;revealAdmissions('#admission-charges summary');}}else revealAdmissions('.admission-stage-nav button[aria-current=step]');}
    async function loadContractDraft(templateId:string,version:number,enrollmentId:string):Promise<void>{const key=templateId+':'+version+':'+enrollmentId+':'+(s.selected?.contract.issue_revision||1);if(s.contractDraftKey===key)return;const draft=await PigeAPI.request<{version:number;issue_revision:number;values:Record<string,string>}>(base()+'/document-templates/'+templateId+'/preparation?enrollment_id='+enrollmentId+'&template_version='+version);s.contractValues=draft.values||{};s.contractDraftVersion=draft.version;s.contractDraftIssueRevision=draft.issue_revision||1;s.contractDraftKey=key;s.contractDraftDirty=false;}
    async function saveContractDraft():Promise<void>{await run(async()=>{const a=s.selected;if(!a?.enrollment_id||!a.contract?.template_id)return;const result=await PigeAPI.request<{version:number}>(base()+'/document-templates/'+a.contract.template_id+'/preparation',{method:'PUT',body:JSON.stringify({enrollment_id:a.enrollment_id,template_version:selectedContractVersion(),issue_revision:s.contractDraftIssueRevision,version:s.contractDraftVersion,values:s.contractValues})});s.contractDraftVersion=result.version;s.contractDraftDirty=false;s.notice='Rascunho salvo nesta matrícula e revisão. Você pode retomar o preenchimento.';});}
    async function previewFrozenContract():Promise<void>{await run(async()=>{const admission=s.selected,templateId=admission?.contract?.template_id||admission?.contract_template_id,version=selectedContractVersion();
      if(!admission?.enrollment_id||!templateId||!version)throw new Error('Contrato congelado ou matrícula da inscrição não encontrados.');
      await loadContractDraft(templateId,version,admission.enrollment_id);
      s.confirmFrozenWithoutValues=false;
      s.contractPreview=await PigeAPI.post<ContractPreview>(base()+'/document-templates/'+templateId+'/preview',{enrollment_id:admission.enrollment_id,template_version:version,issue_revision:s.contractDraftIssueRevision,values:s.contractValues});s.contractPreviewStale=false;
    });}
    async function previewFrozenPdf():Promise<void>{await run(async()=>{const admission=s.selected,templateId=admission?.contract?.template_id||admission?.contract_template_id,version=selectedContractVersion();
      if(!admission?.enrollment_id||!templateId||!version)throw new Error('Contrato congelado ou matrícula não encontrados.');
      await PigeAPI.downloadPost(base()+'/document-templates/'+templateId+'/preview.pdf',{enrollment_id:admission.enrollment_id,template_version:version,issue_revision:s.contractDraftIssueRevision,values:s.contractValues,identification_footer:s.identificationFooter},'previa-contrato-'+admission.number+'.pdf');
    });}
    async function issueFrozenContract(notifyFamily=false):Promise<void>{await run(async()=>{const admission=s.selected,templateId=admission?.contract?.template_id||admission?.contract_template_id,version=selectedContractVersion();
      if(!admission?.enrollment_id||!templateId||!version||!s.contractPreview||s.contractPreviewStale||s.contractPreview.missing_fields.length)throw new Error('Revise a prévia e preencha todos os campos antes de emitir.');
      if(s.contractPreview.financial_review?.without_values && !s.confirmFrozenWithoutValues)throw new Error('Confirme a emissão sem valores informados ou volte à prévia.');
      await PigeAPI.post(base()+'/document-templates/'+templateId+'/issue',{enrollment_id:admission.enrollment_id,template_version:version,issue_revision:s.contractDraftIssueRevision,values:s.contractValues,identification_footer:s.identificationFooter,confirm_without_values:s.confirmFrozenWithoutValues,notify_family:notifyFamily});
      s.confirmFrozenWithoutValues=false;
      await openAdmission(admission.id);await queue();s.notice=admission.contract.signing_order==='applicant_first'?'Contrato emitido da revisão aprovada. A família pode baixar, assinar fora da aplicação e devolver o PDF. A instituição assina por último na efetivação.':'Contrato emitido e assinado pela escola conforme o fluxo histórico. A família pode baixar essa via para adicionar sua assinatura.';
    });}
    async function notifyFrozenContract():Promise<void>{await run(async()=>{
      const admission=s.selected, documentId=admission?.contract.issued_document_id;
      if(!admission||!documentId||!can('admissions.write')||!can('documents.generate'))return;
      if(!await PigeDialogs.confirm('Registrar um aviso sobre a via atual do contrato, sem emitir outro PDF?',{title:'Notificar família',confirmLabel:'Notificar',cancelLabel:'Voltar'}))return;
      if(!active||s.selected?.id!==admission.id||s.selected?.contract.issued_document_id!==documentId)return;
      const result=await PigeAPI.post<{replayed:boolean}>(base()+'/issued-documents/'+documentId+'/notify-family',{});
      await openAdmission(admission.id);
      s.notice=result.replayed?'O aviso desta via já estava registrado.':'Aviso registrado para a família.';
    });}
    async function downloadSignedContract():Promise<void>{await run(async()=>{const documentId=s.selected?.contract?.issued_document_id;if(!documentId)throw new Error('Contrato ainda não emitido.');
      const details=await PigeAPI.request<{file_id:string}>(base()+'/issued-documents/'+documentId+'/signatures');
      await PigeAPI.download(base()+'/files/'+details.file_id+'/download','contrato-matricula.pdf');
    });}
    const emptyFilters=()=>({q:'',status:'',campaign_id:'',academic_year_id:'',unit_id:''});
    const admissions=Vue.reactive({
      filter:{...emptyFilters(),academic_year_id:props.movementYear||''},
      applied:{...emptyFilters(),academic_year_id:props.movementYear||''},loaded:false,summaryLoaded:false,pageSize:30,
      groupSearch:'',groupError:'',campaignSearch:'',feeLoading:false
    });
    const queueShortcuts=[
      {status:'submitted',label:'Enviadas'},{status:'under_review',label:'Em análise'},
      {status:'changes_requested',label:'Correções'},{status:'waitlisted',label:'Lista de espera'},
      {status:'approved',label:'Aprovadas'},{status:'enrolled',label:'Efetivadas'}
    ];
    const filterPending=()=>JSON.stringify(admissions.filter)!==JSON.stringify(admissions.applied);
    const filterActive=()=>Object.values(admissions.applied).some(Boolean);
    async function queue(page=s.page,filters=admissions.applied):Promise<void>{
      const query={...filters,q:filters.q.trim()};
      async function requestPage(number:number){
        const params=new URLSearchParams({page:String(number)});
        for(const [key,value] of Object.entries(query))if(value)params.set(key,value);
        return PigeAPI.request<PigeOnline.Page<Admission>>(base()+'/admissions?'+params);
      }
      const [first,summary]=await Promise.all([
        requestPage(page),
        PigeAPI.request<{counts:Record<string,number>}>(base()+'/admissions-summary'+
          (query.academic_year_id?'?academic_year_id='+encodeURIComponent(query.academic_year_id):'')).catch(()=>null)
      ]);
      // A última inscrição da página pode ter saído da fila após análise.
      const lastPage=Math.max(1,Math.ceil(first.total/(first.page_size||30)));
      const result=page>lastPage?await requestPage(lastPage):first;
      if(!active)return;
      s.page=result.page||Math.min(page,lastPage);s.rows=result.items;s.total=result.total;
      admissions.pageSize=result.page_size||30;
      admissions.loaded=true;admissions.applied=query;
      admissions.summaryLoaded=Boolean(summary);s.counts=summary?.counts||{};
    }
    let queueYear=props.movementYear||'';
    if(props.page==='online')Vue.watch(()=>s.busy||s.selected||s.editingCampaign?null:props.movementYear||'',year=>{
      if(year===null||year===queueYear)return;
      queueYear=year;
      const scope={academic_year_id:year,campaign_id:''};
      Object.assign(admissions.filter,scope);Object.assign(admissions.applied,scope);
      admissions.loaded=false;admissions.summaryLoaded=false;s.rows=[];s.total=0;s.page=1;
      void run(()=>queue(1));
    });
    async function searchAdmissions(changes:Partial<ReturnType<typeof emptyFilters>>={}):Promise<void>{
      await run(async()=>{
        const filters={...admissions.filter,...changes};
        await queue(1,filters);
        admissions.filter={...admissions.applied};
        s.tab='queue';
      });
    }
    function filterStatus(status:string):Promise<void>{
      return searchAdmissions({status:admissions.applied.status===status?'':status});
    }
    async function campaignQueue(id:string):Promise<void>{
      await searchAdmissions({...emptyFilters(),academic_year_id:props.movementYear&&props.movementYear===admissions.applied.academic_year_id?props.movementYear:'',campaign_id:id});
      if(s.tab==='queue')revealAdmissions('.admissions-tabs button[aria-pressed=true]');
    }
    async function queuePage(offset:number):Promise<void>{
      await run(()=>queue(s.page+offset));
      if(!s.error)revealAdmissions('.admissions-queue .x-record');
    }
    function availability(campaignId:string):string{
      const item=s.readiness?.campaigns.find(c=>c.id===campaignId);
      if(!item)return 'Disponibilidade não verificada';
      if(item.ready)return 'Recebendo inscrições';
      const reasons:Record<string,string>={
        not_published:'Não publicado',not_started:'Abertura futura',closed:'Prazo encerrado',
        no_active_groups:'Sem turma ativa em ano letivo ativo',inactive_school:'Unidade inativa'
      };
      return item.reasons.map(code=>reasons[code]||'Verifique o processo').join(' · ');
    }
    function bankTabs(){
      return [
        {id:'charges',label:'Cobranças',permission:'banking.read'},
        {id:'reports',label:'Extrato e relatórios',permission:'asaas.reports.read'},
        {id:'monitor',label:'Monitoramento e conciliação',permission:'asaas.monitor.read'},
        {id:'cards',label:'Cartão e recorrências',permission:'banking.read'},
        {id:'pix',label:'Pix Automático',permission:'banking.read'}
      ].filter(item=>can(item.permission));
    }
    function bankFilters():string{return new URLSearchParams({q:s.q,status:s.status,...(s.bankDueFrom?{due_from:s.bankDueFrom}:{}),...(s.bankDueTo?{due_to:s.bankDueTo}:{})}).toString();}
    function bankFilterChanged():boolean{return s.bankApplied!==bankFilters();}
    async function clearBankFilters():Promise<void>{
      Object.assign(s,{q:'',status:'',bankDueFrom:'',bankDueTo:''});
      await search();
    }
    async function bankHealth():Promise<void>{s.bankingStatus=await PigeAPI.request<BankingStatus>(base()+'/banking-status');}
    async function bankList():Promise<void>{
      const filters=bankFilters();
      const page=filters===s.bankApplied?s.page:1;
      const [result,summary]=await Promise.all([
        PigeAPI.request<PigeOnline.Page<Charge>>(base()+`/bank-charges?page=${page}&${filters}`),
        PigeAPI.request<{items:typeof s.bankSummary}>(base()+'/bank-summary?'+filters)
      ]);
      s.page=page;s.bankApplied=filters;
      s.charges=result.items;s.total=result.total;s.bankSummary=summary.items;
    }
    function bankCards():{title:string;amount:string;count:number}[]{return [
      {title:'A receber',states:['queued','pending','confirmed']},{title:'Recebido',states:['received','received_external']},
      {title:'Em atraso',states:['overdue']},{title:'Exigem atenção',states:['failed','uncertain','disputed','awaiting_review']},
    ].map(card=>{const items=s.bankSummary.filter(item=>card.states.includes(item.status));return {title:card.title,amount:(items.reduce((total,item)=>total+Math.round(Number(item.amount)*100),0)/100).toFixed(2),count:items.reduce((total,item)=>total+item.count,0)};});}
    async function bankPeriod(months:number):Promise<void>{const today=new Date(),year=today.getFullYear(),month=today.getMonth();const iso=(value:Date)=>[value.getFullYear(),String(value.getMonth()+1).padStart(2,'0'),String(value.getDate()).padStart(2,'0')].join('-');s.bankDueFrom=months?iso(new Date(year,month-months+1,1)):'';s.bankDueTo=months?iso(new Date(year,month+1,0)):'';s.page=1;await run(bankList);}
    async function reconcileBank():Promise<void>{
      if(bankFilterChanged()||!s.total)return;
      await run(async()=>{
        const result=await PigeAPI.post<{count:number;message:string}>(base()+'/bank-charges/reconcile?'+s.bankApplied,{reason:'Conciliação das cobranças selecionadas no painel financeiro.'});
        await bankHealth();
        s.notice=result.count?result.message:'Não há cobranças emitidas pendentes de conciliação neste filtro.';
      });
    }
    function bankError(code:string):string{return ({CRM_EXTERNAL_ISSUE_REQUIRES_REVIEW:'Já existe uma tentativa de emissão pelo CRM. Confira a cobrança no canal de origem.',PROVIDER_HTTP_401:'Chave da API inválida ou expirada.',PROVIDER_HTTP_403:'A conta não autorizou esta operação.',PROVIDER_HTTP_400:'O banco recusou os dados. Confira CPF, valor e vencimento.',PROVIDER_HTTP_429:'O banco limitou as consultas. A próxima tentativa será programada.',PROVIDER_TIMEOUT:'O banco demorou a responder. Confira a conciliação antes de reenviar.',PROVIDER_NETWORK_ERROR:'Não foi possível comunicar com o banco.',API_KEY_MISSING:'Cadastre a chave da conta bancária.',PAYMENT_POST_REQUIRES_RECONCILIATION:'Confira a emissão no banco antes de tentar novamente.',CUSTOMER_POST_REQUIRES_RECONCILIATION:'Confira o cadastro do pagador no banco antes de tentar novamente.',REMOTE_PAYMENT_NOT_FOUND:'A cobrança ainda não foi localizada no banco.',BANK_VALUE_MISMATCH:'O valor no banco diverge do lançamento. Confira a cobrança.',INTEGRATION_DISABLED:'A integração bancária está desabilitada.',DUPLICATE_BANK_WEBHOOK:'Há mais de um retorno com o mesmo endereço. Confira a configuração na conta.'} as Record<string,string>)[code]||'A operação precisa ser conferida pela administração.';}
    function bankOperation(kind:string):string{return ({bank_issue:'Emissão de cobrança',bank_sync:'Conciliação',bank_cancel:'Cancelamento',smtp_email:'Envio de e-mail',connect_text:'Mensagem WhatsApp'} as Record<string,string>)[kind]||'Operação da integração';}
    async function activateBankWebhook():Promise<void>{await run(async()=>{const result=await PigeAPI.post<{ok:boolean;code?:string;message:string}>(base()+'/integrations/asaas/webhook',{email:s.webhookEmail});if(!result.ok)throw new Error(result.message+(result.code?' '+bankError(result.code):''));await refreshBankAccount();s.notice=result.message;});}
    async function jobs():Promise<void>{const result=await PigeAPI.request<PigeOnline.Page<PigeOnline.Job>>(base()+`/integration-jobs?category=banking&page=${s.jobPage}&status=${s.jobStatus}`);s.jobs=result.items;s.jobTotal=result.total;}
    const connectTabs=[{id:'instances',label:'Instâncias'},{id:'add',label:'Adicionar'},{id:'units',label:'Unidades'},{id:'queue',label:'Fila de mensagens'}];
    function connectStatus(value:string):string{return ({open:'Conectada',connecting:'Conectando',close:'Desconectada',closed:'Desconectada',created:'Criada',unknown:'Não informado'} as Record<string,string>)[value]||PigeOnline.label(value);}
    function connectTabKeys(event:KeyboardEvent):void{
      const target=PigePortalTabs.keyTarget(event,connectTabs.map(tab=>tab.id),s.connectTab);
      if(target){s.connectTab=target;document.getElementById('connect-tab-'+target)?.focus();}
    }
    async function connectJobs(page=s.connectJobPage):Promise<void>{
      const result=await PigeAPI.request<{items:ConnectJob[];total:number}>(base()+`/connect/jobs?page=${page}&status=${s.connectJobStatus}`);
      s.connectJobs=result.items;s.connectJobTotal=result.total;s.connectJobPage=page;
    }
    async function showConnectJobs(page=1):Promise<void>{await run(()=>connectJobs(page));}
    async function connectLoad():Promise<void>{const result=await PigeAPI.request<{config:typeof s.connect;items:ConnectInstance[];units:ConnectUnitPreference[];legacy_binding_requires_review?:boolean}>(base()+'/connect');s.connect=result.config;s.connectInstances=result.items;s.connectUnits=result.units||[];s.connectLegacyReview=Boolean(result.legacy_binding_requires_review);for(const i of result.items){s.connectPhoneDrafts[i.id]=i.phone||s.connectPhoneDrafts[i.id]||'';}await connectJobs();}
    async function refreshConnectInventory():Promise<void>{const result=await PigeAPI.request<{items:RemoteConnectInstance[]}>(base()+'/connect/remote-instances');s.connectRemote=result.items;s.connectInventoryLoaded=true;}
    async function connectInventory():Promise<void>{await run(async()=>{await refreshConnectInventory();s.notice='Inventário de instâncias do WhatsApp atualizado.';});}
    async function connectAdopt(remote:{name:string}):Promise<void>{await run(async()=>{const result=await PigeAPI.post<{instance?:ConnectInstance}>(base()+'/connect/instances/adopt',{instance_name:remote.name.trim(),primary:true});await refreshConnectAfterOperation(result.instance);try{await refreshConnectInventory();}catch(e){s.error='Instância vinculada, mas o inventário não pôde ser atualizado: '+(e instanceof Error?e.message:String(e));}s.connectAdoptName='';s.notice='Instância vinculada como preferencial desta instituição.';});}
    async function connectAdoptNamed():Promise<void>{if(!s.connectAdoptName.trim())return;await connectAdopt({name:s.connectAdoptName});}
    async function connectReleaseLegacy():Promise<void>{
      await run(async()=>{
        if(!s.connectLegacyReview)return;
        const reason=await PigeDialogs.prompt('Informe o motivo. Somente os vínculos desta instituição serão removidos. A instância e os vínculos de outras instituições serão preservados.',{
          title:'Desvincular a conexão anterior?',inputLabel:'Motivo da desvinculação',initialValue:s.connectLegacyReason,
          minLength:5,maxLength:1000,confirmLabel:'Confirmar desvinculação',destructive:true
        });
        if(reason===null || !active)return;
        s.connectLegacyReason=reason;
        await PigeAPI.post(base()+'/connect/legacy-bindings/release',{reason:reason.trim()});
        s.connectLegacyReason='';await connectLoad();
        s.notice='Vínculos anteriores desta instituição removidos. A instância e os vínculos de outras instituições foram preservados.';
      });
    }
    async function connectPrefer(instance:ConnectInstance):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/connect/instances/'+instance.id+'/prefer',{});await connectLoad();s.notice='Instância definida como preferencial desta escola.';});}
    async function connectPreferUnit(unit:ConnectUnitPreference,instanceId:string):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/connect/unit-preference',{unit_id:unit.id,instance_id:instanceId});await connectLoad();s.notice=instanceId?'Preferência da unidade atualizada.':'A unidade voltou a usar a preferência da escola.';});}
    async function connectRestart(instance:ConnectInstance):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/connect/instances/'+instance.id+'/restart',{});await connectLoad();s.notice='Reinício solicitado para a instância administrada pelo PIGE360.';});}
    function clearConnectQr(instanceId?:string):void{if(!instanceId||s.connectQr.instanceId===instanceId)s.connectQr={instanceId:'',base64:'',code:'',pairingCode:'',pending:false,connected:false,kind:''};}
    function applyConnectQr(value:ConnectQrResult,instanceId:string,kind:ConnectQrDisplay['kind']):void{
      const qr=value.qrcode&&typeof value.qrcode==='object'?value.qrcode:value;
      const base64=typeof qr.base64==='string'?qr.base64:'';
      s.connectQr={instanceId,base64:/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(base64)?base64:base64.startsWith('data:')?'':base64?'data:image/png;base64,'+base64:'',code:typeof qr.code==='string'?qr.code:'',pairingCode:typeof qr.pairingCode==='string'?qr.pairingCode:'',pending:false,connected:Boolean(value.connected),kind};
      s.connectQr.pending=!s.connectQr.connected&&(kind==='pairing'?!s.connectQr.pairingCode:kind==='qr'?!s.connectQr.base64:!s.connectQr.base64&&!s.connectQr.code&&!s.connectQr.pairingCode);
    }
    async function refreshConnectAfterOperation(instance?:ConnectInstance):Promise<void>{
      if(instance){const index=s.connectInstances.findIndex(item=>item.id===instance.id);if(index<0)s.connectInstances.push(instance);else s.connectInstances[index]=instance;s.connectPhoneDrafts[instance.id]=instance.phone||s.connectPhoneDrafts[instance.id]||'';}
      try{await connectLoad();}catch(e){s.error='A operação foi concluída, mas não foi possível atualizar a lista: '+(e instanceof Error?e.message:String(e));}
    }
    async function connectCreate():Promise<void>{await run(async()=>{s.connectOperation={instanceId:'new',kind:'create'};try{
      const result=await PigeAPI.post<ConnectQrResult>(base()+'/connect/instances',{label:s.connectLabel,phone:s.connectCreatePhone,primary:s.connectPrimary});
      if(!result.instance?.id)throw new Error('A instância foi criada, mas a resposta não trouxe seu identificador. Atualize a lista antes de tentar novamente.');
      applyConnectQr(result,result.instance.id,'create');s.connectLabel='';s.connectCreatePhone='';s.connectPrimary=false;
      await refreshConnectAfterOperation(result.instance);
      s.notice=s.connectQr.connected?'Instância criada e conectada ao WhatsApp.':s.connectQr.pending?'Instância criada. Gere o QR Code ou obtenha o código de pareamento para conectar o WhatsApp.':'Instância criada. Use o QR Code ou o código de pareamento exibido abaixo.';
    }finally{s.connectOperation={instanceId:'',kind:''};}});}
    async function connectSync(instance:ConnectInstance):Promise<void>{await run(async()=>{const result=await PigeAPI.post<ConnectQrResult>(base()+'/connect/instances/'+instance.id+'/sync',{});if(result.qrcode&&(result.qrcode.base64||result.qrcode.code||result.qrcode.pairingCode))applyConnectQr(result,instance.id,'qr');if(result.instance?.connection_state==='open')clearConnectQr(instance.id);await refreshConnectAfterOperation(result.instance);s.notice='Estado da instância consultado.';});}
    async function connectQr(instance:ConnectInstance):Promise<void>{await run(async()=>{s.connectOperation={instanceId:instance.id,kind:'qr'};clearConnectQr(instance.id);try{
      const result=await PigeAPI.post<ConnectQrResult>(base()+'/connect/instances/'+instance.id+'/qr',{});
      applyConnectQr(result,instance.id,'qr');await refreshConnectAfterOperation(result.instance);
      s.notice=s.connectQr.connected?'WhatsApp já conectado nesta instância.':s.connectQr.pending?(s.connectQr.code?'O provedor devolveu somente o texto do QR, sem imagem para escanear. Aguarde e tente novamente.':'Ainda não há QR Code disponível. Aguarde alguns instantes e tente novamente.'):'QR Code pronto para esta instância.';
    }finally{s.connectOperation={instanceId:'',kind:''};}});}
    async function connectPairingCode(instance:ConnectInstance):Promise<void>{await run(async()=>{s.connectOperation={instanceId:instance.id,kind:'pairing'};clearConnectQr(instance.id);try{
      const result=await PigeAPI.post<ConnectQrResult>(base()+'/connect/instances/'+instance.id+'/pairing-code',{});
      applyConnectQr(result,instance.id,'pairing');await refreshConnectAfterOperation(result.instance);
      s.notice=s.connectQr.connected?'WhatsApp já conectado nesta instância.':s.connectQr.pending?'Ainda não há código de pareamento disponível. Aguarde alguns instantes e tente novamente.':'Código de pareamento pronto para o telefone cadastrado.';
    }finally{s.connectOperation={instanceId:'',kind:''};}});}
    async function connectSavePhone(instance:ConnectInstance):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/connect/instances/'+instance.id+'/phone',{number:s.connectPhoneDrafts[instance.id]||''});await connectLoad();s.notice='Telefone da instância atualizado.';});}
    async function connectLogout(instance:ConnectInstance):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/connect/instances/'+instance.id+'/logout',{});clearConnectQr(instance.id);await connectLoad();s.notice='Instância deslogada. O cadastro remoto foi preservado.';});}
    async function connectDelete(instance:ConnectInstance):Promise<void>{
      await run(async()=>{
        const remote=instance.managed_by_pige360;
        const message=remote?'A instância '+instance.name+' também será excluída no provedor de WhatsApp.':'A instância '+instance.name+' será desvinculada desta instalação e continuará disponível no provedor de WhatsApp.';
        const accepted=await PigeDialogs.confirm(message,{
          title:remote?'Excluir instância do WhatsApp?':'Desvincular instância do WhatsApp?',
          confirmLabel:remote?'Excluir instância':'Desvincular',destructive:true
        });
        if(!accepted || !active)return;
        const result=await PigeAPI.request<{remote_deleted?:boolean}>(base()+'/connect/instances/'+instance.id,{method:'DELETE'});
        clearConnectQr(instance.id);await connectLoad();
        s.notice=result.remote_deleted?'Instância criada pelo PIGE360 excluída do provedor de WhatsApp.':'Vínculo local removido; a instância preexistente foi preservada no provedor de WhatsApp.';
      });
    }
    async function connectTest():Promise<void>{await run(async()=>{const result=await PigeAPI.post<{message:string}>(base()+'/connect/test',{});s.notice=result.message;});}
    async function connectRetry(job:ConnectJob):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/connect/jobs/'+job.id+'/retry',{reason:s.reason});await connectJobs();s.notice='Mensagem devolvida à fila do WhatsApp.';});}
    async function loadCampaigns():Promise<void>{
      const [readiness,campaigns,groups,templates,fields,years,units]=await Promise.all([
      PigeAPI.request<typeof s.readiness>(base()+'/admission-readiness'),PigeAPI.request<Campaign[]>(base()+'/admission-campaigns'),
      can('admissions.manage')&&can('academic.read')?PigeAPI.request<PigeAPI.Row[]>(base()+'/class-groups'):Promise.resolve([]),
      can('documents.read')?PigeAPI.request<{items:ContractTemplate[]}>(base()+'/document-templates?include_inactive=true'):Promise.resolve({items:[]}),
      can('documents.read')?PigeAPI.request<{fields:typeof s.contractFields}>(base()+'/document-templates/fields'):Promise.resolve({fields:[]}),
      can('academic.read')?PigeAPI.request<PigeAPI.Row[]>(base()+'/academic-years'):Promise.resolve([]),
      can('academic.read')?PigeAPI.request<PigeAPI.Row[]>(base()+'/units'):Promise.resolve([])]);
      s.readiness=readiness;s.campaigns=campaigns;s.groups=groups;s.contractTemplates=templates.items;s.contractFields=fields.fields;s.campaignYears=years;s.campaignUnits=units;
    }
    async function load():Promise<void>{if(props.page==='online'){
      const [list,catalog]=await Promise.allSettled([queue(),loadCampaigns()]);
      if(list.status==='rejected')throw list.reason;
      if(catalog.status==='rejected')throw catalog.reason;
    }else if(props.page==='banking'&&can('banking.read')){await Promise.all([bankList(),bankHealth()]);}else if(props.page==='banking'){return;}else if(props.page==='connect'){await connectLoad();}else{await Promise.all([refreshBankAccount(),loadBridge()]);}}
    async function refreshBankAccount():Promise<void>{
      s.connections=await PigeAPI.request<PigeOnline.Connection[]>(base()+'/integrations');
      await Promise.all([jobs(),bankHealth()]);
    }
    async function loadBridge():Promise<void>{const [configuration,requests]=await Promise.all([PigeAPI.request<{configuration:BridgeConfig|null;message:string}>(base()+'/crm-bridge/configuration'),PigeAPI.request<{items:BridgeRequest[]}>(base()+'/crm-bridge/requests')]);if(configuration.configuration)s.bridgeConfig=configuration.configuration;s.bridgeMessage=configuration.message;s.bridgeRequests=requests.items;const external=await PigeAPI.request<{items:BridgeExternal[]}>(base()+'/crm-bridge/charges');s.bridgeExternal=external.items;}
    async function saveBridge():Promise<void>{await run(async()=>{const {id,secret_configured,...data}=s.bridgeConfig;await PigeAPI.request(base()+'/crm-bridge/configuration',{method:'PUT',body:JSON.stringify({...data,secret:s.bridgeSecret})});s.bridgeSecret='';await loadBridge();s.notice='Configuração da ponte salva. Cobranças nativas permanecem independentes.';});}
    async function testBridge():Promise<void>{await run(async()=>{const result=await PigeAPI.post<{message:string}>(base()+'/crm-bridge/connection-test',{});s.notice=result.message;});}
    async function issueExternal():Promise<void>{await run(async()=>{const payer=Number(s.bridgePayer);if(!Number.isSafeInteger(payer)||payer<1)throw new Error('Informe o ID existente conforme o provedor: cliente da fatura para BB, vínculo do pagador para Asaas.');await PigeAPI.post(base()+'/crm-bridge/charges',{invoice_request_id:s.bridgeInvoice,payer_id:payer,billing_type:s.bridgeBilling,provider:s.bridgeProvider,...(s.bridgeProvider==='banco_brasil'?{bb_title:s.bridgeBB}:{})});await loadBridge();s.notice='Emissão externa enfileirada uma única vez; resultado incerto não é reenviado automaticamente.';});}
    async function externalCommand(row:BridgeExternal,action:string):Promise<void>{await run(async()=>{const data=action==='sync'?{recovery_id:row.provider==='banco_brasil'?'':s.bridgeRecovery[row.id]||''}:action==='reconcile'?{proof_id:row.receipt.proof_id}:{};if(action==='reconcile'){
        const accepted=await PigeDialogs.confirm('O CRM registrará o recebimento integral comprovado por esta prova. A cobrança e a matrícula no PIGE permanecem como estão.',{title:'Registrar recebimento no CRM?',confirmLabel:'Registrar recebimento'});
        if(!accepted || !active)return;
      }const result=await PigeAPI.post<BridgeExternal>(base()+'/crm-bridge/charges/'+row.id+'/'+action,data);await loadBridge();s.notice=result.last_command.status==='confirmed'?'Comando confirmado pelo CRM; PIGE não alterou pagamento ou matrícula.':'Resultado não confirmado. Consulte o estado antes de qualquer nova ação; não haverá repetição automática.';});}
    async function queueBridge():Promise<void>{await run(async()=>{if(!s.bridgeConfig.id)throw new Error('Configure a ponte antes de solicitar.');const client=Number(s.bridgeClient);if(!Number.isSafeInteger(client)||client<1||client>2147483647)throw new Error('Informe o ID do cliente existente no CRM para esta cobrança.');await PigeAPI.post(base()+'/crm-bridge/invoices',{charge_id:s.bridgeCharge,connection_id:s.bridgeConfig.id,client_id:client});s.bridgeCharge='';s.bridgeClient='';await loadBridge();s.notice='Fatura local CRM solicitada. Não emite boleto/Pix nem efetua baixa acadêmica.';});}
    async function statusBridge(row:BridgeRequest):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/crm-bridge/requests/'+row.id+'/invoice-status',{});await loadBridge();s.notice='Estado remoto consultado sem emitir, reenviar ou baixar cobrança.';});}
    async function retryBridge(row:BridgeRequest):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/crm-bridge/requests/'+row.id+'/reconcile',{});await loadBridge();s.notice='Reenvio do mesmo evento solicitado para conciliação.';});}
    async function search():Promise<void>{if(props.page==='online')return searchAdmissions();s.page=1;await run(bankList);}
    async function paginate(n:number):Promise<void>{if(props.page==='online')return queuePage(n);s.page+=n;await run(bankList);}
    async function paginateJobs(n:number):Promise<void>{s.jobPage+=n;await run(jobs);}
    function campaignSlug():void{if(!s.campaignForm.id&&!s.campaignForm.slug)s.campaignForm.slug=s.campaignForm.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,80).replace(/^-|-$/g,'');}
    function campaignGroupLabel(group:PigeAPI.Row):string{
      const unit=group.unit_name||s.campaignUnits.find(item=>item.id===group.unit_id)?.name;
      return [group.name,group.grade_name,group.shift_name,unit].filter(Boolean).join(' · ');
    }
    function normalized(value:string):string{
      return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
    }
    function campaignsForYear(year:string):Campaign[]{
      if(!year)return s.campaigns;
      return s.campaigns.filter(c=>c.academic_year_id===year||(!c.academic_year_id&&
        s.groups.some(g=>g.academic_year_id===year&&c.class_group_ids.includes(g.id))));
    }
    function matchingCampaigns():Campaign[]{
      const query=normalized(admissions.campaignSearch);
      return campaignsForYear(admissions.applied.academic_year_id).filter(c=>normalized(c.title+' '+c.slug).includes(query));
    }
    function campaignGroups():PigeAPI.Row[]{
      const year=campaignYearId();
      if(!s.campaignYears.some(y=>y.id===year && y.status==='active'))return [];
      return s.groups.filter(g=>g.academic_year_id===year && g.active!==false &&
        !s.campaignUnits.some(unit=>unit.id===g.unit_id && unit.active===false));
    }
    function visibleGroups():PigeAPI.Row[]{
      const query=normalized(admissions.groupSearch);
      return campaignGroups().filter(g=>normalized(campaignGroupLabel(g)).includes(query));
    }
    function unavailableGroupIds():string[]{
      if(!can('academic.read'))return [];
      const eligible=new Set(campaignGroups().map(g=>g.id));
      return s.campaignForm.class_group_ids.filter(id=>!eligible.has(id));
    }
    function removeUnavailableGroups():void{
      const invalid=new Set(unavailableGroupIds());
      s.campaignForm.class_group_ids=s.campaignForm.class_group_ids.filter(id=>!invalid.has(id));
    }
    function chooseVisibleGroups(select:boolean):void{
      const visible=new Set(visibleGroups().map(g=>g.id));
      const current=s.campaignForm.class_group_ids;
      const next=select?[...new Set([...current,...visible])]:current.filter(id=>!visible.has(id));
      if(next.length>100){admissions.groupError='Cada processo aceita até 100 turmas. Refine a pesquisa antes de selecionar.';return;}
      admissions.groupError='';s.error='';s.campaignForm.class_group_ids=next;
    }
    function templateMismatch():boolean {
      const id=s.campaignForm.contract_template_id;
      return Boolean(id && can('documents.read') && !eligibleContractTemplates().some(t=>t.id===id));
    }
    function termsMismatch():boolean{
      const form=s.campaignForm;
      return Boolean(form.id && form.privacy_notice.trim()!==initialCampaign.privacy_notice.trim() &&
        form.terms_version.trim()===initialCampaign.terms_version.trim());
    }
    function publicationHint():string{
      const form=s.campaignForm,today=s.readiness?.server_date;
      if(!form.active)return 'O processo ficará fora do portal para novas inscrições.';
      if(!today||!form.opens_on||!form.closes_on||form.opens_on>form.closes_on)return 'Confira o período de inscrição.';
      if(form.closes_on<today)return 'O prazo já terminou. Publicar não reabre as inscrições.';
      if(form.opens_on>today)return 'Abertura prevista para '+PigeOnline.date(form.opens_on)+'.';
      return 'Dentro do prazo. Confira a disponibilidade após salvar.';
    }
    function admissionActions():{value:string;label:string}[]{
      const status=s.selected?.status||'';
      return [{value:'review',label:'Iniciar análise',from:['submitted','waitlisted']},{value:'request_changes',label:'Solicitar correção',from:['submitted','under_review','waitlisted']},{value:'waitlist',label:'Colocar na lista de espera',from:['submitted','under_review']},{value:'reject',label:'Indeferir inscrição',from:['submitted','under_review','waitlisted','changes_requested']},{value:'withdraw',label:'Registrar desistência',from:['draft','submitted','under_review','waitlisted','changes_requested']}].filter(item=>item.from.includes(status));
    }
    let accountRequest=0;
    async function loadFeeAccounts():Promise<void>{
      const request=++accountRequest;
      admissions.feeLoading=true;s.feeAccountsError=false;s.feeAccounts=[];
      const school=base();
      try{
        const result=await PigeAPI.request<{items:typeof s.feeAccounts}>(school+'/admission-fee-accounts');
        if(active&&base()===school&&request===accountRequest)s.feeAccounts=result.items;
      }catch{if(active&&base()===school&&request===accountRequest)s.feeAccountsError=true;}
      finally{if(request===accountRequest)admissions.feeLoading=false;}
    }
    function beginCampaign():void{
      s.tab='campaigns';s.notice='';s.error='';
      initialCampaign={...s.campaignForm,class_group_ids:[...s.campaignForm.class_group_ids]};
      previousGroups.clear();selectedYear=campaignYearId();admissions.groupSearch='';admissions.groupError='';
      s.editingCampaign=true;
      revealAdmissions('.admissions-editor');
      void loadFeeAccounts();
    }
    async function closeCampaign():Promise<void>{
      await run(async()=>{
        if(campaignDirty()&&!await PigeDialogs.confirm('Os dados alterados neste processo ainda não foram salvos.',
          {title:'Descartar alterações do processo?',confirmLabel:'Descartar e voltar',cancelLabel:'Continuar editando',destructive:true}))return;
        if(active)s.editingCampaign=false;
      });
    }
    function newCampaign():void{
      if(!can('admissions.manage')||s.editingCampaign)return;
      s.campaignForm=emptyCampaign();
      const year=admissions.applied.academic_year_id;
      if(year&&s.campaignYears.some(y=>y.id===year&&y.status==='active'))s.campaignForm.academic_year_id=year;
      if(s.readiness?.server_date)s.campaignForm.opens_on=s.readiness.server_date;
      beginCampaign();
    }
    function editCampaign(c:Campaign):void{if(!can('admissions.manage')||s.editingCampaign)return;const {id,version,slug,title,instructions,privacy_notice,terms_version,class_group_ids,opens_on,closes_on,active,show_student_portal_button,require_verified_contact,require_documents,require_payment_before_enrollment,payment_reservation_hours,contract_template_id}=c;s.campaignForm={fee_enabled:!!c.fee_enabled,fee_amount:c.fee_amount||'',fee_billing_type:c.fee_billing_type||'PIX',fee_connection_id:c.fee_connection_id||'',fee_due_days:c.fee_due_days??3,academic_year_id:c.academic_year_id||str(s.groups.find(g=>class_group_ids.includes(g.id))?.academic_year_id),id,version,slug,title,instructions,privacy_notice,terms_version,class_group_ids:[...class_group_ids],opens_on,closes_on,active,show_student_portal_button,require_verified_contact,require_documents,require_payment_before_enrollment,payment_reservation_hours:payment_reservation_hours||null,contract_template_id:contract_template_id||''};beginCampaign();}
    async function saveCampaign():Promise<void>{await run(async()=>{
      if(!can('admissions.manage')||!s.editingCampaign)return;
      const {id,version,...data}=s.campaignForm;
      if(!data.class_group_ids.length)throw new Error('Selecione pelo menos uma turma para o processo.');
      if(!campaignYearId())throw new Error('Selecione turmas de um único ano letivo.');
      if(data.class_group_ids.length>100)throw new Error('Cada processo aceita até 100 turmas.');
      if(unavailableGroupIds().length)throw new Error('Revise as turmas indisponíveis antes de salvar.');
      if(termsMismatch())throw new Error('Atualize a versão dos termos ao alterar o aviso de privacidade.');
      if(data.closes_on<data.opens_on)throw new Error('O encerramento deve ser igual ou posterior ao início.');
      if(templateMismatch())throw new Error('Selecione um contrato ativo que exige assinatura e seja válido para o ano letivo das turmas.');
      if(data.require_payment_before_enrollment&&!data.payment_reservation_hours)throw new Error('Defina o prazo de reserva para pagamento em horas.');
      if(data.fee_enabled && (!data.fee_connection_id || !Number.isFinite(Number(data.fee_amount)) || Number(data.fee_amount)<5))throw new Error('Selecione a conta do processo e informe uma taxa de pelo menos R$ 5,00.');
      if(data.fee_enabled && (admissions.feeLoading||!s.feeAccounts.some(account=>account.id===data.fee_connection_id)))throw new Error('Confira a conta da taxa de inscrição antes de salvar.');
      const payload={...data,fee_amount:data.fee_enabled?String(data.fee_amount):null,fee_connection_id:data.fee_enabled?data.fee_connection_id:null,contract_template_id:data.contract_template_id||null};
      if(id)await PigeAPI.patch(base()+'/admission-campaigns/'+id,{...payload,version});else await PigeAPI.post(base()+'/admission-campaigns',payload);
      s.editingCampaign=false;admissions.campaignSearch='';
      s.notice=data.active?'Processo salvo e publicado. '+publicationHint():'Processo salvo como rascunho. Publique quando estiver pronto para receber inscrições.';
      await loadCampaigns();
    });}
    const reviewPresets=[{label:'Iniciar conferência',text:'Inscrição recebida para conferência dos dados, documentos e vínculos informados.'},{label:'Solicitar documento legível',text:'Solicitamos o reenvio do documento indicado em imagem completa e legível, sem cortes ou reflexos. Confira as pendências no portal.'},{label:'Solicitar correção cadastral',text:'Solicitamos a revisão dos dados indicados pela Secretaria e a confirmação das informações conforme os documentos oficiais.'},{label:'Lista de espera',text:'Inscrição mantida em lista de espera. A família será informada pelo portal quando houver nova atualização sobre a vaga.'},{label:'Documentação conferida',text:'Documento conferido pela Secretaria, com dados legíveis e compatíveis com a finalidade solicitada.'},{label:'Documento recusado',text:'O documento apresentado não permite concluir a conferência. Consulte a orientação da Secretaria e envie uma nova versão.'},{label:'Aprovação após conferência',text:'Identidade, documentos e legitimidade dos vínculos conferidos pela Secretaria. Inscrição aprovada para preparação da matrícula.'},{label:'Efetivação após conferência',text:'Requisitos da matrícula conferidos pela Secretaria. Solicitada a efetivação e a emissão do comprovante.'},{label:'Desistência informada',text:'Desistência informada pelo responsável e registrada pela Secretaria para encerramento da inscrição.'}];
    async function useReviewPreset():Promise<void>{
      const preset=reviewPresets.find(item=>item.label===s.reviewPreset);
      if(!preset)return;
      await run(async()=>{
        if(s.reason && !await PigeDialogs.confirm('O texto do modelo substituirá a justificativa que você preencheu.',{title:'Substituir a justificativa?',confirmLabel:'Usar modelo',cancelLabel:'Manter texto',destructive:true}))return;
        if(active)s.reason=preset.text;
      });
    }
    async function loadMatches():Promise<void>{if(!s.selected||!can('students.read')||!can('people.read'))return;try{const result=await PigeAPI.request<{students:{items:PigeAPI.Student[];truncated:boolean};guardians:{items:PigeAPI.Row[];truncated:boolean};warnings:string[];notice:string}>(base()+'/admissions/'+s.selected.id+'/matches?'+new URLSearchParams({student_q:s.studentMatchQ,guardian_q:s.guardianMatchQ}));s.studentMatches=result.students.items;s.guardianMatches=result.guardians.items;s.matchWarnings=result.warnings;s.matchNotice=result.notice;s.matchTruncated=result.students.truncated||result.guardians.truncated;s.matchError='';}catch(e){s.matchError=e instanceof Error?e.message:String(e);}}
    function contractChanged(previous:Admission|null,current:Admission):boolean{
      return previous?.contract?.template_id!==current.contract?.template_id || previous?.contract?.template_version!==current.contract?.template_version || previous?.contract?.issue_revision!==current.contract?.issue_revision || previous?.contract_correction_open!==current.contract_correction_open;
    }
    async function openAdmission(id:string,fetched?:Admission,revisionConfirmed=false):Promise<boolean>{
      if(!active)return false;
      const previous=s.selected,changed=previous?.id!==id;
      if(changed && s.contractDraftDirty && !await PigeDialogs.confirm(
        'Os preenchimentos ainda não salvos do contrato serão descartados ao abrir a outra inscrição.',
        {title:'Trocar de inscrição?',confirmLabel:'Trocar inscrição',cancelLabel:'Continuar editando',destructive:true}
      ))return false;
      if(!active)return false;
      const current=fetched || await PigeAPI.request<Admission>(base()+'/admissions/'+id);
      if(!active)return false;
      const newRevision=contractChanged(previous,current);
      if(!changed && newRevision && !revisionConfirmed && s.contractDraftDirty && !await PigeDialogs.confirm(
        'A revisão vinculada mudou. Carregar a nova revisão descartará os preenchimentos que ainda não foram salvos.',
        {title:'Carregar a nova revisão?',confirmLabel:'Carregar revisão',cancelLabel:'Continuar editando',destructive:true}
      ))return false;
      if(!active)return false;
      if(changed){s.admissionReopenReason='';s.contractReopenReason='';s.reason='';s.message='';s.internal=false;s.matchQ='';s.studentMatchQ='';s.guardianMatchQ='';s.reviewPreset='';}
      s.selected=current;s.identity=false;s.studentMatches=[];s.guardianMatches=[];s.existingStudent='';s.existingGuardian='';s.financialPerson='';s.eligiblePayers=[];s.matchError='';s.matchWarnings=[];s.matchNotice='';s.matchTruncated=false;
      s.contractTargetId=current.contract?.template_id||'';s.contractChangeReason='';
      if(changed || newRevision){
        s.contractPreview=null;s.confirmFrozenWithoutValues=false;s.contractValues={};s.contractPreviewStale=false;s.contractDraftKey='';s.contractDraftVersion=0;s.contractDraftIssueRevision=current.contract?.issue_revision||1;s.contractDraftDirty=false;
        s.admissionStage=current.status==='approved'?(current.contract?.required?'contract':'finalize'):current.status==='enrolled'?'finalize':'documents';
      }
      await loadMatches();
      s.charges=can('banking.read')?(await PigeAPI.request<PigeOnline.Page<Charge>>(base()+'/bank-charges?admission_id='+id)).items:[];
      if(!admissionActions().some(item=>item.value===s.action))s.action=admissionActions()[0]?.value||'';
      await refreshEnrollmentReadiness();
      return true;
    }
    async function view(id:string):Promise<void>{await run(async()=>{await openAdmission(id);});if(s.selected&&!s.error)revealAdmissions('.admission-workspace');}
    async function action():Promise<void>{await run(async()=>{const a=s.selected;if(!a)return;await PigeAPI.post(base()+'/admissions/'+a.id+'/actions',{version:a.version,action:s.action,reason:s.reason});await openAdmission(a.id);await queue();s.reason='';});}
    async function match():Promise<void>{await run(async()=>{s.existingStudent='';s.existingGuardian='';s.financialPerson='';s.eligiblePayers=[];await loadMatches();});}
    async function loadEligiblePayers():Promise<void>{
      const id=s.existingStudent,admission=s.selected?.id;
      s.financialPerson='';s.eligiblePayers=[];
      if(!id)return;
      try{
        const result=await PigeAPI.request<{guardians:{active:boolean;financial:boolean;person:{id:string;name:string;active:boolean}}[]}>(base()+'/students/'+id);
        if(id===s.existingStudent&&admission===s.selected?.id)s.eligiblePayers=result.guardians.filter(link=>link.active&&link.financial&&link.person.active).map(link=>link.person);
      }catch(e){if(id===s.existingStudent&&admission===s.selected?.id)s.matchError=e instanceof Error?e.message:String(e);}
    }
    async function approve():Promise<void>{await run(async()=>{const a=s.selected;if(!a)return;await PigeAPI.post(base()+'/admissions/'+a.id+'/approve',{version:a.version,reason:s.reason,identity_confirmed:s.identity,existing_student_id:s.existingStudent||null,existing_guardian_id:s.existingGuardian||null,financial_person_id:s.financialPerson||null});await openAdmission(a.id);await queue();s.reason='';s.admissionStage=s.selected?.contract?.required?'contract':'finalize';s.notice=s.selected?.contract?.required?'Inscrição aprovada. Emita o contrato da revisão congelada e aguarde a assinatura do responsável antes de efetivar.':'Inscrição aprovada; matrícula criada como rascunho. Confira documentação e cobrança antes de efetivar.';});}
    async function reviseContract():Promise<void>{await run(async()=>{const a=s.selected,revision=a?.contract.available_template_version;if(!a||!revision||!a.contract.template_id)return;await changeContract(a.contract.template_id,revision,s.contractChangeReason||s.reason);});}
    async function renewReservation():Promise<void>{await run(async()=>{const a=s.selected;if(!a)return;await PigeAPI.post(base()+'/admissions/'+a.id+'/reservation',{version:a.version,reason:s.reason});await openAdmission(a.id);await queue();s.notice='Reserva revista após conferência de vagas.';});}
    async function finalize():Promise<void>{await run(async()=>{const a=s.selected;if(!a)return;if(a.contract?.required&&a.contract.signature_status!=='verified')throw new Error('A assinatura do responsável precisa ser conferida pela Direção antes da efetivação.');await PigeAPI.post(base()+'/admissions/'+a.id+'/finalize',{version:a.version,reason:s.reason});await openAdmission(a.id);await queue();s.reason='';s.notice=a.contract_correction_open?'Correção concluída. O vínculo acadêmico e o comprovante original foram preservados.':'Matrícula efetivada. Comprovante disponível no portal do responsável.';});}
    async function reviewDoc(item:PigeOnline.Attachment,status:string):Promise<void>{await run(async()=>{const a=s.selected;if(!a)return;await PigeAPI.post(base()+`/admissions/${a.id}/attachments/${item.id}/review`,{version:item.version,status,note:s.reason});await openAdmission(a.id);});}
    async function message():Promise<void>{await run(async()=>{if(!s.selected)return;await PigeAPI.post(base()+'/admissions/'+s.selected.id+'/messages',{text:s.message,internal:s.internal});s.message='';await openAdmission(s.selected.id);});}
    async function whatsapp():Promise<void>{await run(async()=>{if(!s.selected)return;await PigeAPI.post(base()+'/connect/messages',{admission_id:s.selected.id,text:s.message,client_key:PigeOnline.newId()});s.message='';s.notice='Envio via WhatsApp enfileirado. Consulte o resultado na fila do WhatsApp.';});}
    async function download(path:string,name:string):Promise<void>{await run(()=>PigeAPI.download(base()+path,name));}
    function newCharge(admissionId=''):void{s.chargeForm={admission_id:admissionId,enrollment_id:'',amount:'',due_on:new Date(Date.now()+7*86400000).toISOString().slice(0,10),description:admissionId?'Matrícula':'Mensalidade',collection_mode:'manual',billing_type:'MANUAL',client_key:PigeOnline.newId(),installment_count:1,use_recurring_card:false,required_for_enrollment:false};s.enrollmentMatches=[];s.chargeOpen=true;s.error='';s.chargeInitial=JSON.stringify(s.chargeForm);if(!s.bankingStatus)void run(bankHealth);}
    async function closeCharge():Promise<void>{
      await run(async()=>{
        if(JSON.stringify(s.chargeForm)!==s.chargeInitial && !await PigeDialogs.confirmDiscard('Os dados preenchidos nesta cobrança serão descartados.'))return;
        if(active)s.chargeOpen=false;
      });
    }
    function chargeTotal():string{
      const amount=Number(s.chargeForm.amount),count=Number(s.chargeForm.installment_count);
      return PigeOnline.money(Number.isFinite(amount*count)?(amount*count).toFixed(2):'0');
    }
    async function findEnrollments():Promise<void>{await run(async()=>{s.enrollmentMatches=(await PigeAPI.request<PigeOnline.Page<PigeAPI.Row>>(base()+'/enrollments?q='+encodeURIComponent(s.enrollmentQ))).items;});}
    function changeCollectionMode():void{s.chargeForm.use_recurring_card=false;s.chargeForm.billing_type=s.chargeForm.collection_mode==='manual'?'MANUAL':'PIX';}
    function chargeMethod(c:Charge):string{return c.collection_mode==='manual'?'Cobrança interna':c.billing_type==='PIX'?'Pix':'Boleto';}
    function chargeStatus(c:Charge):string{return c.collection_mode==='manual'&&c.status==='received_external'?'Recebido manualmente':PigeOnline.label(c.status);}
    const receiptMethods:Record<string,string>={cash:'Dinheiro',pix:'Pix recebido diretamente',transfer:'Transferência',card:'Cartão',other:'Outro'};
    function receiptDate():string{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(type=>parts.find(part=>part.type===type)?.value||'').join('-');}
    async function createCharge():Promise<void>{await run(async()=>{const f=s.chargeForm;const result=await PigeAPI.post<{message:string}>(base()+'/bank-charges',{...f,admission_id:f.admission_id||null,enrollment_id:f.enrollment_id||null,installment_count:Number(f.installment_count)});s.chargeOpen=false;if(props.page==='banking')await bankList();else if(s.selected)await openAdmission(s.selected.id);s.notice=result.message;});}
    async function receiveManualCharge():Promise<void>{await run(async()=>{const charge=s.selectedCharge;if(!charge)return;const updated=await PigeAPI.post<Charge>(base()+'/bank-charges/'+charge.id+'/manual-receipt',{...s.receiptForm,version:charge.version});s.selectedCharge=updated;s.bankEvents=await PigeAPI.request<typeof s.bankEvents>(base()+'/bank-charges/'+charge.id+'/events');if(props.page==='banking')await bankList();else if(s.selected)await openAdmission(s.selected.id);s.notice='Recebimento integral registrado. O comprovante está disponível para impressão.';});}
    async function receiptPdf():Promise<void>{await run(async()=>{if(s.selectedCharge)await PigeAPI.download(base()+'/bank-charges/'+s.selectedCharge.id+'/receipt.pdf','comprovante-de-recebimento.pdf');});}
    async function inspectCharge(c:Charge):Promise<void>{await run(async()=>{const [charge,events]=await Promise.all([PigeAPI.request<Charge>(base()+'/bank-charges/'+c.id),PigeAPI.request<PigeOnline.BankEvent[]>(base()+'/bank-charges/'+c.id+'/events')]);s.selectedCharge=charge;s.bankReason='';s.bankEvents=events;s.receiptForm={amount:charge.amount,paid_on:receiptDate(),payment_method:'cash',reference:'',client_key:PigeOnline.newId()};});}
    async function chargeAction(action:string):Promise<void>{await run(async()=>{const c=s.selectedCharge;if(!c)return;await PigeAPI.post(base()+'/bank-charges/'+c.id+'/'+action,{reason:s.bankReason||(action==='sync'?'Consulta de pagamento solicitada no painel financeiro.':'')});s.selectedCharge=null;if(props.page==='banking')await bankList();else if(s.selected)await openAdmission(s.selected.id);s.notice=c.collection_mode==='manual'&&action==='cancel'?'Cobrança interna cancelada.':action==='authorize-reissue'?'Reemissão autorizada após conferência. Acompanhe a fila.':'Solicitação registrada. Aguarde o processamento e atualize a consulta.';});}
    function configure(provider:string):void{
      s.error='';s.notice='';s.provider=provider;
      const current=connectionFor(provider);
      s.connectionForm={
        version:current?.version,enabled:current?.enabled||false,environment:current?.environment||'sandbox',
        api_key:'',webhook_token:'',config:{...connectConfig(),...current?.config}
      };
      s.editingConnection=true;
    }
    async function closeConnection():Promise<void>{
      if(!active||s.busy)return;
      const form=s.connectionForm;
      const current=connectionFor(s.provider);
      const dirty=form.api_key||form.webhook_token||form.enabled!==(current?.enabled||false)||form.environment!==(current?.environment||'sandbox');
      if(dirty&&!await PigeDialogs.confirmDiscard('As alterações da conta bancária serão descartadas.'))return;
      if(!active||s.busy)return;
      form.api_key='';form.webhook_token='';s.editingConnection=false;s.error='';
    }
    async function saveConnection():Promise<void>{await run(async()=>{const f=s.connectionForm;await PigeAPI.post(base()+'/integrations/'+s.provider,{...f,config:s.provider==='asaas'?{}:f.config});f.api_key='';f.webhook_token='';s.editingConnection=false;await refreshBankAccount();s.notice='Configuração salva. Teste a conexão e ative as atualizações de pagamento.';});}
    async function testConnection(provider:string):Promise<void>{await run(async()=>{const r=await PigeAPI.post<{ok:boolean;code:string;message:string}>(base()+'/integrations/'+provider+'/test',{});await refreshBankAccount();if(!r.ok)throw new Error(bankError(r.code));s.notice=r.message;});}
    async function retry(job:PigeOnline.Job):Promise<void>{await run(async()=>{await PigeAPI.post(base()+'/integration-jobs/'+job.id+'/retry',{reason:s.reason});await jobs();});}
    async function copy(value:string):Promise<void>{await run(async()=>{await navigator.clipboard.writeText(value);s.notice='Copiado.';});}
    const connectionFor=(provider:string)=>s.connections.find(c=>c.provider===provider);
    Vue.onMounted(()=>{void run(load);});
    Vue.onUnmounted(()=>{active=false;if(hasUnsavedChanges===draftDirty)hasUnsavedChanges=()=>false;});
    return {admissions,campaignsForYear,selectAdmissionsTab,queueShortcuts,searchAdmissions,emptyFilters,filterPending,filterActive,filterStatus,campaignQueue,queuePage,availability,
      matchingCampaigns,visibleGroups,unavailableGroupIds,removeUnavailableGroups,chooseVisibleGroups,templateMismatch,termsMismatch,publicationHint,
      bankTabs,clearBankFilters,bankFilterChanged,showConnectJobs,closeConnection,refreshBankAccount,
      campaignDirty,closeCampaign,loadFeeAccounts,profileRows:PigeOnline.profileRows,dialogTarget:Vue.inject<HTMLElement|string>('school-dialog-host','body')||'body',s,props,canReopenAdmission,canReopenAdmissionContract,reopenAdmission,closeAdmission,reloadContractRegistry,openStudentRegistry,contractFieldGroups:PigeContractFields.groups,contractFieldMeta,contractGroupKeys,setContractFieldValue,saveContractDraft,showReadinessStage,refreshAdmissionStatus,reviewPresets,useReviewPreset,saveBridge,testBridge,queueBridge,retryBridge,statusBridge,loadBridge,issueExternal,externalCommand,campaignSlug,campaignGroupLabel,campaignGroups,admissionActions,bankCards,bankPeriod,reconcileBank,bankError,bankOperation,activateBankWebhook,identity:PigeInstitution.state,changeCollectionMode,chargeMethod,chargeStatus,receiptMethods,receiptDate,receiveManualCharge,receiptPdf,closeCharge,chargeTotal,can,str,run,load,search,paginate,paginateJobs,newCampaign,editCampaign,saveCampaign,campaignYearId,changeCampaignYear,eligibleContractTemplates,templateName,selectedContractVersion,canChangeContract,admissionContractTemplates,contractChoiceChanged,reloadContractTemplates,applyContractChoice,downloadContractHistory,contractHistoryPolicy,loadContractHistoryPolicy,setContractHistoryPolicy,removeContractHistory,contractStatus,contractPreviewKeys,contractFieldLabel,contractValue,contractAutomatic,setContractValue,previewFrozenContract,previewFrozenPdf,issueFrozenContract,notifyFrozenContract,downloadSignedContract,view,action,match,approve,loadEligiblePayers,finalize,reviseContract,renewReservation,reviewDoc,message,whatsapp,download,newCharge,findEnrollments,createCharge,inspectCharge,chargeAction,configure,saveConnection,testConnection,retry,copy,connectionFor,jobs,connectTabs,connectStatus,connectTabKeys,connectLoad,connectJobs,connectInventory,connectAdopt,connectAdoptNamed,connectReleaseLegacy,connectPrefer,connectPreferUnit,connectRestart,connectCreate,connectSync,connectQr,connectPairingCode,connectSavePhone,connectLogout,connectDelete,connectTest,connectRetry,clearConnectQr,label:PigeOnline.label,date:PigeOnline.date,dateTime:PigeOnline.dateTime,money:PigeOnline.money,publicURL:PigeOnline.publicURL,safeLink:PigeOnline.safeLink,origin:location.origin,statuses:PigeOnline.statuses};
  }};
}

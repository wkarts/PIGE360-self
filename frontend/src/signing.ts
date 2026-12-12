namespace PigeSigning {
  type Row=PigeAPI.Row;
  type Certificate=Row&{subject:string;expires_at:string;certificate_sha256:string;configured_by:string};
  type QueueItem={template_name?:string;enrollment_number?:string|null;applicant_first?:boolean;document_id:string;student_id:string;student_name:string;enrollment_id:string;kind:string;signature_status:string;file_id:string;created_at:string};
  type Revision=Row&{file_id:string;source:string;sha256:string;signer:string;trust_status:string;created_at:string;validated_at?:string|null;validation_evidence_file_id?:string|null;validation_reference?:string;rejection_reason?:string};
  type Review={applicant_first?:boolean;document_id:string;status:string;file_id:string|null;superseded?:boolean;signature_valid:boolean|null;cryptographic_valid:boolean|null;trust_status:string;revocation_checked?:boolean;signatures:Row[];revisions:Revision[]};
  type Mode='certificate'|'pending-signatures'|'signature-review'|'document';
  type Props={schoolId:string;movementYear?:string;permissions:string[];role:string;mode?:Mode;enrollmentId?:string;issuedId?:string};
  const str=(value:unknown):string=>value==null?'':String(value);
  const date=(value:unknown):string=>{const raw=str(value);return raw?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:raw.length===10?undefined:'short',timeZone:'America/Bahia'}).format(new Date(raw.length===10?raw+'T12:00:00Z':raw)):'—';};
  const statuses:Record<string,string>={unsigned:'Sem assinatura',company_signed:'Assinado pela escola',pending_validation:'Assinatura do responsável em revisão',verified:'Conferido pela Direção',rejected:'Devolvido para correção'};
  const kinds:Record<string,string>={enrollment:'Comprovante de matrícula',declaration:'Declaração escolar',student_record:'Ficha do aluno',template:'Documento personalizado'};
  const areas:Record<Mode,string>={certificate:'Certificados A1','pending-signatures':'Assinaturas pendentes','signature-review':'Conferência de assinaturas',document:'Documentos da matrícula'};
  export const component={props:['schoolId','movementYear','permissions','role','mode','enrollmentId','issuedId'],render:PigeRenders.signing,setup(props:Props){
    const scopeSchoolId=props.schoolId,mode=props.mode||'document';
    const enrollmentId=props.enrollmentId||'',issuedId=props.issuedId||'';
    let alive=true;
    const state=Vue.reactive({
      busy:false,loading:false,error:'',notice:'',query:'',appliedQuery:'',
      alerts:{email_enabled:false,whatsapp_enabled:false,email:'',phone_available:false},
      configured:false,certificate:null as Certificate|null,certificateName:'',certificatePassword:'',
      pending:[] as QueueItem[],pendingTotal:0,offset:0,limit:30,unsigned:[] as QueueItem[],unsignedTotal:0,unsignedOffset:0,
      enrollmentIssued:[] as Row[],review:null as Review|null,reviewTitle:'',
      reportName:'',signerCpf:'',validationReference:'',confirmedReview:false,rejectionReason:''
    });
    let certificateFile:File|null=null,reportFile:File|null=null;
    const base=()=>'/schools/'+scopeSchoolId;
    const isCurrent=()=>alive&&props.schoolId===scopeSchoolId;
    const isMode=(value:Mode)=>mode===value;
    const areaLabel=()=>areas[mode];
    const can=(permission:string)=>props.permissions.includes(permission);
    const canManageA1=()=>can('schools.manage')&&['admin','direction'].includes(props.role);
    const canSign=()=>canManageA1()&&can('documents.generate');
    const canDecide=()=>can('documents.validate')&&['admin','direction'].includes(props.role);
    const certificateExpired=()=>Boolean(state.certificate&&Date.parse(state.certificate.expires_at)<=Date.now());
    const label=(status:unknown)=>statuses[str(status)]||str(status)||'—';
    const kindLabel=(kind:unknown)=>kinds[str(kind)]||'Documento escolar';
    // A instância pertence a uma única escola. Respostas tardias nunca repopulam outra entidade.
    async function request<T>(path:string,options:RequestInit={}):Promise<T>{
      if(!isCurrent())throw new Error('A instituição ativa foi alterada.');
      const result=await PigeAPI.request<T>(base()+path,options);
      if(!isCurrent())throw new Error('A instituição ativa foi alterada.');
      return result;
    }
    async function run(action:()=>Promise<void>):Promise<void>{if(state.busy||!isCurrent())return;state.busy=true;state.error='';state.notice='';try{await action();}catch(error){if(isCurrent())state.error=error instanceof Error?error.message:String(error);}finally{if(isCurrent())state.busy=false;}}
    async function loadCertificate():Promise<void>{if(!canManageA1())return;
      const result=await request<{configured:boolean;certificate:Certificate|null}>('/signing-certificate/a1');
      state.configured=result.configured;state.certificate=result.certificate;
    }
    const inQueue=()=>isMode('pending-signatures')&&can('documents.read')||isMode('signature-review')&&can('documents.validate');
    const queueItems=()=>isMode('pending-signatures')?state.unsigned:state.pending;
    const queueOffset=()=>isMode('pending-signatures')?state.unsignedOffset:state.offset;
    const queueTotal=()=>isMode('pending-signatures')?state.unsignedTotal:state.pendingTotal;
    let queueSerial=0;
    async function fetchQueue(offset:number=queueOffset(),term=state.appliedQuery):Promise<void>{
      if(!inQueue())return;
      const serial=++queueSerial;
      const unsigned=isMode('pending-signatures');
      const params=new URLSearchParams({limit:String(state.limit),offset:String(offset)});
      if(term)params.set('q',term);
      if(props.movementYear)params.set('academic_year_id',props.movementYear);
      const url='/issued-documents/signatures/'+(unsigned?'unsigned':'pending')+'?'+params;
      const result=await request<{items:QueueItem[];total:number}>(url);
      if(serial!==queueSerial)return;
      if(offset>0 && offset>=result.total){
        return fetchQueue(Math.max(0,Math.ceil(result.total/state.limit)-1)*state.limit,term);
      }
      state.appliedQuery=term;
      if(unsigned){
        state.unsigned=result.items;state.unsignedTotal=result.total;state.unsignedOffset=offset;
      }else{
        state.pending=result.items;state.pendingTotal=result.total;state.offset=offset;
      }
    }
    async function loadPending(){if(isMode('signature-review'))await fetchQueue();}
    async function loadUnsigned(){if(isMode('pending-signatures'))await fetchQueue();}
    async function page(delta:number){
      const offset=queueOffset()+delta*state.limit;
      if(offset<0||offset>=queueTotal())return;
      await run(()=>fetchQueue(offset));
    }
    async function searchQueue(clear=false){
      if(clear)state.query='';
      await run(()=>fetchQueue(0,state.query.trim()));
    }
    Vue.watch(()=>props.movementYear,()=>{
      if(!inQueue())return;
      state.unsigned=[];state.pending=[];state.unsignedTotal=state.pendingTotal=0;
      state.unsignedOffset=state.offset=0;
      void fetchQueue(0).catch(error=>{if(isCurrent())state.error=String(error);});
    });
    function closeReview(){
      state.review=null;clearReviewInput();
      void Vue.nextTick(()=>document.getElementById?.('signature-queue-search')?.focus());
    }
    Vue.watch(()=>state.review?.document_id,id=>{
      if(id&&inQueue())void Vue.nextTick(()=>document.getElementById?.('signature-review-heading')?.focus());
    });
    async function signDocument(id:string):Promise<void>{if(!canSign()||!state.configured||certificateExpired())return;
      const item=state.unsigned.find(row=>row.document_id===id);
      if(item)state.reviewTitle=item.student_name+' · '+(item.template_name||kindLabel(item.kind));
      await run(async()=>{await request<{file_id:string}>('/issued-documents/'+id+'/sign/a1',{method:'POST'});await Promise.all([loadUnsigned(),loadEnrollmentIssued()]);await loadReview(id);state.notice='Documento assinado pela escola. O PDF original foi preservado.';});
    }
    async function loadEnrollmentIssued():Promise<void>{if(!isMode('document')||!enrollmentId||!can('documents.read'))return;
      const enrollment=await request<Row>('/enrollments/'+enrollmentId);
      const result=await request<{issued:Row[]}>('/students/'+str(enrollment.student_id)+'/documents');
      state.enrollmentIssued=(result.issued||[]).filter(row=>row.enrollment_id===enrollmentId);
    }
    async function load():Promise<void>{if(!isCurrent())return;state.loading=true;state.error='';try{
      if(isMode('certificate'))await Promise.all([loadCertificate(),loadAlertPreferences()]);
      else if(isMode('pending-signatures'))await Promise.all([loadCertificate(),loadUnsigned()]);
      else if(isMode('signature-review'))await loadPending();
      else {await Promise.all([loadCertificate(),loadEnrollmentIssued()]);if(issuedId)await loadReview(issuedId);}
    }catch(error){if(isCurrent())state.error=error instanceof Error?error.message:String(error);}finally{if(isCurrent())state.loading=false;}}
    function clearReviewInput():void{reportFile=null;state.reportName='';state.signerCpf='';state.validationReference='';state.confirmedReview=false;state.rejectionReason='';}
    async function loadReview(id:string):Promise<void>{if(isMode('certificate')||!can('documents.read'))return;
      state.review=null;clearReviewInput();
      const item=state.pending.find(row=>row.document_id===id)||state.unsigned.find(row=>row.document_id===id);
      const document=state.enrollmentIssued.find(row=>row.id===id);
      if(item)state.reviewTitle=item.student_name+' · '+(item.template_name||kindLabel(item.kind));
      else if(document||!inQueue())state.reviewTitle=str(document?.template_name)||kindLabel(document?.kind);
      state.review=await request<Review>('/issued-documents/'+id+'/signatures');
    }
    async function openReview(id:string):Promise<void>{await run(()=>loadReview(id));}
    function certificateChanged(event:Event):void{certificateFile=(event.target as HTMLInputElement).files?.[0]||null;state.certificateName=certificateFile?.name||'';}
    function clearCertificateInput():void{certificateFile=null;state.certificateName='';state.certificatePassword='';const input=(isCurrent()?document.getElementById('a1-certificate-file'):null) as HTMLInputElement|null;if(input)input.value='';}
    async function saveCertificate():Promise<void>{if(!isMode('certificate')||!canManageA1()||!isCurrent())return;const file=certificateFile,password=state.certificatePassword;
      if(!file||!/\.(pfx|p12)$/i.test(file.name)||file.size>1024*1024){state.error='Selecione um certificado A1 P12/PFX de até 1 MB.';state.certificatePassword='';return;}
      if(!password){state.error='Informe a senha do certificado A1.';return;}
      await run(async()=>{const form=new FormData();form.append('file',file);form.append('password',password);
        const saved=await request<Certificate>('/signing-certificate/a1',{method:'PUT',body:form});
        state.certificate=saved;state.configured=true;state.notice='Certificado A1 da instituição configurado.';
      });
      clearCertificateInput();
    }
    async function removeCertificate():Promise<void>{
      if(!isMode('certificate')||!canManageA1()||!state.configured||!state.certificate)return;
      await run(async()=>{
        const fingerprint=state.certificate!.certificate_sha256;
        const approved=await PigeDialogs.confirm('As próximas assinaturas exigirão um novo certificado A1. Os documentos já assinados serão preservados.',
          {title:'Desativar certificado A1?',confirmLabel:'Desativar',cancelLabel:'Manter certificado',destructive:true});
        if(!approved||!isCurrent()||!canManageA1()||!state.configured||!state.certificate||state.certificate.certificate_sha256!==fingerprint)return;
        await request('/signing-certificate/a1',{method:'DELETE'});
        await loadCertificate();
        state.notice='Certificado A1 desativado. Cadastre um certificado válido para realizar novas assinaturas.';
      });
    }
    async function download(fileId:string,name='documento-assinado.pdf'):Promise<void>{await run(()=>PigeAPI.download(base()+'/files/'+fileId+'/download',name));}
    function reportChanged(event:Event):void{reportFile=(event.target as HTMLInputElement).files?.[0]||null;state.reportName=reportFile?.name||'';}
    async function validate():Promise<void>{if(!state.review||!canDecide())return;
      if(!state.confirmedReview){state.error='Confirme que conferiu o PDF e a identidade no VALIDAR/ITI.';return;}
      if(!reportFile||!/\.pdf$/i.test(reportFile.name)){state.error='Anexe o relatório PDF do VALIDAR/ITI.';return;}
      if(state.signerCpf.replace(/\D/g,'').length!==11||!state.validationReference.trim()){state.error='Informe CPF do responsável e a referência da validação.';return;}
      await run(async()=>{
        const id=state.review!.document_id,form=new FormData();form.append('signer_cpf',state.signerCpf.replace(/\D/g,''));form.append('validation_reference',state.validationReference.trim());form.append('report',reportFile!);
        await request('/issued-documents/'+id+'/validate-signature',{method:'POST',body:form});
        clearReviewInput();await Promise.all([loadReview(id),loadPending(),loadEnrollmentIssued()]);state.notice='Conferência registrada. O relatório e a versão assinada foram preservados no histórico.';
      });
    }
    async function reject():Promise<void>{if(!state.review||!canDecide())return;
      if(state.rejectionReason.trim().length<10){state.error='Descreva o motivo da devolução em ao menos 10 caracteres.';return;}
      await run(async()=>{const id=state.review!.document_id,form=new FormData();form.append('reason',state.rejectionReason.trim());
        await request('/issued-documents/'+id+'/reject-signature',{method:'POST',body:form});
        await Promise.all([loadReview(id),loadPending(),loadEnrollmentIssued()]);state.notice='Assinatura devolvida. O responsável poderá reenviar o PDF corrigido.';
      });
    }
    async function loadAlertPreferences():Promise<void>{if(isMode('certificate')&&canManageA1())state.alerts=await request<typeof state.alerts>('/signing-certificate/alert-preferences');}
    async function saveAlertPreferences():Promise<void>{if(!isMode('certificate')||!canManageA1())return;await run(async()=>{state.alerts=await request<typeof state.alerts>('/signing-certificate/alert-preferences',{method:'PUT',body:JSON.stringify({email_enabled:state.alerts.email_enabled,whatsapp_enabled:state.alerts.whatsapp_enabled})});state.notice='Preferências de aviso atualizadas.';});}
    Vue.onMounted(()=>{void load();});
    Vue.onUnmounted(()=>{alive=false;clearCertificateInput();clearReviewInput();state.certificate=null;state.pending=[];state.unsigned=[];state.enrollmentIssued=[];state.review=null;});
    return{state,isCurrent,isMode,areaLabel,saveAlertPreferences,can,canManageA1,canSign,canDecide,certificateExpired,str,date,label,kindLabel,load,loadPending,openReview,loadUnsigned,searchQueue,queueItems,queueTotal,queueOffset,inQueue,closeReview,signDocument,certificateChanged,saveCertificate,removeCertificate,page,download,reportChanged,validate,reject};
  }};
}

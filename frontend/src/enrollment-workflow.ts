namespace PigeEnrollmentWorkflow {
  type Row=PigeAPI.Row;
  type Item={student_id:string;class_group_id:string;financial_person_id:string|null};
  type Plan={preview_hash:string;eligible:number;blocked:number;academic_year:string;effect:string;rows:{index:number;student_name:string;class_name:string;status:string;reason:string;warnings:string[]}[]};
  type Batch={id:string;status:string;created_at:string;payload:{academic_year_id:string;enrolled_on:string;items:Item[];activate:boolean};results:{index:number;student_id:string;status:string;reason:string;enrollment_id?:string;academic_status?:string}[]};
  type Props={schoolId:string;schoolName?:string;movementYear?:string;permissions:string[];role:string};
  export const component={props:['schoolId','schoolName','movementYear','permissions','role'],emits:['resume','new-student','new-person','view-enrollment','changed'],components:{'contracts-panel':PigeContracts.component},render:PigeRenders.enrollmentWorkflow,setup(props:Props,{emit}:{emit:(event:string,id?:string)=>void}){
    const batchLimit=100;
    const emptyFinance=()=>({amount:'',installments:1,due:'',description:'',required:false});
    const emptyLink=()=>({person_id:'',relationship:'',legal:true,financial:true,active:true});
    const emptyReceipt=()=>({amount:'',paid_on:'',payment_method:'pix',reference:'',client_key:''});
    const s=Vue.reactive({
      open:false,busy:false,error:'',notice:'',mode:'single',step:1,historyOpen:false,resultTab:'',ready:false,
      year:'',grade:'',grades:[] as Row[],group:'',date:'',years:[] as Row[],groups:[] as Row[],
      importedOnly:false,q:'',page:1,total:0,students:[] as PigeAPI.Student[],
      selected:[] as {id:string;personId:string;name:string;group:string;financial:string}[],
      guardians:[] as Row[],linked:[] as string[],personQuery:'',persons:[] as Row[],link:emptyLink(),searchedPeople:false,
      plan:null as Plan|null,batches:[] as Batch[],batch:null as Batch|null,key:PigeOnline.newId(),
      finance:emptyFinance(),charges:[] as Row[],financialSaved:false,current:null as Row|null,documents:[] as Row[],
      collectionMode:'manual',billingType:'PIX',receiptCharge:null as Row|null,receipt:emptyReceipt()
    });
    const base=()=>'/schools/'+props.schoolId;
    const can=(permission:string)=>props.permissions.includes(permission);
    let body:HTMLElement|null=null;
    const setBody=(element:HTMLElement|null)=>{body=element;};
    async function run(fn:()=>Promise<void>):Promise<void>{
      if(s.busy||!live)return;
      s.busy=true;s.error='';s.notice='';
      try{await fn();}
      catch(e){s.error=e instanceof Error?e.message:String(e);if(body)body.scrollTop=0;}
      finally{s.busy=false;}
    }
    type ContractState={busy:boolean};
    const contracts=Vue.reactive({state:null as ContractState|null});
    const setContracts=(panel:{state:ContractState}|null)=>{contracts.state=panel?.state??null;};
    const contractBusy=()=>!!contracts.state?.busy;
    const contractDirty=()=>!!body?.querySelector('.contracts[data-workspace-dirty="true"]');
    const dirty=()=>s.open&&(!s.batch?s.selected.length>0:!!s.receiptCharge||
      (!s.financialSaved&&JSON.stringify(s.finance)!==JSON.stringify(emptyFinance())));
    async function close():Promise<void>{
      if(s.busy||contractBusy())return;
      if((dirty()||contractDirty())&&!await PigeDialogs.confirmDiscard('Descartar os dados ainda não salvos no assistente?'))return;
      if(!live||s.busy)return;
      s.open=false;
      // O cadastro auxiliar pode ter recebido o foco depois do acionador original.
      void Vue.nextTick(()=>{if(live&&!s.open)launcher?.focus({preventScroll:true});});
    }
    let launcher:HTMLElement|null=null;
    const setLauncher=(element:HTMLElement|null)=>{launcher=element;};
    function move(step:number):void{
      s.step=step;
      void Vue.nextTick(()=>{
        if(!body||!s.open||!body.getClientRects().length||body.closest('[inert]'))return;
        body.scrollTop=0;
        body.querySelector<HTMLElement>('[data-step-heading]')?.focus({preventScroll:true});
      });
    }
    function advance():void{
      if(s.step===1&&!s.historyOpen&&!s.busy&&s.ready&&s.selected.length)move(2);
    }
    function back():void{
      if(s.busy||s.batch)return;
      if(s.historyOpen){s.historyOpen=false;move(1);return;}
      if(s.step===2||s.step===3){s.plan=null;checked='';s.error='';s.notice='';move(s.step-1);}
    }
    async function showHistory():Promise<void>{
      if(s.busy||s.step!==1)return;
      s.historyOpen=true;move(1);
      await run(history);
    }
    async function resultTab(tab:string):Promise<void>{
      if(s.busy||contractBusy())return;
      if(contractDirty()&&!await PigeDialogs.confirmDiscard('Descartar as alterações não salvas em contratos e fichas?'))return;
      if(!live)return;
      s.resultTab=s.resultTab===tab?'':tab;
      s.error='';s.notice='';
      void Vue.nextTick(()=>body?.querySelector<HTMLElement>('[data-result-panel]')?.focus());
    }
    const yearGroups=()=>s.groups.filter(g=>g.active&&g.academic_year_id===s.year);
    const groups=()=>yearGroups().filter(g=>!s.grade||g.grade_id===s.grade);
    const groupLabel=(g:Row)=>[g.name,g.unit_name,g.shift_name,typeof g.available==='number'?g.available+(g.available===1?' vaga':' vagas'):''].filter(Boolean).join(' · ');
    const enrollment=()=>s.mode==='single'&&s.batch?.payload.items.length===1?s.batch.results.find(r=>r.status==='completed')?.enrollment_id||'':'';
    const payload=()=>({academic_year_id:s.year,enrolled_on:s.date,activate:false,items:s.selected.map(row=>({student_id:row.id,class_group_id:row.group,financial_person_id:row.financial||null}))});
    const selectionKey=()=>JSON.stringify([props.schoolId,s.key,payload()]);
    const selected=(id:string)=>s.selected.some(r=>r.id===id);
    const completed=(batch:Batch)=>batch.results.filter(r=>r.status==='completed').length;
    const pendingCharges=()=>s.charges.filter(c=>c.status==='pending'||c.status==='overdue').length;
    const pendingDocuments=()=>((s.current?.checklist||[]) as Row[]).filter(d=>d.required&&!d.complete).map(d=>d.name).join(', ');
    const canActivate=(row:Row|null)=>can('enrollments.write')&&row?.status==='draft'&&Array.isArray(row.actions)&&row.actions.includes('activate');
    const canReceive=(charge:Row)=>can('banking.write')&&!!enrollment()&&charge.enrollment_id===enrollment()&&charge.collection_mode==='manual'&&['pending','overdue'].includes(String(charge.status));
    function pending():string{
      if(!s.years.some(y=>y.status==='active'))return 'Abra um ano letivo na Estrutura acadêmica antes de matricular.';
      if(!s.years.some(y=>y.status==='active'&&y.id===s.year))return 'Selecione o período de destino.';
      const validGroups=new Set(yearGroups().map(g=>g.id));
      if(!validGroups.size)return 'Este período não tem turmas ativas. Confira a Estrutura acadêmica.';
      if(!s.date)return 'Informe a data da matrícula.';
      if(!s.selected.length)return 'Selecione um aluno para continuar.';
      if(s.selected.length>batchLimit)return 'O limite é de 100 alunos por lote.';
      const missing=s.selected.filter(row=>!validGroups.has(row.group)).length;
      return missing?'Escolha a turma para '+missing+(missing===1?' aluno.':' alunos.'):'';
    }
    function capacityWarnings():string[]{
      const counts=new Map<string,number>();
      for(const row of s.selected)counts.set(row.group,(counts.get(row.group)||0)+1);
      return yearGroups().filter(g=>typeof g.available==='number'&&(counts.get(g.id)||0)>g.available)
        .map(g=>[g.name,g.unit_name,g.shift_name].filter(Boolean).join(' · ')+' — '+counts.get(g.id)+(counts.get(g.id)===1?' selecionado para ':' selecionados para ')+g.available+(g.available===1?' vaga.':' vagas.'));
    }
    let live=true,checked='';
    Vue.onBeforeUnmount(()=>{live=false;});
    function currentEnrollment(){
      const school=props.schoolId,batch=s.batch?.id,studentEnrollment=enrollment();
      return ()=>live && props.schoolId===school && s.batch?.id===batch && enrollment()===studentEnrollment;
    }
    function clearGuardians():void{
      Object.assign(s,{guardians:[],linked:[],personQuery:'',persons:[],link:emptyLink(),searchedPeople:false});
    }
    function resetContext():void{
      clearGuardians();
      Object.assign(s,{open:true,historyOpen:false,resultTab:'',step:1,ready:false,batch:null,plan:null,selected:[],year:'',grade:'',group:'',date:'',
        key:PigeOnline.newId(),q:'',page:1,total:0,importedOnly:false,students:[],years:[],grades:[],groups:[],current:null,documents:[],
        financialSaved:false,charges:[],finance:emptyFinance(),collectionMode:'manual',billingType:'PIX',receiptCharge:null,receipt:emptyReceipt()});
    }
    async function history():Promise<void>{s.batches=(await PigeAPI.request<{items:Batch[]}>(base()+'/enrollment-batches')).items;}
    async function search(page=1):Promise<void>{
      const data=await PigeAPI.request<PigeAPI.Page<PigeAPI.Student>>(base()+'/students?imported_only='+s.importedOnly+'&page_size=15&page='+page+'&q='+encodeURIComponent(s.q.trim()));
      s.students=data.items;s.total=data.total;s.page=page;
    }
    function open():void{
      if(s.open){emit('resume');return;}
      void start('single');
    }
    async function start(mode:string):Promise<void>{
      if(!can('enrollments.write'))return;
      await run(async()=>{
        resetContext();s.mode=mode;checked='';
        const [years,groups,grades]=await Promise.all([PigeAPI.request<Row[]>(base()+'/academic-years'),PigeAPI.request<Row[]>(base()+'/class-groups'),PigeAPI.request<Row[]>(base()+'/grades')]);
        s.years=years;s.groups=groups;s.grades=grades;
        if(props.movementYear&&years.some(year=>year.id===props.movementYear&&year.status==='active'))s.year=props.movementYear;
        await search();s.ready=true;
      });
    }
    function changeYear():void{s.group='';s.grade='';s.plan=null;s.selected.forEach(row=>row.group='');}
    function changeGrade():void{
      s.group='';s.plan=null;
      // No lote, alterar o filtro não apaga destinos já atribuídos individualmente.
      if(s.mode==='single')assignGroup();
    }
    function assignGroup():void{s.selected.forEach(row=>row.group=s.group);s.plan=null;}
    function remove(id:string):void{
      s.selected=s.selected.filter(r=>r.id!==id);s.plan=null;
      if(!s.selected.length)move(1);
      if(s.mode==='single')clearGuardians();
    }
    function add(student:PigeAPI.Student):void{
      s.selected.push({id:student.id,personId:student.person.id,name:student.person.name,group:s.group,financial:''});s.plan=null;
    }
    function selectPage():void{
      if(s.mode!=='batch'||s.busy)return;
      const rows=s.students.filter(student=>!selected(student.id));
      if(s.selected.length+rows.length>batchLimit){s.error='A página excede o limite de 100 alunos. Selecione os alunos individualmente.';return;}
      s.error='';rows.forEach(add);
    }
    async function select(student:PigeAPI.Student):Promise<void>{
      await run(async()=>{
        if(selected(student.id)){remove(student.id);return;}
        if(s.mode==='batch'){
          if(s.selected.length>=batchLimit)throw new Error('O limite é de 100 alunos por lote.');
          add(student);return;
        }
        const detail=await PigeAPI.request<{guardians:Row[]}>(base()+'/students/'+student.id);
        clearGuardians();s.selected=[];add(student);
        s.linked=detail.guardians.map(g=>String(g.person_id));
        s.guardians=detail.guardians.filter(g=>g.financial&&g.active);
        const birth=String(student.person.birth_date||'');
        if(birth&&new Date(birth)<=new Date(new Date().setFullYear(new Date().getFullYear()-18)))s.guardians.push({id:student.person.id,version:student.person.version,person_id:student.person.id,name:'O próprio aluno'});
      });
    }
    async function searchPersons():Promise<void>{
      await run(async()=>{
        s.link.person_id='';s.persons=[];s.searchedPeople=false;
        const data=await PigeAPI.request<{items:Row[]}>(base()+'/persons?entity_kind=individual&page_size=20&q='+encodeURIComponent(s.personQuery.trim()));
        s.persons=data.items.filter(p=>p.id!==s.selected[0]?.personId&&!s.linked.includes(p.id));s.searchedPeople=true;
      });
    }
    async function linkPerson():Promise<void>{
      if(!can('people.write')||s.mode!=='single'||!s.selected.length||!s.persons.some(p=>p.id===s.link.person_id)||s.link.relationship.trim().length<2)return;
      await run(async()=>{
        const link=await PigeAPI.post<Row>(base()+'/students/'+s.selected[0].id+'/guardians',{...s.link});
        if(link.financial)s.guardians.push(link);
        s.linked.push(String(link.person_id));s.plan=null;s.link=emptyLink();s.persons=[];s.personQuery='';s.searchedPeople=false;
        s.notice='Vínculo salvo no cadastro único.'+(link.financial?' Confira a seleção do responsável financeiro.':'');
      });
    }
    async function preview():Promise<void>{
      if(s.step!==2||s.batch||s.historyOpen)return;
      await run(async()=>{
        s.plan=null;
        if(!can('enrollments.write')||pending()){s.error=pending();return;}
        const before=selectionKey();
        const plan=await PigeAPI.post<Plan>(base()+'/enrollment-batches/preview',payload());
        if(!live||before!==selectionKey())return;
        checked=before;s.plan=plan;move(3);
      });
    }
    async function process():Promise<void>{
      if(!s.batch||!can('enrollments.write')||['cancelled','completed'].includes(s.batch.status))return;
      const previous=completed(s.batch);
      try{
        for(let i=0;i<5;i++){
          s.batch=await PigeAPI.post<Batch>(base()+'/enrollment-batches/'+s.batch.id+'/process',{});
          if(!live||s.batch.status==='completed'||s.batch.results.some(r=>r.status==='failed'))break;
        }
      }finally{
        if(live&&completed(s.batch)>previous)emit('changed');
      }
      if(!live)return;
      await hydrate();
    }
    async function confirm():Promise<void>{
      await run(async()=>{
        const plan=s.plan,key=s.key,school=props.schoolId,selection=payload();
        if(s.step!==3||!plan||plan.blocked||!plan.eligible||s.batch||!can('enrollments.write'))return;
        if(checked!==selectionKey()||pending()){s.plan=null;move(2);s.error='A seleção mudou. Simule novamente.';return;}
        const approved=await PigeDialogs.confirm('Confira a seleção de '+plan.eligible+(plan.eligible===1?' matrícula.':' matrículas.')+' Ao confirmar, os vínculos serão criados em preparação.',
          {title:'Criar matrículas em preparação?',confirmLabel:'Criar matrículas'});
        if(!approved||!live||props.schoolId!==school||s.plan!==plan||s.key!==key||checked!==selectionKey()||!can('enrollments.write'))return;
        s.batch=await PigeAPI.post<Batch>(base()+'/enrollment-batches',{...selection,preview_hash:plan.preview_hash,client_key:key});
        move(4);
        if(s.batch.status==='completed'){emit('changed');await hydrate();}
        else await process();
      });
    }
    async function cancelBatch():Promise<void>{
      await run(async()=>{
        const batch=s.batch,current=currentEnrollment();
        if(!batch||!can('enrollments.write'))return;
        const approved=await PigeDialogs.confirm('Matrículas já criadas serão preservadas.',
          {title:'Cancelar os itens pendentes do lote?',confirmLabel:'Cancelar itens pendentes',destructive:true});
        if(!approved||!current()||!can('enrollments.write'))return;
        s.batch=await PigeAPI.post<Batch>(base()+'/enrollment-batches/'+batch.id+'/cancel',{});
      });
    }
    async function exportBatch():Promise<void>{if(s.batch)await run(()=>PigeAPI.download(base()+'/enrollment-batches/'+s.batch!.id+'/result.csv','resultado-matriculas.csv'));}
    async function resume(batch:Batch):Promise<void>{
      if(s.busy||!can('enrollments.write'))return;
      if(dirty()&&!await PigeDialogs.confirmDiscard('Descartar a seleção atual para retomar esta matrícula?'))return;
      await run(async()=>{
        const saved=await PigeAPI.request<Batch>(base()+'/enrollment-batches/'+batch.id);
        if(!live||!can('enrollments.write'))return;
        resetContext();s.batch=saved;s.mode=saved.payload.items.length===1?'single':'batch';move(4);
        await hydrate();
      });
    }
    async function hydrate():Promise<void>{
      const id=enrollment(),current=currentEnrollment();
      if(!id)return;
      const item=await PigeAPI.request<Row>(base()+'/enrollments/'+id);
      if(!current())return;
      s.current=item;
      if(can('banking.read')){
        const charges=await PigeAPI.request<{items:Row[]}>(base()+'/bank-charges?enrollment_id='+id+'&page_size=100');
        if(!current())return;
        s.charges=charges.items;
        const key='enrollment-workflow-'+s.batch!.id;
        const own=s.charges.filter(c=>c.client_key===key||String(c.client_key).startsWith(key+':'));
        s.financialSaved=own.length>0;
        if(own.length){
          const first=own[0];
          s.finance={amount:String(first.amount),due:String(first.due_on),installments:own.length,description:String(first.description),required:Boolean(first.required_for_enrollment)};
          s.collectionMode=String(first.collection_mode);s.billingType=first.billing_type==='BOLETO'?'BOLETO':'PIX';
        }
        if(s.receiptCharge&&!s.charges.some(c=>c.id===s.receiptCharge?.id&&c.version===s.receiptCharge.version&&canReceive(c)))s.receiptCharge=null;
      }
      if(can('documents.read')){
        const documents=await PigeAPI.request<{issued:Row[]}>(base()+'/students/'+item.student_id+'/documents');
        if(current())s.documents=documents.issued.filter(d=>d.enrollment_id===id);
      }
    }
    const canCharge=()=>can('banking.write')&&!!s.current&&!['cancelled','transferred'].includes(String(s.current.status));
    const financePending=()=>s.finance.required&&s.finance.installments>1?'Para exigir quitação antes da efetivação, registre uma cobrança avulsa.':'';
    async function finance():Promise<void>{
      await run(async()=>{
        const id=enrollment(),batch=s.batch,current=currentEnrollment();
        if(!id||!batch)throw new Error('Conclua primeiro a matrícula em preparação.');
        if(!canCharge()||s.financialSaved||financePending())return;
        const mode=s.collectionMode;
        const payload={enrollment_id:id,amount:s.finance.amount,due_on:s.finance.due,description:s.finance.description,
          installment_count:s.finance.installments,required_for_enrollment:s.finance.required,collection_mode:mode,
          billing_type:mode==='manual'?'MANUAL':s.billingType,client_key:'enrollment-workflow-'+batch.id};
        if(mode==='provider'){
          const approved=await PigeDialogs.confirm('Enviar '+payload.installment_count+' parcela(s), total de '+total()+', ao provedor bancário desta escola?',
            {title:'Solicitar cobranças ao provedor',confirmLabel:'Solicitar cobranças'});
          if(!approved||!current()||!canCharge()||s.financialSaved)return;
        }
        const result=await PigeAPI.post<{items:Row[]}>(base()+'/bank-charges',payload);
        if(!current())return;
        s.charges=result.items;s.financialSaved=true;await hydrate();
        s.notice=mode==='manual'?'Obrigações internas registradas como pendentes. Nenhum pagamento foi registrado.':'Solicitação de cobrança registrada. Acompanhe o processamento pelo provedor.';
      });
    }
    function beginReceipt(charge:Row):void{if(!canReceive(charge))return;s.receiptCharge=charge;s.receipt={amount:String(charge.amount),paid_on:'',payment_method:'pix',reference:'',client_key:PigeOnline.newId()};}
    async function receive():Promise<void>{
      await run(async()=>{
        const charge=s.receiptCharge,current=currentEnrollment();
        if(!charge||!canReceive(charge))return;
        const payload={...s.receipt,version:charge.version};
        const approved=await PigeDialogs.confirm('Esta ação registra o pagamento integral da cobrança '+String(charge.description||'selecionada')+'.',
          {title:'Confirmar recebimento integral?',confirmLabel:'Registrar recebimento'});
        if(!approved||!current()||!canReceive(charge)||s.receiptCharge!==charge||charge.version!==payload.version)return;
        await PigeAPI.post(base()+'/bank-charges/'+charge.id+'/manual-receipt',payload);
        if(!current())return;
        s.receiptCharge=null;await hydrate();s.notice='Recebimento registrado. O estado acadêmico e as assinaturas permanecem independentes.';
      });
    }
    function total():string{const match=/^(\d+)(?:\.(\d{1,2}))?$/.exec(s.finance.amount);if(!match||!Number.isInteger(s.finance.installments)||s.finance.installments<1||s.finance.installments>24)return '—';const cents=BigInt(match[1])*100n+BigInt((match[2]||'').padEnd(2,'0'));const value=cents*BigInt(s.finance.installments||1);return 'R$ '+(value/100n).toString()+','+(value%100n).toString().padStart(2,'0');}
    async function activate():Promise<void>{
      await run(async()=>{
        const id=enrollment(),current=currentEnrollment();
        if(!id||!canActivate(s.current))return;
        const approved=await PigeDialogs.confirm('Confira os documentos, o contrato e o financeiro antes de efetivar a matrícula.',
          {title:'Efetivar esta matrícula?',confirmLabel:'Efetivar matrícula'});
        if(!approved||!current()||!can('enrollments.write'))return;
        const path=base()+'/enrollments/'+id;
        const item=await PigeAPI.request<Row>(path);
        if(!current()||!can('enrollments.write'))return;
        if(!canActivate(item)||item.version!==s.current?.version){
          await hydrate();throw new Error('A matrícula mudou. Confira os dados atualizados antes de efetivar.');
        }
        await PigeAPI.post(path+'/movements',{version:item.version,action:'activate',reason:'Revisão explícita do assistente de matrícula manual.'});
        if(!current())return;
        emit('changed');await hydrate();s.notice='Matrícula efetivada após validação dos requisitos.';
      });
    }
    return {s,props,can,open,close,dirty,setLauncher,setBody,setContracts,contractBusy,advance,back,showHistory,resultTab,run,hydrate,batchLimit,groupLabel,pending,capacityWarnings,completed,pendingCharges,pendingDocuments,canActivate,canReceive,canCharge,financePending,
      date:PigeOnline.date,dateTime:PigeOnline.dateTime,money:PigeOnline.money,label:PigeOnline.label,
      viewEnrollment:(id:string)=>emit('view-enrollment',id),selected,selectPage,remove,yearGroups,
      newStudent:()=>emit('new-student'),newPerson:()=>emit('new-person'),searchPersons,linkPerson,groups,enrollment,start,changeYear,changeGrade,assignGroup,search,select,preview,confirm,process,resume,cancelBatch,exportBatch,finance,beginReceipt,receive,total,activate};
  }};
}

namespace PigeAudit {
  type Event={id:string;created_at:string;action:string;entity_type:string;entity_id:string;actor_id:string|null;actor_name:string;request_id:string;ip:string;scope:string;details:Record<string,unknown>};
  type Choices={actions:string[];entities:string[];actors:{id:string;name:string}[]};
  export const component={props:['schoolId'],render:PigeRenders.audit,setup(props:{schoolId:string}){
    const listId='audit-'+Vue.useId();
    function showResults():void{
      if(state.error)return;
      void Vue.nextTick(()=>{
        const heading=document.getElementById(listId);
        heading?.focus({preventScroll:true});
        heading?.scrollIntoView({block:'nearest'});
      });
    }
    const state=Vue.reactive({filtersOpen:false,applied:'',busy:false,error:'',notice:'',rows:[] as Event[],total:0,page:1,action:'',entity:'',entityId:'',actor:'',reference:'',since:'',until:'',selected:null as Event|null,choices:{actions:[],entities:[],actors:[]} as Choices});
    const base=()=>'/schools/'+props.schoolId+'/audit';
    function query():string{const q=new URLSearchParams();for(const[k,v]of Object.entries({action:state.action,entity_type:state.entity,entity_id:state.entityId.trim(),actor_id:state.actor,request_id:state.reference.trim(),since:state.since?new Date(state.since).toISOString():'',until:state.until?new Date(state.until).toISOString():''}))if(v)q.set(k,v);return q.toString();}
    async function run(fn:()=>Promise<void>):Promise<void>{if(state.busy)return;state.busy=true;state.error='';state.notice='';try{await fn();}catch(e){state.error=e instanceof Error?e.message:'Não foi possível consultar a auditoria.';}finally{state.busy=false;}}
    async function rows(page:number,filters:string){
      const r=await PigeAPI.request<{items:Event[];total:number}>(base()+'?'+filters+'&page='+page);
      state.applied=filters;state.page=page;state.selected=null;state.rows=r.items;state.total=r.total;
    }
    async function load(){
      await run(async()=>{
        state.choices=await PigeAPI.request<Choices>(base()+'/options');
        await rows(1,query());
      });
    }
    async function search(){
      await run(()=>rows(1,query()));
      if(!state.error)state.filtersOpen=false;
      showResults();
    }
    async function page(delta:number){
      await run(()=>rows(Math.max(1,state.page+delta),state.applied));
      showResults();
    }
    function recent(days:number){
      const start=new Date();
      start.setDate(start.getDate()-days+1);
      const two=(n:number)=>String(n).padStart(2,'0');
      state.since=start.getFullYear()+'-'+two(start.getMonth()+1)+'-'+two(start.getDate())+'T00:00';
      state.until='';
    }
    const pendingFilters=Vue.computed(()=>state.applied!==query());
    const summary=Vue.computed(()=>{
      const params=new URLSearchParams(state.applied);
      const actor=params.get('actor_id'),action=params.get('action');
      const labels=[
        actor&&(state.choices.actors.find(r=>r.id===actor)?.name||actor),
        action&&actionName(action),
        entityName(params.get('entity_type')||''),
        params.get('entity_id'),params.get('request_id'),
        params.has('since')&&'De '+date(params.get('since')!),
        params.has('until')&&'Até '+date(params.get('until')!)
      ];
      return labels.filter(Boolean).join(' · ');
    });
    function reset():void{Object.assign(state,{action:'',entity:'',entityId:'',actor:'',reference:'',since:'',until:''});}
    async function clear():Promise<void>{reset();await search();}
    async function related(item:Event,kind:string):Promise<void>{reset();if(kind==='record'){state.entity=item.entity_type;state.entityId=item.entity_id;}else{state.reference=item.request_id;}await search();}
    async function download(format:'csv'|'pdf'):Promise<void>{await run(async()=>{await PigeAPI.download(base()+'/export?format='+format+'&'+state.applied,'auditoria-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+format);state.notice='Arquivo de auditoria gerado com os filtros selecionados.';});}
    function investigate(item:Event):void{if(/^[a-f0-9]{24}$/.test(item.request_id)){sessionStorage.setItem('pige-diagnostic-reference',item.request_id);location.hash='#/diagnostics';}}
    const date=(v:string)=>v?new Date(v).toLocaleString('pt-BR'):'—';
    const pretty=(v:unknown)=>JSON.stringify(v,null,2);
    const actionName=(v:string)=>{const parts=v.split('.');const suffix=parts.pop()||v;const labels:Record<string,string>={created:'Criado',updated:'Alterado',deleted:'Excluído',delete:'Excluído',archived:'Arquivado',archive:'Arquivado',restored:'Restaurado',restore:'Restaurado',exported:'Exportado',login:'Acesso',logout:'Saída',viewed:'Consulta',logs_viewed:'Consulta de eventos',cli_exported:'Exportado pelo terminal',applied:'Aplicado',previewed:'Prévia',configured:'Configurado',signed:'Assinado',activated:'Ativado',cancelled:'Cancelado',password_changed:'Senha alterada',connection_test:'Teste de conexão',mailbox_queued:'Caixa solicitada',mailbox_retried:'Nova tentativa',mailbox_credentials_viewed:'Acesso à caixa consultado',saved:'Salvo'};return labels[suffix]||suffix.replace(/_/g,' ');};
    const entityName=(v:string)=>({document_templates:'Modelo de documento',workshop_activities:'Atividade',school_diaries:'Diário escolar',diary_occurrences:'Ocorrência',teachers:'Professor',admissions:'Inscrição',school:'Instituição',company:'Mantenedora',institution:'Instituição',auth:'Acesso',audit:'Auditoria',diagnostics:'Diagnóstico',legacy_import:'Portabilidade',mailcow:'E-mail institucional',persons:'Pessoa',students:'Aluno',enrollments:'Matrícula',schools:'Instituição',users:'Usuário',class_groups:'Turma',academic_years:'Ano letivo',grades:'Série',shifts:'Turno',academic_periods:'Período letivo',curriculum_components:'Componente curricular',teacher_assignments:'Atribuição docente',units:'Unidade',protocols:'Protocolo',files:'Arquivo',issued_documents:'Documento emitido',school_mailboxes:'Caixa de e-mail',mailcow_configs:'Serviço de e-mail',connect_configs:'Comunicação',companies:'Mantenedora'}[v]||v.replace(/_/g,' '));
    function changes(item:Event):{field:string;before:unknown;after:unknown}[]{const before=item.details.before,after=item.details.after;if(!before||!after||typeof before!=='object'||typeof after!=='object'||Array.isArray(before)||Array.isArray(after))return[];const a=before as Record<string,unknown>,b=after as Record<string,unknown>;return[...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).map(field=>({field,before:a[field]??'—',after:b[field]??'—'}));}
    const value=(v:unknown)=>typeof v==='object'?JSON.stringify(v):String(v??'—');
    Vue.onMounted(()=>{void load();});return{state,listId,showResults,load,search,page,clear,recent,summary,pendingFilters,related,download,date,pretty,actionName,entityName,changes,value,investigate};
  }};
}

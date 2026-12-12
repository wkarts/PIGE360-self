namespace PigeDiagnostics {
  type Event={timestamp:string;service:string;level:string;event:string;request_id?:string;job_id?:string;status?:number;route?:string;duration_ms?:number;error_type?:string;code?:string;frames?:unknown[]};
  type Summary={health_status:string;version:string;generated_at:string;installation_slug:string;build:Record<string,unknown>;database:Record<string,unknown>;storage:Record<string,unknown>;configuration:Record<string,unknown>;logging:Record<string,unknown>;services:{service:string;status:string;last_seen:string|null;age_seconds:number|null;limit_seconds:number;action:string;reason:string}[];queues:Record<string,Record<string,number>>;queue_health:Record<string,{waiting_seconds:number|null;expired_leases:number}>;stack:{status:string;observed_at?:string;services:Record<string,string>;details?:Record<string,{restarts:number;oom_killed:boolean;exit_code?:number;reason?:string}>};collection_errors:string[];portal:{school_name:string;ready:boolean;issues:{code:string;message:string}[]}[]};
  type Statistics={levels:Record<string,number>;http_errors:number;recurring:{event:string;code:string;route:string;count:number}[]};
  export const component={render:PigeRenders.diagnostics,setup(){
    const listId='diagnostics-'+Vue.useId();
    function showResults():void{
      if(state.error)return;
      void Vue.nextTick(()=>{
        const heading=document.getElementById(listId);
        heading?.focus({preventScroll:true});
        heading?.scrollIntoView({block:'start'});
      });
    }
    const state=Vue.reactive({filtersOpen:window.innerWidth>600,busy:false,auto:true,refreshError:false,error:'',notice:'',summary:null as Summary|null,rows:[] as Event[],statistics:null as Statistics|null,page:1,total:0,truncated:false,unreadable:0,service:'',level:'',reference:'',since:'',until:'',event:'',code:'',route:'',job:'',minStatus:'',selected:null as Event|null});
    const query=()=>{const q=new URLSearchParams();for(const [k,v] of Object.entries({service:state.service,level:state.level,request_id:state.reference.trim(),since:state.since?new Date(state.since).toISOString():'',until:state.until?new Date(state.until).toISOString():'',event:state.event.trim(),code:state.code.trim(),route:state.route.trim(),job_id:state.job.trim(),min_status:state.minStatus}))if(v)q.set(k,v);return q.toString();};
    async function run(action:()=>Promise<void>):Promise<void>{if(state.busy)return;state.busy=true;state.error='';try{await action();}catch(e){state.error=e instanceof Error?e.message:'Não foi possível consultar o diagnóstico.';}finally{state.busy=false;}}
    async function events():Promise<void>{const r=await PigeAPI.request<{items:Event[];total:number;truncated:boolean;unreadable_records:number;statistics:Statistics}>('/diagnostics/events?'+query()+'&page='+state.page);state.selected=null;state.rows=r.items;state.total=r.total;state.truncated=r.truncated;state.unreadable=r.unreadable_records;state.statistics=r.statistics;}
    let timer:number|undefined;
    let disposed=false;
    let polling=false;
    let revision=0;
    async function poll():Promise<void>{
      if(disposed||polling||state.busy||!state.auto||document.hidden||!state.summary)return;
      polling=true;
      const current=revision;
      try{
        const summary=await PigeAPI.request<Summary>('/diagnostics/health');
        if(!disposed&&current===revision){state.summary=summary;state.refreshError=false;}
      }catch{if(!disposed&&current===revision)state.refreshError=true;}
      finally{polling=false;}
    }
    async function load():Promise<void>{++revision;await run(async()=>{state.summary=await PigeAPI.request<Summary>('/diagnostics/summary');state.refreshError=false;await events();});}
    async function search():Promise<void>{state.page=1;state.selected=null;await run(events);showResults();}
    async function page(delta:number):Promise<void>{const previous=state.page;state.page=Math.max(1,state.page+delta);await run(events);if(state.error)state.page=previous;else showResults();}
    async function download():Promise<void>{await run(async()=>{await PigeAPI.download('/diagnostics/export?'+query(),'diagnostico-'+new Date().toISOString().replace(/[:.]/g,'-')+'.zip');state.notice='Pacote gerado com os filtros selecionados.';});}
    function reset():void{Object.assign(state,{service:'',level:'',reference:'',since:'',until:'',event:'',code:'',route:'',job:'',minStatus:''});}
    async function preset(value:string):Promise<void>{reset();if(value==='errors')state.level='ERROR';if(value==='day'){const d=new Date(Date.now()-86400000);state.since=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}await search();}
    async function correlate(item:Event):Promise<void>{reset();state.reference=item.request_id||'';state.job=state.reference?'':item.job_id||'';await search();}
    async function recurrence(item:{event:string;code:string;route:string}):Promise<void>{state.level='';state.reference='';state.job='';state.event=item.event;state.code=item.code;state.route=item.route;await search();}
    const pretty=(v:unknown)=>JSON.stringify(v,null,2);
    const date=(v:string)=>v?new Date(v).toLocaleString('pt-BR'): 'Não observado';
    const serviceName=(v:string)=>({'app':'Aplicação','worker':'Tarefas automáticas','worker-ocr':'Leitura de documentos'}[v]||v);
    const levelName=(v:string)=>({'INFO':'Informação','WARNING':'Atenção','ERROR':'Erro'}[v]||v);
    const queueName=(v:string)=>({'integrations':'Integrações','communication':'Comunicações','ocr':'Leitura de documentos'}[v]||v);
    const failures=(items:Record<string,number>)=>Object.entries(items).filter(([k])=>['failed','error','dead'].includes(k)).reduce((n,[,v])=>n+v,0);
    const statusName=(key:string)=>({ok:'Operacional',attention:'Requer atenção',critical:'Falha detectada',recent:'Atividade recente',stale:'Sinal vencido',not_observed:'Sem amostra',failed:'Falha registrada',healthy:'Saudável',unhealthy:'Falha na sonda',running:'Em execução · sem sonda',starting:'Inicializando',missing:'Contêiner ausente',restarting:'Reiniciando',paused:'Pausado',exited:'Encerrado',dead:'Inativo',created:'Criado',removing:'Em remoção',unknown:'Indeterminado',unreadable:'Falha de leitura'}[key]||key);
    const badge=(key:string)=>['healthy','recent','ok'].includes(key)?'is-ok':['unhealthy','failed','dead','exited','missing','critical'].includes(key)?'is-error':'is-warning';
    const probeName=(code:string)=>({timeout:'Tempo da sonda esgotado',probe_failed:'A sonda retornou falha',heartbeat_missing:'Sinal de vida ausente',process_missing:'PID do OCR ausente',probe_io_error:'Falha ao ler ou consultar o processo',heartbeat_invalid:'Sinal de vida inválido',clock_mismatch:'Relógio divergente',heartbeat_stale:'Sinal de vida vencido'}[code]||'');
    const duration=(seconds:number)=>seconds<60?seconds+' s':Math.floor(seconds/60)+' min';
    Vue.onUnmounted(()=>{disposed=true;window.clearInterval(timer);});
    Vue.onMounted(()=>{timer=window.setInterval(()=>{void poll();},60000);const reference=sessionStorage.getItem('pige-diagnostic-reference')||'';sessionStorage.removeItem('pige-diagnostic-reference');if(/^[a-f0-9]{24}$/.test(reference)){
        state.reference=reference;
        state.filtersOpen=true;
        void load().then(showResults);
      }else void load();});return {state,listId,showResults,load,search,page,download,pretty,date,reset,preset,correlate,recurrence,serviceName,levelName,queueName,failures,statusName,badge,duration,probeName};
  }};
}

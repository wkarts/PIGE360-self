/** Agenda operacional. Os horários e as solicitações não fazem parte do rascunho do site. */
namespace PigeWebsiteVisits {
  type Status='available'|'pending'|'confirmed'|'cancelled';
  type Delivery='skipped'|'unavailable'|'pending'|'processing'|'retry'|'completed'|'failed'|'uncertain';
  type Action='confirm'|'cancel';
  type Slot={
    id:string; starts_at:string; version:number; status:Status;
    notifications?:Partial<Record<'email'|'whatsapp',Delivery>>;
    request:{name:string;email:string;phone:string;stage:string;consent_at:string}|null;
  };
  type Filter=Status|'active'|'all';
  type Scope={
    school:()=>string;
    transport:(path:string,options?:RequestInit)=>Promise<unknown>;
    formatDate:(date:string,withTime:boolean)=>string;
    localDate:(date:string)=>string;
  };
  const statuses:Record<Status,string>={
    available:'Disponível', pending:'Aguardando confirmação', confirmed:'Confirmada', cancelled:'Cancelado'
  };
  const deliveryLabels:Record<Delivery,string>={
    skipped:'Não enviado', unavailable:'Canal indisponível', pending:'Na fila', processing:'Em processamento',
    retry:'Nova tentativa agendada', completed:'Aceito para envio', failed:'Falha no envio', uncertain:'Envio sem confirmação'
  };
  const pageSize=10;
  export function agenda({school,transport,formatDate,localDate}:Scope){
    const fresh=()=>({
      slots:[] as Slot[], loaded:false, busy:false, adding:false, day:'', time:'', filter:'active' as Filter,
      filterDay:'', page:1, error:'', message:'', now:Date.now()
    });
    const state=Vue.reactive(fresh());
    let epoch=0;
    function reset():void{epoch++;Object.assign(state,fresh());}
    const path=()=>'/schools/'+school()+'/website/visits';
    const phone=(digits:string)=>digits.replace(/^55(\d{2})(\d{4,5})(\d{4})$/,'+55 ($1) $2-$3');
    const date=(slot:Slot)=>formatDate(slot.starts_at,true);
    const today=()=>localDate(new Date().toISOString()).slice(0,10);
    const past=(slot:Slot)=>Date.parse(slot.starts_at)<=state.now;
    const canConfirm=(slot:Slot)=>slot.status==='pending'&&!past(slot);
    const canCancel=(slot:Slot)=>slot.status==='pending'||(slot.status!=='cancelled'&&!past(slot));
    const notification=(slot:Slot,channel:'email'|'whatsapp')=>deliveryLabels[slot.notifications?.[channel]||'skipped'];
    const pendingCount=()=>state.slots.filter(slot=>slot.status==='pending').length;
    const filtered=Vue.computed(()=>{
      const selected=state.slots.filter(slot=>{
        if(state.filterDay&&localDate(slot.starts_at).slice(0,10)!==state.filterDay)return false;
        if(state.filter==='active')return slot.status==='pending'||(slot.status!=='cancelled'&&!past(slot));
        if(state.filter==='available'&&past(slot))return false;
        return state.filter==='all'||slot.status===state.filter;
      });
      return selected.sort((a,b)=>{
        if(state.filter==='active'&&a.status!==b.status){
          if(a.status==='pending')return -1;
          if(b.status==='pending')return 1;
        }
        if(past(a)!==past(b))return past(a)?1:-1;
        return (Date.parse(a.starts_at)-Date.parse(b.starts_at))*(past(a)?-1:1);
      });
    });
    const count=()=>filtered.value.length;
    const pageCount=()=>Math.max(1,Math.ceil(count()/pageSize));
    const rows=()=>filtered.value.slice((state.page-1)*pageSize,state.page*pageSize);
    function clearFilter():void{state.page=1;state.filter='active';state.filterDay='';}
    function start():void{state.day=state.day||today();state.time='';state.adding=true;state.error='';state.message='';}
    async function run(fn:(current:()=>boolean)=>Promise<void>):Promise<void>{
      if(state.busy||!school())return;
      const scope=school(), token=++epoch;
      const current=()=>school()===scope&&epoch===token;
      state.busy=true;state.error='';state.message='';state.now=Date.now();
      try{await fn(current);}
      catch(error){if(current())state.error=error instanceof Error?error.message:String(error);}
      finally{if(current())state.busy=false;}
    }
    async function load():Promise<void>{
      await run(async current=>{
        const result=await transport(path()) as {slots:Slot[]};
        if(!current())return;
        state.slots=result.slots;state.loaded=true;
        state.page=Math.min(state.page,pageCount());
      });
    }
    async function create():Promise<void>{
      if(!state.adding||!school()||state.busy)return;
      const starts_at=state.day+'T'+state.time+':00-03:00';
      if(!Number.isFinite(Date.parse(starts_at))||Date.parse(starts_at)<=Date.now()){
        state.error='Informe uma data e um horário futuros no horário de Brasília.';return;
      }
      await run(async current=>{
        const slot=await transport(path(),{method:'POST',body:JSON.stringify({starts_at})}) as Slot;
        if(!current())return;
        state.slots.push(slot);state.adding=false;state.time='';clearFilter();
        state.page=Math.max(1,Math.floor(filtered.value.findIndex(item=>item.id===slot.id)/pageSize)+1);
        state.message='Horário disponível em '+date(slot)+'.';
      });
    }
    async function change(slot:Slot,action:Action):Promise<void>{
      const eligible=()=>action==='confirm'?canConfirm(slot):canCancel(slot);
      const scope=school(), version=slot.version, token=epoch;
      const valid=()=>scope&&scope===school()&&!state.busy&&epoch===token&&state.slots.some(item=>item.id===slot.id&&item.version===version)&&eligible();
      state.now=Date.now();
      if(!valid())return;
      const label=action==='confirm'?'Confirmar visita':slot.request?'Cancelar visita':'Retirar horário';
      const details=slot.request?' de '+slot.request.name:'';
      const delivery=slot.request&&!past(slot)?' A família será avisada pelos canais configurados, conforme o consentimento informado.':'';
      const accepted=await PigeDialogs.confirm(label+details+' em '+date(slot)+'?'+delivery,
        {title:label,confirmLabel:label,cancelLabel:'Voltar',destructive:action==='cancel'});
      state.now=Date.now();
      if(!accepted||!valid())return;
      await run(async current=>{
        const result=await transport(path()+'/'+slot.id,{method:'POST',body:JSON.stringify({action,version})}) as Slot;
        if(!current())return;
        const index=state.slots.findIndex(item=>item.id===slot.id);
        state.slots.splice(index,1,result);state.page=Math.min(state.page,pageCount());
        state.message=action==='confirm'?'Visita confirmada.':slot.request?'Visita cancelada.':'Horário retirado da agenda.';
      });
    }
    return {state,reset,load,start,create,change,today,date,phone,statuses,past,canConfirm,canCancel,notification,pendingCount,clearFilter,rows,count,pageCount};
  }
}

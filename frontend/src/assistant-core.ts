namespace PigeAssistant {
  export interface Status {enabled:boolean; can_configure:boolean; configured:boolean; version:number|null}
  interface Summary {source:'pige360'; enrollments?:{draft:number;active:number;suspended:number}; documents?:{students_pending:number;documents_pending:number;scanned_students:number;truncated:boolean}}
  interface Preview {amount_cents:number;due_on:string;currency:'BRL';simulated:true;external_write:false}
  type Action='summary'|'charge_preview'|'create_charge';
  interface Operation {id:string;status:string;preview_hash:string;expires_at:number;preview:{payer:string;description:string;amount:string;total_amount:string;due_on:string;installment_count:number;collection_mode:string;billing_type:string};result:{message:string;count:number}|null}
  export const component={
    props:{root:{type:String,required:true},status:{type:Object,required:true}},
    emits:['changed'],
    render:PigeRenders.assistantCore,
    setup(props:{root:string;status:Status}, {emit}:{emit:(name:string, value:Status)=>void}){
      const state=Vue.reactive({busy:false,error:'',actions:[] as Action[],checked:false,summary:null as Summary|null,preview:null as Preview|null,amount:'',due:''});
      const charge=Vue.reactive({query:'',enrollment:'',description:'',mode:'manual',count:1,key:crypto.randomUUID(),items:[] as {id:string;student_name:string;class_name:string}[],total:0,operation:null as Operation|null});
      let seq=0;
      function clear():void{++seq;state.busy=false;state.error='';state.actions=[];state.checked=false;state.summary=null;state.preview=null;state.amount='';state.due='';charge.operation=null;charge.items=[];charge.query='';charge.enrollment='';charge.description='';charge.mode='manual';charge.count=1;charge.key=crypto.randomUUID();}
      Vue.watch(()=>props.root,clear);
      Vue.watch(()=>props.status.enabled,clear);
      Vue.onUnmounted(()=>{++seq;});
      Vue.watch(()=>[charge.enrollment,charge.description,charge.mode,charge.count,state.amount,state.due],()=>{if(!charge.operation)charge.key=crypto.randomUUID();});
      function path(endpoint:string):string{return props.root+'/assistant/'+endpoint;}
      async function run(work:(valid:()=>boolean)=>Promise<void>):Promise<void>{
        if(state.busy)return;
        const id=++seq,root=props.root;
        const valid=()=>id===seq && root===props.root;
        state.busy=true;state.error='';
        try{await work(valid);}catch(error){if(valid())state.error=error instanceof Error?error.message:'Operação indisponível.';}
        finally{if(valid())state.busy=false;}
      }
      async function toggle():Promise<void>{
        return run(async valid=>{
          const status=await PigeAPI.request<Status>(path('settings'),{method:'PUT',body:JSON.stringify({enabled:!props.status.enabled,version:props.status.version})});
          if(valid()){clear();emit('changed',status);}
        });
      }
      async function load():Promise<void>{
        state.summary=null;state.preview=null;state.actions=[];state.checked=false;
        return run(async valid=>{
          const result=await PigeAPI.request<{contract_version:'1.0';actions:Action[]}>(path('catalog'));
          if(valid()){state.actions=result.actions;state.checked=true;}
        });
      }
      async function summary():Promise<void>{
        state.summary=null;
        return run(async valid=>{
          const result=await PigeAPI.post<Summary>(path('summary'),{});
          if(valid())state.summary=result;
        });
      }
      async function preview():Promise<void>{
        state.preview=null;
        const value=state.amount.trim().replace(',','.');
        if(!/^[0-9]{1,6}(?:\.[0-9]{1,2})?$/.test(value)||!state.due){state.error='Informe o valor em reais e a data de vencimento.';return;}
        const [reais, centavos='']=value.split('.'), amount_cents=Number(reais)*100+Number(centavos.padEnd(2,'0'));
        if(amount_cents<1||amount_cents>10_000_000){state.error='Use um valor de R$ 0,01 a R$ 100.000,00.';return;}
        return run(async valid=>{
          const result=await PigeAPI.post<Preview>(path('charge-preview'),{amount_cents,due_on:state.due});
          if(valid())state.preview=result;
        });
      }
      async function searchEnrollments():Promise<void>{
        return run(async valid=>{
          const data=await PigeAPI.request<{items:{id:string;student_name:string;class_name:string}[];total:number}>(props.root+'/enrollments?page_size=50&q='+encodeURIComponent(charge.query));
          if(valid()){charge.items=data.items;charge.total=data.total;}
        });
      }
      async function prepareCharge():Promise<void>{
        const amount=state.amount.trim().replace(',','.');
        if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount)||!state.due||!charge.enrollment){state.error='Selecione a matrícula, o valor e o vencimento.';return;}
        return run(async valid=>{
          const data=await PigeAPI.post<Operation>(path('operations/create-charge/preview'),{
            enrollment_id:charge.enrollment,description:charge.description,amount,due_on:state.due,
            installment_count:charge.count,collection_mode:charge.mode==='manual'?'manual':'provider',
            billing_type:charge.mode==='manual'?'MANUAL':charge.mode,client_key:charge.key,
          });
          if(valid())charge.operation=data;
        });
      }
      async function confirmCharge():Promise<void>{
        const op=charge.operation;if(!op||op.status!=='pending')return;
        return run(async valid=>{
          const data=await PigeAPI.post<Operation>(path('operations/'+op.id+'/confirm'),{preview_hash:op.preview_hash,confirm:true});
          if(valid())charge.operation=data;
        });
      }
      async function cancelCharge():Promise<void>{
        const op=charge.operation;if(!op)return;
        if(op.status==='confirmed'){charge.operation=null;charge.key=crypto.randomUUID();return;}
        return run(async valid=>{
          await PigeAPI.post(path('operations/'+op.id+'/cancel'),{});
          if(valid()){charge.operation=null;charge.key=crypto.randomUUID();}
        });
      }
      const brl=(amount:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(amount/100);
      return {state,charge,toggle,load,summary,preview,brl,searchEnrollments,prepareCharge,confirmCharge,cancelCharge};
    },
  };
}

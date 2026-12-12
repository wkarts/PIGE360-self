namespace PigeAcademicPreparation {
  type Plan={preview_hash:string;source_name:string;create_count:number;reuse_count:number;conflicts:string[];rows:{source_id:string;name:string;unit:string;grade:string;shift:string;capacity:number;active:boolean;action:string}[]};
  type Props={schoolId:string;schoolName?:string;movementYear?:string;years:PigeAPI.Row[]};
  export const component={props:['schoolId','schoolName','movementYear','years'],emits:['prepared','resume'],render:PigeRenders.academicPreparation,setup(props:Props,context:{emit:(event:string,message?:string)=>void}){
    const suggestedYear=(source:string)=>{
      const origin=props.years.find(year=>year.id===source);
      const next=String((Number(String(origin?.starts_on||'').slice(0,4))||new Date().getFullYear())+1);
      return {targetId:'',name:next,starts:next+'-01-01',ends:next+'-12-31'};
    };
    const s=Vue.reactive({open:false,busy:false,error:'',notice:'',step:1,source:'',...suggestedYear(''),plan:null as Plan|null,onlyConflicts:false});
    const sourceYear=()=>props.years.find(year=>year.id===s.source);
    const payload=()=>({source_year_id:s.source,target:{name:s.name.trim(),starts_on:s.starts,ends_on:s.ends,status:'active'}});
    const base=()=>'/schools/'+props.schoolId+'/academic-preparation';
    const snapshot=()=>JSON.stringify([base(),s.targetId,payload()]);
    let checked='',initial='',live=true,visitedTarget=false;
    let body:HTMLElement|null=null;
    const setBody=(element:HTMLElement|null)=>{body=element;};
    const dirty=()=>s.open&&initial!==snapshot();
    Vue.onBeforeUnmount(()=>{live=false;});
    Vue.watch(()=>props.schoolId,close);
    Vue.watch(snapshot,()=>{
      invalidate();
      if(s.step===3)move(2);
    });
    function invalidate():void{
      checked='';s.plan=null;s.error='';s.onlyConflicts=false;
    }
    function move(step:number):void{
      s.step=step;
      void Vue.nextTick(()=>{
        if(!body||!s.open||!body.getClientRects().length||body.closest('[inert]'))return;
        body.scrollTop=0;
        body.querySelector('h3')?.focus({preventScroll:true});
      });
    }
    function start():void{
      if(s.open){context.emit('resume');return;}
      if(s.busy)return;
      const source=props.years.find(year=>year.id===props.movementYear)?.id||'';
      Object.assign(s,suggestedYear(source),{open:true,notice:'',step:1,source});
      initial=snapshot();visitedTarget=false;
    }
    function nextStep():void{
      if(!s.open||s.busy||s.step!==1||!sourceYear())return;
      visitedTarget=true;move(2);
    }
    function back():void{
      if(!s.open||s.busy||s.step<=1)return;
      invalidate();
      move(s.step-1);
    }
    function targetChanged():void{
      const year=props.years.find(y=>y.id===s.targetId);
      if(year){s.name=String(year.name);s.starts=String(year.starts_on);s.ends=String(year.ends_on);}
      else Object.assign(s,suggestedYear(s.source));
      invalidate();
    }
    function sourceChanged():void{
      if((s.source&&s.source===s.targetId)||(!s.targetId&&!visitedTarget))Object.assign(s,suggestedYear(s.source));
      invalidate();
    }
    function pending():string{
      if(!props.years.length)return 'Cadastre o primeiro ano em Anos letivos e inclua suas turmas antes de preparar outro ano.';
      if(!s.source)return 'Escolha o ano de origem para ver as opções de destino.';
      const source=sourceYear();
      if(!source)return 'Selecione novamente o ano de origem.';
      const name=s.name.trim().toLocaleLowerCase('pt-BR');
      if(name.length<2)return 'Informe um nome para o ano de destino.';
      if(s.targetId===s.source||String(source.name).toLocaleLowerCase('pt-BR')===name)return 'Escolha um destino diferente da origem.';
      const target=props.years.find(y=>String(y.name).toLocaleLowerCase('pt-BR')===name);
      if(target?.status==='closed')return 'O ano de destino está fechado. Revise o cadastro ou escolha outro ano.';
      if(target&&!s.targetId)return 'Este ano já existe. Selecione-o em “Ano de destino” para usar as datas cadastradas.';
      if(s.targetId&&(!target||target.id!==s.targetId||target.starts_on!==s.starts||target.ends_on!==s.ends))return 'Os dados do destino mudaram. Selecione o ano novamente.';
      if(!s.starts||!s.ends||s.ends<s.starts)return 'Confira as datas de início e término do ano de destino.';
      return '';
    }
    async function run(task:()=>Promise<void>):Promise<void>{
      if(!live||!s.open||s.busy)return;
      const school=props.schoolId;
      s.busy=true;s.error='';
      try{await task();}catch(e){
        if(live&&s.open&&props.schoolId===school){
          s.error=e instanceof Error?e.message:String(e);
          if(body)body.scrollTop=0;
        }
      }finally{s.busy=false;}
    }
    async function preview():Promise<void>{
      if(s.step!==2)return;
      await run(async()=>{
        invalidate();
        if(pending()){s.error=pending();return;}
        const before=snapshot();
        const plan=await PigeAPI.post<Plan>(base()+'/preview',payload());
        if(!live||!s.open||before!==snapshot())return;
        checked=before;s.plan=plan;s.onlyConflicts=plan.conflicts.length>0;
        move(3);
      });
    }
    async function apply():Promise<void>{
      const plan=s.plan;
      if(s.step!==3||!plan||plan.conflicts.length||pending()||checked!==snapshot())return;
      await run(async()=>{
        const result=await PigeAPI.post<{created:number;reused:number}>(base()+'/apply',{...payload(),preview_hash:plan.preview_hash});
        if(!live||!s.open||plan!==s.plan||checked!==snapshot())return;
        s.notice=`Ano letivo preparado: ${s.name} · ${result.created} ${result.created===1?'turma criada':'turmas criadas'} e ${result.reused} ${result.reused===1?'preservada':'preservadas'}.`;
        close();context.emit('prepared',s.notice);
      });
    }
    function close():void{
      invalidate();
      s.open=false;s.step=1;s.source='';
    }
    async function cancel():Promise<void>{
      if(s.busy)return;
      if(dirty()&&!await PigeDialogs.confirmDiscard('Descartar as alterações na preparação do ano letivo?'))return;
      if(live&&!s.busy)close();
    }
    return {s,props,date:PigeOnline.date,dirty,setBody,start,nextStep,back,preview,apply,targetChanged,sourceChanged,sourceYear,pending,cancel};
  }};
}

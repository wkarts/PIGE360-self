namespace PigeAcademicPreparation {
  type Plan={preview_hash:string;source_name:string;scope:string;create_count:number;reuse_count:number;conflicts:string[];rows:{source_id:string;name:string;unit:string;grade:string;shift:string;capacity:number;active:boolean;action:string}[]};
  export const component={props:['schoolId','years'],render:PigeRenders.academicPreparation,setup(props:{schoolId:string;years:PigeAPI.Row[]},context:{emit:(event:string)=>void}){
    const next=String(new Date().getFullYear()+1);
    const newYear=()=>({targetId:'',name:next,starts:next+'-01-01',ends:next+'-12-31'});
    const s=Vue.reactive({open:false,busy:false,error:'',notice:'',source:'',...newYear(),plan:null as Plan|null,onlyConflicts:false});
    const payload=()=>({source_year_id:s.source,target:{name:s.name.trim(),starts_on:s.starts,ends_on:s.ends,status:'active'}});
    const base=()=>'/schools/'+props.schoolId+'/academic-preparation';
    const snapshot=()=>JSON.stringify([base(),s.targetId,payload()]);
    let checked='';
    Vue.watch(snapshot,()=>{s.plan=null;s.error='';s.onlyConflicts=false;});
    function targetChanged():void{
      const year=props.years.find(y=>y.id===s.targetId);
      if(year){s.name=String(year.name);s.starts=String(year.starts_on);s.ends=String(year.ends_on);}
      else Object.assign(s,newYear());
      s.plan=null;
    }
    function sourceChanged():void{
      if(s.source && s.source===s.targetId)Object.assign(s,newYear());
      s.plan=null;
    }
    function pending():string{
      if(!props.years.length)return 'Cadastre o ano de origem e suas turmas antes de preparar outro ano.';
      if(!s.source)return 'Escolha o ano de origem para ver as opções de destino.';
      const source=props.years.find(y=>y.id===s.source);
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
    async function run(task:()=>Promise<void>):Promise<void>{if(s.busy)return;s.busy=true;s.error='';s.notice='';try{await task();}catch(e){s.error=e instanceof Error?e.message:String(e);}finally{s.busy=false;}}
    async function preview():Promise<void>{
      await run(async()=>{
        s.plan=null;
        if(pending()){s.error=pending();return;}
        const before=snapshot();
        const plan=await PigeAPI.post<Plan>(base()+'/preview',payload());
        if(before!==snapshot())return;
        checked=before;s.plan=plan;s.onlyConflicts=plan.conflicts.length>0;
      });
    }
    async function apply():Promise<void>{
      const plan=s.plan;
      if(!plan||plan.conflicts.length||pending()||checked!==snapshot())return;
      await run(async()=>{
        const result=await PigeAPI.post<{created:number;reused:number}>(base()+'/apply',{...payload(),preview_hash:plan.preview_hash});
        s.notice=`Ano letivo preparado: ${s.name} · ${result.created} turma(s) criada(s), ${result.reused} já existente(s) preservada(s).`;
        close();context.emit('prepared');
      });
    }
    function close():void{Object.assign(s,newYear(),{open:false,source:'',plan:null,error:'',onlyConflicts:false});}
    return {s,props,preview,apply,targetChanged,sourceChanged,pending,close};
  }};
}

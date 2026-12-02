namespace PigeOperator {
  type Transport=(path:string,options?:RequestInit)=>Promise<unknown>;
  interface Props {root:string;transport:Transport;download:(path:string,name:string,headers?:HeadersInit)=>Promise<void>;period:string;unit:string;label:string}
  interface Panel {destroy():void}
  interface Operator {version:string;mount(element:HTMLElement,options:Record<string,unknown>):Panel}
  let scriptPromise:Promise<void>|null=null;
  function load():Promise<void>{
    const browser=window as unknown as {ARGWSOperator?:Operator};
    if(browser.ARGWSOperator)return Promise.resolve();
    if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{
      const style=document.createElement('link');style.rel='stylesheet';style.href='/assistant-assets/operator.css';document.head.append(style);
      const script=document.createElement('script');script.src='/assistant-assets/operator.js';script.onload=()=>resolve();script.onerror=()=>{scriptPromise=null;reject(new Error('Assistente indisponível. Os módulos nativos continuam disponíveis.'));};document.head.append(script);
    });return scriptPromise;
  }
  export const component={props:{root:{type:String,required:true},transport:{type:Function,required:true},download:{type:Function,required:true},period:{type:String,default:'all'},unit:{type:String,default:'all'},label:{type:String,default:'Instituição ativa'}},render:PigeRenders.assistantOperator,
    setup(props:Props){
      const state=Vue.reactive({target:'assistant-'+crypto.randomUUID(),error:''});let panel:Panel|undefined,sequence=0;let controller=new AbortController();
      async function mount():Promise<void>{const token=++sequence;panel?.destroy();controller.abort();controller=new AbortController();state.error='';const root=props.root,period=props.period,unit=props.unit;try{
        await load();if(token!==sequence)return;const element=document.getElementById(state.target);if(!element)return;
        const headers={'X-Assistant-Period':period,'X-Assistant-Unit':unit};
        panel=(window as unknown as {ARGWSOperator:Operator}).ARGWSOperator.mount(element,{
          contextLabel:props.label+' · '+(period==='all'?'Todos os anos letivos':period)+' · '+(unit==='all'?'Todas as unidades':unit),
          request:async(path:string,options:{method?:string;body?:unknown})=>{
            if(token!==sequence)throw new DOMException('Contexto alterado','AbortError');
            const body=options.body instanceof FormData?options.body:options.body===undefined?undefined:JSON.stringify(options.body);
            const result=await props.transport(root+'/assistant/v2'+path,{method:options.method,body,headers,signal:controller.signal});
            if(token!==sequence)throw new DOMException('Contexto alterado','AbortError');return result;
          },
          download:async(path:string,name:string)=>{const expected='/api/v1'+root+'/assistant/v2/artifacts/';if(token!==sequence||!path.startsWith(expected))throw Error('Link fora do contexto ativo.');await props.download(path.slice(7),name,headers);}
        });
      }catch(error){if(token===sequence)state.error=error instanceof Error?error.message:'Assistente indisponível.';}}
      Vue.onMounted(()=>{void mount();});Vue.watch(()=>[props.root,props.period,props.unit].join('|'),()=>{void mount();});
      Vue.onUnmounted(()=>{++sequence;controller.abort();panel?.destroy();});return{state};
    }};
}

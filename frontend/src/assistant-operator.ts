namespace PigeOperator {
  type Transport=(path:string,options?:RequestInit)=>Promise<unknown>;
  interface Props {root:string;transport:Transport;download:(path:string,name:string,headers?:HeadersInit)=>Promise<void>;period:string;unit:string;label:string;docked:boolean;configuration:boolean;close?:()=>void;settings?:()=>void}
  interface Panel {destroy():void}
  interface Launcher extends Panel {update(disabled:boolean,expanded:boolean):void}
  interface Browser {ARGWSOperator:{version:string;mount(element:HTMLElement,options:Record<string,unknown>):Panel};ARGWSSettings:{mount(element:HTMLElement,options:Record<string,unknown>):Panel};ARGWSLauncher:{mount(element:HTMLElement,options:Record<string,unknown>):Launcher}}
  let scriptPromise:Promise<void>|null=null;
  function load():Promise<void>{
    if(!scriptPromise){const style=document.createElement('link');style.rel='stylesheet';style.href='/assistant-assets/operator.css';document.head.append(style);
      scriptPromise=Promise.all(['operator','launcher','settings'].map(name=>new Promise<void>((resolve,reject)=>{const script=document.createElement('script');script.src='/assistant-assets/'+name+'.js';script.onload=()=>resolve();script.onerror=()=>{script.remove();reject(new Error('Assistente indisponível.'));};document.head.append(script);}))).then(()=>undefined).catch(e=>{scriptPromise=null;throw e;});
    }return scriptPromise;
  }
  export function useLauncher(options:{identity:()=>string;disabled:()=>boolean;expanded:()=>boolean;toggle:()=>void}):void{
    let avatar:Launcher|undefined,key='',epoch=0,alive=true;
    async function update():Promise<void>{const id=options.identity();if(!id){++epoch;avatar?.destroy();avatar=undefined;key='';return;}if(id!==key){const current=++epoch;avatar?.destroy();avatar=undefined;key=id;try{await load();if(!alive||current!==epoch)return;avatar=(window as unknown as Browser).ARGWSLauncher.mount(document.body,{key:id,toggle:options.toggle});}catch{return;}}avatar?.update(options.disabled(),options.expanded());}
    Vue.onMounted(()=>{void update();});Vue.watch(()=>[options.identity(),options.disabled(),options.expanded()].join('|'),()=>{void update();});Vue.onUnmounted(()=>{alive=false;++epoch;avatar?.destroy();});
  }
  export const component={props:{root:{type:String,required:true},transport:{type:Function,required:true},download:{type:Function,required:true},period:{type:String,default:'all'},unit:{type:String,default:'all'},label:{type:String,default:'Instituição ativa'},docked:Boolean,configuration:Boolean,close:Function,settings:Function},render:PigeRenders.assistantOperator,
    setup(props:Props){
      const state=Vue.reactive({target:'assistant-'+crypto.randomUUID(),error:''});let panel:Panel|undefined,sequence=0;let controller=new AbortController();
      async function mount():Promise<void>{const token=++sequence;panel?.destroy();controller.abort();controller=new AbortController();state.error='';const root=props.root,period=props.period,unit=props.unit;try{
        await load();if(token!==sequence)return;const element=document.getElementById(state.target);if(!element)return;
        const headers={'X-Assistant-Period':period,'X-Assistant-Unit':unit};
        async function request(path:string,options:{method?:string;body?:unknown}):Promise<unknown>{
          if(token!==sequence)throw new DOMException('Contexto alterado','AbortError');
          const body=options.body instanceof FormData?options.body:options.body===undefined?undefined:JSON.stringify(options.body);
          const result=await props.transport(root+'/assistant/v2'+path,{method:options.method,body,headers,signal:controller.signal});
          if(token!==sequence)throw new DOMException('Contexto alterado','AbortError');return result;
        }
        const browser=window as unknown as Browser;
        if(props.configuration)panel=browser.ARGWSSettings.mount(element,{request:(options:{method?:string;body?:unknown})=>request('/settings',options)});
        else panel=browser.ARGWSOperator.mount(element,{
          contextLabel:props.label+' · '+(period==='all'?'Todos os anos letivos':period)+' · '+(unit==='all'?'Todas as unidades':unit),
          request,docked:props.docked,close:props.close,onSettings:props.settings,
          download:async(path:string,name:string)=>{const expected='/api/v1'+root+'/assistant/v2/artifacts/';if(token!==sequence||!path.startsWith(expected))throw Error('Link fora do contexto ativo.');await props.download(path.slice(7),name,headers);}
        });
      }catch(error){if(token===sequence)state.error=error instanceof Error?error.message:'Assistente indisponível.';}}
      Vue.onMounted(()=>{void mount();});Vue.watch(()=>[props.root,props.period,props.unit,props.configuration].join('|'),()=>{void mount();});
      Vue.onUnmounted(()=>{++sequence;controller.abort();panel?.destroy();});return{state};
    }};
}

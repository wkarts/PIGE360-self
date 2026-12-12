namespace PigeDocumentEditor {
  type Region='header'|'body'|'footer';
  type Field={label:string;token:string;group?:string};
  type Props={id?:string;text:string;richText?:RichText|null;label:string;placeholder?:string;variables?:Field[];
    withMargins:boolean;header?:string;footer?:string;headerRichText?:RichText|null;footerRichText?:RichText|null;
    disabled:boolean;canPreview:boolean;canSave:boolean;documentTitle?:string;maxLength?:number;error?:string;notice?:string};
  type Engine=ReturnType<typeof PigeEngine.create>;
  const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  export const component={
    props:{id:String,text:String,richText:Object,label:String,placeholder:String,variables:Array,disabled:Boolean,
      withMargins:Boolean,header:String,footer:String,headerRichText:Object,footerRichText:Object,
      hasSaveAction:Boolean,canPreview:Boolean,canSave:Boolean,documentTitle:String,maxLength:Number,error:String,notice:String},
    emits:['change','preview','save','change-header','change-footer'],render:PigeRenders.documentEditor,
    setup(props:Props,context:{emit:(name:string,data?:Change)=>void}){
      const uid='writer-'+Vue.useId();
      const findEl=<T extends HTMLElement>(suffix:string)=>document.getElementById(uid+suffix) as T|null;
      const ui=Vue.reactive({panel:'',query:'',term:'',replace:'',hit:-1,zoom:100,full:false,active:'body' as Region,regionsOpen:false,
        mark:{bold:false,italic:false,underline:false,size:0,font:'',color:'#182b3f',align:'left',undo:false,redo:false,selected:false} as SelectionInfo});
      const fields=Vue.computed(()=>{
        const terms=normalize(ui.query).split(/\s+/);
        return (props.variables||[]).filter(f=>{
          const text=normalize([f.label,f.group,f.token].join(' '));
          return terms.every(term=>text.includes(term));
        });
      });
      // Uma barra de ferramentas compartilha três regiões com seleção e histórico independentes.
      const regions:Region[]=props.withMargins?['header','body','footer']:['body'];
      const names={header:'Cabeçalho',body:'Corpo do contrato',footer:'Rodapé'};
      const regionText=(key:Region)=>key==='body'?props.text||'':props[key]||'';
      const regionRich=(key:Region)=>key==='body'?props.richText:key==='header'?props.headerRichText:props.footerRichText;
      const stats=Vue.computed(()=>{
        const value=regionText(ui.active);
        return {words:value.match(/\S+/g)?.length||0,chars:value.length,limit:ui.active==='body'?props.maxLength:500};
      });
      const views=new Map<Region,Engine>();
      const last=new Map<Region,Change>();
      const marks=new Map<Region,SelectionInfo>();
      const engine=()=>views.get(ui.active);
      const save=()=>{if(!props.disabled&&props.canSave)context.emit('save');};
      const focus=()=>engine()?.focus();
      const insertText=(s:string)=>engine()?.insert(s);
      const selectRange=(a:number,b:number)=>engine()?.selectRange(a,b);
      function syncEditable(){
        for(const [key,view] of views)view.setDisabled(props.disabled||key!==ui.active);
      }
      function selectRegion(region:Region,scroll=true){
        if(!regions.includes(region)||props.disabled)return;
        ui.active=region;
        if(region!=='body')ui.regionsOpen=true;
        ui.hit=-1;ui.panel='';
        syncEditable();
        const selection=marks.get(region);
        if(selection)ui.mark=selection;
        Vue.nextTick(()=>{
          if(ui.active!==region)return;
          focus();
          if(!scroll)return;
          const canvas=findEl('-canvas');
          if(!canvas)return;
          // Não deslocar a barra de ferramentas para fora da tela ao editar o rodapé.
          if(region==='footer')canvas.scrollTop=canvas.scrollHeight;
          else if(region==='header')canvas.scrollTop=0;
          else {
            // Em documentos longos, o corpo pode estar visível enquanto o cursor ficou em outra página.
            const viewport=canvas.getBoundingClientRect(),caret=engine()?.caretBounds();
            if(caret&&(caret.top<viewport.top||caret.bottom>viewport.bottom))
              canvas.scrollTop+=caret.top-viewport.top-canvas.clientHeight/3;
          }
        });
      }
      function toggleRegions(){
        ui.regionsOpen=!ui.regionsOpen;
        ui.panel='';
        if(!ui.regionsOpen&&ui.active!=='body')selectRegion('body');
      }
      function activateRegion(key:Region){
        if(key!==ui.active)selectRegion(key,false);
      }
      const close=()=>{ui.panel='';focus();};
      const panel=(name:string)=>{
        if(name===ui.panel){close();return;}
        ui.panel=name;ui.hit=-1;ui.query='';
        Vue.nextTick(()=>findEl('-filter')?.focus());
      };
      const matches=Vue.computed(()=>{void regionText(ui.active);return engine()?.matches(ui.term)||[];});
      function seek(direction=1){
        const all=matches.value;
        if(!all.length)return;
        ui.hit=ui.hit<0?(direction===1?0:all.length-1):(ui.hit+direction+all.length)%all.length;
        selectRange(...all[ui.hit]);
      }
      function replaceHit(){
        const m=matches.value[ui.hit];
        if(!m||props.disabled)return;
        selectRange(...m);insertText(ui.replace);ui.hit=-1;
      }
      const insertField=(field:Field)=>{ui.panel='';insertText(field.token);};
      const command=(name:string,value?:string)=>engine()?.command(name,value);
      function expand(){
        const elem=findEl('-editor');
        if(!elem)return;
        // A camada nativa não é recortada pelos painéis ou guias de trabalho.
        if(!ui.full){
          if(typeof elem.showPopover==='function'){elem.setAttribute('popover','manual');elem.showPopover();}
          ui.full=true;
        }else{
          if(elem.hasAttribute('popover')){elem.hidePopover();elem.removeAttribute('popover');}
          ui.full=false;
        }
        Vue.nextTick(focus);
      }
      function handleKeys(e:KeyboardEvent){
        if(e.key==='Escape'&&(ui.panel||ui.regionsOpen||ui.full)){
          e.preventDefault();e.stopPropagation();
          if(ui.panel)close();else if(ui.regionsOpen)toggleRegions();else expand();
        }else if(e.key==='Tab'&&ui.full){
          const visible=Array.from(findEl('-editor')!.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,[contenteditable=true]')).filter(n=>n.offsetWidth);
          const first=visible[0],end=visible[visible.length-1];
          if(first&&e.shiftKey&&e.target===first){e.preventDefault();end.focus();}
          else if(end&&!e.shiftKey&&e.target===end){e.preventDefault();first.focus();}
        }
      }
      function refresh(key:Region){
        const text=regionText(key),rich=regionRich(key);
        const emitted=last.get(key);
        if(emitted&&text===emitted.text&&rich&&emitted.rich_text===Vue.toRaw(rich))return;
        views.get(key)?.load(text,rich??null);
      }
      Vue.onMounted(()=>{
        for(const key of regions){
          const host=findEl('-'+key);
          if(!host)continue;
          const id=props.id||uid+'-content';
          const view=PigeEngine.create(host,{
            id:key==='body'?id:id+'-'+key,label:key==='body'?props.label||'Editar documento':names[key],
            text:regionText(key),rich:regionRich(key)??null,disabled:props.disabled||key!==ui.active,save,find:()=>panel('find'),
            onChange:c=>{
              last.set(key,c);ui.hit=-1;
              context.emit(key==='body'?'change':'change-'+key,c);
            },onSelection:s=>{marks.set(key,s);if(ui.active===key)ui.mark=s;}
          });
          views.set(key,view);
        }
      });
      Vue.watch(()=>props.disabled,syncEditable);
      for(const key of regions)Vue.watch(()=>[regionText(key),regionRich(key)],()=>refresh(key));
      Vue.onBeforeUnmount(()=>{views.forEach(view=>view.destroy());views.clear();});
      return {ui,uid,fields,stats,regions,names,regionText,selectRegion,toggleRegions,activateRegion,command,expand,close,panel,insertField,save,seek,replaceHit,matches,handleKeys,
        focus,insertText,selectRange,focusAt:(offset:number)=>selectRange(offset,offset),
        sizes:Array.from({length:29},(_,i)=>i+8),
        alignments:[['left','Alinhar à esquerda'],['center','Centralizar'],['right','Alinhar à direita'],['justify','Justificar']]};
    }
  };
}

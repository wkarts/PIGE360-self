namespace PigeDocumentEditor {
  type Field={label:string;token:string;group?:string};
  type Props={id?:string;text:string;richText?:RichText|null;label:string;placeholder?:string;variables?:Field[];
    disabled:boolean;canPreview:boolean;canSave:boolean;documentTitle?:string;maxLength?:number;error?:string;notice?:string};
  type Engine=ReturnType<typeof PigeEngine.create>;
  const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  export const component={
    props:{id:String,text:String,richText:Object,label:String,placeholder:String,variables:Array,disabled:Boolean,
      hasSaveAction:Boolean,canPreview:Boolean,canSave:Boolean,documentTitle:String,maxLength:Number,error:String,notice:String},
    emits:['change','preview','save'],render:PigeRenders.documentEditor,
    setup(props:Props,context:{emit:(name:string,data?:Change)=>void}){
      const uid='writer-'+Vue.useId();
      const findEl=<T extends HTMLElement>(suffix:string)=>document.getElementById(uid+suffix) as T|null;
      const ui=Vue.reactive({panel:'',query:'',term:'',replace:'',hit:-1,zoom:100,full:false,
        mark:{bold:false,italic:false,underline:false,size:0,font:'',color:'#182b3f',align:'left',undo:false,redo:false,selected:false} as SelectionInfo});
      const fields=Vue.computed(()=>{
        const terms=normalize(ui.query).split(/\s+/);
        return (props.variables||[]).filter(f=>{
          const text=normalize([f.label,f.group,f.token].join(' '));
          return terms.every(term=>text.includes(term));
        });
      });
      const stats=Vue.computed(()=>({words:(props.text||'').match(/\S+/g)?.length??0,chars:props.text?.length||0}));
      let engine:Engine|undefined;
      let last:Change|undefined;
      const save=()=>{if(!props.disabled&&props.canSave)context.emit('save');};
      const focus=()=>engine?.focus();
      const insertText=(s:string)=>engine?.insert(s);
      const selectRange=(a:number,b:number)=>engine?.selectRange(a,b);
      const close=()=>{ui.panel='';focus();};
      const panel=(name:string)=>{
        if(name===ui.panel){close();return;}
        ui.panel=name;ui.hit=-1;ui.query='';
        Vue.nextTick(()=>findEl('-filter')?.focus());
      };
      const matches=Vue.computed(()=>{void props.text;return engine?.matches(ui.term)||[];});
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
      const command=(name:string,value?:string)=>engine?.command(name,value);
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
        if(e.key==='Escape'&&(ui.panel||ui.full)){
          e.preventDefault();e.stopPropagation();
          if(ui.panel)close();else expand();
        }else if(e.key==='Tab'&&ui.full){
          const visible=Array.from(findEl('-editor')!.querySelectorAll<HTMLElement>('button:enabled,input:enabled,select:enabled,[contenteditable=true]')).filter(n=>n.offsetWidth);
          const first=visible[0],end=visible[visible.length-1];
          if(first&&e.shiftKey&&e.target===first){e.preventDefault();end.focus();}
          else if(end&&!e.shiftKey&&e.target===end){e.preventDefault();first.focus();}
        }
      }
      function refresh(){
        if(!engine)return;
        if(last&&last.text===props.text&&props.richText&&last.rich_text===Vue.toRaw(props.richText))return;
        engine.load(props.text||'',props.richText??null);
      }
      Vue.onMounted(()=>{
        const host=findEl('-host');
        if(!host)return;
        engine=PigeEngine.create(host,{id:props.id||uid+'-content',label:props.label||'Editar documento',
          text:props.text||'',rich:props.richText??null,disabled:!!props.disabled,save,find:()=>panel('find'),
          onChange:c=>{last=c;ui.hit=-1;context.emit('change',c);},onSelection:s=>{ui.mark=s;}});
      });
      Vue.watch(()=>props.disabled,disabled=>engine?.setDisabled(disabled));
      Vue.watch(()=>[props.text,props.richText],refresh);
      Vue.onBeforeUnmount(()=>{engine?.destroy();engine=undefined;});
      return {ui,uid,fields,stats,command,expand,close,panel,insertField,save,seek,replaceHit,matches,handleKeys,
        focus,insertText,selectRange,focusAt:(offset:number)=>selectRange(offset,offset),
        sizes:Array.from({length:29},(_,i)=>i+8),
        alignments:[['left','Alinhar à esquerda'],['center','Centralizar'],['right','Alinhar à direita'],['justify','Justificar']]};
    }
  };
}

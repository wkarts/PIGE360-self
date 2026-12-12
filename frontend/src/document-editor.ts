namespace PigeDocumentEditor {
  type Region='header'|'body'|'footer';
  type Field={label:string;token:string;group?:string;required?:boolean};
  type Props={id?:string;text:string;richText?:RichText|null;label:string;placeholder?:string;variables?:Field[];
    withMargins:boolean;allowSignatures?:boolean;letterheadUrl?:string;header?:string;footer?:string;headerRichText?:RichText|null;footerRichText?:RichText|null;
    disabled:boolean;canPreview:boolean;canSave:boolean;documentTitle?:string;maxLength?:number;error?:string;notice?:string};
  type Engine=ReturnType<typeof PigeEngine.create>;
  const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  export function runStyle(run:RichText['paragraphs'][number]['runs'][number]){
    return {
      fontWeight:run.bold?'bold':undefined,fontStyle:run.italic?'italic':undefined,textDecoration:run.underline?'underline':undefined,
      fontFamily:run.font==='serif'?'"Times New Roman", serif':run.font==='sans'?'Arial, sans-serif':run.font==='mono'?'"Courier New", monospace':undefined,
      fontSize:run.size&&run.size>=8&&run.size<=36?run.size+'pt':undefined,
      color:run.color&&/^#[a-f\d]{6}$/i.test(run.color)?run.color:undefined,
    };
  }
  export const component={
    props:{id:String,text:String,richText:Object,label:String,placeholder:String,variables:Array,disabled:Boolean,
      withMargins:Boolean,allowSignatures:Boolean,letterheadUrl:String,header:String,footer:String,headerRichText:Object,footerRichText:Object,
      hasSaveAction:Boolean,canPreview:Boolean,canSave:Boolean,documentTitle:String,maxLength:Number,error:String,notice:String},
    emits:['change','preview','save','change-header','change-footer'],render:PigeRenders.documentEditor,
    setup(props:Props,context:{emit:(name:string,data?:Change)=>void}){
      const uid='writer-'+Vue.useId();
      const findEl=<T extends HTMLElement>(suffix:string)=>document.getElementById(uid+suffix) as T|null;
      const ui=Vue.reactive({panel:'',query:'',group:'',pinned:false,requiredOnly:false,problem:'',locked:true,dragEdge:'' as Edge|'',dragCM:0,edgeInput:{} as Partial<Record<Edge,string>>,term:'',replace:'',hit:-1,zoom:100,full:false,active:'body' as Region,regionsOpen:false,
        mark:{bold:false,italic:false,underline:false,size:0,font:'',color:'#182b3f',align:'left',undo:false,redo:false,selected:false} as SelectionInfo});
      const fields=Vue.computed(()=>{
        const terms=normalize(ui.query).split(/\s+/);
        return (props.variables||[]).filter(f=>{
          if((ui.group&&f.group!==ui.group)||(ui.requiredOnly&&!f.required))return false;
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
      const clipboard={};
      const last=new Map<Region,Change>();
      const marks=new Map<Region,SelectionInfo>();
      const engine=()=>views.get(ui.active);
      const save=()=>{if(!props.disabled&&props.canSave){ui.locked=true;if(ui.panel==='margins')close();context.emit('save');}};
      const focus=()=>engine()?.focus();
      const insertText=(s:string)=>engine()?.insert(s);
      const selectRange=(a:number,b:number)=>engine()?.selectRange(a,b);
      // A largura útil do canvas define a escala de ajuste. O zoom amplia a folha inteira,
      // inclusive as réguas, sem transformar uma única folha em várias páginas.
      const paper=Vue.reactive({width:794,height:1123,top:162,bottom:121,left:83,right:83,gap:20,fit:1,count:1,current:1,ruler:true});
      const groups=Vue.computed(()=>Array.from(new Set((props.variables||[]).map(f=>f.group).filter(Boolean))));
      const panelTitle:Record<string,string>={fields:'Inserir campo',find:'Localizar e substituir',image:'Inserir imagem',
        watermark:'Marca d’água',margins:'Margens da página',sign:'Assinaturas'};
      const edges:Edge[]=['top','bottom','left','right'];
      const horizontal:Edge[]=['left','right'],vertical:Edge[]=['top','bottom'];
      const edgeName={top:'Superior',bottom:'Inferior',left:'Esquerda',right:'Direita'};
      const minEdge={top:1.1,bottom:1.1,left:.8,right:.8};
      const maxEdge={top:10.5,bottom:5.6,left:4.9,right:4.9};
      const twips=(cm:number)=>Math.round(cm*1440/2.54);
      const defaults:Margins={top:twips(4.3),bottom:twips(3.2),left:twips(2.2),right:twips(2.2)};
      const margins=Vue.computed(()=>{
        const saved=props.richText?.page_margins;
        if(saved)return saved;
        const current=props.richText?.paragraphs[0]?.word_layout;
        const value={...defaults};
        for(const k of edges)if(current?.[k])value[k]=current[k];
        return value;
      });
      const limit=(edge:Edge,cm:number)=>Math.max(minEdge[edge],Math.min(maxEdge[edge],Math.round(cm*10)/10));
      const cmValue=(edge:Edge)=>ui.dragEdge===edge?ui.dragCM:Math.round(margins.value[edge]*25.4/1440)/10;
      const edgeTitle=(edge:Edge)=>'Margem '+edgeName[edge].toLowerCase();
      const edgePosition=(edge:Edge)=>({[edge]:cmValue(edge)*100/(horizontal.includes(edge)?21:29.7)+'%'});
      function configure(key:'page_margins'|'watermark',value:Margins|Watermark|null){
        if(props.disabled)return;
        if(ui.active!=='body')selectRegion('body',false);
        views.get('body')?.configure(key,value);
      }
      function setEdge(edge:Edge,cm:number){
        if(props.disabled||ui.locked||!Number.isFinite(cm))return;
        configure('page_margins',{...margins.value,[edge]:twips(limit(edge,cm))});
      }
      function changeEdge(edge:Edge,input:HTMLInputElement){
        const cm=input.valueAsNumber;
        delete ui.edgeInput[edge];
        if(Number.isFinite(cm))setEdge(edge,cm);
        input.value=String(Number.isFinite(cm)?limit(edge,cm):cmValue(edge));
      }
      function moveEdge(edge:Edge,e:KeyboardEvent){
        const dir=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:e.key==='ArrowRight'||e.key==='ArrowDown'?1:0;
        if(!dir||ui.locked)return;
        e.preventDefault();
        const physical=edge==='right'||edge==='bottom'?-dir:dir;
        setEdge(edge,cmValue(edge)+physical*(e.shiftKey?.5:.1));
      }
      function startEdge(edge:Edge,e:PointerEvent){
        if(ui.locked||props.disabled||e.button!==0||ui.dragEdge)return;
        const el=e.currentTarget as HTMLElement;
        const box=el.parentElement!.getBoundingClientRect();
        const axis=horizontal.includes(edge)?'clientX':'clientY';
        const ratio=(horizontal.includes(edge)?21/box.width:29.7/box.height)*(edge==='right'||edge==='bottom'?-1:1);
        const start=cmValue(edge);
        ui.dragCM=start;ui.dragEdge=edge;
        el.setPointerCapture(e.pointerId);
        const move=(ev:PointerEvent)=>{if(ev.pointerId===e.pointerId)ui.dragCM=limit(edge,start+(ev[axis]-e[axis])*ratio);};
        const end=(ev:PointerEvent)=>{
          if(ev.pointerId!==e.pointerId)return;
          el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',end);
          el.removeEventListener('lostpointercapture',end);
          if(ev.type==='pointerup'&&ui.dragEdge===edge){move(ev);setEdge(edge,ui.dragCM);}
          ui.dragEdge='';
        };
        el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);
        el.addEventListener('lostpointercapture',end);
      }
      function toggleLock(){
        if(props.disabled)return;
        ui.locked=!ui.locked;
        if(ui.locked){if(ui.panel==='margins')close();return;}
        paper.ruler=true;panel('margins');
      }
      function resetEdges(){
        if(!ui.locked)configure('page_margins',null);
      }
      const stamps=[
        {key:'escola',title:'No cursor',hint:'Assinatura A1 da escola no corpo do contrato'},
        {key:'escola_todas',title:'Todas as páginas',hint:'No rodapé de cada página'},
        {key:'escola_ultima',title:'Última página',hint:'Somente no rodapé final'},
        {key:'manual',title:'Assinatura manual',hint:'Linha para assinatura em papel'},
        {key:'govbr',title:'Assinatura gov.br',hint:'Espaço para assinatura eletrônica'}
      ];
      const stampPlacement=Vue.computed(()=>[props.text,props.footer].join('\n').match(/\[\[assinatura\.(escola(?:_todas|_ultima)?)\]\]/)?.[1]||'');
      function insertStamp(kind:string){
        if(props.disabled||!props.allowSignatures||ui.active!=='body')return;
        if(kind.startsWith('escola')&&stampPlacement.value){
          ui.problem='Remova o carimbo atual para escolher outra posição.';return;
        }
        if(!kind.startsWith('escola')&&(props.text.match(/\[\[assinatura\.(manual|govbr)\]\]/g)||[]).length>=8){
          ui.problem='O modelo permite até oito espaços de responsáveis.';return;
        }
        engine()?.insertBlock('[[assinatura.'+kind+']]');
        close();
      }
      function watermarkSetting(key:'width'|'opacity',n:number){
        if(props.richText?.watermark&&Number.isFinite(n))
          configure('watermark',{...props.richText.watermark,[key]:n});
      }
      const mediaLimit='Use até dez imagens, com no máximo 2 MB no total.';
      function mediaFits(sections:(RichText|null|undefined)[],fileBytes=0,replaceMark=false){
        const images=sections.flatMap(section=>section?.paragraphs.flatMap(p=>p.image?[p.image]:[])||[]);
        if(!replaceMark)for(const section of sections)if(section?.watermark)images.push(section.watermark);
        return images.length+(fileBytes?1:0)<=10&&
          images.reduce((n,image)=>n+Math.floor(image.src.split(',')[1].replace(/=+$/,'').length*.75),fileBytes)<=2*1024*1024;
      }
      function allowPaste(target:Region,next:Change){
        // Conferir o documento após a substituição. Mover um carimbo ou substituir
        // uma imagem já selecionada não deve contar o mesmo objeto duas vezes.
        const reject=(tool:string,message:string)=>{
          ui.panel=tool;ui.problem=message;return false;
        };
        const content=regions.map(key=>key===target?next.text:regionText(key)).join('\n');
        if(next.text.includes('[[assinatura.')&&(!props.allowSignatures||target!=='body'))
          return reject('sign','Cole os carimbos no corpo do contrato.');
        if((content.match(/\[\[assinatura\.escola(?:_todas|_ultima)?\]\]/g)||[]).length>1)
          return reject('sign','O modelo já tem um carimbo A1. Recorte o atual para movê-lo.');
        if((content.match(/\[\[assinatura\.(manual|govbr)\]\]/g)||[]).length>8)
          return reject('sign','O modelo permite até oito espaços de responsáveis.');
        if(!mediaFits(regions.map(key=>key===target?next.rich_text:regionRich(key))))
          return reject('image',mediaLimit);
        const paragraphs=next.rich_text.paragraphs;
        if(next.text.length>(target==='body'?props.maxLength||100000:500)||paragraphs.length>10000||
           paragraphs.reduce((n,p)=>n+p.runs.length,0)>20000)
          return reject('image','A colagem excede o limite desta área do documento.');
        ui.problem='';
        return true;
      }
      async function addImage(input:HTMLInputElement,background:boolean){
        const file=input.files?.[0];input.value='';ui.problem='';
        if(!file||props.disabled)return;
        const target=ui.active,view=engine(),before=regionRich(target),text=regionText(target);
        try{
          if(!['image/png','image/jpeg'].includes(file.type)||file.size>512*1024)throw new Error('Escolha um PNG ou JPEG de até 512 KB.');
          if(!mediaFits(regions.map(regionRich),file.size,background))throw new Error(mediaLimit);
          const src=await new Promise<string>((resolve,reject)=>{
            const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Não foi possível ler o arquivo.'));
            reader.readAsDataURL(file);
          });
          const image=new Image();image.src=src;
          await image.decode().catch(()=>{throw new Error('Arquivo de imagem inválido.');});
          if(image.naturalHeight*image.naturalWidth>4000000)throw new Error('Reduza a imagem para até 4 milhões de pixels.');
          if(!view||view!==engine()||props.disabled||before!==regionRich(target)||text!==regionText(target))throw new Error('O documento mudou. Selecione o arquivo novamente.');
          if(background){
            configure('watermark',{src,width:280,opacity:15});
          }else{
            view.insertBlock('[[imagem]]',{src,width:Math.min(target==='body'?240:130,Math.max(12,Math.round(image.naturalWidth*.75)))});
            close();
          }
        }catch(err){ui.problem=err instanceof Error?err.message:String(err);}
      }
      const stride=()=>paper.height+paper.gap;
      const zoomFactor=()=>paper.fit*(ui.zoom||100)/100;
      const indentCM=()=>Math.min(4,Math.round((ui.mark.indent||0)*254/14400)/10);
      function setIndent(event:Event){
        const input=event.currentTarget as HTMLInputElement;
        if(props.disabled||ui.active!=='body')return;
        const twips=Math.round(input.valueAsNumber*1440/2.54);
        engine()?.command('indent',String(twips));
        // As setas do teclado continuam ajustando o marcador, sem perder a seleção.
        input.focus({preventScroll:true});
      }
      function measurePaper(){
        const pane=findEl('-canvas');
        if(!props.withMargins||!pane||!pane.clientWidth)return;
        const box=getComputedStyle(pane);
        const available=Math.min(794,pane.clientWidth-parseFloat(box.paddingLeft)-parseFloat(box.paddingRight));
        if(available<100)return;
        const layout=margins.value;
        // A cópia do Word usa tamanhos em pontos. Ajuste a folha inteira para preservar as seções.
        const width=props.richText?.page_margins||props.richText?.paragraphs[0]?.word_layout?.top||!ui.zoom||pane.clientWidth>600?794:available;
        paper.fit=available/width;
        const scale=width/794;
        const inset=(value:number|undefined,mm:number)=>Math.round((value==null?mm*794/210:value/15)*scale);
        paper.width=width;paper.height=Math.round(width*297/210);
        paper.left=inset(layout?.left,22);paper.right=inset(layout?.right,22);
        paper.top=inset(layout.top,43);paper.bottom=inset(layout.bottom,32);
        Vue.nextTick(()=>{views.get('body')?.repaginate();paperScroll();});
      }
      const pageStyle=()=>props.withMargins?{
        '--de-sheet':paper.height+'px','--de-top':paper.top+'px','--de-bottom':paper.bottom+'px','--de-sign':(stampPlacement.value.includes('_')?80:0)+'px','--de-gap':paper.gap+'px',
        '--de-left':paper.left+'px','--de-right':paper.right+'px','--de-width':paper.width+'px',
        '--de-length':(stride()*paper.count-paper.gap)+'px',zoom:zoomFactor()
      }:{zoom:ui.zoom/100};
      function paperScroll(){
        if(!props.withMargins)return;
        const canvas=findEl('-canvas'),page=findEl('-paper');
        if(!canvas||!page||!canvas.clientHeight)return;
        const delta=canvas.getBoundingClientRect().top-page.getBoundingClientRect().top+canvas.clientHeight*.45;
        paper.current=Math.min(paper.count,Math.max(1,1+Math.floor(delta/(stride()*zoomFactor()))));
      }
      function goPage(num:number){
        const canvas=findEl('-canvas'),page=findEl('-paper');
        if(!canvas||!page)return;
        const index=Math.max(1,Math.min(paper.count,num));
        canvas.scrollTop+=page.getBoundingClientRect().top-canvas.getBoundingClientRect().top+
          (index-1)*stride()*zoomFactor()-(paper.ruler?30:8);
        paper.current=index;
      }
      let observer:ResizeObserver|undefined;
      Vue.watch(()=>ui.zoom,()=>Vue.nextTick(()=>{measurePaper();goPage(paper.current);}));
      Vue.watch(()=>[!!props.richText?.page_margins,!!props.richText?.paragraphs[0]?.word_layout?.top,...edges.map(k=>margins.value[k]),stampPlacement.value].join('|'),measurePaper);
      function syncEditable(){
        for(const [key,view] of views)view.setDisabled(props.disabled||key!==ui.active);
      }
      function selectRegion(region:Region,scroll=true){
        if(!regions.includes(region)||props.disabled)return;
        ui.active=region;
        if(region!=='body')ui.regionsOpen=true;
        ui.hit=-1;if(!['fields','image','margins','watermark'].includes(ui.panel))ui.panel='';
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
      const close=()=>{ui.panel='';ui.problem='';focus();};
      const panel=(name:string)=>{
        if(name===ui.panel){close();return;}
        ui.panel=name;ui.hit=-1;ui.query='';ui.problem='';ui.group='';ui.requiredOnly=false;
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
      const insertField=(field:Field)=>{
        if(props.disabled)return;
        if(!ui.pinned)ui.panel='';
        insertText(field.token);
      };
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
      function requestPreview(){
        if(props.withMargins&&ui.full)expand();
        context.emit('preview');
      }
      function handleKeys(e:KeyboardEvent){
        if(e.key==='Escape'&&ui.dragEdge){e.preventDefault();e.stopPropagation();ui.dragEdge='';}
        else if(e.key==='Escape'&&(ui.panel||ui.regionsOpen||ui.full)){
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
        if(props.withMargins){
          measurePaper();
          observer=new ResizeObserver(measurePaper);
          const canvas=findEl('-canvas');
          if(canvas)observer.observe(canvas);
        }
        for(const key of regions){
          const host=findEl('-'+key);
          if(!host)continue;
          const id=props.id||uid+'-content';
          const view=PigeEngine.create(host,{
            clipboard:props.withMargins?clipboard:undefined,allowPaste:next=>allowPaste(key,next),
            paginated:props.withMargins&&key==='body',
            onPages:count=>{paper.count=count;Vue.nextTick(paperScroll);},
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
      Vue.watch(()=>props.disabled,()=>{syncEditable();if(props.disabled){ui.locked=true;if(ui.panel==='margins')ui.panel='';}});
      for(const key of regions)Vue.watch(()=>[regionText(key),regionRich(key)],()=>refresh(key));
      Vue.onBeforeUnmount(()=>{observer?.disconnect();views.forEach(view=>view.destroy());views.clear();});
      return {ui,uid,paper,groups,panelTitle,edges,horizontal,vertical,edgeName,minEdge,maxEdge,cmValue,edgeTitle,edgePosition,
        startEdge,moveEdge,changeEdge,toggleLock,resetEdges,stamps,stampPlacement,insertStamp,addImage,watermarkSetting,configure,regionRich,runStyle,indentCM,setIndent,zoomFactor,pageStyle,goPage,paperScroll,stride,fields,stats,regions,names,regionText,selectRegion,toggleRegions,activateRegion,command,expand,requestPreview,close,panel,insertField,save,seek,replaceHit,matches,handleKeys,
        focus,insertText,selectRange,focusAt:(offset:number)=>selectRange(offset,offset),
        sizes:Array.from({length:29},(_,i)=>i+8),
        alignments:[['left','Alinhar à esquerda'],['center','Centralizar'],['right','Alinhar à direita'],['justify','Justificar']]};
    }
  };
}

// As divisórias pertencem somente à visualização. Não entram no texto, no histórico
// nem nas posições usadas para pesquisar, editar, copiar ou selecionar o documento.
import {Plugin, PluginKey, TextSelection} from 'prosemirror-state';
import {Decoration, DecorationSet, type EditorView} from 'prosemirror-view';

type Gap={pos:number;height:number;manual:boolean;inside:boolean};
const key=new PluginKey<DecorationSet>('documentPages');

function separator(gap:Gap) {
  const {pos,height,manual,inside}=gap;
  return Decoration.widget(pos,()=>{
    const el=document.createElement('span');
    el.className='de-page-break';
    el.dataset.manual=String(manual);
    if(inside)el.classList.add('de-inline-break');
    el.setAttribute('aria-hidden','true');
    el.style.cssText='display:block;height:'+height+'px;pointer-events:none;user-select:none';
    return el;
  },{key:[height,manual,inside].join('-'),marks:[],side:-1,ignoreSelection:true,inside});
}

// Apenas parágrafos maiores que uma folha precisam ser medidos linha a linha.
// Encontra o primeiro caractere da linha seguinte sem cortar a sequência de texto.
function lineBreaks(view:EditorView,pos:number,size:number,top:number,height:number,zoom:number,available:number){
  const result:{pos:number;offset:number}[]=[];
  const at=(i:number)=>view.coordsAtPos(pos+i,1);
  let first=0,offset=0;
  while(height-offset>available && first+1<size){
    const start=at(first);
    const inset=Math.max(0,(start.top-top)/zoom-offset);
    const limit=top+(offset+available-inset)*zoom;
    let left=first+1,right=size;
    while(left<right){
      const middle=(left+right)>>>1;
      if(at(middle).bottom<=limit)left=middle+1;
      else right=middle;
    }
    if(left>=size)break;
    const line=at(left);
    // Um trecho maior em uma linha mista pode ultrapassar o limite sozinho.
    // Procura o início da linha inteira para não quebrar no meio de uma palavra.
    let low=first,high=left;
    const middle=(line.top+line.bottom)/2;
    while(low<high){
      const i=(low+high)>>>1;
      if(at(i).bottom<middle)low=i+1;
      else high=i;
    }
    if(low<=first)break;
    const next=((at(low-1).bottom+at(low).top)/2-top)/zoom;
    if(next<=offset||next>=height)break;
    result.push({pos:pos+low,offset:next});
    first=low;offset=next;
  }
  return result;
}

export function pagination(onPages?:(count:number)=>void){
  let schedule=()=>{};
  const plugin=new Plugin<DecorationSet>({
    key,
    state:{
      init:()=>DecorationSet.empty,
      apply(tr,current){
        const layout=tr.getMeta(key) as DecorationSet|undefined;
        if(layout)return layout;
        return tr.docChanged?current.map(tr.mapping,tr.doc):current;
      },
    },
    props:{decorations:state=>key.getState(state)},
    view(view){
      const page=view.dom.closest<HTMLElement>('.de-page');
      if(!page)return {};
      let frame=0,stopped=false,changed=false,lastCount=0;
      const setLayout=(set:DecorationSet,scroll=false)=>{
        const tr=view.state.tr.setMeta(key,set).setMeta('addToHistory',false);
        // O navegador pode ter ampliado a seleção antes de entregar o evento
        // selectionchange. Não a substitua pela seleção anterior ao repaginar.
        const selection=view.dom.ownerDocument.getSelection();
        if(view.hasFocus()&&selection&&!selection.isCollapsed&&selection.anchorNode&&selection.focusNode&&
           view.dom.contains(selection.anchorNode)&&view.dom.contains(selection.focusNode)){
          const a=view.posAtDOM(selection.anchorNode,selection.anchorOffset);
          const b=view.posAtDOM(selection.focusNode,selection.focusOffset);
          if(a>=0&&b>=0&&(a!==tr.selection.anchor||b!==tr.selection.head))
            tr.setSelection(TextSelection.between(tr.doc.resolve(a),tr.doc.resolve(b)));
        }
        view.dispatch(scroll?tr.scrollIntoView():tr);
      };
      function measure(){
        frame=0;
        if(stopped||view.composing||!page||!view.dom.isConnected||!view.dom.clientWidth)return;
        const style=getComputedStyle(page);
        const length=(name:string)=>parseFloat(style.getPropertyValue('--de-'+name));
        const sheet=length('sheet'),stride=sheet+length('gap');
        const firstTop=length('top'),bottom=length('bottom');
        const scale=sheet/1123;
        const reserved=length('sign')||0;
        const available=sheet-firstTop-bottom-reserved;
        if(!(available>45&&stride>=available))return;
        const zoom=parseFloat(style.zoom)||1;
        const current=key.getState(view.state)!;
        const {doc}=view.state;
        const blocks=view.dom.querySelectorAll<HTMLElement>(':scope > p');
        if(blocks.length!==doc.childCount)return;
        const gaps:Gap[]=[];
        let y=0,index=0,start=0,capacity=available,top=firstTop;
        function advance(pos:number,manual:boolean,inside=false,layout?:Record<string,number>){
          // Seções importadas podem começar em alturas diferentes no mesmo timbre.
          if(manual&&!doc.attrs.page_margins){
            top=layout?.top?Math.round(layout.top*scale/15):firstTop;
            const end=layout?.bottom?Math.round(layout.bottom*scale/15):bottom;
            capacity=sheet-top-end-reserved;
            if(capacity<=45){top=firstTop;capacity=available;}
          }
          start=++index*stride+top-firstTop;
          const target=start;
          const height=Math.round((target-y)*zoom*64)/(zoom*64);
          if(height>0){gaps.push({pos,height,manual,inside});y+=height;}
        }
        // Medir o fluxo natural sem remover e reinserir os nós de texto
        // a cada redimensionamento, inclusive com seleção entre duas folhas.
        const internal=current.find(undefined,undefined,spec=>spec.inside).length>0;
        if(internal)page.classList.add('de-measuring');
        try{
          doc.forEach((node,pos,i)=>{
            const rect=blocks[i].getBoundingClientRect();
            const h=rect.height/zoom;
            if(i>0&&(node.attrs.page_break_before||y+h>start+capacity+0.1)){
              advance(pos,!!node.attrs.page_break_before,false,node.attrs.word_layout);
            }
            let offset=0;
            if(h>capacity+0.1&&node.isTextblock){
              for(const part of lineBreaks(view,pos+1,node.content.size,rect.top,h,zoom,capacity)){
                y+=part.offset-offset;
                advance(part.pos,false,true);
                offset=part.offset;
              }
            }
            y+=h-offset;
          });
        }finally{
          if(internal)page.classList.remove('de-measuring');
        }
        const next=gaps.map(separator),previous=current.find();
        const scroll=changed&&view.hasFocus();
        changed=false;
        if(next.length!==previous.length||next.some((item,i)=>item.from!==previous[i].from||item.spec.key!==previous[i].spec.key)){
          setLayout(DecorationSet.create(doc,next),scroll);
        }
        if(index+1!==lastCount){lastCount=index+1;onPages?.(lastCount);}
      }
      schedule=()=>{if(!frame&&!stopped)frame=requestAnimationFrame(measure);};
      const observer=new ResizeObserver(schedule);
      observer.observe(page);
      observer.observe(view.dom);
      view.dom.addEventListener('compositionend',schedule);
      view.dom.addEventListener('load',schedule,true);
      document.fonts?.addEventListener('loadingdone',schedule);
      schedule();
      return {
        update(updated,prev){if(updated.state.doc!==prev.doc){changed=true;schedule();}},
        destroy(){
          stopped=true;cancelAnimationFrame(frame);observer.disconnect();
          view.dom.removeEventListener('compositionend',schedule);
          view.dom.removeEventListener('load',schedule,true);
          document.fonts?.removeEventListener('loadingdone',schedule);
        },
      };
    }
  });
  return {plugin,repaginate:()=>schedule()};
}

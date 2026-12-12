// Editor local. Persistimos apenas o vocabulário tipado também aceito pelo PDF.
import {Fragment, Schema, Slice, type Mark, type MarkSpec, type Node as DocNode} from 'prosemirror-model';
import {EditorState, NodeSelection, Selection, TextSelection, type Command} from 'prosemirror-state';
import {EditorView, Decoration, DecorationSet} from 'prosemirror-view';
import {pagination} from './engine-pages';
import {closeHistory, history, undo, redo, undoDepth, redoDepth} from 'prosemirror-history';
import {baseKeymap, toggleMark, splitBlockKeepMarks} from 'prosemirror-commands';
import {keymap} from 'prosemirror-keymap';

type Rich = PigeDocumentEditor.RichText;
type Run = PigeDocumentEditor.Run;
const fonts={sans:'Arial, sans-serif',serif:'"Times New Roman", serif',mono:'"Courier New", monospace'};
const alignment=(s:string):PigeDocumentEditor.Align=>s==='center'||s==='right'||s==='justify'?s:'left';
function validColor(v:string) {
  if(/^#[a-f0-9]{6}$/i.test(v))return v;
  const m=v.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
  return m?'#'+m.slice(1).map(x=>Math.min(255,+x).toString(16).padStart(2,'0')).join(''):null;
}
function style(property:string,parse:(v:string)=>string|number|null,format:(v:string)=>string):MarkSpec {
  return {attrs:{value:{}},parseDOM:[{style:property,getAttrs:v=>{
    const value=parse(v);return value==null?false:{value};
  }}],toDOM:mark=>['span',{style:property+':'+format(mark.attrs.value)},0]};
}
function paragraphStyle(n:DocNode){
  let css='text-align:'+alignment(n.attrs.align);
  const layout=n.attrs.word_layout;
  if(layout){
    if(Number.isFinite(layout.size)&&layout.size>=160&&layout.size<=720){
      const pt=layout.size/20;
      css+=';font-size:'+pt+'pt;--de-pt-'+Math.round(pt)+':'+pt+'pt';
    }
    for(const [name,prop] of Object.entries({line:'line-height',before:'padding-top',after:'padding-bottom',indent:'padding-inline-start'})){
      const value=layout[name];
      if(Number.isFinite(value)&&value>0){
        const pt=(value/20)+'pt';
        // A régua representa os 11.906 twips da largura A4, mesmo no modo de ajuste.
        const indent='min(25%, calc(var(--de-width, 794px) * '+value/11906+'))';
        css+=';'+prop+':'+(name==='indent'?indent:name==='line'?'max(1em, '+pt+')':pt);
      }
    }
  }
  return css;
}
const stampLabels:Record<string,string>={
  '[[assinatura.escola]]':'Escola · Assinatura A1',
  '[[assinatura.escola_todas]]':'Carimbo A1 · Todas as páginas',
  '[[assinatura.escola_ultima]]':'Carimbo A1 · Última página',
  '[[assinatura.manual]]':'Responsável · Assinatura manual',
  '[[assinatura.govbr]]':'Responsável · Assinatura pelo gov.br'
};
const isObject=(node:DocNode)=>node.type.name==='document_object';
const textOf=(p:DocNode):string=>isObject(p)?p.attrs.marker:p.textContent;
// Só o editor que copiou o trecho conhece os objetos. Não aceitar imagens,
// atributos ou dados de assinatura provenientes de HTML ou JSON colado.
const localCopies=new WeakMap<object,{id:string;slice:Slice}>();
const schema=new Schema({
  nodes:{
    doc:{content:'block+',attrs:{page_margins:{default:null},watermark:{default:null}}},
    // Objetos selecionáveis e indivisíveis. O texto gravado continua tendo uma linha por bloco.
    document_object:{group:'block',atom:true,selectable:true,
      attrs:{marker:{},image:{default:null},align:{default:'center'},page_break_before:{default:false},word_layout:{default:null}},
      leafText:textOf,
      toDOM(node){
        const {image,marker,align}=node.attrs;
        const attrs={class:'de-object',style:'text-align:'+alignment(align)};
        if(image)return ['p',attrs,['img',{src:image.src,alt:'Imagem do contrato',draggable:'false',style:'width:'+Number(image.width)+'pt'}]];
        const repeating=/escola_(todas|ultima)/.test(marker);
        return ['p',{...attrs,class:'de-object '+(repeating?'de-placement':'de-stamp')},['span',stampLabels[marker]]];
      }},
    paragraph:{content:'text*',group:'block',attrs:{align:{default:'left'},page_break_before:{default:false},word_layout:{default:null}},
      parseDOM:['p','div','h1','h2','h3','li'].map(tag=>({tag,getAttrs:(el:HTMLElement)=>({align:alignment(el.style.textAlign||el.getAttribute('align')||'')})})),
      toDOM:n=>['p',{style:paragraphStyle(n)},0]},
    text:{group:'inline'}
  },
  marks:{
    bold:{parseDOM:[{tag:'strong'},{tag:'b'},{style:'font-weight',getAttrs:v=>/^(bold(er)?|[6-9]00)$/.test(v)?{}:false}],toDOM:()=>['strong',0]},
    italic:{parseDOM:[{tag:'em'},{tag:'i'},{style:'font-style=italic'}],toDOM:()=>['em',0]},
    underline:{parseDOM:[{tag:'u'},{style:'text-decoration',getAttrs:v=>v.includes('underline')?{}:false}],toDOM:()=>['u',0]},
    font:style('font-family',v=>/mono|courier|consolas/i.test(v)?'mono':/times|cambria|georgia|^serif/i.test(v)?'serif':'sans',v=>fonts[v as keyof typeof fonts]),
    size:style('font-size',v=>/^\d+(\.\d+)?(px|pt)$/.test(v)?Math.max(8,Math.min(36,Math.round(parseFloat(v)*(v.endsWith('px')?.75:1)))):null,v=>'var(--de-pt-'+Number(v)+', '+Number(v)+'pt)'),
    color:style('color',validColor,v=>validColor(v)||'#213242')
  }
});
const flags=['bold','italic','underline'] as const;
const styles=['font','size','color'] as const;
function marks(run:Run){
  const list:Mark[]=[];
  for(const key of flags)if(run[key])list.push(schema.mark(key));
  for(const key of styles)if(run[key])list.push(schema.mark(key,{value:run[key]}));
  return list;
}
function decode(text:string,rich:Rich|null,paginated:boolean){
  const normalized=text.replace(/\r\n?/g,'\n');
  const lines:Rich['paragraphs']=rich?.version===1 && rich.paragraphs.length && rich.paragraphs.map(p=>p.runs.map(r=>r.text).join('')).join('\n')===normalized?
    rich.paragraphs:normalized.split('\n').map(t=>({align:'left',runs:[{text:t}]}));
  return schema.node('doc',paginated?{page_margins:rich?.page_margins??null,watermark:rich?.watermark??null}:null,
    lines.map((p,i)=>{
      const attrs={align:alignment(p.align),word_layout:p.word_layout??null,page_break_before:paginated&&i>0&&p.page_break_before===true};
      const marker=p.runs.map(r=>r.text).join('');
      if((p.image&&marker==='[[imagem]]')||Object.hasOwn(stampLabels,marker))
        return schema.node('document_object',{...attrs,marker,image:p.image??null});
      return schema.node('paragraph',attrs,p.runs.filter(r=>r.text).map(r=>schema.text(r.text,marks(r))));
    }));
}
function encode(doc:DocNode):PigeDocumentEditor.Change{
  const paragraphs:Rich['paragraphs']=[];
  const lines:string[]=[];
  doc.forEach(p=>{
    const runs:Run[]=isObject(p)?[{text:p.attrs.marker}]:[];
    p.forEach(node=>{
      const run:Run={text:node.text!};
      for(const m of node.marks)Object.assign(run,{[m.type.name]:m.attrs.value??true});
      runs.push(run);
    });
    paragraphs.push({align:p.attrs.align,runs,...(p.attrs.image?{image:p.attrs.image}:{}),
      ...(paragraphs.length&&p.attrs.page_break_before?{page_break_before:true}:{}),
      ...(p.attrs.word_layout?{word_layout:p.attrs.word_layout}:{})}); lines.push(textOf(p));
  });
  const {watermark,page_margins}=doc.attrs;
  return {rich_text:{version:1,paragraphs,...(watermark?{watermark}:{}),...(page_margins?{page_margins}:{})},text:lines.join('\n')};
}
function indexToPos(doc:DocNode,index:number){
  let pos=1,offset=Math.max(0,index);
  for(let i=0;i<doc.childCount;i++){
    const block=doc.child(i),len=textOf(block).length;
    if(offset<=len||i===doc.childCount-1)return isObject(block)?pos-1:pos+Math.min(len,offset);
    offset-=len+1;pos+=block.nodeSize;
  }
  return 1;
}
function commandState(state:EditorState):PigeDocumentEditor.SelectionInfo{
  const {from,to,$from,empty}=state.selection;
  const set=state.storedMarks||$from.marks();
  const active=(key:string)=>empty?!!schema.marks[key].isInSet(set):state.doc.rangeHasMark(from,to,schema.marks[key]);
  const attr=(key:string)=>schema.marks[key].isInSet(set)?.attrs.value;
  const selected=state.selection instanceof NodeSelection?state.selection.node:null;
  return {object:!!selected,image:selected?.attrs.image, bold:active('bold'),italic:active('italic'),underline:active('underline'),size:attr('size')??0,
    font:attr('font')??'',color:attr('color')??'#182b3f',align:selected?.attrs.align||$from.parent.attrs.align||'left',
    indent:$from.parent.attrs.word_layout?.indent??0,pageBreak:!!$from.parent.attrs.page_break_before,
    undo:undoDepth(state)>0,redo:redoDepth(state)>0,selected:!empty};
}
export function create(root:HTMLElement,o:PigeDocumentEditor.Options) {
  let disabled=o.disabled;
  const toggles:Record<string,Command>={undo,redo};
  for(const flag of flags)toggles[flag]=toggleMark(schema.marks[flag]);
  // Comandos explícitos também funcionam quando o teclado móvel acaba de ganhar foco.
  const edge=(start:boolean):Command=>(state,dispatch)=>{
    const position=start ? Selection.atStart(state.doc) : Selection.atEnd(state.doc);
    dispatch?.(state.tr.setSelection(position).scrollIntoView());
    return true;
  };
  const pages=o.paginated?pagination(o.onPages):null;
  const pageBreak:Command=(state,dispatch)=>{
    if(!pages||disabled)return false;
    const {$from,empty}=state.selection;
    if(!$from.depth)return true;
    const pos=$from.before(),tr=closeHistory(state.tr);
    const attrs=$from.parent.attrs;
    if(empty&&$from.parentOffset>0){
      tr.split($from.pos,1,[{type:schema.nodes.paragraph,attrs:{...attrs,page_break_before:true}}]);
      tr.ensureMarks(state.storedMarks||$from.marks());
    }else if(pos>0){
      tr.setNodeAttribute(pos,'page_break_before',!attrs.page_break_before);
    }else return true;
    dispatch?.(tr.scrollIntoView());
    return true;
  };
  // Uma quebra manual pertence somente ao primeiro parágrafo da página.
  const enter:Command=(state,dispatch)=>splitBlockKeepMarks(state,dispatch&&(tr=>{
    const next=tr.selection.$from;
    const marks=tr.storedMarks;
    if(next.depth&&next.parent.attrs.page_break_before){
      tr.setNodeAttribute(next.before(),'page_break_before',false);
      if(marks)tr.setStoredMarks(marks);
    }
    dispatch(tr);
  }));
  const shortcuts=keymap({'Mod-Home':edge(true),'Mod-End':edge(false),'Mod-b':toggles.bold,'Mod-i':toggles.italic,'Mod-u':toggles.underline,
    'Mod-z':undo,'Shift-Mod-z':redo,'Mod-y':redo,'Mod-s':()=>{o.save();return true;},'Mod-f':()=>{o.find();return true;},
    'Mod-Enter':pageBreak,'Enter':enter,'Shift-Enter':enter});
  const stateFor=(text:string,rich:Rich|null)=>EditorState.create({doc:decode(text,rich,!!pages),plugins:[history(),shortcuts,keymap(baseKeymap),...(pages?[pages.plugin]:[])]});
  // O realce do campo é apenas visual. Copiar, salvar e imprimir continuam usando o texto oficial.
  let previousDoc:DocNode|undefined;
  let highlights=DecorationSet.empty;
  function fields(state:EditorState){
    if(state.doc===previousDoc)return highlights;
    const items:Decoration[]=[];
    state.doc.forEach((p,pos)=>{
      for(const match of p.textContent.matchAll(/\{\{\s*[a-z][a-z0-9_.]{0,79}\s*\}\}/g)){
        const start=pos+1+match.index!;
        items.push(Decoration.inline(start,start+match[0].length,{class:'de-token',title:'Campo preenchido na emissão'}));
      }
    });
    previousDoc=state.doc;
    highlights=DecorationSet.create(state.doc,items);
    return highlights;
  }
  let preserveScroll=false;
  function copyObjects(editor:EditorView,event:ClipboardEvent){
    const cut=event.type==='cut';
    if(!o.clipboard||editor.state.selection.empty||cut&&disabled)return false;
    const slice=editor.state.selection.content();
    if(!slice.content.content.some(isObject))return false;
    event.preventDefault();
    const data=event.clipboardData;
    if(!data)return true; // Não recortar sem conseguir escrever na área de transferência.
    const id=crypto.getRandomValues(new Uint32Array(4)).join('-');
    const {dom}=editor.serializeForClipboard(slice);
    dom.setAttribute('data-pige-clip',id);
    for(const img of Array.from(dom.querySelectorAll('img')))img.replaceWith('[Imagem do contrato]');
    const text=slice.content.textBetween(0,slice.content.size,'\n',node=>stampLabels[node.attrs.marker]||'[Imagem do contrato]');
    data.clearData();
    data.setData('text/plain',text);
    data.setData('text/html',dom.outerHTML);
    localCopies.set(o.clipboard,{id,slice});
    if(cut){
      editor.dispatch(closeHistory(editor.state.tr).deleteSelection().setMeta('uiEvent','cut').scrollIntoView());
      editor.dispatch(closeHistory(editor.state.tr));
    }
    return true;
  }
  function pasteObjects(editor:EditorView,event:ClipboardEvent){
    const local=o.clipboard&&localCopies.get(o.clipboard);
    if(!local||disabled||!event.clipboardData?.getData('text/html').includes('data-pige-clip="'+local.id+'"'))return false;
    event.preventDefault();
    let {slice}=local;
    if(!pages){
      // O cabeçalho e o rodapé não admitem quebras nem medidas de seção do Word.
      const nodes=slice.content.content.map(n=>n.type.create({...n.attrs,word_layout:null,page_break_before:false},n.content,n.marks));
      slice=new Slice(Fragment.fromArray(nodes),slice.openStart,slice.openEnd);
    }
    const tr=closeHistory(editor.state.tr).replaceSelection(slice);
    // Substituir a última linha vazia por um objeto deixa Ctrl+End sobre ele.
    // O próximo texto ou objeto precisa de uma posição de escrita independente.
    if(tr.doc.lastChild&&isObject(tr.doc.lastChild)&&tr.selection.to===tr.doc.content.size){
      const end=tr.doc.content.size;
      tr.insert(end,schema.node('paragraph'));
      tr.setSelection(TextSelection.create(tr.doc,end+1));
    }
    if(o.allowPaste&&!o.allowPaste(encode(tr.doc)))return true;
    editor.dispatch(tr.setMeta('paste',true).setMeta('uiEvent','paste').scrollIntoView());
    // Desfazer a próxima digitação não deve excluir o objeto recém-colado.
    editor.dispatch(closeHistory(editor.state.tr));
    return true;
  }
  const view=new EditorView(root,{state:stateFor(o.text,o.rich),decorations:fields,editable:()=>!disabled,
    handleDOMEvents:{cut:copyObjects,copy:copyObjects,paste:pasteObjects},
    handleScrollToSelection:()=>preserveScroll,
    attributes:{id:o.id,role:'textbox','aria-label':o.label,'aria-multiline':'true',lang:'pt-BR',spellcheck:'true'},
    // O esquema descarta tags e atributos não suportados. Remover imagens antes de interpretar colagem do Word.
    transformPastedHTML:html=>html.replace(/<(img|iframe|object|link|embed|source)\b[^>]*>/gi,'').replace(/<br\s*\/?>/gi,'</p><p>'),
    dispatchTransaction(tr){
      const updated=view.state.apply(tr);
      // Repaginar uma seleção entre folhas não deve saltar para uma das pontas.
      // Continuar acompanhando o cursor e seleções explícitas, inclusive na busca.
      preserveScroll=!!pages&&!tr.selectionSet&&!updated.selection.empty&&updated.selection.eq(view.state.selection);
      try{view.updateState(updated);}finally{preserveScroll=false;}
      if(tr.docChanged)o.onChange(encode(updated.doc));
      if(tr.docChanged||tr.selectionSet||tr.storedMarksSet)o.onSelection(commandState(updated));
    }});
  o.onSelection(commandState(view.state));
  const focus=()=>view.focus();
  function selectRange(start:number,end:number){
    const {doc,tr}=view.state;
    const a=indexToPos(doc,start),b=indexToPos(doc,end);
    const selection=doc.resolve(a).depth===0?NodeSelection.create(doc,a):TextSelection.between(doc.resolve(a),doc.resolve(b));
    view.dispatch(tr.setSelection(selection).scrollIntoView());
    focus();
  }
  function command(key:string,value=''){
    if(disabled)return;
    const state=view.state,{from,to,empty}=state.selection;
    const tr=state.tr;
    if(state.selection instanceof NodeSelection&&isObject(state.selection.node)&&!toggles[key]){
      if(key==='align')view.dispatch(tr.setNodeAttribute(from,'align',alignment(value)));
      if(key==='removeObject')view.dispatch(closeHistory(tr).deleteSelection().scrollIntoView());
      if(key==='imageWidth'&&state.selection.node.attrs.image){
        const image={...state.selection.node.attrs.image,width:Math.max(12,Math.min(480,Math.round(Number(value)||180)))};
        view.dispatch(tr.setNodeAttribute(from,'image',image));
      }
      focus();return;
    }
    if(!value&&(key==='size'||key==='font')){
      const type=schema.marks[key];
      view.dispatch(empty?tr.removeStoredMark(type):tr.removeMark(from,to,type));
    }else if(key==='pageBreak')pageBreak(state,view.dispatch,view);
    else if(toggles[key])toggles[key](state,view.dispatch,view);
    else if(key==='indent'){
      if(!pages||!value.trim()||!Number.isFinite(+value))return;
      const indent=Math.max(0,Math.min(2400,Math.round(+value)));
      state.doc.nodesBetween(from,to,(node,pos)=>{
        if(node.type!==schema.nodes.paragraph||!empty&&pos+1===to)return false;
        const layout={...node.attrs.word_layout};
        if((layout.indent??0)===indent)return false;
        if(indent)layout.indent=indent;
        else delete layout.indent;
        tr.setNodeAttribute(pos,'word_layout',Object.keys(layout).length?layout:null);
        return false;
      });
      if(tr.docChanged){
        if(state.storedMarks)tr.setStoredMarks(state.storedMarks);
        view.dispatch(closeHistory(tr));
      }
    }
    else if(key==='align'){
      state.doc.nodesBetween(from,to,(node,pos)=>{
        if(node.type===schema.nodes.paragraph)tr.setNodeAttribute(pos,'align',alignment(value));
      });
      view.dispatch(tr);
    }else if(key==='paragraph'){
      const rows:{start:number;length:number;text:string}[]=[];
      state.doc.nodesBetween(from,to,(node,pos)=>{
        if(node.type===schema.nodes.paragraph)rows.push({start:pos+1,length:node.content.size,text:node.textContent});
      });
      const list=value==='numbers'||value==='bullets';
      // Prefixos de texto mantêm o mesmo conteúdo em cópias, revisões antigas e PDFs.
      rows.reverse().forEach(({start,length,text},i)=>{
        if(list){
          const prefix=value==='numbers'?(rows.length-i)+'. ':'• ';
          if(!text.startsWith(prefix))tr.insertText(prefix,start);
        }else{
          const end=start+length;
          tr.removeMark(start,end,schema.marks.size).removeMark(start,end,schema.marks.bold);
          if(value!=='normal'){
            tr.addMark(start,end,schema.mark('size',{value:value==='title'?18:14}));
            tr.addMark(start,end,schema.mark('bold'));
          }
          tr.setNodeAttribute(start-1,'align',value==='title'?'center':'left');
        }
      });
      if(empty&&!state.selection.$from.parent.content.size&&!list){
        tr.setStoredMarks(value==='normal'?[]:[schema.mark('bold'),schema.mark('size',{value:value==='title'?18:14})]);
      }
      view.dispatch(tr);
    }else if(key==='clear'){
      if(empty)tr.setStoredMarks([]);else tr.removeMark(from,to);
      view.dispatch(tr);
    }else if(key==='font'&&Object.hasOwn(fonts,value)||key==='size'&&Number.isInteger(+value)&&+value>=8&&+value<=36||key==='color'&&validColor(value)){
      const mark=schema.mark(key,{value:key==='size'?Number(value):value});
      view.dispatch(empty?tr.addStoredMark(mark):tr.addMark(from,to,mark));
    }
    focus();
  }
  function insertBlock(marker:string,image?:PigeDocumentEditor.Artwork){
    if(disabled||(!image&&!Object.hasOwn(stampLabels,marker)))return;
    const block=schema.node('document_object',{marker,image:image??null});
    const tr=closeHistory(view.state.tr).replaceSelectionWith(block,false);
    let at=-1;
    tr.doc.forEach((node,pos)=>{if(node===block)at=pos;});
    if(at<0)return;
    if(!tr.doc.nodeAt(at+1)?.isTextblock)tr.insert(at+1,schema.node('paragraph'));
    tr.setSelection(TextSelection.create(tr.doc,at+2));
    view.dispatch(tr.scrollIntoView());focus();
  }
  function configure(key:'page_margins'|'watermark',value:PigeDocumentEditor.Margins|PigeDocumentEditor.Watermark|null){
    // Configurar a folha vale para todas as páginas e participa de Desfazer/Refazer.
    if(!pages||disabled)return;
    view.dispatch(closeHistory(view.state.tr).setDocAttribute(key,value));
  }
  return {command,selectRange,focus,configure,insertBlock,repaginate:()=>pages?.repaginate(),
    caretBounds:()=>view.coordsAtPos(view.state.selection.head),
    insert:(text:string)=>{if(!disabled){view.dispatch(view.state.tr.insertText(text.replace(/[\r\n]+/g,' ')).scrollIntoView());focus();}},
    destroy:()=>view.destroy(),
    load:(text:string,rich:Rich|null)=>{
      const next=stateFor(text,rich);
      if(!next.doc.eq(view.state.doc)){view.updateState(next);o.onSelection(commandState(next));}
    },
    setDisabled:(value:boolean)=>{disabled=value;view.setProps({editable:()=>!disabled});},
    matches:(term:string):[number,number][]=>{
      const out:[number,number][]=[];
      if(term){
        const escaped=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
        let offset=0;
        view.state.doc.forEach(block=>{
          if(!isObject(block)){
            for(const match of block.textContent.matchAll(new RegExp(escaped,'giu')))out.push([offset+match.index!,offset+match.index!+match[0].length]);
          }
          offset+=textOf(block).length+1;
        });
      }
      return out;
    }
  };
}

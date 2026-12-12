declare namespace PigeDocumentEditor {
  type Align='left'|'center'|'right'|'justify';
  type Run={text:string;bold?:true;italic?:true;underline?:true;size?:number;font?:'sans'|'serif'|'mono';color?:string};
  type RichText={version:1;paragraphs:{align:Align;runs:Run[];page_break_before?:true;word_layout?:Record<string,number>}[]};
  type Change={text:string;rich_text:RichText};
  type SelectionInfo={bold:boolean;italic:boolean;underline:boolean;size:number;font:string;color:string;align:Align;undo:boolean;redo:boolean;selected:boolean;pageBreak?:boolean;indent?:number};
  type Options={paginated?:boolean;onPages?:(count:number)=>void;label:string;id:string;disabled:boolean;text:string;rich:RichText|null;onChange:(c:Change)=>void;onSelection:(s:SelectionInfo)=>void;save:()=>void;find:()=>void};
}
declare const PigeEngine:{create:(root:HTMLElement,options:PigeDocumentEditor.Options)=>{
  command:(key:string,value?:string)=>void; selectRange:(start:number,end:number)=>void;
  insert:(text:string)=>void; focus:()=>void; destroy:()=>void;
  repaginate:()=>void;
  caretBounds:()=>{top:number;bottom:number};
  load:(text:string,rich:PigeDocumentEditor.RichText|null)=>void;
  setDisabled:(value:boolean)=>void;matches:(term:string)=>[number,number][];
}};

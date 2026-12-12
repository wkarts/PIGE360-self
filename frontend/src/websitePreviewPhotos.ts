namespace PigeCommunity {
  /** Identify a placement, never an asset URL. Several cells may share the same photo. */
  export function previewImage(design:SiteDesign,slug:string,path:string):SiteImage|null|undefined {
    const page=slug?design.pages.find(p=>p.slug===slug):null;
    if(slug&&!page)return;
    if(path==='image')return page?.image;
    if(!page&&path==='hero_image')return design.hero_image;
    const gallery=/^hero_gallery\.(\d+)$/.exec(path);
    if(!page&&gallery)return design.hero_gallery?.[Number(gallery[1])];
    const section=/^sections\.(\d+)(?:\.items\.(\d+))?\.image$/.exec(path);
    if(!section)return;
    const block=(page||design).sections[Number(section[1])];
    return section[2]===undefined?block?.image:block?.items?.[Number(section[2])]?.image;
  }

  // A private preview of an inactive tab or carousel item must reveal that image.
  export function revealPreviewPhoto(doc:Document,design:SiteDesign,slug:string,target:SiteImage):void {
    const images=Array.from(doc.querySelectorAll<HTMLImageElement>('img[data-photo-slot]'));
    const img=images.find(i=>!i.closest('label')&&previewImage(design,slug,i.dataset.photoSlot!)===target);
    if(!img)return;
    const radio=Array.from(doc.querySelectorAll<HTMLInputElement>('input[type=radio]')).find(input=>{
      const id=input.getAttribute('aria-controls');
      return id?doc.getElementById(id)?.contains(img):input.nextElementSibling?.contains(img);
    });
    if(radio)radio.checked=true;
  }

  // Only the authenticated editor can add controls to the private same-origin preview.
  // Keep the iframe sandboxed and prevent the controls from changing the printed layout.
  export function bindPhotoPreview(frame:HTMLIFrameElement,doc:Document,choose:(event:Event,slot:string)=>void):void {
    const toggle=frame.closest?.('.website-preview')?.querySelector<HTMLButtonElement>('[data-photo-edit-mode]');
    if(!toggle)return;
    const images=Array.from(doc.querySelectorAll<HTMLImageElement>('img[data-photo-slot]'));
    toggle.hidden=!images.length;
    toggle.textContent='Editar imagens na prévia';
    toggle.setAttribute('aria-pressed','false');
    toggle.onclick=null;
    if(!images.length)return;
    let scheduled=false;
    let enabled=false;
    const controls=images.map(img=>{
      const slot=img.dataset.photoSlot!;
      const btn=doc.createElement('button');
      btn.type='button';
      btn.textContent='Editar foto';
      btn.dataset.editPhoto=slot;
      btn.setAttribute('aria-label','Editar foto'+(img.alt?' · '+img.alt:''));
      btn.style.cssText='position:fixed;display:none;z-index:10000;background:#123448;color:white;border:2px solid #fff;border-radius:22px;padding:8px 12px;font:600 13px/18px system-ui;box-shadow:0 2px 8px #0004;cursor:pointer;transform:translate(-50%,-50%)';
      btn.onclick=event=>{event.preventDefault();event.stopPropagation();choose(event,slot);};
      return {img,btn};
    });
    function layout(){
      scheduled=false;
      if(!enabled)return;
      const width=doc.documentElement.clientWidth;
      const height=doc.documentElement.clientHeight;
      for(const {img,btn} of controls){
        const rect=img.getBoundingClientRect();
        const x=rect.left+rect.width*(rect.width>width*.8 ? .72 : .5);
        const y=rect.top+rect.height*.5;
        const visible=rect.width>92&&rect.height>44&&x>=48&&x<=width-48&&y>=20&&y<=height-20&&
          (!img.checkVisibility||img.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}));
        btn.style.display=visible?'block':'none';
        if(visible){btn.style.left=x+'px';btn.style.top=y+'px';}
      }
    }
    function schedule(){
      if(enabled&&!scheduled){scheduled=true;requestAnimationFrame(layout);}
    }
    toggle.onclick=()=>{
      enabled=!enabled;
      toggle.setAttribute('aria-pressed',String(enabled));
      toggle.textContent=enabled?'Encerrar edição na prévia':'Editar imagens na prévia';
      for(const {btn} of controls)enabled?doc.body.append(btn):btn.remove();
      schedule();
    };
    doc.addEventListener('scroll',schedule,true);
    doc.addEventListener('load',schedule,true);
    doc.addEventListener('change',schedule);
    doc.addEventListener('transitionend',schedule);
    doc.defaultView?.addEventListener('resize',schedule);
  }
}

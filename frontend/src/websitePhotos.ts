/** Each occurrence owns its own description and crop, even when two URLs match. */
namespace PigeCommunity {
  export interface PhotoPosition {
    key:string; page:string; slug:string; group:string; title:string; anchor:string;
    image:SiteImage|null; owner:object;
    write:(design:SiteDesign,image:SiteImage|null)=>void;
  }
  export function photoPositions(design?:SiteDesign):PhotoPosition[]{
    if(!design)return [];
    const home={page:'Página inicial',slug:'',group:'Capa',anchor:''};
    const positions:PhotoPosition[]=[{...home,key:'hero',image:design.hero_image,owner:design,
      title:'Imagem da capa',write:(d,v)=>{d.hero_image=v;}}];
    design.hero_gallery?.forEach((image,index)=>positions.push({
      ...home,key:'gallery-'+index,title:'Foto complementar '+(index+1),image,owner:image,
      write:(d,v)=>{if(v)d.hero_gallery[index]=v;else d.hero_gallery.splice(index,1);}
    }));
    function blocks(sections:SiteDesign['sections'],pageIndex:number){
      const page=design?.pages[pageIndex];
      const where={page:page?.title||home.page,slug:page?.slug||''};
      sections.forEach((section,index)=>{
        const at=(d:SiteDesign)=>(page?d.pages[pageIndex].sections:d.sections)[index];
        const group=[section.eyebrow,section.title].filter(Boolean).join(' · ')||'Seção '+(index+1);
        const base={...where,group,anchor:section.id};
        const key=pageIndex+'-'+index;
        positions.push({...base,key,title:'Imagem da seção',image:section.image,owner:section,
          write:(d,v)=>{at(d).image=v;}});
        section.items?.forEach((item,n)=>positions.push({
          ...base,key:key+'-'+n,title:[item.eyebrow,item.title].filter(Boolean).join(' · ')||'Item '+(n+1),
          image:item.image,owner:item,
          write:(d,v)=>{at(d).items[n].image=v;}
        }));
      });
    }
    blocks(design.sections||[],-1);
    design.pages?.forEach((page,index)=>{
      positions.push({page:page.title,slug:page.slug,anchor:'',key:'page-'+index,group:'Página interna',
        title:'Capa da página',owner:page,image:page.image,write:(d,v)=>{d.pages[index].image=v;}});
      blocks(page.sections||[],index);
    });
    return positions;
  }

  export function photoPosition(image:SiteImage):string{
    return (image.focal_x??50)+'% '+(image.focal_y??50)+'%';
  }

  // Approximate crop at 1440 and 390 px. The private preview uses the actual layout.
  const coverRatio:Record<string,number[]>={
    asas:[2.02,1.01],patio:[.84,.94],farol:[2.06,1.5],travessia:[1.74,.51],
    almanaque:[1.04,1.35],mosaico:[1.71,1.65]
  };
  export function photoFrame(position:PhotoPosition,image:SiteImage,direction:string,mobile:boolean){
    const cover=position.key==='hero';
    const ratio=cover?coverRatio[direction]:position.anchor==='vida'?[1.45,1.6]:[1.5,1.5];
    const special=cover&&direction==='asas'&&mobile&&image.url==='/api/v1/public/website-model-assets/aviao.jpg'&&image.focal_x===69&&image.focal_y===45;
    return {aspectRatio:String((ratio||[1.8,1.2])[Number(mobile)]),
      objectPosition:special?'76% 50%':photoPosition(image)};
  }
}

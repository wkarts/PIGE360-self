/** Somente identificadores públicos. A ativação de scripts pertence ao site publicado. */
namespace PigeWebsiteMarketing {
  export const blank=()=>({
    google_analytics_id:'', google_ads_id:'', google_ads_conversion_label:'',
    google_tag_manager_id:'', meta_pixel_id:'', privacy_url:'',
    google_site_verification:'', meta_domain_verification:''
  });
  export type Settings=ReturnType<typeof blank>;
  type Field={
    key:keyof Settings; label:string; sample:string; help:string;
    format?:RegExp; input?:'numeric'|'url';
  };
  const token=/^[A-Za-z0-9_-]{1,128}$/;
  export const sections:{title:string;description:string;fields:Field[]}[]=[
    {title:'Métricas e campanhas', description:'As tags só funcionam no domínio público separado do Gestor e dos portais, após o aceite do visitante. A prévia não registra acessos.',
      fields:[
        {key:'google_analytics_id', label:'Google Analytics 4', sample:'G-ABC1234567', format:/^G-[A-Z0-9]{4,20}$/,
          help:'Copie o ID de medição do fluxo de dados da Web.'},
        {key:'google_ads_id', label:'Google Ads', sample:'AW-123456789', format:/^AW-[0-9]{5,20}$/,
          help:'Use o ID de conversão da tag da escola, incluindo AW-.'},
        {key:'google_ads_conversion_label', label:'Rótulo da conversão de visita', sample:'Abc_123-Xyz', format:token,
          help:'Em Google Ads, copie o rótulo para contar pedidos de visita enviados com sucesso.'},
        {key:'google_tag_manager_id', label:'Google Tag Manager', sample:'GTM-ABC1234', format:/^GTM-[A-Z0-9]{4,20}$/,
          help:'Use o ID de um contêiner Web da escola. Evite repetir tags configuradas aqui.'},
        {key:'meta_pixel_id', label:'Pixel da Meta', sample:'123456789012345', format:/^[0-9]{5,20}$/, input:'numeric',
          help:'Copie apenas o número do pixel no Gerenciador de Eventos.'},
        {key:'privacy_url', label:'Política de privacidade', sample:'https://escola.com.br/privacidade', input:'url',
          help:'Link público em HTTPS para consultar a política no aviso de consentimento.'}
      ]},
    {title:'Verificação do domínio', description:'Estes códigos confirmam a propriedade do site sem ativar rastreamento.',
      fields:[
        {key:'google_site_verification', label:'Google Search Console', sample:'Código de verificação do Google', format:token,
          help:'Em Tag HTML, copie só o valor de content da meta google-site-verification.'},
        {key:'meta_domain_verification', label:'Domínio da Meta', sample:'Código de verificação da Meta', format:token,
          help:'Em Domínios, copie só o valor de content da meta facebook-domain-verification.'}
      ]}
  ];
  export function issue(field:Field, data:Settings):string {
    const value=data[field.key];
    if(!value)return '';
    if(field.key==='google_ads_conversion_label'&&!data.google_ads_id)return 'Informe também o ID do Google Ads.';
    if(field.format&&!field.format.test(value)){
      if(field.format===token)return 'Use até 128 letras, números, hífens ou sublinhados. Cole apenas o código.';
      if(field.input==='numeric')return 'Use de 5 a 20 dígitos.';
      return 'Confira o formato, por exemplo '+field.sample+'.';
    }
    if(field.key==='privacy_url'){
      const error='Use uma URL HTTPS sem espaços, usuário ou senha, com até 500 caracteres.';
      if(value.length>500||!/^https:\/\/[^/]/i.test(value)||/[\s<>"\\]/.test(value))return error;
      try{
        const url=new URL(value);
        if(!url.hostname||url.username||url.password||url.port==='0'||value.split('/')[2].includes('@'))return error;
        let decoded=value;
        for(let i=0;i<3;i++){
          decoded=decodeURIComponent(decoded.replace(/%(?![a-f\d]{2})/gi,'%25'));
          if(/[<>"\\\p{Cc}]/u.test(decoded))return error;
        }
      }catch{return error;}
    }
    return '';
  }
  export function firstInvalid(data:Settings):Field|undefined{
    return sections.flatMap(group=>group.fields).find(field=>issue(field,data));
  }
  export function usesTags(data:Settings):boolean{
    return Boolean(data.google_tag_manager_id||data.google_analytics_id||data.meta_pixel_id||data.google_ads_id);
  }
  export function combined(data:Settings):boolean{
    return Boolean(data.google_tag_manager_id&&(data.google_analytics_id||data.meta_pixel_id||data.google_ads_id));
  }
  export function filled(data:Settings):boolean{return Object.values(data).some(Boolean);}
}

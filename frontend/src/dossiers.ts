namespace PigeDossier {
  type Row=PigeAPI.Row;
  export interface FamilyRow { id:string;version?:number;direction:'guardian'|'student';peer:{id:string;name:string;phone?:string;cpf?:string};relationship:string;legal:boolean;financial:boolean;pickup:boolean;primary_contact:boolean;active:boolean;new_person?:Record<string,unknown>;local?:boolean }
  export interface Reply {person:Row;profiles:Record<string,Row>;family:{items:FamilyRow[];page:number;total:number}}
  export const disabilityChoices=[{value:'blindness',label:'Cegueira'},{value:'deafness',label:'Surdez'},{value:'deafblindness',label:'Surdocegueira'},{value:'intellectual_disability',label:'Deficiência intelectual'},{value:'low_vision',label:'Baixa visão'},{value:'hearing_impairment',label:'Deficiência auditiva'},{value:'physical_disability',label:'Deficiência física'},{value:'multiple_disabilities',label:'Deficiência múltipla'},{value:'autism',label:'Transtorno do espectro autista'},{value:'giftedness',label:'Altas habilidades ou superdotação'}];
  export const learningDisorderChoices=[{value:'dyscalculia',label:'Discalculia ou outro transtorno da matemática e raciocínio lógico'},{value:'dysgraphia',label:'Disgrafia'},{value:'dysorthographia',label:'Disortografia ou outro transtorno da escrita e ortografia'},{value:'speech_disorder',label:'Dislalia ou outro transtorno da linguagem e comunicação'},{value:'dyslexia',label:'Dislexia'},{value:'adhd',label:'Transtorno do Déficit de Atenção com Hiperatividade (TDAH)'},{value:'auditory_processing_disorder',label:'Transtorno do Processamento Auditivo Central (TPAC)'}];
  export function enrollmentDetails(value:unknown):PigeAPI.EnrollmentDetails {
    const source=value&&typeof value==='object'&&!Array.isArray(value)?JSON.parse(JSON.stringify(value)) as Record<string,unknown>:{};
    const text=(key:string)=>typeof source[key]==='string'?source[key] as string:'';
    const answer=(key:string)=>typeof source[key]==='boolean'?source[key] as boolean:null;
    const choices=(key:string)=>Array.isArray(source[key])?(source[key] as unknown[]).filter((item):item is string=>typeof item==='string'):[];
    return {...source,religion:text('religion'),resides_with:['parents','mother','father','other'].includes(text('resides_with'))?text('resides_with') as PigeAPI.EnrollmentDetails['resides_with']:'',resides_with_other:text('resides_with_other'),has_health_plan:answer('has_health_plan'),preferred_hospital:text('preferred_hospital'),continuous_medication:answer('continuous_medication'),has_allergies:answer('has_allergies'),has_disability:answer('has_disability'),disabilities:choices('disabilities'),has_learning_disorder:answer('has_learning_disorder'),learning_disorders:choices('learning_disorders'),image_authorization:answer('image_authorization')};
  }
  export function enrollmentDetailsSummary(value:unknown):string {
    const details=enrollmentDetails(value), parts:string[]=[];
    const answer=(value:boolean|null)=>value===null?'Não informado':value?'Sim':'Não';
    if(details.religion)parts.push('Religião: '+details.religion);
    if(details.resides_with)parts.push('Reside com: '+({parents:'Pais',mother:'Mãe',father:'Pai',other:'Outros'}[details.resides_with])+(details.resides_with==='other'&&details.resides_with_other?' · '+details.resides_with_other:''));
    parts.push('Plano de saúde: '+answer(details.has_health_plan));
    if(details.preferred_hospital)parts.push('Hospital: '+details.preferred_hospital);
    parts.push('Medicamento contínuo: '+answer(details.continuous_medication),'Alergias: '+answer(details.has_allergies),'Deficiência, TEA ou altas habilidades: '+answer(details.has_disability));
    if(details.disabilities.length)parts.push(details.disabilities.map(key=>disabilityChoices.find(item=>item.value===key)?.label||key).join(', '));
    parts.push('Transtornos da aprendizagem: '+answer(details.has_learning_disorder));
    if(details.learning_disorders.length)parts.push(details.learning_disorders.map(key=>learningDisorderChoices.find(item=>item.value===key)?.label||key).join(', '));
    parts.push('Autorização de uso de imagem: '+answer(details.image_authorization));
    return parts.join(' · ');
  }
  export function enrollmentDetailsError(value:unknown):string {
    const details=enrollmentDetails(value);
    if(details.has_disability===false&&details.disabilities.length)return 'A resposta sobre deficiência, TEA ou altas habilidades está como Não, mas há tipos selecionados. Desmarque os tipos ou ajuste a resposta.';
    if(details.has_learning_disorder===false&&details.learning_disorders.length)return 'A resposta sobre transtornos da aprendizagem está como Não, mas há tipos selecionados. Desmarque os tipos ou ajuste a resposta.';
    return '';
  }
  const emptyDraft=()=>({direction:'guardian' as 'guardian'|'student',person_id:'',relationship:'Responsável',legal:false,financial:false,pickup:false,primary_contact:false,active:true,newMode:false,name:'',cpf:'',birth_date:'',phone:'',email:'',marital_status:'',occupation:'',rg:'',rg_issuer:'',birth_certificate:'',mother_name:'',father_name:'',postal_code:'',street:'',address_number:'',address_complement:'',district:'',city:'',state:'',country:'',address:''});
  export function create(){
    const state=Vue.reactive({active:false,loading:false,error:'',personId:'',personVersion:0,photoFileId:undefined as PigeAPI.Value|undefined,profiles:{} as Record<string,Row>,rows:[] as FamilyRow[],operations:{} as Record<string,FamilyRow>,editor:false,editId:'',query:'',matches:[] as Row[],searching:false,draft:emptyDraft(),page:1,total:0});
    let root='',sequence=0,searchSequence=0,draftId=0;
    let pending:Promise<void>=Promise.resolve();
    let timer:ReturnType<typeof setTimeout>|null=null;
    const businessProfileKeys=['contact_name','category','reference','notes'];
    const profileFields:Record<string,string[]>={student:['previous_school','nis','sus_card','inep_code','health_plan','allergies','medications','health_notes','special_needs','authorized_transport','student_notes','enrollment_details'],teacher:['registration_number','professional_registration','employment_type','employment_status','admission_date','termination_date','inep_code','education_institution','degree_course','specialization','teaching_areas','workload_hours','profile_notes'],employee:['employee_number','employment_type','employment_status','admission_date','termination_date','department','job_title','work_schedule','supervisor_name','profile_notes'],supplier:businessProfileKeys,service_provider:businessProfileKeys,customer:businessProfileKeys,partner:businessProfileKeys};
    function eligible(kind:string):boolean{return ['person','guardian','student','student-edit','teacher','teacher-edit','employee','employee-edit'].includes(kind);}
    function primaryKind(kind:string):string{return kind.startsWith('student')?'student':kind.startsWith('teacher')?'teacher':kind.startsWith('employee')?'employee':'';}
    function start(base:string,kind:string,form:PigeAPI.FormDataMap,target:Row|null):Promise<void>{
      const current=++sequence;root=base;state.active=eligible(kind);state.loading=false;state.error='';state.rows=[];state.operations={};state.profiles={};state.editor=false;state.personId='';state.personVersion=0;state.photoFileId=undefined;state.page=1;state.total=0;state.matches=[];state.query='';state.draft=emptyDraft();
      const person=(target?.person as Row|undefined)||target;
      if(!state.active||!person?.id){pending=Promise.resolve();return pending;}
      state.personId=person.id;state.personVersion=person.version;state.loading=true;
      pending=PigeAPI.request<Reply>(root+'/persons/'+person.id+'/dossier').then(result=>{
        if(current!==sequence)return;state.personVersion=result.person.version;state.photoFileId=result.person.photo_file_id as PigeAPI.Value|undefined;state.profiles=result.profiles;state.rows=result.family.items;state.total=result.family.total;
        const primary=primaryKind(kind);
        for(const key of Object.keys(form)){
          if(key.includes('__')){const [profile,field]=key.split('__');if(result.profiles[profile])form[key]=field==='enrollment_details'?enrollmentDetails(result.profiles[profile][field]):(result.profiles[profile][field]??'') as PigeAPI.Value;}
          else if(primary&&profileFields[primary].includes(key)&&result.profiles[primary])form[key]=key==='enrollment_details'?enrollmentDetails(result.profiles[primary][key]):(result.profiles[primary][key]??'') as PigeAPI.Value;
          else if(key in result.person)form[key]=result.person[key] as PigeAPI.Value;
        }
      }).catch(e=>{if(current===sequence)state.error=e instanceof Error?e.message:String(e);}).finally(()=>{if(current===sequence)state.loading=false;});
      return pending;
    }
    function dirty():boolean{return state.active&&(Object.keys(state.operations).length>0||(state.editor&&Boolean(state.draft.person_id||state.draft.name||state.draft.phone)));}
    function begin(student:boolean):void{state.editor=true;state.editId='';state.error='';state.query='';state.matches=[];state.draft={...emptyDraft(),direction:student?'guardian':'student'};}
    function edit(row:FamilyRow):void{state.editId=row.id;state.editor=true;state.error='';state.draft={...emptyDraft(),...(row.new_person||{}),...row,person_id:row.peer.id,newMode:Boolean(row.new_person),name:row.peer.name,cpf:String(row.new_person?.cpf||''),birth_date:String(row.new_person?.birth_date||''),phone:String(row.new_person?.phone||''),email:String(row.new_person?.email||'')};}
    function toggle(row:FamilyRow):void{if(row.local){state.rows=state.rows.filter(x=>x.id!==row.id);delete state.operations[row.id];return;}row.active=!row.active;state.operations[row.id]={...row};}
    function search():void{if(timer)clearTimeout(timer);const current=++searchSequence;state.matches=[];state.draft.person_id='';timer=setTimeout(async()=>{const q=state.query.trim();if(q.length<2)return;state.searching=true;try{const result=await PigeAPI.request<PigeAPI.Page<Row>>(root+'/persons?entity_kind=individual&active=true&page_size=20&q='+encodeURIComponent(q)+(state.draft.direction==='student'?'&type_code=student':''));if(current===searchSequence)state.matches=result.items.filter(p=>p.id!==state.personId&&(state.draft.direction!=='student'||Boolean(p.student_id)));}catch(e){if(current===searchSequence)state.error=e instanceof Error?e.message:String(e);}finally{if(current===searchSequence)state.searching=false;}},250);}
    function choose(person:Row):void{state.draft.person_id=person.id;state.draft.name=String(person.name);state.query=String(person.name);state.matches=[];}
    function stage():void{
      const d=state.draft;state.error='';
      if(d.relationship.trim().length<2){state.error='Informe o parentesco ou tipo de relacionamento.';return;}
      if(!state.editId&&!d.person_id&&!d.newMode){state.error='Selecione uma pessoa ou cadastre uma nova.';return;}
      if(d.newMode&&(d.name.trim().length<2||(d.direction==='student'&&!d.birth_date))){state.error='Informe o nome e, para aluno, a data de nascimento.';return;}
      const old=state.rows.find(r=>r.id===state.editId),id=old?.id||('new-'+(++draftId));
      if(!old&&!d.newMode&&state.rows.some(r=>r.peer.id===d.person_id&&r.direction===d.direction)){state.error='Este vínculo já está na ficha. Use Editar ou Reativar.';return;}
      const row:FamilyRow={id,version:old?.version,local:old?.local??!old,direction:d.direction,peer:{id:d.person_id,name:d.name},relationship:d.relationship.trim(),legal:d.legal,financial:d.financial,pickup:d.pickup,primary_contact:d.primary_contact,active:d.active};
      if(d.newMode)row.new_person={name:d.name.trim(),cpf:d.cpf||null,birth_date:d.birth_date||null,phone:d.phone,email:d.email,marital_status:d.marital_status,occupation:d.occupation,rg:d.rg,rg_issuer:d.rg_issuer,birth_certificate:d.birth_certificate,mother_name:d.mother_name,father_name:d.father_name,postal_code:d.postal_code,street:d.street,address_number:d.address_number,address_complement:d.address_complement,district:d.district,city:d.city,state:d.state,country:d.country,address:d.address,entity_kind:'individual',person_types:d.direction==='student'?['student']:['guardian']};
      if(old)state.rows.splice(state.rows.indexOf(old),1,row);else state.rows.push(row);
      state.operations[id]=row;state.editor=false;state.editId='';state.draft=emptyDraft();
    }
    function cancelEditor():void{state.editor=false;state.draft=emptyDraft();state.editId='';state.error='';}
    async function more():Promise<void>{if(!state.personId||state.loading)return;state.loading=true;try{const result=await PigeAPI.request<Reply['family']>(root+'/persons/'+state.personId+'/family?page='+(state.page+1));state.rows.push(...result.items.map(x=>state.operations[x.id]||x));state.page=result.page;state.total=result.total;}finally{state.loading=false;}}
    async function save(kind:string,form:PigeAPI.FormDataMap,photo:File|null,removePhoto=false):Promise<Reply>{
      await pending;if(state.error)throw new Error(state.error);if(state.editor)throw new Error('Conclua o vínculo em edição com “Adicionar à ficha”, ou cancele essa edição.');
      const person:Record<string,unknown>={...form};delete person.photo;
      const profiles:Record<string,{version?:number;data:Record<string,unknown>}>={};const primary=primaryKind(kind);
      for(const [profile,keys] of Object.entries(profileFields)){
        const data:Record<string,unknown>={};let changed=false;
        for(const key of keys){const field=primary===profile?key:profile+'__'+key;if(field in person){const value=key==='enrollment_details'?enrollmentDetails(person[field]):person[field];if(key==='enrollment_details'&&(primary===profile||(Array.isArray(form.person_types)&&form.person_types.includes(profile)))){const error=enrollmentDetailsError(value);if(error)throw new Error(error);}delete person[field];const previous=key==='enrollment_details'?enrollmentDetails(state.profiles[profile]?.[key]):state.profiles[profile]?.[key]??'';if(JSON.stringify(value??'')!==JSON.stringify(previous))changed=true;data[key]=value;}}
        if((primary===profile||(Array.isArray(form.person_types)&&form.person_types.includes(profile)))&&(changed||!state.profiles[profile]))profiles[profile]={version:state.profiles[profile]?.version,data};
      }
      const types=Array.isArray(person.person_types)?person.person_types.map(String):[];
      if(primary&&!types.includes(primary))types.push(primary);if(kind==='guardian'&&!types.includes('guardian'))types.push('guardian');person.person_types=types;
      for(const key of ['cpf','birth_date','rg_issued_on'])person[key]=person[key]||null;
      const family=Object.values(state.operations).map(r=>({...(r.local?{}:{link_id:r.id,version:r.version}),direction:r.direction,person_id:r.new_person?null:r.peer.id,new_person:r.new_person||null,relationship:r.relationship,legal:r.legal,financial:r.financial,pickup:r.pickup,primary_contact:r.primary_contact,active:r.active}));
      const payload={person_id:state.personId||null,version:state.personVersion||null,person,profiles,family,...(removePhoto?{remove_photo:true}:{})};
      if(photo){const body=new FormData();body.set('payload',JSON.stringify(payload));body.set('file',photo);return PigeAPI.request<Reply>(root+'/person-dossiers/with-photo',{method:'POST',body});}
      return PigeAPI.post<Reply>(root+'/person-dossiers',payload);
    }
    return {state, eligible, start, dirty, begin, edit, toggle, search, choose, stage, cancelEditor, more, save};
  }
}

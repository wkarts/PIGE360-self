namespace PigeTeacher {
  const operator=Vue.reactive({open:false});
  interface Assignment {id:string;class_group_id:string;class_name:string;subject_name:string;year_name:string;shift_name:string|null}
  interface Diary {id:string;teacher_assignment_id:string;component:string}
  interface Agenda {starts_on:string;ends_on:string;assignments:Assignment[];diaries:Diary[];events:{id:string;diary_id:string;date:string;title:string;kind:string}[]}
  const diaryTasks = [
    {id:'lessons',label:'Registro de aulas',icon:'academic',tab:'diaries',permission:'diary.write'},
    {id:'planning',label:'Planejamento de aulas',icon:'clock',tab:'planning',permission:'diary.write'},
    {id:'attendance',label:'Chamada e frequência',icon:'enrollment',tab:'attendance',permission:'diary.attendance'},
    {id:'assessments',label:'Avaliações e recuperação',icon:'documents',tab:'assessments',permission:'diary.assessments'},
    {id:'grades',label:'Lançamento de notas',icon:'reports',tab:'grades',permission:'diary.assessments'},
    {id:'bulletins',label:'Boletins da turma',icon:'reports',tab:'bulletins',permission:'diary.reports'},
  ];
  const pages = [
    {id:'overview',label:'Visão geral',icon:'dashboard'},
    {id:'workshops',label:'Minhas Oficinas e Atividades',icon:'academic'},
    {id:'agenda',label:'Minha programação',icon:'clock'},
    {id:'diary',label:'Diário de classe',icon:'academic'},
    {id:'materials',label:'Atividades e trabalhos',icon:'documents'},
    ...diaryTasks,
    {id:'news',label:'Avisos e publicações',icon:'bell'},
    {id:'support',label:'Atendimento',icon:'school'},
    {id:'webmail',label:'E-mail',icon:'email'},
  ];
  const mail=PigePortalMail.use(PigeAPI.request);
  const sidebarKey='pige.teacher.sidebar.collapsed';
  function savedSidebar():boolean {
    try{return localStorage.getItem(sidebarKey)==='true';}catch{return false;}
  }
  const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia'}).format(new Date());
  const s=Vue.reactive({ready:false,busy:false,diaryLoading:false,error:'',email:'',password:'',passwordVisible:false,
    supplyPlaces:[] as {id:string;name:string}[],supply:{location_id:'',class_id:'',description:'',quantity:'',reason:'',key:''},supplyProtocol:'',
    user:null as PigeAPI.User|null,schools:[] as {id:string;name:string}[],schoolId:'',
    requestedDiary:undefined as {id:string;tab?:string;discardApproved?:boolean}|undefined,section:'overview',tabs:['overview'],sidebarCollapsed:savedSidebar(),menuOpen:false,
    news:[] as {id:string;title:string;content:string;summary:string}[],newsPage:1,newsTotal:0,week:today(),agenda:null as Agenda|null});
  const rail=PigeSidebarRail.use(()=>s.sidebarCollapsed);
  let loadedSchoolId='',sessionVersion=0;
  function clear(){
    sessionVersion++;PigeDialogs.cancelPending();
    rail.close();
    loadedSchoolId='';mail.clear();PigeAPI.clear();PigeMFA.clear();s.user=null;s.schools=[];s.schoolId='';s.password='';s.passwordVisible=false;
    s.section='overview';s.tabs=['overview'];s.requestedDiary=undefined;s.menuOpen=false;s.news=[];s.agenda=null;s.week=today();s.error='';
  }
  async function run(work:()=>Promise<void>){
    if(s.busy)return;s.busy=true;s.error='';
    try{await work();}catch(e){if((e as Error).name!=='AbortError')s.error=(e as Error).message;}finally{s.busy=false;}
  }
  async function agenda(){
    const id=s.schoolId,week=s.week;
    if(!id || !week || (!available('agenda') && !available('diary')))return;
    const resource=available('agenda')?'programacao':'atribuicoes';
    const data=await PigeAPI.request<Agenda>('/teacher/schools/'+id+'/'+resource+'?week='+encodeURIComponent(week));
    if(id===s.schoolId && week===s.week)s.agenda=data;
  }
  async function school(id:string){
    sessionVersion++;PigeDialogs.cancelPending();
    rail.close();
    if(s.schoolId && s.schoolId!==id)PigeDiary.clearPilotContext(s.schoolId);
    s.supplyPlaces=[];s.supplyProtocol='';s.supply={location_id:'',class_id:'',description:'',quantity:'',reason:'',key:''};
    loadedSchoolId='';mail.clear();s.agenda=null;s.news=[];s.newsPage=1;s.newsTotal=0;
    s.section='overview';s.tabs=['overview'];s.requestedDiary=undefined;s.schoolId=id;PigeAPI.setActiveSchool(id);
    if(s.user)s.user={...s.user,permissions:[],teacher_routines:[]};
    if(!id)return;
    s.user=await PigeAPI.request<PigeAPI.User>('/auth/me');
    loadedSchoolId=id;
    const places=s.user.permissions.includes('teacher.classes.read')?await PigeAPI.request<typeof s.supplyPlaces>('/teacher/schools/'+id+'/supply-requests'):[];
    if(s.schoolId!==id)return;
    s.supplyPlaces=places;
    await Promise.all([agenda(),s.user.teacher_routines?.includes('mail')?mail.load(id):Promise.resolve()]);
  }
  async function requestSupply(){
    if(!s.supply.key)s.supply.key=String(Date.now())+'-'+Math.random().toString(36).slice(2);
    const result=await PigeAPI.post<{id:string}>('/teacher/schools/'+s.schoolId+'/supply-requests',s.supply);
    s.supplyProtocol=result.id;s.supply={location_id:'',class_id:'',description:'',quantity:'',reason:'',key:''};
  }
  async function workspace(){
    s.schools=await PigeAPI.request<typeof s.schools>('/teacher/schools');
    const link=new URLSearchParams(location.search);
    const linked=location.hash==='#diario' && s.schools.find(item=>item.id===link.get('diarioPiloto'));
    await school((linked && linked.id)||s.schools.find(item=>item.id===s.schoolId)?.id||s.schools[0]?.id||'');
    if(linked && available('diary') && !unavailable('diary')){s.tabs.push('diary');s.section='diary';}
  }
  async function enter(session:PigeAPI.SessionResponse){
    if(!['teacher','instructor'].includes(session.user.role)){
      PigeAPI.clear();s.error='Esta área requer uma conta de Professor. Confira o perfil com a Secretaria.';return;
    }
    PigeAPI.useSession(session);s.user=session.user;await workspace();
  }
  async function login(){await run(async()=>{
    const password=s.password;s.password='';s.passwordVisible=false;
    const data=await PigeAPI.post<Record<string,unknown>>('/auth/login',{email:s.email,password});
    if(!await PigeMFA.accept(data))await enter(data as unknown as PigeAPI.SessionResponse);
  });}
  async function logout(){if(await canLeaveSchool('Sair do portal?','Sair'))await run(async()=>{await PigeAPI.post('/auth/logout',{});clear();});}
  async function start(){
    await PigeInstitution.load();
    try{const session=await PigeAPI.refresh();await enter(session);}
    catch(e){if((e as {status?:number}).status!==401)s.error=(e as Error).message;}
    finally{s.ready=true;}
  }
  async function selectSchool(event:Event){
    const select=event.target as HTMLSelectElement,target=select.value;
    select.value=s.schoolId;
    if(!await canLeaveSchool('Trocar de instituição?','Trocar de instituição') || !s.schools.some(item=>item.id===target))return;
    await run(()=>school(target));
  }
  async function publications(page=1){
    const id=s.schoolId;
    if(!available('news'))return;
    const feed=await PigeAPI.request<{items:typeof s.news;total:number}>('/schools/'+id+'/community-feed?kind=news&page_size=10&page='+page);
    if(id===s.schoolId){s.news=feed.items;s.newsTotal=feed.total;s.newsPage=page;}
  }
  function can(permission:string):boolean{return s.user?.permissions.includes(permission)===true;}
  function available(section:string):boolean {
    if(section==='overview'||section==='help')return true;
    if(!s.schoolId || !s.user)return false;
    if(section==='workshops')return can('workshops.teach');
    if(s.user.role==='instructor')return false;
    if(section==='support')return true;
    const task=diaryTasks.find(item=>item.id===section);
    if(task)return available('diary') && can(task.permission);
    const routines=s.user.teacher_routines;
    if(section==='webmail')return Boolean(routines?.includes('mail') && mail.state.available);
    if(routines)return routines.includes(section);
    return section==='news' || (['agenda','diary','materials'].includes(section) && can('diary.read'));
  }
  function unavailable(section:string):boolean {
    if(diaryTasks.some(task=>task.id===section) && s.diaryLoading)return true;
    return ['diary','materials'].includes(section) && !s.agenda?.diaries.length;
  }
  function navigation(){return pages.filter(item=>available(item.id));}
  function sidebarGroups(){
    const links=navigation();
    return [
      {id:'teacher-routine-menu',label:'Rotina docente',icon:'academic',items:links.filter(item=>['workshops','agenda','diary','materials'].includes(item.id))},
      {id:'teacher-teaching-menu',label:'Ensino e aprendizagem',icon:'enrollment',items:links.filter(item=>diaryTasks.some(task=>task.id===item.id))},
      {id:'teacher-services-menu',label:'Comunicação',icon:'bell',items:links.filter(item=>['news','support','webmail'].includes(item.id))},
    ].filter(group=>group.items.length);
  }
  const tabIcon = (id:string) => pages.find(item=>item.id===id)?.icon || 'academic';
  function title(section:string):string {
    return section==='help'?'Guia de uso':pages.find(item=>item.id===section)?.label || '';
  }
  function initials(name:string):string {
    const words=name.trim().split(/\s+/);
    return ((words[0]?.[0]||'')+(words.length>1?words[words.length-1][0]:'')).toLocaleUpperCase('pt-BR');
  }
  function metrics(){
    const data=s.agenda;
    if(!data)return [];
    const result=[];
    if(available('diary')){
      result.push({label:'Turmas',value:new Set(data.assignments.map(a=>a.class_group_id)).size,icon:'students',caption:'Com atribuição docente'},
        {label:'Diários vinculados',value:data.diaries.length,icon:'academic',caption:'Nas suas disciplinas'});
    }
    if(available('agenda')){
      result.push({label:'Aulas registradas',value:data.events.filter(e=>e.kind==='Aula registrada').length,icon:'clock',caption:'Na semana selecionada'},
        {label:'Avaliações',value:data.events.filter(e=>e.kind==='Avaliação').length,icon:'enrollment',caption:'Na semana selecionada'});
    }
    return result;
  }
  function focusTab(){
    Vue.nextTick(()=>document.getElementById('teacher-tab-'+s.section)?.focus());
  }
  function navigate(section:string,focusHeading=true){
    if(s.busy || !available(section) || unavailable(section))return;
    if(section!==s.section)PigeDialogs.cancelPending();
    rail.close();
    if(section!=='diary' && location.hash==='#diario')history.replaceState(history.state,'',location.pathname+location.search);
    if(!s.tabs.includes(section))s.tabs.push(section);
    s.menuOpen=false;s.section=section;PigePortalTabs.reveal();
    if(focusHeading)void Vue.nextTick(()=>document.getElementById('teacher-title')?.focus());
    if(section==='news')void run(()=>publications());
    if(section==='agenda')void run(agenda);
  }
  function openTask(section:string){
    const task=diaryTasks.find(item=>item.id===section);
    const diaries=s.agenda?.diaries;
    if(task && available(section) && diaries?.length===1){void openDiary(diaries[0].id,task.tab);return;}
    navigate(section);
  }
  function supportDraft(){return Boolean(document.querySelector('#teacher-protocols [data-workspace-dirty="true"]'));}
  function supportBusy(){return Boolean(document.querySelector('#teacher-protocols [aria-busy="true"]'));}
  function diaryBusy(){return Boolean(document.querySelector('#teacher-diary [aria-busy="true"]'));}
  function diaryDraft(){return Boolean(document.querySelector('#teacher-diary [data-workspace-dirty="true"]'));}
  function workspaceKey(){return JSON.stringify([sessionVersion,s.schoolId,s.user?.id,s.section,s.tabs,s.requestedDiary]);}
  async function canLeaveSchool(heading:string,action:string):Promise<boolean> {
    if(s.busy || supportBusy() || diaryBusy())return false;
    const warnings=[];
    if(diaryDraft())warnings.push('As alterações do diário ainda não foram salvas.');
    if(supportDraft())warnings.push('A mensagem de atendimento ainda não foi enviada.');
    if(s.tabs.includes('webmail'))warnings.push('Confira se as mensagens em edição foram salvas em Rascunhos.');
    if(!warnings.length)return true;
    const previous=workspaceKey();
    const approved=await PigeDialogs.confirm(warnings.join(' '),{title:heading,confirmLabel:action,cancelLabel:'Voltar',destructive:true});
    return approved && previous===workspaceKey() && !s.busy && !supportBusy() && !diaryBusy();
  }
  async function openDiary(id:string,tab:string){
    const allowed=()=>!s.busy && !diaryBusy() && available('diary') && s.agenda?.diaries.some(d=>d.id===id) && (tab!=='materials'||available('materials'));
    if(!allowed())return;
    let discardApproved=false;
    if(diaryDraft()){
      const previous=workspaceKey();
      const approved=await PigeDialogs.confirm('As alterações do diário que ainda não foram salvas serão descartadas.',{
        title:'Continuar para a rotina do diário?',confirmLabel:'Continuar',cancelLabel:'Voltar',destructive:true
      });
      if(!approved||previous!==workspaceKey()||!allowed())return;
      discardApproved=true;
    }
    s.requestedDiary=discardApproved?{id,tab,discardApproved:true}:{id,tab};
    navigate('diary',false);
  }
  async function closeTabs(section?:string){
    if(s.busy || section==='overview' || s.tabs.length<2)return;
    const closingDiary=s.tabs.includes('diary') && (!section || section==='diary');
    if(closingDiary && document.querySelector('#teacher-diary [aria-busy="true"]'))return;
    const dirty=closingDiary && document.querySelector('#teacher-diary [data-workspace-dirty="true"]');
    const closingSupport=s.tabs.includes('support') && (!section || section==='support');
    if(closingSupport && supportBusy())return;
    const supportWarning=closingSupport&&supportDraft()?' A mensagem de atendimento ainda não enviada será descartada.':'';
    const closingMail=s.tabs.includes('webmail') && (!section || section==='webmail');
    const previousContext=workspaceKey();
    if(section){
      const diaryWarning=dirty?' As alterações do diário que ainda não foram salvas serão descartadas.':'';
      const mailWarning=closingMail?' Confira se as mensagens em edição foram salvas em Rascunhos.':'';
      if((dirty || closingMail || supportWarning) && !await PigeDialogs.confirm((diaryWarning+mailWarning+supportWarning).trim(),{
        title:'Fechar a guia '+title(section)+'?',confirmLabel:'Fechar guia',cancelLabel:'Voltar',destructive:true
      }))return;
    }else{
      const pending=[];
      if(dirty)pending.push('alterações no diário de classe');
      if(supportWarning)pending.push('mensagem de atendimento');
      if(closingMail)pending.push('mensagens em edição no E-mail');
      if(!await PigePortalTabs.confirmClose(title('overview'),pending))return;
    }
    if(previousContext!==workspaceKey() || s.busy || (closingSupport&&supportBusy()) || (closingDiary&&diaryBusy()))return;
    const previous=s.section;
    s.tabs=section?s.tabs.filter(id=>id!==section):['overview'];
    if(closingDiary)s.requestedDiary=undefined;
    if(!s.tabs.includes(previous))navigate('overview',false);
    focusTab();
  }
  function tabKeys(event:KeyboardEvent):void{
    const key=PigePortalTabs.keyTarget(event,s.tabs,s.section);
    if(key){navigate(key,false);focusTab();}
  }
  function toggleSidebar(){
    rail.close();
    s.sidebarCollapsed=!s.sidebarCollapsed;PigePortalTabs.reveal();
    try{localStorage.setItem(sidebarKey,String(s.sidebarCollapsed));}catch{/* A escolha continua válida nesta janela. */}
  }
  async function retry(){
    if(!s.schools.length || !s.schoolId || loadedSchoolId!==s.schoolId){await workspace();return;}
    if(s.section==='news'){await publications(s.newsPage);return;}
    await agenda();
  }
  function toggleMenu(open:boolean){
    s.menuOpen=open;
    void Vue.nextTick(()=>document.getElementById(open?'teacher-menu-close':'teacher-menu-toggle')?.focus());
  }
  function menuKey(e:KeyboardEvent){
    if(!s.menuOpen)return;
    if(e.key==='Escape'){e.preventDefault();toggleMenu(false);}
    if(e.key==='Tab'){
      const items=Array.from(document.querySelectorAll<HTMLElement>('#teacher-navigation button:not([disabled]), #teacher-navigation a[href]')).filter(item=>item.getClientRects().length);
      const first=items[0],last=items[items.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}
      if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
    }
  }
  function date(value:string){return new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(value+'T12:00:00Z'));}
  function group(diaryId:string){
    const diary=s.agenda?.diaries.find(item=>item.id===diaryId);
    const assignment=s.agenda?.assignments.find(item=>item.id===diary?.teacher_assignment_id);
    return [assignment?.class_name,diary?.component].filter(Boolean).join(' · ');
  }
  Vue.createApp({render:PigeRenders.teacherPortal,components:{'assistant-operator':PigeOperator.component,'workshop-panel':PigeWorkshops.component,'portal-protocols':PigePortalProtocols.component,'school-diary':PigeDiary.component,'portal-mail':PigePortalMail.component},setup(){
    PigeOperator.useLauncher({identity:()=>s.user?.id?'pige-teacher:'+s.user?.id:'',disabled:()=>s.busy||!s.schoolId,expanded:()=>operator.open,toggle:()=>{operator.open=!operator.open;}});
    Vue.watch(()=>[s.schoolId,s.user?.id,s.user?.permissions.join(','),s.user?.teacher_routines?.join(','),mail.state.available].join('|'),()=>rail.close());
    Vue.watch(()=>[s.ready,s.user?.id,s.user?.role,s.schoolId].join('|'),()=>{
      if(s.user&&s.schoolId)void PigeSupport.load(s.schoolId,'teacher_portal',s.user.id);
      else if(s.ready&&!s.user)void PigeSupport.load(undefined,'login');
      else PigeSupport.dispose();
    });
    Vue.watch(()=>[s.schoolId,s.user?.id].join('|'),()=>{operator.open=false;});
    Vue.onMounted(rail.mount);Vue.onUnmounted(rail.dispose);
    Vue.onUnmounted(PigeSupport.dispose);

    Vue.onMounted(()=>{
      PigeMFA.init(PigeAPI.request,data=>enter(data as unknown as PigeAPI.SessionResponse),logout);
      window.addEventListener('pige-session-expired',()=>{clear();s.error='Sessão encerrada. Entre novamente.';});
      window.addEventListener('resize',()=>{if(innerWidth>800)s.menuOpen=false;PigePortalTabs.reveal();});
      void start();
    });
    return {operator,operatorTransport:PigeAPI.request,s,rail,requestSupply,tabIcon,sidebarGroups,diaryTasks,openTask,mail,download:PigeAPI.download,available,unavailable,can,navigation,title,initials,metrics,openDiary,closeTabs,tabKeys,toggleSidebar,retry,pilotForSchool:PigeDiary.pilotForSchool,navigate,toggleMenu,menuKey,publications,identity:PigeInstitution.state,mfa:PigeMFA,login,logout,run,agenda,workspace,date,group,selectSchool};
  }}).mount('#teacher');
}

namespace PigeWorkshops {
  type Row = Record<string, any>;
  interface Props {
    area: 'manager' | 'teacher' | 'family' | 'public';
    schoolId: string;
    managerView?: ManagerView;
    managerActive?: boolean;
    campaignRequest?: number;
    navigate?: (page: ManagerView) => Promise<void>;
    studentId?: string;
    campaign?: string;
    request: <T>(path: string, init?: RequestInit) => Promise<T>;
    download?: (path: string, name: string) => Promise<void>;
  }
  const kinds: Record<string, string> = {
    programs: 'Programas',
    types: 'Tipos de atividade',
    activities: 'Atividades e oficinas',
    spaces: 'Espaços compartilhados',
    groups: 'Turmas',
    offers: 'Ofertas e combos',
    campaigns: 'Campanhas',
  };
  // Cada rota usa uma guia de trabalho do Gestor, não um seletor de telas.
  export const managerViews = {
    workshops: {label:'Cadastros', tab:'catalog', kinds:['activities','groups','types','programs','spaces']},
    workshopOffers: {label:'Ofertas e campanhas', tab:'catalog', kinds:['offers','campaigns']},
    workshopRecords: {label:'Inscrições', tab:'records', kinds:[]},
    workshopAgenda: {label:'Agenda e presença', tab:'agenda', kinds:[]},
  };
  type ManagerView = keyof typeof managerViews;
  // As guias são montadas separadamente. Um atalho é entregue apenas à guia ativa da mesma escola.
  const catalogShortcut = Vue.reactive({schoolId:'', kind:'', serial:0});
  const formSteps: Record<string,string[]> = {
    groups: ['Dados da turma','Horários e dias','Exceções e vagas'],
    offers: ['Dados da oferta','Turmas e escolhas','Participantes','Valores e cobrança','Reserva e termo'],
    campaigns: ['Dados da campanha','Ofertas','Divulgação'],
  };
  const offerFormats: Record<string,string> = {oficina:'Oficina avulsa',combo:'Combo de turmas',adicional:'Atividade adicional',diária:'Diária'};
  interface CatalogSection { create:string; guidance:string; empty:string; columns:[string,string]; requires?:string }
  const sections: Record<string,CatalogSection> = {
    activities: { create:'Nova atividade', guidance:'Defina o que a escola oferece. Horários, vagas e instrutores são definidos na turma.', empty:'Nenhuma atividade cadastrada.', columns:['Tipo','Programa'], requires:'types' },
    groups: { create:'Nova turma', guidance:'Defina os encontros e as vagas de cada atividade. O instrutor pode ser vinculado depois.', empty:'Nenhuma turma cadastrada.', columns:['Atividade e horário','Local e lotação'], requires:'activities' },
    offers: { create:'Nova oferta', guidance:'Monte oficinas avulsas ou combos com as turmas disponíveis. As vagas continuam pertencendo às turmas.', empty:'Nenhuma oferta cadastrada.', columns:['Formato e público','Vigência'], requires:'groups' },
    campaigns: { create:'Nova campanha', guidance:'Reúna ofertas para inscrições online. Uma campanha só fica pública quando você a publica.', empty:'Nenhuma campanha cadastrada.', columns:['Período de inscrição','Situação'] },
    types: { create:'Novo tipo de atividade', guidance:'Classifique as atividades da escola, por exemplo como esporte, arte ou oficina.', empty:'Nenhum tipo de atividade cadastrado.', columns:['Atividades vinculadas',''] },
    programs: { create:'Novo programa', guidance:'Agrupe atividades em um programa, como o contraturno. O vínculo ao programa é opcional.', empty:'Nenhum programa cadastrado.', columns:['Atividades vinculadas',''] },
    spaces: { create:'Novo espaço', guidance:'Cadastre os locais que compartilham um limite de ocupação entre turmas.', empty:'Nenhum espaço compartilhado cadastrado.', columns:['Capacidade','Turmas vinculadas'] },
  };
  const campaignStates: Record<string,string> = {draft:'Rascunho',published:'Publicada',paused:'Pausada',closed:'Encerrada'};
  const normalize = (v:string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
  const statuses = ['solicitada', 'reservada', 'confirmada', 'espera', 'expirada', 'cancelada'];
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date());
  const dayLabel = (day: string) => day?.slice(0, 10).split('-').reverse().join('/');
  const money = (cents: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
  const choice = () => ({ name: '', groups: [] as string[], minimum: 1, maximum: 1, container: false });
  function blank(kind: string): Row {
    const common = { name: '' };
    switch (kind) {
      case 'activities':
        return { ...common, type_id: '', program_id: null };
      case 'spaces':
        return { ...common, capacity: null };
      case 'groups':
        return {
          ...common,
          activity_id: '',
          starts: '',
          ends: '',
          weekdays: [],
          extra: [],
          excluded: [],
          capacities: {},
          begin: '',
          finish: '',
          location: '',
          capacity: null,
          space_id: null,
          notice: '',
        };
      case 'offers':
        return {
          ...common,
          kind: 'oficina',
          groups: [choice()],
          public_text: '',
          starts: '',
          ends: '',
          age_min: null,
          age_max: null,
          age_date: null,
          audience: 'escolar',
          combinable: true,
          term: '',
          price: null,
          disclose: false,
          per_activity: false,
          frequency: 'única',
          billing: 'coleta',
          issue_stage: 'solicitada',
          require_paid: false,
          settlement: 'análise',
          external_on_submit: 'solicitada',
          on_submit: 'solicitada',
          hold_minutes: null,
          waitlist: false,
          changes: false,
          cancellation_policy: '',
        };
      case 'campaigns':
        return { ...common, offers: [], starts: '', ends: '', description: '', poster: '' };
      default:
        return common;
    }
  }
  export const component = {
    props: ['area', 'schoolId', 'studentId', 'campaign', 'request', 'download', 'managerView', 'managerActive', 'campaignRequest', 'navigate'],
    render: PigeRenders.workshops,
    setup(props: Props) {
      const admin = props.area === 'manager',
        teacher = props.area === 'teacher',
        guest = props.area === 'public';
      const school = '/schools/' + encodeURIComponent(props.schoolId || '');
      const base = (teacher ? '/teacher' : '') + school + '/workshops';
      const family = '/family/students/' + encodeURIComponent(props.studentId || '') + '/workshops';
      const initial = today();
      const until = new Date(initial + 'T12:00:00Z');
      until.setUTCDate(until.getUTCDate() + 30);
      const view = managerViews[props.managerView || 'workshops'];
      const catalogKinds: string[] = view.kinds;
      const state = Vue.reactive({
        tab: admin ? view.tab : teacher ? 'agenda' : 'family',
        kind: catalogKinds[0] || 'activities',
        page: 1,
        step: 0,
        catalogQuery: '',
        catalogFacet: '', catalogDate: '', filtersOpen: false,
        recordQuery: '', agendaQuery: '', attendanceFilter: '',
        appliedFilters: '', appliedPeriod: '',
        returnKind: '',
        items: [] as Row[],
        instructors: [] as Row[],
        regs: [] as Row[],
        pendingOnly: false,
        request: null as Row | null,
        agenda: [] as Row[],
        roster: [] as Row[],
        rosterQuery: '',
        savedMarks: {} as Record<string,string>,
        permissions: [] as string[],
        crm: '',
        busy: false,
        error: '',
        notice: '',
        editId: '',
        form: null as Row | null,
        personSearch: '',
        people: [] as Row[],
        instructorGroup: '',
        assignment: {} as Row,
        first: initial,
        last: until.toISOString().slice(0, 10),
        lesson: null as Row | null,
        preview: null as Row | null,
        campaign: null as Row | null,
        offers: [] as Row[],
        offerId: '',
        campaignId: '',
        selected: [] as string[],
        day: '',
        accepted: false,
        studentSearch: '',
        students: [] as Row[],
        studentId: props.studentId || '',
        guardians: [] as Row[],
        guardianId: '',
        key: '',
        external: false,
        person: { name: '', birth_date: '', guardian: '', contact: '' },
        filter: { status: '', offer_id: '', campaign_id: '', group_id: '', day: '' },
        action: '',
        reg: null as Row | null,
        reason: '',
        history: [] as Row[],
        decision: 'reservada',
        due: '',
        clientId: null as number | null,
        confirmReview: false,
        orderOpen: false,
        limitDate: '',
        limit: 0,
        extraDate: '',
        exceptDate: '',
        priceText: '',
        change: 'troca',
        condition: 'desconto',
        conditionFrom: '',
        conditionUntil: '',
        conditionAmount: '',
        settlementRef: '',
      });
      const dialogTarget = Vue.inject<HTMLElement|string>('school-dialog-host','body') || 'body';
      const names: Record<string,string> = {activities:'atividade',types:'tipo de atividade',programs:'programa',spaces:'espaço',groups:'turma',offers:'oferta',campaigns:'campanha'};
      const operations: Record<string,string> = {detail:'Detalhes da inscrição',decline:'Indeferir solicitação',history:'Histórico da inscrição',decision:'Analisar inscrição',transfer:'Trocar turma',invoice:'Faturar pelo CRM',condition:'Condição especial',settlement:'Registrar acerto financeiro','approve-billing':'Autorizar cobrança posterior'};
      function dialogTitle(): string {
        if(admin && state.lesson)return 'Chamada · '+state.lesson.name+' · '+dayLabel(state.lesson.day);
        if(state.preview)return 'Prévia · '+state.preview.name;
        if(state.orderOpen)return 'Nova inscrição';
        if(state.form)return (state.editId?'Editar ':'Cadastrar ')+names[state.kind];
        if(state.instructorGroup)return 'Instrutores · '+(list('groups').find(row=>row.id===state.instructorGroup)?.name || 'Turma');
        return operations[state.action] || '';
      }
      let initialDialog = '';
      const steps = Vue.computed(() => state.form ? formSteps[state.kind] || [] : []);
      const closeOnlyFooter = Vue.computed(() => !!state.preview || !!state.lesson || ['detail','history'].includes(state.action));
      const markValue = (row:Row) => JSON.stringify([row.mark,row.arrived,row.departed,row.note]);
      const markDirty = (row:Row) => markValue(row)!==state.savedMarks[row.registration_id];
      function dialogValues(): string {
        if(state.orderOpen)return JSON.stringify([state.campaignId,state.offerId,state.external,state.studentId,state.guardianId,state.studentSearch,state.person,state.selected,state.day,state.accepted]);
        if(state.form)return JSON.stringify([state.form, state.priceText]);
        if(state.instructorGroup)return JSON.stringify(state.assignment);
        if(!state.action || state.action==='history')return '';
        return JSON.stringify([state.reason,state.selected,state.day,state.decision,state.clientId,state.due,state.crm,
          state.condition,state.conditionFrom,state.conditionUntil,state.conditionAmount,state.settlementRef]);
      }
      function dialogDirty(): boolean {
        if(state.preview)return false;
        if(state.lesson)return admin && state.roster.some(markDirty);
        return admin && Boolean(dialogTitle()) && dialogValues()!==initialDialog;
      }
      async function closeDialog(): Promise<void> {
        if(state.busy)return;
        if(dialogDirty() && !await PigeDialogs.confirmDiscard())return;
        if(ctrl.signal.aborted || state.busy)return;
        state.orderOpen=false;
        state.lesson=null;
        state.roster=[];
        state.savedMarks={};
        state.preview=null;
        state.form=null;
        returnToCatalog();
        state.instructorGroup='';
        state.action='';
        state.error=state.notice='';
      }
      function changeStep(step:number,event:Event):void {
        state.step=step;
        const nav=event.currentTarget as HTMLElement;
        nav.closest('.modal-workspace')?.querySelector('.modal-body')?.scrollTo(0,0);
        nav.scrollIntoView({block:'nearest',inline:'nearest'});
      }
      function revealInvalid(event:Event):void {
        // As demais seções continuam no formulário para participar da validação nativa.
        const field=event.target;
        if(!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement))return;
        if(field.form?.querySelector('input:invalid,select:invalid,textarea:invalid')!==field)return;
        const section=field.closest<HTMLElement>('[data-workshop-step]');
        if(!section || Number(section.dataset.workshopStep)===state.step)return;
        state.step=Number(section.dataset.workshopStep);
        void Vue.nextTick(()=>{ if(field.isConnected)field.reportValidity(); });
      }
      async function submitDialog(): Promise<void> {
        if(closeOnlyFooter.value)return;
        if(state.orderOpen){ if(state.confirmReview) await submit(); else review(); }
        else if(state.form)await save();
        else if(state.instructorGroup)await saveAssignment();
        else if(state.action)await execute();
      }
      const ctrl = new AbortController();
      Vue.onUnmounted(() => ctrl.abort());
      const call = <T = Row>(path: string, method = 'GET', body?: unknown) =>
        props.request<T>(path, {
          method,
          signal: ctrl.signal,
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        });
      const list = (k: string) => state.items.filter((x) => x.kind === k);
      function prerequisite() {
        const k = sections[state.kind].requires;
        return k && !list(k).length ? k : '';
      }
      async function visitCatalog(kind:string) {
        if (state.busy || dialogTitle() || !sections[kind]) return;
        if(catalogKinds.includes(kind)) selectKind(kind);
        else if(props.navigate){
          await props.navigate(managerViews.workshopOffers.kinds.includes(kind) ? 'workshopOffers' : 'workshops');
          await Vue.nextTick();
          catalogShortcut.schoolId=props.schoolId;
          catalogShortcut.kind=kind;
          catalogShortcut.serial++;
        }
      }
      let requestedKind='';
      Vue.watch(()=>[catalogShortcut.serial,props.managerActive,state.busy] as const,([request,active,busy],[previous])=>{
        if(!admin || !active || dialogTitle()){ requestedKind=''; return; }
        if(request!==previous && catalogShortcut.schoolId===props.schoolId && catalogKinds.includes(catalogShortcut.kind))
          requestedKind=catalogShortcut.kind;
        if(requestedKind && !busy){
          selectKind(requestedKind);
          resetCatalogSearch();
          requestedKind='';
        }
      });
      function newPrerequisite() {
        const next = prerequisite();
        if (state.busy || !can('workshops.manage') || !next) return;
        const previous = state.kind;
        selectKind(next);
        // Missing dependencies can be followed one level at a time from the catalog.
        if (!prerequisite()) { state.returnKind = previous; edit(); }
      }
      function returnToCatalog() {
        if (state.returnKind) { state.kind = state.returnKind; state.returnKind = ''; }
      }
      const instructorLabels = Vue.computed(() => {
        const now = today(), names = new Map<string,string[]>();
        for (const row of state.instructors) {
          if (row.starts > now || (row.ends && row.ends < now)) continue;
          const group = names.get(row.group_id) || [];
          if (!group.includes(row.name)) group.push(row.name);
          names.set(row.group_id,group);
        }
        return names;
      });
      const byId = Vue.computed(() => new Map(state.items.map((r) => [r.id, r])));
      const links = Vue.computed(() => {
        const counts = new Map<string,number>();
        for (const row of state.items) {
          const ids = row.kind === 'activities' ? [row.config.type_id,row.config.program_id] :
            row.kind === 'groups' ? [row.config.space_id] : [];
          for (const id of ids) if(id) counts.set(id, (counts.get(id) || 0) + 1);
        }
        return counts;
      });
      function catalogCells(row:Row):string[] {
        const c = row.config, name = (id:string) => byId.value.get(id)?.name || 'Não informado';
        const period = () => dayLabel(c.starts)+' a '+dayLabel(c.ends);
        switch (row.kind) {
          case 'activities': return [name(c.type_id), c.program_id ? name(c.program_id) : 'Sem programa'];
          case 'groups': return [name(c.activity_id)+' · '+c.begin.slice(0,5)+' às '+c.finish.slice(0,5), c.location+' · '+c.capacity+' vagas'];
          case 'offers': return [(offerFormats[c.kind] || c.kind)+' · '+(c.audience==='aberto'?'Público aberto':'Alunos da escola'),period()];
          case 'campaigns': return [period(), campaignStates[row.state] || row.state];
          case 'spaces': return [String(c.capacity), String(links.value.get(row.id) || 0)];
          default: return [String(links.value.get(row.id) || 0)];
        }
      }
      const facetLabel = () => ({activities:'Tipo de atividade',groups:'Atividade',offers:'Formato',campaigns:'Situação'}[state.kind] || '');
      const facetOptions = Vue.computed((): {id:string;name:string}[] => {
        if (state.kind === 'activities' || state.kind === 'groups') return list(state.kind==='groups'?'activities':'types').map(row=>({id:row.id,name:row.name}));
        const map=state.kind==='offers'?offerFormats:state.kind==='campaigns'?campaignStates:{};
        return Object.entries(map).map(([id,name])=>({id,name}));
      });
      const hasPeriod = Vue.computed(() => ['groups','offers','campaigns'].includes(state.kind));
      function resetCatalogSearch() {
        state.catalogQuery = state.catalogFacet = state.catalogDate = '';
      }
      function groupActivity(groupId:string):string {
        const group=byId.value.get(groupId);
        return byId.value.get(group?.config.activity_id)?.name || '';
      }
      const visibleRows = Vue.computed(() => {
        const q=normalize(state.catalogQuery);
        return list(state.kind).filter(row=>{
          const facet=row.kind==='activities'?row.config.type_id:row.kind==='groups'?row.config.activity_id:row.kind==='offers'?row.config.kind:row.state;
          return (!state.catalogFacet || facet===state.catalogFacet) &&
            (!hasPeriod.value || !state.catalogDate ||
              (row.config.starts <= state.catalogDate && row.config.ends >= state.catalogDate)) &&
            (!q || [row.name,...catalogCells(row),...(instructorLabels.value.get(row.id)||[])].some(v=>normalize(v).includes(q)));
        });
      });
      const selectedOffer = () => state.offers.find((o) => o.id === state.offerId);
      const can = (p: string) => state.permissions.includes(p);
      async function run(fn: () => Promise<void>) {
        if (state.busy) return;
        state.busy = true;
        state.error = '';
        state.notice = '';
        try {
          await fn();
        } catch (e) {
          if (!ctrl.signal.aborted) state.error = (e as Error).message;
        } finally {
          state.busy = false;
        }
      }
      async function catalog() {
        const data = await call(base + '/catalog');
        state.items = data.items;
        state.instructors = data.instructors;
        state.permissions = data.permissions;
        state.crm = data.crm || '';
        state.offers = list('offers').map((x) => x.offer);
      }
      const recordQuery = () => new URLSearchParams(Object.entries(state.filter).filter(([, v]) => v)).toString();
      const periodQuery = () => new URLSearchParams({ first: state.first, last: state.last }).toString();
      async function records() {
        const query = recordQuery();
        state.regs = await call<Row[]>(base + '/registrations?' + query);
        state.appliedFilters = query;
      }
      async function schedule(preserveLesson = false) {
        if(!preserveLesson){state.roster = [];state.lesson = null;}
        const query = periodQuery();
        state.agenda = await call<Row[]>(base + '/agenda?' + query);
        state.appliedPeriod = query;
      }
      // A busca textual é imediata. Datas e filtros da API só valem depois de uma resposta.
      const pendingSearch = Vue.computed(() => !state.busy && !state.error && (
        state.tab === 'records' ? state.appliedFilters !== recordQuery() :
        state.tab === 'agenda' && state.appliedPeriod !== periodQuery()
      ));
      async function loadFamily() {
        if (!guest && props.studentId) {
          const own = await call(family);
          state.regs = own.registrations;
          state.agenda = own.agenda;
          state.guardianId = own.guardian_id || '';
        }
        if (props.campaign) {
          state.campaign = await call(
            guest
              ? '/family/workshop-campaigns/' + encodeURIComponent(props.campaign)
              : family + '/campaigns/' + encodeURIComponent(props.campaign),
          );
          state.offers = state.campaign!.offers.filter((o: Row) => !guest || o.audience === 'aberto');
          state.campaignId = props.campaign;
        }
      }
      const workshopId = Vue.useId();
      function workshopKeys(event: KeyboardEvent) {
        const choices = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'));
        const index = choices.indexOf(event.target as HTMLButtonElement);
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if(index < 0 || (!step && !['Home','End'].includes(event.key))) return;
        event.preventDefault();
        const target = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length-1 : (index+step+choices.length)%choices.length;
        choices[target]?.focus();
      }
      async function loadAdmin() {
        await catalog();
        if(state.tab==='agenda')await schedule(true);
        else if(state.tab==='records')await records();
      }
      Vue.onMounted(() => {
        void run(async () => {
          if (admin) await loadAdmin();
          else if (teacher) await schedule();
          else await loadFamily();
        });
      });
      let refreshOnReturn = false;
      Vue.watch(() => [props.managerActive,state.busy,dialogTitle()] as const, ([active,busy,dialog],[wasActive]) => {
        // Atualize dados ao voltar para a guia; não remonte o componente nem substitua uma edição.
        if(!admin)return;
        if(active && !wasActive)refreshOnReturn=true;
        if(active && refreshOnReturn && !busy && !dialog){
          refreshOnReturn=false;
          void run(loadAdmin);
        }
      });
      // Aplicar o atalho somente nesta guia, depois da carga e sem descartar uma edição minimizada.
      let handledCampaignRequest=0;
      Vue.watch(()=>[props.campaignRequest,props.managerActive,state.busy,dialogTitle()] as const,()=>{
        const id=props.campaignRequest||0;
        if(!id || handledCampaignRequest===id || props.managerView!=='workshopOffers' || !props.managerActive || state.busy || dialogTitle())return;
        selectKind('campaigns'); handledCampaignRequest=id;
      });
      function edit(row?: Row) {
        state.error=state.notice='';
        state.step=0;
        state.extraDate=state.exceptDate=state.limitDate='';
        state.limit=0;
        state.instructorGroup = '';
        state.preview = null;
        state.editId = row?.id || '';
        state.form = row
          ? { ...JSON.parse(JSON.stringify(row.config)), name: row.name, version: row.version }
          : blank(state.kind);
        delete state.form!.approved;
        delete state.form!.benefit_author;
        delete state.form!.benefit_approved_at;
        state.priceText = state.form!.price == null ? '' : String(state.form!.price / 100);
        initialDialog=dialogValues();
      }
      function selectKind(kind:string) {
        if (state.busy || dialogTitle() || !catalogKinds.includes(kind) || kind===state.kind) return;
        state.returnKind = '';
        state.kind = kind;
        state.filtersOpen = false;
        resetCatalogSearch();
        state.error = state.notice = '';
        state.form = null;
        state.preview = null;
        state.instructorGroup = '';
      }
      const dateAllowed=(day:string)=>!!day && day>=state.form!.starts && day<=state.form!.ends;
      function dateAdd(key: 'extra' | 'excluded') {
        const d = key === 'extra' ? state.extraDate : state.exceptDate;
        if (d && !state.form![key].includes(d)) state.form![key].push(d);
        if(key==='extra')state.extraDate='';
        else state.exceptDate='';
      }
      const assignedGroups=Vue.computed(()=>new Set((state.form?.groups || []).flatMap((group:Row)=>group.groups)));
      const choiceTaken=(id:string,current:Row)=>assignedGroups.value.has(id) && !current.groups.includes(id);
      async function save() {
        await run(async () => {
          const f = { ...state.form };
          if (state.kind === 'offers') {
            const empty=f.groups.findIndex((choice:Row)=>!choice.groups.length);
            if(empty!==-1){
              state.step=1;
              throw new Error('Selecione pelo menos uma turma no grupo de escolha '+(empty+1)+'.');
            }
            f.price = state.priceText === '' ? null : Math.round(Number(state.priceText) * 100);
            if (f.kind === 'diária') f.frequency = 'por data';
            for (const key of ['age_min', 'age_max', 'age_date', 'hold_minutes'])
              if (f[key] === '') f[key] = null;
          }
          await call(
            base + '/catalog/' + state.kind + (state.editId ? '/' + state.editId : ''),
            state.editId ? 'PUT' : 'POST',
            f,
          );
          state.form = null;
          returnToCatalog();
          await catalog();
          state.notice = 'Cadastro salvo.';
        });
      }
      async function publication(row: Row, action: string) {
        await run(async () => {
          if (action === 'preview') {
            state.preview = await call(base + '/campaigns/' + row.id + '/preview');
            return;
          }
          await call(base + '/campaigns/' + row.id + '/' + action + '?version=' + row.version, 'POST');
          state.preview = null;
          await catalog();
          state.notice = 'Situação da campanha atualizada.';
        });
      }
      function assign(group: Row) {
        state.error=state.notice='';
        state.form = null;
        state.instructorGroup = group.id;
        state.people = [];
        state.personSearch = '';
        state.assignment = {
          person_id: '',
          role: 'titular',
          starts: '',
          ends: null,
          replace_id: null,
          reason: '',
        };
        initialDialog=dialogValues();
      }
      async function findPeople() {
        await run(async () => {
          const r = await call(
            school +
              '/persons?active=true&entity_kind=individual&q=' +
              encodeURIComponent(state.personSearch),
          );
          state.people = r.items;
          if(!state.people.some(p=>p.id===state.assignment.person_id))state.assignment.person_id='';
          if(!state.people.length)state.notice='Nenhuma pessoa encontrada. Confira o nome e tente novamente.';
        });
      }
      async function saveAssignment() {
        await run(async () => {
          await call(base + '/groups/' + state.instructorGroup + '/instructors', 'POST', {
            ...state.assignment,
            ends: state.assignment.ends || null,
          });
          await catalog();
          state.instructorGroup = '';
          state.notice = 'Vínculo registrado.';
        });
      }
      function openOrder() {
        if(!admin || !can('workshops.enroll') || state.busy) return;
        state.error = state.notice = state.action = '';
        state.form = null;
        state.instructorGroup = state.campaignId = state.offerId = state.studentId = state.guardianId = state.studentSearch = '';
        state.students = []; state.guardians = [];
        state.person = {name:'',birth_date:'',guardian:'',contact:''};
        resetOrder();
        state.orderOpen = true;
        initialDialog=dialogValues();
      }
      function resetOrder() {
        state.key = crypto.randomUUID();
        state.external = false;
        state.accepted = false;
        state.day = '';
        state.confirmReview = false;
        state.selected = (selectedOffer()?.groups || []).flatMap((g: Row) =>
          g.minimum === g.options.length ? g.options.map((o: Row) => o.id) : [],
        );
      }
      function selectedGroups() {
        return (selectedOffer()?.groups || []).flatMap((g: Row) =>
          g.options.filter((o: Row) => state.selected.includes(o.id)),
        );
      }
      function dates() {
        const gs = selectedGroups();
        return ((gs[0]?.dates || []) as string[]).filter(
          (d) => d >= today() && gs.every((g: Row) => g.dates.includes(d)),
        );
      }
      async function findStudents() {
        await run(async () => {
          const data = await call(
            school + '/students?status=active&q=' + encodeURIComponent(state.studentSearch),
          );
          state.students = data.items;
          if(!state.students.some(s=>s.id===state.studentId)){
            state.studentId=state.guardianId='';
            state.guardians=[];
          }
          if(!state.students.length)state.notice='Nenhum aluno ativo encontrado. Confira a busca.';
        });
      }
      async function studentChanged() {
        state.guardianId = '';
        state.guardians = [];
        if (state.studentId)
          await run(async () => {
            const data = await call(school + '/students/' + state.studentId);
            state.guardians = data.guardians.filter((g: Row) => g.legal && g.active);
          });
      }
      function review() {
        const offer = selectedOffer();
        state.error = '';
        if (!offer) return;
        for (const group of offer.groups) {
          const n = group.groups.filter((id: string) => state.selected.includes(id)).length;
          if (n < group.minimum || n > group.maximum) {
            state.error = 'Confira as escolhas em ' + group.name + '.';
            return;
          }
        }
        state.confirmReview = true;
      }
      function availableOffers() {
        const campaign = list('campaigns').find((x) => x.id === state.campaignId);
        return admin && campaign
          ? state.offers.filter((o) => campaign.config.offers.includes(o.id))
          : state.offers;
      }
      async function submit() {
        await run(async () => {
          const external = guest || state.external,
            offer = selectedOffer()!;
          const body = {
            client_key: state.key,
            offer_id: offer.id,
            campaign_id: state.campaignId || null,
            student_id: external ? null : state.studentId,
            guardian_id: external ? null : state.guardianId,
            external: external ? state.person : null,
            groups: state.selected,
            day: state.day || null,
            accepted: state.accepted,
            revision: offer.revision,
          };
          const path = admin
            ? base + '/registrations'
            : guest
              ? '/family/workshop-campaigns/' + props.campaign + '/external'
              : family;
          const row = await call(path, 'POST', body);
          state.orderOpen = false;
          state.offerId = '';
          resetOrder();
          state.notice = 'Protocolo ' + row.protocol + ' · ' + row.status + '.';
          if (admin && state.tab==='records') {
            try { await records(); }
            catch { state.notice += ' Inscrição registrada. Atualize a listagem para conferir.'; }
          }
          if (!admin && !guest) await loadFamily();
        });
      }
      function action(reg: Row, name: string, request: Row | null = null) {
        state.request = request;
        if(name==='decision')state.decision = request ? 'cancelada' : reg.status==='confirmada' ? 'confirmada' : 'reservada';
        state.error=state.notice='';
        state.conditionAmount = '';
        state.conditionFrom = today();
        state.conditionUntil = '';
        state.reg = reg;
        state.action = name;
        state.reason = '';
        state.history = [];
        state.confirmReview = false;
        if (name === 'transfer') {
          state.offerId = reg.offer_id;
          resetOrder();
          state.selected = [...reg.groups];
          state.day = reg.day || '';
        }
        initialDialog=dialogValues();
        if (name === 'history')
          void run(async () => {
            state.history = await call<Row[]>(base + '/registrations/' + reg.id + '/history');
          });
      }
      function pendingCount(reg: Row): number {
        return reg.requests.filter((r:Row)=>r.status==='pendente').length;
      }
      const matches=(q:string,values:unknown[])=>!q || values.some(v=>normalize(String(v??'')).includes(q));
      const filteredRegs = Vue.computed(()=>{
        const q=normalize(state.recordQuery);
        return state.regs.filter(r=>(!state.pendingOnly || pendingCount(r)>0) && matches(q,[r.student,r.protocol,r.name,...r.selected,...r.groups.map(groupActivity)]));
      });
      function attendanceState(lesson: Row) {
        if (!lesson.confirmed) return 'empty';
        return lesson.marked < lesson.confirmed ? 'pending' : 'complete';
      }
      const visibleAgenda=Vue.computed(()=>{
        if (!admin) return state.agenda;
        const q = normalize(state.agendaQuery);
        return state.agenda.filter(a =>
          (!state.attendanceFilter || attendanceState(a) === state.attendanceFilter) &&
          matches(q,[a.name,groupActivity(a.group_id),a.location,...a.instructors])
        );
      });
      const filterCount = Vue.computed(() => {
        if (state.tab === 'records') return Object.values(state.filter).filter(Boolean).length + Number(state.pendingOnly);
        if (state.tab === 'agenda') return Number(Boolean(state.attendanceFilter));
        return [state.catalogFacet, state.catalogDate].filter(Boolean).length;
      });
      const rosterRows=Vue.computed(()=>state.roster.filter(r=>matches(normalize(state.rosterQuery),[r.name])));
      const resultRows=Vue.computed(()=>state.tab==='records' ? filteredRegs.value : state.tab==='agenda' ? visibleAgenda.value : visibleRows.value);
      const pageSize=30;
      const pages=Vue.computed(()=>Math.max(1,Math.ceil(resultRows.value.length/pageSize)));
      const pageRows=Vue.computed(()=>resultRows.value.slice((state.page-1)*pageSize,state.page*pageSize));
      Vue.watch(()=>JSON.stringify([state.kind,state.catalogQuery,state.catalogFacet,state.catalogDate,state.recordQuery,state.pendingOnly,state.agendaQuery,state.attendanceFilter]),
        ()=>{state.page=1;});
      Vue.watch(()=>pages.value,(count)=>{state.page=Math.min(state.page,count);});
      const hasFilters=Vue.computed(()=>state.recordQuery || state.pendingOnly || state.appliedFilters || Object.values(state.filter).some(Boolean));
      const previewRow=Vue.computed(()=>byId.value.get(state.preview?.id));
      async function clearRecords() {
        state.recordQuery='';state.pendingOnly=false;state.page=1;
        for(const key of Object.keys(state.filter) as (keyof typeof state.filter)[])state.filter[key]='';
        await run(records);
      }
      async function execute() {
        await run(async () => {
          const r = state.reg!,
            a = state.action;
          const path = base + '/registrations/' + r.id + '/';
          if (a === 'decision')
            await call(path + a, 'POST', {
              version: r.version,
              status: state.decision, request_id: state.request?.id,
              reason: state.reason,
            });
          if (a === 'transfer')
            await call(path + a, 'POST', {
              version: r.version,
              groups: state.selected, request_id: state.request?.id,
              day: state.day || null,
              reason: state.reason,
            });
          if (a === 'decline' && state.request)
            await call(path + 'requests/' + state.request.id + '/decline', 'POST', {version:r.version, reason:state.reason});
          if (a === 'invoice')
            await call(path + a, 'POST', {
              client_id: state.clientId,
              connection_id: state.crm,
              due: state.due,
            });
          if (a === 'approve-billing')
            await call(path + a, 'POST', {
              amount: Math.round(Number(state.conditionAmount) * 100),
              reason: state.reason,
              version: r.version,
            });
          if (a === 'condition')
            await call(path + a, 'POST', {
              kind: state.condition,
              starts: state.conditionFrom,
              ends: state.conditionUntil || null,
              amount: Math.round(Number(state.conditionAmount) * 100),
              reason: state.reason,
              version: r.version,
            });
          if (a === 'settlement')
            await call(path + a, 'POST', {
              version: r.version,
              reason: state.reason,
              reference: state.settlementRef,
              amount: Math.round(Number(state.conditionAmount) * 100),
            });
          if (a === 'change')
            await call(family + '/' + r.id + '/change', 'POST', {
              action: state.change,
              reason: state.reason,
            });
          state.action = '';
          if (admin) await records();
          else await loadFamily();
          state.notice = 'Operação registrada.';
        });
      }
      async function openLesson(lesson: Row) {
        await run(async () => {
          state.roster = await call<Row[]>(base + '/lessons/' + lesson.id);
          state.savedMarks=Object.fromEntries(state.roster.map(r=>[r.registration_id,markValue(r)]));
          state.rosterQuery='';
          state.lesson = lesson;
        });
      }
      async function saveMark(row: Row) {
        if(!row.editable || !row.mark || (!teacher && !can('workshops.enroll')))return;
        await run(async () => {
          const { name, history, editable, ...input } = row;
          const lesson=state.lesson!;
          const path=base+'/lessons/'+lesson.id;
          const saved = await call(path, 'PUT', input);
          if(!row.version && admin)lesson.marked++;
          row.version = saved.version;
          state.savedMarks[row.registration_id]=markValue(row);
          state.notice = 'Chamada de ' + name + ' registrada.';
          // Atualizar somente a linha salva mantém as edições em andamento dos demais alunos.
          try {
            const updated=(await call<Row[]>(path)).find(r=>r.registration_id===row.registration_id);
            if(updated){
              Object.assign(row,updated);
              state.savedMarks[row.registration_id]=markValue(row);
            }
          } catch {
            state.notice+=' Reabra a chamada para consultar o histórico atualizado.';
          }
        });
      }
      async function uploadPoster(event: Event) {
        const input = event.target as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;
        await run(async () => {
          const data = new FormData();
          data.append('file', file);
          const asset = await props.request<Row>(base + '/posters', {
            method: 'POST',
            body: data,
            signal: ctrl.signal,
          });
          state.form!.poster_file = asset.id;
          state.notice = 'Cartaz anexado. Salve a campanha.';
        });
      }
      async function receipt(reg: Row) {
        await run(async () => {
          const path = admin ? base + '/registrations' : family;
          await props.download!(path + '/' + reg.id + '/receipt', reg.protocol + '.pdf');
        });
      }
      async function qr(id: string) {
        await run(async () => {
          await props.download!(base + '/campaigns/' + id + '/qr', 'campanha.png');
        });
      }
      return {
        state,
        admin,
        teacher,
        guest,
        dialogTarget, dialogTitle, dialogDirty, closeDialog, submitDialog,
        steps, changeStep, closeOnlyFooter, previewRow, rosterRows, markDirty, choiceTaken,
        pageRows, pages, resultRows, hasFilters, groupActivity, hasPeriod, filterCount, pendingSearch, attendanceState,
        refreshCatalog: () => run(catalog),
        uploadPoster,
        kinds,
        statuses,
        dayLabel,
        money,
        list,
        can,
        workshopId, catalogKinds, workshopKeys,
        edit,
        sections, offerFormats, revealInvalid, selectKind, visitCatalog, prerequisite, newPrerequisite, visibleRows, catalogCells, instructorLabels,
        dateAdd, dateAllowed,
        save,
        choice,
        publication,
        assign,
        findPeople,
        saveAssignment,
        selectedOffer,
        selectedGroups,
        dates,
        openOrder, resetOrder,
        availableOffers,
        findStudents,
        studentChanged,
        review,
        submit,
        action, pendingCount, filteredRegs, visibleAgenda, clearRecords, resetCatalogSearch, facetLabel, facetOptions,
        execute,
        openLesson,
        saveMark,
        qr,
        receipt,
        refreshRecords: () => {state.page=1;return run(records);},
        refreshAgenda: () => {state.page=1;return run(schedule);},
      };
    },
  };
}

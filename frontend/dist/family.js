"use strict";
var PigeWorkshops;
(function (PigeWorkshops) {
    const kinds = {
        programs: 'Programas',
        types: 'Tipos de atividade',
        activities: 'Atividades e oficinas',
        spaces: 'Espaços compartilhados',
        groups: 'Turmas',
        offers: 'Ofertas e combos',
        campaigns: 'Campanhas',
    };
    // Cada rota usa uma guia de trabalho do Gestor, não um seletor de telas.
    PigeWorkshops.managerViews = {
        workshops: { label: 'Cadastros', tab: 'catalog', kinds: ['activities', 'groups', 'types', 'programs', 'spaces'] },
        workshopOffers: { label: 'Ofertas e campanhas', tab: 'catalog', kinds: ['offers', 'campaigns'] },
        workshopRecords: { label: 'Inscrições', tab: 'records', kinds: [] },
        workshopAgenda: { label: 'Agenda e presença', tab: 'agenda', kinds: [] },
    };
    // As guias são montadas separadamente. Um atalho é entregue apenas à guia ativa da mesma escola.
    const catalogShortcut = Vue.reactive({ schoolId: '', kind: '', serial: 0 });
    const formSteps = {
        groups: ['Dados da turma', 'Horários e dias', 'Exceções e vagas'],
        offers: ['Dados da oferta', 'Turmas e escolhas', 'Participantes', 'Valores e cobrança', 'Reserva e termo'],
        campaigns: ['Dados da campanha', 'Ofertas', 'Divulgação'],
    };
    const offerFormats = { oficina: 'Oficina avulsa', combo: 'Combo de turmas', adicional: 'Atividade adicional', diária: 'Diária' };
    const sections = {
        activities: { create: 'Nova atividade', guidance: 'Defina o que a escola oferece. Horários, vagas e instrutores são definidos na turma.', empty: 'Nenhuma atividade cadastrada.', columns: ['Tipo', 'Programa'], requires: 'types' },
        groups: { create: 'Nova turma', guidance: 'Defina os encontros e as vagas de cada atividade. O instrutor pode ser vinculado depois.', empty: 'Nenhuma turma cadastrada.', columns: ['Atividade e horário', 'Local e lotação'], requires: 'activities' },
        offers: { create: 'Nova oferta', guidance: 'Monte oficinas avulsas ou combos com as turmas disponíveis. As vagas continuam pertencendo às turmas.', empty: 'Nenhuma oferta cadastrada.', columns: ['Formato e público', 'Vigência'], requires: 'groups' },
        campaigns: { create: 'Nova campanha', guidance: 'Reúna ofertas para inscrições online. Uma campanha só fica pública quando você a publica.', empty: 'Nenhuma campanha cadastrada.', columns: ['Período de inscrição', 'Situação'] },
        types: { create: 'Novo tipo de atividade', guidance: 'Classifique as atividades da escola, por exemplo como esporte, arte ou oficina.', empty: 'Nenhum tipo de atividade cadastrado.', columns: ['Atividades vinculadas', ''] },
        programs: { create: 'Novo programa', guidance: 'Agrupe atividades em um programa, como o contraturno. O vínculo ao programa é opcional.', empty: 'Nenhum programa cadastrado.', columns: ['Atividades vinculadas', ''] },
        spaces: { create: 'Novo espaço', guidance: 'Cadastre os locais que compartilham um limite de ocupação entre turmas.', empty: 'Nenhum espaço compartilhado cadastrado.', columns: ['Capacidade', 'Turmas vinculadas'] },
    };
    const campaignStates = { draft: 'Rascunho', published: 'Publicada', paused: 'Pausada', closed: 'Encerrada' };
    const normalize = (v) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
    const statuses = ['solicitada', 'reservada', 'confirmada', 'espera', 'expirada', 'cancelada'];
    const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date());
    const dayLabel = (day) => day?.slice(0, 10).split('-').reverse().join('/');
    const money = (cents) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
    const choice = () => ({ name: '', groups: [], minimum: 1, maximum: 1, container: false });
    function blank(kind) {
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
    PigeWorkshops.component = {
        props: ['area', 'schoolId', 'studentId', 'campaign', 'request', 'download', 'managerView', 'managerActive', 'campaignRequest', 'navigate'],
        render: PigeRenders.workshops,
        setup(props) {
            const admin = props.area === 'manager', teacher = props.area === 'teacher', guest = props.area === 'public';
            const school = '/schools/' + encodeURIComponent(props.schoolId || '');
            const base = (teacher ? '/teacher' : '') + school + '/workshops';
            const family = '/family/students/' + encodeURIComponent(props.studentId || '') + '/workshops';
            const initial = today();
            const until = new Date(initial + 'T12:00:00Z');
            until.setUTCDate(until.getUTCDate() + 30);
            const view = PigeWorkshops.managerViews[props.managerView || 'workshops'];
            const catalogKinds = view.kinds;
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
                items: [],
                instructors: [],
                regs: [],
                pendingOnly: false,
                request: null,
                agenda: [],
                roster: [],
                rosterQuery: '',
                savedMarks: {},
                permissions: [],
                crm: '',
                busy: false,
                error: '',
                notice: '',
                editId: '',
                form: null,
                personSearch: '',
                people: [],
                instructorGroup: '',
                assignment: {},
                first: initial,
                last: until.toISOString().slice(0, 10),
                lesson: null,
                preview: null,
                campaign: null,
                offers: [],
                offerId: '',
                campaignId: '',
                selected: [],
                day: '',
                accepted: false,
                studentSearch: '',
                students: [],
                studentId: props.studentId || '',
                guardians: [],
                guardianId: '',
                key: '',
                external: false,
                person: { name: '', birth_date: '', guardian: '', contact: '' },
                filter: { status: '', offer_id: '', campaign_id: '', group_id: '', day: '' },
                action: '',
                reg: null,
                reason: '',
                history: [],
                decision: 'reservada',
                due: '',
                clientId: null,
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
            const dialogTarget = Vue.inject('school-dialog-host', 'body') || 'body';
            const names = { activities: 'atividade', types: 'tipo de atividade', programs: 'programa', spaces: 'espaço', groups: 'turma', offers: 'oferta', campaigns: 'campanha' };
            const operations = { detail: 'Detalhes da inscrição', decline: 'Indeferir solicitação', history: 'Histórico da inscrição', decision: 'Analisar inscrição', transfer: 'Trocar turma', invoice: 'Faturar pelo CRM', condition: 'Condição especial', settlement: 'Registrar acerto financeiro', 'approve-billing': 'Autorizar cobrança posterior' };
            function dialogTitle() {
                if (admin && state.lesson)
                    return 'Chamada · ' + state.lesson.name + ' · ' + dayLabel(state.lesson.day);
                if (state.preview)
                    return 'Prévia · ' + state.preview.name;
                if (state.orderOpen)
                    return 'Nova inscrição';
                if (state.form)
                    return (state.editId ? 'Editar ' : 'Cadastrar ') + names[state.kind];
                if (state.instructorGroup)
                    return 'Instrutores · ' + (list('groups').find(row => row.id === state.instructorGroup)?.name || 'Turma');
                return operations[state.action] || '';
            }
            let initialDialog = '';
            const steps = Vue.computed(() => state.form ? formSteps[state.kind] || [] : []);
            const closeOnlyFooter = Vue.computed(() => !!state.preview || !!state.lesson || ['detail', 'history'].includes(state.action));
            const markValue = (row) => JSON.stringify([row.mark, row.arrived, row.departed, row.note]);
            const markDirty = (row) => markValue(row) !== state.savedMarks[row.registration_id];
            function dialogValues() {
                if (state.orderOpen)
                    return JSON.stringify([state.campaignId, state.offerId, state.external, state.studentId, state.guardianId, state.studentSearch, state.person, state.selected, state.day, state.accepted]);
                if (state.form)
                    return JSON.stringify([state.form, state.priceText]);
                if (state.instructorGroup)
                    return JSON.stringify(state.assignment);
                if (!state.action || state.action === 'history')
                    return '';
                return JSON.stringify([state.reason, state.selected, state.day, state.decision, state.clientId, state.due, state.crm,
                    state.condition, state.conditionFrom, state.conditionUntil, state.conditionAmount, state.settlementRef]);
            }
            function dialogDirty() {
                if (state.preview)
                    return false;
                if (state.lesson)
                    return admin && state.roster.some(markDirty);
                return admin && Boolean(dialogTitle()) && dialogValues() !== initialDialog;
            }
            async function closeDialog() {
                if (state.busy)
                    return;
                if (dialogDirty() && !await PigeDialogs.confirmDiscard())
                    return;
                if (ctrl.signal.aborted || state.busy)
                    return;
                state.orderOpen = false;
                state.lesson = null;
                state.roster = [];
                state.savedMarks = {};
                state.preview = null;
                state.form = null;
                returnToCatalog();
                state.instructorGroup = '';
                state.action = '';
                state.error = state.notice = '';
            }
            function changeStep(step, event) {
                state.step = step;
                const nav = event.currentTarget;
                nav.closest('.modal-workspace')?.querySelector('.modal-body')?.scrollTo(0, 0);
                nav.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }
            function revealInvalid(event) {
                // As demais seções continuam no formulário para participar da validação nativa.
                const field = event.target;
                if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement))
                    return;
                if (field.form?.querySelector('input:invalid,select:invalid,textarea:invalid') !== field)
                    return;
                const section = field.closest('[data-workshop-step]');
                if (!section || Number(section.dataset.workshopStep) === state.step)
                    return;
                state.step = Number(section.dataset.workshopStep);
                void Vue.nextTick(() => { if (field.isConnected)
                    field.reportValidity(); });
            }
            async function submitDialog() {
                if (closeOnlyFooter.value)
                    return;
                if (state.orderOpen) {
                    if (state.confirmReview)
                        await submit();
                    else
                        review();
                }
                else if (state.form)
                    await save();
                else if (state.instructorGroup)
                    await saveAssignment();
                else if (state.action)
                    await execute();
            }
            const ctrl = new AbortController();
            Vue.onUnmounted(() => ctrl.abort());
            const call = (path, method = 'GET', body) => props.request(path, {
                method,
                signal: ctrl.signal,
                ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
            });
            const list = (k) => state.items.filter((x) => x.kind === k);
            function prerequisite() {
                const k = sections[state.kind].requires;
                return k && !list(k).length ? k : '';
            }
            async function visitCatalog(kind) {
                if (state.busy || dialogTitle() || !sections[kind])
                    return;
                if (catalogKinds.includes(kind))
                    selectKind(kind);
                else if (props.navigate) {
                    await props.navigate(PigeWorkshops.managerViews.workshopOffers.kinds.includes(kind) ? 'workshopOffers' : 'workshops');
                    await Vue.nextTick();
                    catalogShortcut.schoolId = props.schoolId;
                    catalogShortcut.kind = kind;
                    catalogShortcut.serial++;
                }
            }
            let requestedKind = '';
            Vue.watch(() => [catalogShortcut.serial, props.managerActive, state.busy], ([request, active, busy], [previous]) => {
                if (!admin || !active || dialogTitle()) {
                    requestedKind = '';
                    return;
                }
                if (request !== previous && catalogShortcut.schoolId === props.schoolId && catalogKinds.includes(catalogShortcut.kind))
                    requestedKind = catalogShortcut.kind;
                if (requestedKind && !busy) {
                    selectKind(requestedKind);
                    resetCatalogSearch();
                    requestedKind = '';
                }
            });
            function newPrerequisite() {
                const next = prerequisite();
                if (state.busy || !can('workshops.manage') || !next)
                    return;
                const previous = state.kind;
                selectKind(next);
                // Missing dependencies can be followed one level at a time from the catalog.
                if (!prerequisite()) {
                    state.returnKind = previous;
                    edit();
                }
            }
            function returnToCatalog() {
                if (state.returnKind) {
                    state.kind = state.returnKind;
                    state.returnKind = '';
                }
            }
            const instructorLabels = Vue.computed(() => {
                const now = today(), names = new Map();
                for (const row of state.instructors) {
                    if (row.starts > now || (row.ends && row.ends < now))
                        continue;
                    const group = names.get(row.group_id) || [];
                    if (!group.includes(row.name))
                        group.push(row.name);
                    names.set(row.group_id, group);
                }
                return names;
            });
            const byId = Vue.computed(() => new Map(state.items.map((r) => [r.id, r])));
            const links = Vue.computed(() => {
                const counts = new Map();
                for (const row of state.items) {
                    const ids = row.kind === 'activities' ? [row.config.type_id, row.config.program_id] :
                        row.kind === 'groups' ? [row.config.space_id] : [];
                    for (const id of ids)
                        if (id)
                            counts.set(id, (counts.get(id) || 0) + 1);
                }
                return counts;
            });
            function catalogCells(row) {
                const c = row.config, name = (id) => byId.value.get(id)?.name || 'Não informado';
                const period = () => dayLabel(c.starts) + ' a ' + dayLabel(c.ends);
                switch (row.kind) {
                    case 'activities': return [name(c.type_id), c.program_id ? name(c.program_id) : 'Sem programa'];
                    case 'groups': return [name(c.activity_id) + ' · ' + c.begin.slice(0, 5) + ' às ' + c.finish.slice(0, 5), c.location + ' · ' + c.capacity + ' vagas'];
                    case 'offers': return [(offerFormats[c.kind] || c.kind) + ' · ' + (c.audience === 'aberto' ? 'Público aberto' : 'Alunos da escola'), period()];
                    case 'campaigns': return [period(), campaignStates[row.state] || row.state];
                    case 'spaces': return [String(c.capacity), String(links.value.get(row.id) || 0)];
                    default: return [String(links.value.get(row.id) || 0)];
                }
            }
            const facetLabel = () => ({ activities: 'Tipo de atividade', groups: 'Atividade', offers: 'Formato', campaigns: 'Situação' }[state.kind] || '');
            const facetOptions = Vue.computed(() => {
                if (state.kind === 'activities' || state.kind === 'groups')
                    return list(state.kind === 'groups' ? 'activities' : 'types').map(row => ({ id: row.id, name: row.name }));
                const map = state.kind === 'offers' ? offerFormats : state.kind === 'campaigns' ? campaignStates : {};
                return Object.entries(map).map(([id, name]) => ({ id, name }));
            });
            const hasPeriod = Vue.computed(() => ['groups', 'offers', 'campaigns'].includes(state.kind));
            function resetCatalogSearch() {
                state.catalogQuery = state.catalogFacet = state.catalogDate = '';
            }
            function groupActivity(groupId) {
                const group = byId.value.get(groupId);
                return byId.value.get(group?.config.activity_id)?.name || '';
            }
            const visibleRows = Vue.computed(() => {
                const q = normalize(state.catalogQuery);
                return list(state.kind).filter(row => {
                    const facet = row.kind === 'activities' ? row.config.type_id : row.kind === 'groups' ? row.config.activity_id : row.kind === 'offers' ? row.config.kind : row.state;
                    return (!state.catalogFacet || facet === state.catalogFacet) &&
                        (!hasPeriod.value || !state.catalogDate ||
                            (row.config.starts <= state.catalogDate && row.config.ends >= state.catalogDate)) &&
                        (!q || [row.name, ...catalogCells(row), ...(instructorLabels.value.get(row.id) || [])].some(v => normalize(v).includes(q)));
                });
            });
            const selectedOffer = () => state.offers.find((o) => o.id === state.offerId);
            const can = (p) => state.permissions.includes(p);
            async function run(fn) {
                if (state.busy)
                    return;
                state.busy = true;
                state.error = '';
                state.notice = '';
                try {
                    await fn();
                }
                catch (e) {
                    if (!ctrl.signal.aborted)
                        state.error = e.message;
                }
                finally {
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
                state.regs = await call(base + '/registrations?' + query);
                state.appliedFilters = query;
            }
            async function schedule(preserveLesson = false) {
                if (!preserveLesson) {
                    state.roster = [];
                    state.lesson = null;
                }
                const query = periodQuery();
                state.agenda = await call(base + '/agenda?' + query);
                state.appliedPeriod = query;
            }
            // A busca textual é imediata. Datas e filtros da API só valem depois de uma resposta.
            const pendingSearch = Vue.computed(() => !state.busy && !state.error && (state.tab === 'records' ? state.appliedFilters !== recordQuery() :
                state.tab === 'agenda' && state.appliedPeriod !== periodQuery()));
            async function loadFamily() {
                if (!guest && props.studentId) {
                    const own = await call(family);
                    state.regs = own.registrations;
                    state.agenda = own.agenda;
                    state.guardianId = own.guardian_id || '';
                }
                if (props.campaign) {
                    state.campaign = await call(guest
                        ? '/family/workshop-campaigns/' + encodeURIComponent(props.campaign)
                        : family + '/campaigns/' + encodeURIComponent(props.campaign));
                    state.offers = state.campaign.offers.filter((o) => !guest || o.audience === 'aberto');
                    state.campaignId = props.campaign;
                }
            }
            const workshopId = Vue.useId();
            function workshopKeys(event) {
                const choices = Array.from(event.currentTarget.querySelectorAll('[role="tab"]:not(:disabled)'));
                const index = choices.indexOf(event.target);
                const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
                if (index < 0 || (!step && !['Home', 'End'].includes(event.key)))
                    return;
                event.preventDefault();
                const target = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1 : (index + step + choices.length) % choices.length;
                choices[target]?.focus();
            }
            async function loadAdmin() {
                await catalog();
                if (state.tab === 'agenda')
                    await schedule(true);
                else if (state.tab === 'records')
                    await records();
            }
            Vue.onMounted(() => {
                void run(async () => {
                    if (admin)
                        await loadAdmin();
                    else if (teacher)
                        await schedule();
                    else
                        await loadFamily();
                });
            });
            let refreshOnReturn = false;
            Vue.watch(() => [props.managerActive, state.busy, dialogTitle()], ([active, busy, dialog], [wasActive]) => {
                // Atualize dados ao voltar para a guia; não remonte o componente nem substitua uma edição.
                if (!admin)
                    return;
                if (active && !wasActive)
                    refreshOnReturn = true;
                if (active && refreshOnReturn && !busy && !dialog) {
                    refreshOnReturn = false;
                    void run(loadAdmin);
                }
            });
            // Aplicar o atalho somente nesta guia, depois da carga e sem descartar uma edição minimizada.
            let handledCampaignRequest = 0;
            Vue.watch(() => [props.campaignRequest, props.managerActive, state.busy, dialogTitle()], () => {
                const id = props.campaignRequest || 0;
                if (!id || handledCampaignRequest === id || props.managerView !== 'workshopOffers' || !props.managerActive || state.busy || dialogTitle())
                    return;
                selectKind('campaigns');
                handledCampaignRequest = id;
            });
            function edit(row) {
                state.error = state.notice = '';
                state.step = 0;
                state.extraDate = state.exceptDate = state.limitDate = '';
                state.limit = 0;
                state.instructorGroup = '';
                state.preview = null;
                state.editId = row?.id || '';
                state.form = row
                    ? { ...JSON.parse(JSON.stringify(row.config)), name: row.name, version: row.version }
                    : blank(state.kind);
                delete state.form.approved;
                delete state.form.benefit_author;
                delete state.form.benefit_approved_at;
                state.priceText = state.form.price == null ? '' : String(state.form.price / 100);
                initialDialog = dialogValues();
            }
            function selectKind(kind) {
                if (state.busy || dialogTitle() || !catalogKinds.includes(kind) || kind === state.kind)
                    return;
                state.returnKind = '';
                state.kind = kind;
                state.filtersOpen = false;
                resetCatalogSearch();
                state.error = state.notice = '';
                state.form = null;
                state.preview = null;
                state.instructorGroup = '';
            }
            const dateAllowed = (day) => !!day && day >= state.form.starts && day <= state.form.ends;
            function dateAdd(key) {
                const d = key === 'extra' ? state.extraDate : state.exceptDate;
                if (d && !state.form[key].includes(d))
                    state.form[key].push(d);
                if (key === 'extra')
                    state.extraDate = '';
                else
                    state.exceptDate = '';
            }
            const assignedGroups = Vue.computed(() => new Set((state.form?.groups || []).flatMap((group) => group.groups)));
            const choiceTaken = (id, current) => assignedGroups.value.has(id) && !current.groups.includes(id);
            async function save() {
                await run(async () => {
                    const f = { ...state.form };
                    if (state.kind === 'offers') {
                        const empty = f.groups.findIndex((choice) => !choice.groups.length);
                        if (empty !== -1) {
                            state.step = 1;
                            throw new Error('Selecione pelo menos uma turma no grupo de escolha ' + (empty + 1) + '.');
                        }
                        f.price = state.priceText === '' ? null : Math.round(Number(state.priceText) * 100);
                        if (f.kind === 'diária')
                            f.frequency = 'por data';
                        for (const key of ['age_min', 'age_max', 'age_date', 'hold_minutes'])
                            if (f[key] === '')
                                f[key] = null;
                    }
                    await call(base + '/catalog/' + state.kind + (state.editId ? '/' + state.editId : ''), state.editId ? 'PUT' : 'POST', f);
                    state.form = null;
                    returnToCatalog();
                    await catalog();
                    state.notice = 'Cadastro salvo.';
                });
            }
            async function publication(row, action) {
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
            function assign(group) {
                state.error = state.notice = '';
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
                initialDialog = dialogValues();
            }
            async function findPeople() {
                await run(async () => {
                    const r = await call(school +
                        '/persons?active=true&entity_kind=individual&q=' +
                        encodeURIComponent(state.personSearch));
                    state.people = r.items;
                    if (!state.people.some(p => p.id === state.assignment.person_id))
                        state.assignment.person_id = '';
                    if (!state.people.length)
                        state.notice = 'Nenhuma pessoa encontrada. Confira o nome e tente novamente.';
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
                if (!admin || !can('workshops.enroll') || state.busy)
                    return;
                state.error = state.notice = state.action = '';
                state.form = null;
                state.instructorGroup = state.campaignId = state.offerId = state.studentId = state.guardianId = state.studentSearch = '';
                state.students = [];
                state.guardians = [];
                state.person = { name: '', birth_date: '', guardian: '', contact: '' };
                resetOrder();
                state.orderOpen = true;
                initialDialog = dialogValues();
            }
            function resetOrder() {
                state.key = crypto.randomUUID();
                state.external = false;
                state.accepted = false;
                state.day = '';
                state.confirmReview = false;
                state.selected = (selectedOffer()?.groups || []).flatMap((g) => g.minimum === g.options.length ? g.options.map((o) => o.id) : []);
            }
            function selectedGroups() {
                return (selectedOffer()?.groups || []).flatMap((g) => g.options.filter((o) => state.selected.includes(o.id)));
            }
            function dates() {
                const gs = selectedGroups();
                return (gs[0]?.dates || []).filter((d) => d >= today() && gs.every((g) => g.dates.includes(d)));
            }
            async function findStudents() {
                await run(async () => {
                    const data = await call(school + '/students?status=active&q=' + encodeURIComponent(state.studentSearch));
                    state.students = data.items;
                    if (!state.students.some(s => s.id === state.studentId)) {
                        state.studentId = state.guardianId = '';
                        state.guardians = [];
                    }
                    if (!state.students.length)
                        state.notice = 'Nenhum aluno ativo encontrado. Confira a busca.';
                });
            }
            async function studentChanged() {
                state.guardianId = '';
                state.guardians = [];
                if (state.studentId)
                    await run(async () => {
                        const data = await call(school + '/students/' + state.studentId);
                        state.guardians = data.guardians.filter((g) => g.legal && g.active);
                    });
            }
            function review() {
                const offer = selectedOffer();
                state.error = '';
                if (!offer)
                    return;
                for (const group of offer.groups) {
                    const n = group.groups.filter((id) => state.selected.includes(id)).length;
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
                    const external = guest || state.external, offer = selectedOffer();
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
                    if (admin && state.tab === 'records') {
                        try {
                            await records();
                        }
                        catch {
                            state.notice += ' Inscrição registrada. Atualize a listagem para conferir.';
                        }
                    }
                    if (!admin && !guest)
                        await loadFamily();
                });
            }
            function action(reg, name, request = null) {
                state.request = request;
                if (name === 'decision')
                    state.decision = request ? 'cancelada' : reg.status === 'confirmada' ? 'confirmada' : 'reservada';
                state.error = state.notice = '';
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
                initialDialog = dialogValues();
                if (name === 'history')
                    void run(async () => {
                        state.history = await call(base + '/registrations/' + reg.id + '/history');
                    });
            }
            function pendingCount(reg) {
                return reg.requests.filter((r) => r.status === 'pendente').length;
            }
            const matches = (q, values) => !q || values.some(v => normalize(String(v ?? '')).includes(q));
            const filteredRegs = Vue.computed(() => {
                const q = normalize(state.recordQuery);
                return state.regs.filter(r => (!state.pendingOnly || pendingCount(r) > 0) && matches(q, [r.student, r.protocol, r.name, ...r.selected, ...r.groups.map(groupActivity)]));
            });
            function attendanceState(lesson) {
                if (!lesson.confirmed)
                    return 'empty';
                return lesson.marked < lesson.confirmed ? 'pending' : 'complete';
            }
            const visibleAgenda = Vue.computed(() => {
                if (!admin)
                    return state.agenda;
                const q = normalize(state.agendaQuery);
                return state.agenda.filter(a => (!state.attendanceFilter || attendanceState(a) === state.attendanceFilter) &&
                    matches(q, [a.name, groupActivity(a.group_id), a.location, ...a.instructors]));
            });
            const filterCount = Vue.computed(() => {
                if (state.tab === 'records')
                    return Object.values(state.filter).filter(Boolean).length + Number(state.pendingOnly);
                if (state.tab === 'agenda')
                    return Number(Boolean(state.attendanceFilter));
                return [state.catalogFacet, state.catalogDate].filter(Boolean).length;
            });
            const rosterRows = Vue.computed(() => state.roster.filter(r => matches(normalize(state.rosterQuery), [r.name])));
            const resultRows = Vue.computed(() => state.tab === 'records' ? filteredRegs.value : state.tab === 'agenda' ? visibleAgenda.value : visibleRows.value);
            const pageSize = 30;
            const pages = Vue.computed(() => Math.max(1, Math.ceil(resultRows.value.length / pageSize)));
            const pageRows = Vue.computed(() => resultRows.value.slice((state.page - 1) * pageSize, state.page * pageSize));
            Vue.watch(() => JSON.stringify([state.kind, state.catalogQuery, state.catalogFacet, state.catalogDate, state.recordQuery, state.pendingOnly, state.agendaQuery, state.attendanceFilter]), () => { state.page = 1; });
            Vue.watch(() => pages.value, (count) => { state.page = Math.min(state.page, count); });
            const hasFilters = Vue.computed(() => state.recordQuery || state.pendingOnly || state.appliedFilters || Object.values(state.filter).some(Boolean));
            const previewRow = Vue.computed(() => byId.value.get(state.preview?.id));
            async function clearRecords() {
                state.recordQuery = '';
                state.pendingOnly = false;
                state.page = 1;
                for (const key of Object.keys(state.filter))
                    state.filter[key] = '';
                await run(records);
            }
            async function execute() {
                await run(async () => {
                    const r = state.reg, a = state.action;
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
                        await call(path + 'requests/' + state.request.id + '/decline', 'POST', { version: r.version, reason: state.reason });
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
                    if (admin)
                        await records();
                    else
                        await loadFamily();
                    state.notice = 'Operação registrada.';
                });
            }
            async function openLesson(lesson) {
                await run(async () => {
                    state.roster = await call(base + '/lessons/' + lesson.id);
                    state.savedMarks = Object.fromEntries(state.roster.map(r => [r.registration_id, markValue(r)]));
                    state.rosterQuery = '';
                    state.lesson = lesson;
                });
            }
            async function saveMark(row) {
                if (!row.editable || !row.mark || (!teacher && !can('workshops.enroll')))
                    return;
                await run(async () => {
                    const { name, history, editable, ...input } = row;
                    const lesson = state.lesson;
                    const path = base + '/lessons/' + lesson.id;
                    const saved = await call(path, 'PUT', input);
                    if (!row.version && admin)
                        lesson.marked++;
                    row.version = saved.version;
                    state.savedMarks[row.registration_id] = markValue(row);
                    state.notice = 'Chamada de ' + name + ' registrada.';
                    // Atualizar somente a linha salva mantém as edições em andamento dos demais alunos.
                    try {
                        const updated = (await call(path)).find(r => r.registration_id === row.registration_id);
                        if (updated) {
                            Object.assign(row, updated);
                            state.savedMarks[row.registration_id] = markValue(row);
                        }
                    }
                    catch {
                        state.notice += ' Reabra a chamada para consultar o histórico atualizado.';
                    }
                });
            }
            async function uploadPoster(event) {
                const input = event.target;
                const file = input.files?.[0];
                if (!file)
                    return;
                await run(async () => {
                    const data = new FormData();
                    data.append('file', file);
                    const asset = await props.request(base + '/posters', {
                        method: 'POST',
                        body: data,
                        signal: ctrl.signal,
                    });
                    state.form.poster_file = asset.id;
                    state.notice = 'Cartaz anexado. Salve a campanha.';
                });
            }
            async function receipt(reg) {
                await run(async () => {
                    const path = admin ? base + '/registrations' : family;
                    await props.download(path + '/' + reg.id + '/receipt', reg.protocol + '.pdf');
                });
            }
            async function qr(id) {
                await run(async () => {
                    await props.download(base + '/campaigns/' + id + '/qr', 'campanha.png');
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
                refreshRecords: () => { state.page = 1; return run(records); },
                refreshAgenda: () => { state.page = 1; return run(schedule); },
            };
        },
    };
})(PigeWorkshops || (PigeWorkshops = {}));
var PigeDialogs;
(function (PigeDialogs) {
    let contextVersion = 0;
    let pending;
    let inline;
    function cancelPending() { contextVersion++; pending?.cancel(); inline?.cancel(); }
    PigeDialogs.cancelPending = cancelPending;
    function confirmDiscard(message = 'Existem alterações não salvas. Deseja descartá-las?') {
        // Opt-in: editar/criar mantém a decisão no próprio formulário.
        const form = Array.from(document.querySelectorAll('[data-inline-discard]'))
            .filter(el => el.getClientRects().length > 0 && !el.closest('[inert]')).at(-1);
        const header = form?.querySelector(':scope > .modal-header');
        if (!form || !header || pending || inline)
            return Promise.resolve(false);
        const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const banner = document.createElement('div');
        banner.className = 'discard-banner';
        const warning = document.createElement('span');
        warning.setAttribute('role', 'alert');
        warning.textContent = message;
        const keep = document.createElement('button');
        keep.type = 'button';
        keep.className = 'btn btn-secondary';
        keep.textContent = 'Continuar editando';
        const discard = document.createElement('button');
        discard.type = 'button';
        discard.className = 'btn btn-danger';
        discard.textContent = 'Descartar alterações';
        const sections = Array.from(form.children).filter((el) => el !== header && el instanceof HTMLElement)
            .map(el => ({ el, inert: el.inert }));
        banner.append(warning, keep, discard);
        header.after(banner);
        sections.forEach(({ el }) => el.inert = true);
        return new Promise(resolve => {
            const finish = (accepted) => {
                if (inline?.cancel !== cancel)
                    return;
                inline = undefined;
                banner.remove();
                sections.forEach(({ el, inert }) => el.inert = inert);
                for (const event of ['pagehide', 'hashchange', 'popstate'])
                    window.removeEventListener(event, cancel);
                if (form.getClientRects().length && before?.isConnected)
                    before.focus({ preventScroll: true });
                resolve(accepted && form.isConnected);
            };
            const cancel = () => finish(false);
            inline = { form, cancel };
            for (const event of ['pagehide', 'hashchange', 'popstate'])
                window.addEventListener(event, cancel);
            keep.onclick = cancel;
            discard.onclick = () => finish(true);
            keep.focus({ preventScroll: true });
        });
    }
    PigeDialogs.confirmDiscard = confirmDiscard;
    function ask(kind, message, options) {
        // Um segundo acionamento não pode aproveitar a decisão do primeiro.
        if (pending) {
            if (kind !== 'alert')
                return Promise.resolve(null);
            if (pending.kind === 'alert' && pending.message === message)
                return pending.closed.then(() => null);
            const version = contextVersion;
            return pending.closed.then(() => version === contextVersion ? ask(kind, message, options) : null);
        }
        const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const host = document.createElement('div');
        document.body.appendChild(host);
        const minimum = Math.max(0, options.minLength || 0);
        const maximum = options.maxLength;
        const state = Vue.reactive({ value: options.initialValue || '', error: '' });
        let signalClosed;
        const closed = new Promise(resolve => { signalClosed = resolve; });
        return new Promise(resolve => {
            function finish(accepted) {
                if (pending?.cancel !== cancel)
                    return;
                if (accepted && kind !== 'alert' && opener && !opener.isConnected)
                    accepted = false;
                if (accepted && kind === 'prompt' && state.value.trim().length < minimum) {
                    state.error = 'Informe pelo menos ' + minimum + (minimum === 1 ? ' caractere.' : ' caracteres.');
                    dialog.querySelector('textarea')?.focus();
                    return;
                }
                if (accepted && kind === 'prompt' && maximum !== undefined && state.value.length > maximum) {
                    state.error = 'Use no máximo ' + maximum + (maximum === 1 ? ' caractere.' : ' caracteres.');
                    dialog.querySelector('textarea')?.focus();
                    return;
                }
                pending = undefined;
                window.removeEventListener('pagehide', cancelPending);
                window.removeEventListener('popstate', cancelPending);
                window.removeEventListener('hashchange', cancelPending);
                dialog.close();
                app.unmount();
                host.remove();
                if (opener?.isConnected)
                    opener.focus({ preventScroll: true });
                resolve(accepted ? (kind === 'prompt' ? state.value : 'ok') : null);
                signalClosed();
            }
            const cancel = () => finish(false);
            const app = Vue.createApp({ render: PigeRenders.actionDialog, setup: () => ({
                    kind, message, minimum, maximum, state, finish,
                    title: options.title || ({ confirm: 'Confirmar ação', alert: 'Aviso', prompt: 'Informe um valor' })[kind],
                    inputLabel: options.inputLabel || 'Resposta',
                    confirmLabel: options.confirmLabel || (kind === 'alert' ? 'Entendi' : 'Confirmar'),
                    cancelLabel: options.cancelLabel || 'Voltar', destructive: Boolean(options.destructive),
                }) });
            app.mount(host);
            const dialog = host.querySelector('dialog');
            dialog.addEventListener('keydown', event => {
                if (event.key !== 'Tab')
                    return;
                const controls = dialog.querySelectorAll('button,textarea');
                const first = controls[0], last = controls[controls.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                }
                if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            });
            pending = { cancel, closed, kind, message };
            window.addEventListener('pagehide', cancelPending);
            window.addEventListener('popstate', cancelPending);
            window.addEventListener('hashchange', cancelPending);
            dialog.showModal();
            const selector = kind === 'prompt' ? 'textarea' : kind === 'alert' ? '[type="submit"]' : '[data-dialog-back]';
            dialog.querySelector(selector)?.focus({ preventScroll: true });
        });
    }
    async function confirm(message, options = {}) {
        return await ask('confirm', message, options) !== null;
    }
    PigeDialogs.confirm = confirm;
    async function alert(message, options = {}) {
        await ask('alert', message, options);
    }
    PigeDialogs.alert = alert;
    function prompt(message, options = {}) {
        return ask('prompt', message, options);
    }
    PigeDialogs.prompt = prompt;
    let installed = false;
    function install() {
        if (installed)
            return;
        installed = true;
        let current = null, opener = null;
        let saved = [], previousOverflow = '';
        function restore() { for (const item of saved)
            item.element.inert = item.inert; saved = []; document.body.style.overflow = previousOverflow; }
        function update() {
            if (pending)
                return;
            const dialogs = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]'));
            const next = dialogs.filter(element => element.getClientRects().length > 0).at(-1) || null;
            if (inline && inline.form !== next)
                inline.cancel();
            if (next === current)
                return;
            if (current) {
                restore();
                current = null;
                if (!next && opener?.isConnected)
                    opener.focus({ preventScroll: true });
            }
            if (!next) {
                opener = null;
                return;
            }
            if (next.closest('.school-task') && !next.querySelector('[data-task-minimize]') && !next.querySelector('video') && !next.closest('.camera-dialog')) {
                const header = next.querySelector('.modal-header');
                if (header) {
                    const minimize = document.createElement('button');
                    minimize.type = 'button';
                    minimize.className = 'btn task-minimize';
                    minimize.dataset.taskMinimize = '';
                    minimize.textContent = 'Minimizar';
                    minimize.title = 'Manter o formulário aberto e voltar às guias';
                    minimize.onclick = () => {
                        const backdrop = next.closest('.modal-backdrop');
                        if (!backdrop)
                            return;
                        backdrop.dataset.taskPaused = '';
                        document.dispatchEvent(new Event('pige-pause-form'));
                    };
                    // Keep the close control at the end of the header and its keyboard order.
                    const close = header.querySelector(':scope > [data-dialog-close]');
                    header.insertBefore(minimize, close);
                }
            }
            opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            current = next;
            previousOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            let branch = next;
            while (branch.parentElement) {
                for (const sibling of Array.from(branch.parentElement.children)) {
                    if (sibling !== branch && sibling instanceof HTMLElement) {
                        saved.push({ element: sibling, inert: sibling.inert });
                        sibling.inert = true;
                    }
                }
                if (branch.parentElement === document.body)
                    break;
                branch = branch.parentElement;
            }
            const heading = next.querySelector('[data-dialog-title]');
            if (heading) {
                heading.tabIndex = -1;
                heading.focus({ preventScroll: true });
            }
            else
                next.querySelector('button,input,select,textarea')?.focus({ preventScroll: true });
        }
        new MutationObserver(update).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-task-paused'] });
        document.addEventListener('keydown', event => {
            if (!current || pending)
                return;
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (inline?.form === current)
                    inline.cancel();
                else
                    current.querySelector('[data-dialog-close]')?.click();
                return;
            }
            if (event.key !== 'Tab')
                return;
            const controls = Array.from(current.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex="0"]'))
                .filter(el => !el.matches(':disabled') && el.getClientRects().length > 0 && !el.closest('[inert]'));
            const first = controls[0], last = controls.at(-1);
            if (!first) {
                event.preventDefault();
                return;
            }
            if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) {
                event.preventDefault();
                last?.focus();
            }
            else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement))) {
                event.preventDefault();
                first.focus();
            }
        }, true);
        document.addEventListener('focusin', event => { if (!pending && current && !current.contains(event.target))
            current.querySelector('[data-dialog-title],button')?.focus(); });
        update();
    }
    PigeDialogs.install = install;
})(PigeDialogs || (PigeDialogs = {}));
/** Utiliza a própria lista do menu no painel lateral. Os links conservam ordem, filtros de acesso e ação. */
var PigeSidebarRail;
(function (PigeSidebarRail) {
    function use(collapsed) {
        const media = window.matchMedia?.('(width > 800px)');
        const state = Vue.reactive({ desktop: media?.matches ?? true, active: '' });
        const folded = Vue.reactive({});
        function groupOpen(id) { return enabled() ? state.active === id : !folded[id]; }
        function toggleGroup(id) { folded[id] = !folded[id]; }
        const brand = Vue.reactive({ failed: '', wide: '' });
        let trigger = null, panel = null, pinned = false, suppressFocus = false;
        let leaveTimer;
        const enabled = () => state.desktop && collapsed();
        function brandLoad(e) { const img = e.currentTarget; brand.failed = ''; brand.wide = img.naturalWidth >= 2 * img.naturalHeight ? img.getAttribute('src') || '' : ''; }
        function brandError(e) { brand.failed = e.currentTarget.getAttribute('src') || ''; brand.wide = ''; }
        function cancelLeave() { if (leaveTimer !== undefined) {
            window.clearTimeout(leaveTimer);
            leaveTimer = undefined;
        } }
        function inside(node) { return Boolean(node instanceof Node && (trigger?.contains(node) || panel?.contains(node))); }
        function outside(e) { if (!inside(e.target))
            close(); }
        function dismiss(e) { if (e.key === 'Escape' && trigger) {
            e.preventDefault();
            e.stopPropagation();
            close(true);
        } }
        function scroll(e) { if (!panel?.contains(e.target))
            position(); }
        function listen(add) {
            const method = add ? 'addEventListener' : 'removeEventListener';
            document[method]('pointerdown', outside, true);
            document[method]('focusin', outside, true);
            document[method]('keydown', dismiss, true);
            document[method]('scroll', scroll, true);
            window[method]('resize', position);
        }
        function close(returnFocus = false) {
            cancelLeave();
            const old = trigger;
            if (trigger)
                listen(false);
            if (panel?.hidePopover && panel.matches(':popover-open'))
                panel.hidePopover();
            trigger = null;
            panel = null;
            pinned = false;
            state.active = '';
            if (returnFocus && old?.isConnected) {
                suppressFocus = true;
                old.focus({ preventScroll: true });
                suppressFocus = false;
            }
        }
        function position() {
            if (!trigger || !panel)
                return;
            const nav = trigger.closest('aside'), viewport = trigger.closest('.sidebar-scroll,.family-sidebar-scroll');
            if (!nav || !viewport || !trigger.isConnected || !enabled()) {
                close();
                return;
            }
            const button = trigger.getBoundingClientRect(), bounds = viewport.getBoundingClientRect();
            if (button.bottom <= bounds.top || button.top >= bounds.bottom) {
                close();
                return;
            }
            const left = Math.ceil(nav.getBoundingClientRect().right) + 4;
            const top = Math.max(8, Math.min(button.top, window.innerHeight - 8 - panel.getBoundingClientRect().height));
            panel.style.setProperty('--rail-flyout-left', left + 'px');
            panel.style.setProperty('--rail-flyout-top', Math.round(top) + 'px');
        }
        function launcher(target) { return target instanceof Element ? target.closest('[data-rail-trigger]') : null; }
        function items() { return Array.from(panel?.querySelectorAll('a[href],button:not(:disabled)') || []).filter(el => el.getClientRects().length); }
        function open(button, focusFirst = false) {
            if (!enabled())
                return;
            cancelLeave();
            if (button !== trigger) {
                close();
                const group = button.parentElement?.querySelector('.sidebar-flyout');
                if (!group)
                    return;
                trigger = button;
                panel = group;
                state.active = group.id;
                listen(true);
            }
            const current = panel;
            void Vue.nextTick(() => {
                if (trigger !== button || panel !== current || !current?.isConnected)
                    return;
                // O top layer do navegador deixa o painel escapar do recorte da rolagem da barra.
                if (current.showPopover && !current.matches(':popover-open'))
                    current.showPopover();
                position();
                if (focusFirst && trigger === button)
                    items()[0]?.focus({ preventScroll: true });
            });
        }
        function pointerover(e) {
            if (e.pointerType === 'touch' || !enabled())
                return;
            const btn = launcher(e.target);
            if (btn)
                open(btn);
            else if (inside(e.target))
                cancelLeave();
        }
        function pointerout(e) {
            if (!trigger || e.pointerType === 'touch' || pinned || inside(e.relatedTarget) || panel?.contains(document.activeElement))
                return;
            cancelLeave();
            leaveTimer = window.setTimeout(() => close(), 180);
        }
        function focusin(e) { const btn = launcher(e.target); if (!suppressFocus && btn)
            open(btn);
        else if (inside(e.target))
            cancelLeave(); }
        function click(e) {
            if (!enabled())
                return;
            const btn = launcher(e.target);
            if (btn) {
                if (btn === trigger && pinned) {
                    close();
                    return;
                }
                open(btn, e.detail === 0);
                pinned = true;
            }
            else if (panel?.contains(e.target))
                close();
        }
        function keydown(e) {
            if (!enabled())
                return;
            const btn = launcher(e.target);
            if (e.key === 'Escape' && trigger) {
                e.preventDefault();
                e.stopPropagation();
                close(true);
                return;
            }
            if (btn && ['ArrowRight', 'ArrowDown'].includes(e.key)) {
                e.preventDefault();
                open(btn, true);
                return;
            }
            if (!panel?.contains(e.target))
                return;
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                close(true);
                return;
            }
            const links = items(), n = links.length, index = links.indexOf(e.target);
            if (!n || index < 0)
                return;
            const to = { ArrowDown: (index + 1) % n, ArrowUp: (index + n - 1) % n, Home: 0, End: n - 1 }[e.key];
            if (to !== undefined) {
                e.preventDefault();
                links[to].focus();
            }
        }
        function changeViewport() { close(); state.desktop = media?.matches ?? true; }
        function mount() { changeViewport(); media?.addEventListener('change', changeViewport); }
        function dispose() { close(); media?.removeEventListener('change', changeViewport); }
        return { state, brand, groupOpen, toggleGroup, enabled, close, mount, dispose, brandLoad, brandError, events: { pointerover, pointerout, focusin, keydown, click } };
    }
    PigeSidebarRail.use = use;
})(PigeSidebarRail || (PigeSidebarRail = {}));
/** Identidade pública da escola. Sem segredos, rotas bancárias ou seleção de cliente. */
var PigeInstitution;
(function (PigeInstitution) {
    const initial = (() => {
        try {
            return JSON.parse(document.querySelector('#institution-bootstrap')?.textContent || 'null');
        }
        catch {
            return null;
        }
    })();
    let hydrated = Boolean(initial);
    PigeInstitution.state = Vue.reactive({ display_name: 'Sua escola', short_name: 'Escola', primary_color: '#006D77', secondary_color: '#0D1B2A', font_family: 'system', logo_url: '', font_configured: false, show_login_portal_links: false, version: 1, ...(initial || {}) });
    function apply(value) {
        Object.assign(PigeInstitution.state, value);
        const surface = document.documentElement?.dataset?.institutionSurface;
        document.title = value.display_name + ' · ' + (location.pathname === '/online' ? 'Portal dos responsáveis' : surface === 'teacher' ? 'Portal do Professor' : surface === 'portal' ? 'Portal do aluno e responsável' : 'Gestão escolar');
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', value.primary_color);
        const theme = document.querySelector('link[data-institution-theme]');
        if (theme && !theme.href.endsWith('/api/v1/institution/theme.css?v=' + value.version))
            theme.href = '/api/v1/institution/theme.css?v=' + value.version;
        document.querySelectorAll('link[rel="icon"],link[rel="apple-touch-icon"]').forEach(link => {
            link.href = '/api/v1/institution/icon.png?size=' + (link.rel === 'apple-touch-icon' ? '180' : '32') + '&v=' + value.version;
        });
        const manifest = document.querySelector('link[rel="manifest"]');
        if (manifest)
            manifest.href = '/manifest.webmanifest?v=' + value.version;
    }
    PigeInstitution.apply = apply;
    async function load() {
        if (hydrated) {
            hydrated = false;
            apply(PigeInstitution.state);
            return;
        }
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 5000);
        try {
            const response = await fetch('/api/v1/institution/identity', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
            if (response.ok)
                apply(await response.json());
        }
        catch { /* Mantém a última identidade pública; não exibe marca do fornecedor. */ }
        finally {
            clearTimeout(timer);
        }
    }
    PigeInstitution.load = load;
})(PigeInstitution || (PigeInstitution = {}));
/** Segredos transitórios ficam apenas na memória da tela, nunca no armazenamento do navegador. */
var PigeMFA;
(function (PigeMFA) {
    PigeMFA.state = Vue.reactive({ challenge: '', enrolling: false, secret: '', qr: '', code: '', password: '', busy: false, error: '', codes: [], status: { enabled: false, required: false, recovery_remaining: 0 }, managed: false });
    let requester;
    let onAuthenticated;
    let onLogout;
    let prefix = '/auth';
    let pending = null;
    function init(request, authenticated, logout, portal = false) { requester = request; onAuthenticated = authenticated; onLogout = logout; prefix = portal ? '/portal' : '/auth'; }
    PigeMFA.init = init;
    function post(path, data) { return requester(path, { method: 'POST', body: JSON.stringify(data) }); }
    function clear() { PigeMFA.state.challenge = ''; PigeMFA.state.secret = ''; PigeMFA.state.qr = ''; PigeMFA.state.code = ''; PigeMFA.state.password = ''; PigeMFA.state.codes = []; PigeMFA.state.error = ''; pending = null; }
    PigeMFA.clear = clear;
    async function run(action) { if (PigeMFA.state.busy)
        return; PigeMFA.state.busy = true; PigeMFA.state.error = ''; try {
        await action();
    }
    catch (e) {
        PigeMFA.state.error = e instanceof Error ? e.message : String(e);
    }
    finally {
        PigeMFA.state.busy = false;
    } }
    async function accept(result) {
        if (!result.mfa_required)
            return false;
        clear();
        PigeMFA.state.challenge = String(result.mfa_token);
        PigeMFA.state.enrolling = Boolean(result.enrollment_required);
        if (PigeMFA.state.enrolling) {
            try {
                const data = await post('/auth/mfa/challenge', { token: PigeMFA.state.challenge });
                PigeMFA.state.secret = String(data.secret || '');
                PigeMFA.state.qr = String(data.qr || '');
            }
            catch (error) {
                PigeMFA.state.error = error instanceof Error ? error.message : String(error);
            }
        }
        return true;
    }
    PigeMFA.accept = accept;
    async function finish() {
        await run(async () => {
            const result = await post('/auth/mfa/verify', { token: PigeMFA.state.challenge, code: PigeMFA.state.code });
            PigeMFA.state.code = '';
            PigeMFA.state.secret = '';
            PigeMFA.state.qr = '';
            PigeMFA.state.enrolling = false;
            if (Array.isArray(result.recovery_codes)) {
                PigeMFA.state.codes = result.recovery_codes.map(String);
                pending = result;
                return;
            }
            clear();
            await onAuthenticated(result);
        });
    }
    PigeMFA.finish = finish;
    async function acknowledge() { await run(async () => { const result = pending; clear(); if (result)
        await onAuthenticated(result);
    else
        await refresh(); }); }
    PigeMFA.acknowledge = acknowledge;
    async function cancel() { if (PigeMFA.state.busy)
        return; if (PigeMFA.state.codes.length && pending) {
        await acknowledge();
        return;
    } await run(async () => { if (PigeMFA.state.challenge)
        await post('/auth/mfa/cancel', { token: PigeMFA.state.challenge }); clear(); }); }
    PigeMFA.cancel = cancel;
    async function refresh() { PigeMFA.state.status = await requester(prefix + '/mfa'); }
    PigeMFA.refresh = refresh;
    async function manage() { clear(); PigeMFA.state.managed = true; await run(refresh); }
    PigeMFA.manage = manage;
    async function enroll() { await run(async () => { const result = await post(prefix + '/mfa/enroll', { current_password: PigeMFA.state.password }); await accept(result); }); }
    PigeMFA.enroll = enroll;
    async function disable() { await run(async () => { await post(prefix + '/mfa/disable', { current_password: PigeMFA.state.password, code: PigeMFA.state.code }); clear(); await onLogout(); }); }
    PigeMFA.disable = disable;
    async function recovery() { await run(async () => { const result = await post(prefix + '/mfa/recovery', { current_password: PigeMFA.state.password, code: PigeMFA.state.code }); PigeMFA.state.codes = result.recovery_codes; PigeMFA.state.password = ''; PigeMFA.state.code = ''; }); }
    PigeMFA.recovery = recovery;
    function downloadCodes() { const content = 'Códigos de recuperação — ' + PigeInstitution.state.display_name + '\nCada código pode ser utilizado uma única vez. Guarde em local seguro.\n\n' + PigeMFA.state.codes.join('\n'); const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'codigos-de-recuperacao.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    PigeMFA.downloadCodes = downloadCodes;
})(PigeMFA || (PigeMFA = {}));
var PigeLearning;
(function (PigeLearning) {
    function orderPeriod(a, b) {
        return (a.order_index ?? 0) - (b.order_index ?? 0) || (a.starts_on || '').localeCompare(b.starts_on || '') || a.period_id.localeCompare(b.period_id);
    }
    // Um diário pertence a uma turma de origem; nomes iguais podem identificar diários distintos.
    function matrices(groups, calendars, filtered) {
        const classes = new Map();
        for (const group of groups) {
            let matrix = classes.get(group.classId);
            if (!matrix) {
                const periods = new Map();
                if (!filtered)
                    for (const period of calendars?.[group.classId] || [])
                        periods.set(period.period_id, period);
                matrix = { className: group.className, periods, components: new Map(), published: new Set() };
                classes.set(group.classId, matrix);
            }
            for (const item of group.items) {
                matrix.periods.set(item.period_id, item);
                matrix.published.add(item.period_id);
                const key = JSON.stringify([item.diary_id, item.component_name]);
                const component = matrix.components.get(key) || { id: key, name: item.component_name, results: new Map() };
                component.results.set(item.period_id, item);
                matrix.components.set(key, component);
            }
        }
        const windows = [];
        for (const [classId, matrix] of classes) {
            const periods = Array.from(matrix.periods.values()).sort(orderPeriod);
            const components = Array.from(matrix.components.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
            for (let start = 0; start < periods.length; start += 4) {
                const window = periods.slice(start, start + 4);
                windows.push({ key: JSON.stringify([classId, window[0].period_id]), className: matrix.className, periods: window,
                    periodLabel: window.map(p => p.period_name).join(', '), rows: components.map(component => ({
                        id: component.id, name: component.name, cells: window.map(p => ({
                            period: p, result: component.results.get(p.period_id), empty: matrix.published.has(p.period_id) ? 'Sem resultado publicado' : 'Não publicado',
                        })),
                    })) });
            }
        }
        return windows;
    }
    PigeLearning.component = { props: ['request', 'download', 'rootPath', 'schoolId', 'studentId', 'identity'], render: PigeRenders.learning, setup(props) {
            const state = Vue.reactive({ busy: false, error: '', students: [], studentId: '', enrollmentId: '', groupId: '', note: '' });
            const base = () => (props.rootPath || '/profile') + '/learning';
            const student = () => state.students.find(s => s.student_id === state.studentId);
            const enrollment = () => student()?.enrollments.find(e => e.enrollment_id === state.enrollmentId);
            function selectStudent() {
                const enrollments = student()?.enrollments || [];
                state.enrollmentId = (enrollments.find(item => item.status === 'active') || enrollments[0])?.enrollment_id || '';
                state.groupId = '';
            }
            async function run(action) { if (state.busy)
                return; state.busy = true; state.error = ''; try {
                await action();
            }
            catch (e) {
                state.error = e instanceof Error ? e.message : 'Não foi possível carregar o boletim.';
            }
            finally {
                state.busy = false;
            } }
            async function load() {
                await run(async () => {
                    const data = await props.request(base() + (props.schoolId ? '?school_id=' + encodeURIComponent(props.schoolId) : ''));
                    state.students = props.studentId ? data.students.filter(item => item.student_id === props.studentId) : data.students;
                    state.note = data.note;
                    if (!student()) {
                        state.studentId = state.students[0]?.student_id || '';
                        selectStudent();
                    }
                    else if (!enrollment()) {
                        selectStudent();
                    }
                    if (!periodGroups.value.some(group => group.id === state.groupId))
                        state.groupId = '';
                });
            }
            const periodGroups = Vue.computed(() => {
                const groups = new Map();
                for (const subject of enrollment()?.subjects || []) {
                    for (const period of subject.periods) {
                        const className = period.class_label || period.class_name || enrollment()?.class_name || '';
                        const classId = period.class_group_id || className;
                        const id = JSON.stringify([period.period_id, classId]);
                        const group = groups.get(id) || { id, label: period.period_name, classId, className, items: [] };
                        group.items.push({ ...period, component_name: period.component_name || subject.component_name, diary_id: subject.diary_id });
                        groups.set(id, group);
                    }
                }
                return Array.from(groups.values()).sort((a, b) => orderPeriod(a.items[0], b.items[0]) || a.className.localeCompare(b.className, 'pt-BR'));
            });
            const visibleGroups = Vue.computed(() => periodGroups.value.filter(group => !state.groupId || group.id === state.groupId));
            const model = Vue.computed(() => enrollment()?.bulletin_model || 'integrated');
            const tables = Vue.computed(() => matrices(visibleGroups.value, enrollment()?.class_calendars, Boolean(state.groupId)));
            const tableKinds = Vue.computed(() => model.value === 'panel' ? ['grade', 'attendance'] : [model.value]);
            const titles = { integrated: 'Rendimento e frequência', grade: 'Rendimento por componente', attendance: 'Aulas, faltas e frequência', journey: 'Percurso por componente' };
            const modelNames = { integrated: 'Grade integrada', panel: 'Painel do aluno', journey: 'Percurso acadêmico' };
            const fonts = { system: 'system-ui, sans-serif', arial: 'Arial, sans-serif', verdana: 'Verdana, sans-serif', georgia: 'Georgia, serif', times: 'Times New Roman, serif' };
            const facts = Vue.computed(() => {
                const e = enrollment();
                return [['Registro escolar', student()?.student_number], ['Matrícula', e?.number], ['Ano letivo', e?.year_name], ['Etapa', e?.stage], ['Unidade', e?.unit], ['Turno', e?.shift]].filter(([, value]) => value);
            });
            const uniformStatus = Vue.computed(() => {
                const values = new Set(visibleGroups.value.flatMap(group => group.items.map(item => item.result_label)));
                return values.size === 1 ? Array.from(values)[0] : '';
            });
            const opinions = Vue.computed(() => visibleGroups.value.flatMap(group => group.items.filter(item => item.opinions?.length)));
            const percent = (value) => value === null || value === undefined ? 'Não apurada' : Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
            async function download(documentId = '') { await run(async () => { if (!student() || !enrollment())
                return; await props.download(base() + '/' + encodeURIComponent(state.studentId) + '/report.pdf?enrollment_id=' + encodeURIComponent(state.enrollmentId) + (documentId ? '&document_id=' + encodeURIComponent(documentId) : '') + (props.schoolId ? '&school_id=' + encodeURIComponent(props.schoolId) : ''), 'boletim-' + student().student_number + '.pdf'); }); }
            Vue.onMounted(() => { void load(); });
            return { props, state, student, enrollment, selectStudent, model, modelNames, fonts, facts, periodGroups, visibleGroups, tables, tableKinds, titles, uniformStatus, opinions, percent, load, download };
        } };
})(PigeLearning || (PigeLearning = {}));
var PigeSupport;
(function (PigeSupport) {
    const runtime = window;
    PigeSupport.status = Vue.reactive({ error: '', canOpen: false });
    const busyMessage = 'O atendimento recebeu muitas solicitações. Aguarde antes de tentar novamente.';
    const roots = '#hub-widget-holder,#hub-bubble-holder';
    // A URL sem versão pode continuar em cache por um ano após atualizar o HUB.
    const sdkRevision = 'launcher-tooltip-1';
    let sdkRefresh = 0;
    let loadedSource = '', activeScope = '', sdkSource = '', sessionSource = '';
    let pending = null;
    let sdkQueue = Promise.resolve();
    let script = null, activeSDK = null, lastSDK = null;
    let generation = 0, retryAt = 0, startupTimer;
    let recovery = null, checkingArea = false, retryArea = null;
    let visibilityStyle = null;
    let listeningReady = false;
    function launcher() { return document.querySelector?.('button#hub-bubble-holder, #hub-bubble-holder button, #hub-bubble-holder[role="button"]'); }
    function checkLauncher() { PigeSupport.status.canOpen = Boolean(activeSDK && !checkingArea && runtime.$hub?.hasLoaded && (typeof runtime.$hub.toggle === 'function' || launcher())); }
    function openChat() {
        checkLauncher();
        if (!PigeSupport.status.canOpen)
            return;
        if (typeof runtime.$hub?.toggle === 'function')
            runtime.$hub.toggle('open');
        else
            launcher()?.click();
    }
    PigeSupport.openChat = openChat;
    function setChecking(checking) {
        checkingArea = checking;
        checkLauncher();
        visibilityStyle?.remove();
        visibilityStyle = null;
        if (checking) {
            visibilityStyle = document.createElement('style');
            visibilityStyle.textContent = roots + '{display:none!important}';
            document.head.appendChild(visibilityStyle);
        }
        if (recovery)
            recovery.hidden = checking;
    }
    function cancelStartup(stopListening = true) {
        if (startupTimer !== undefined) {
            window.clearTimeout(startupTimer);
        }
        startupTimer = undefined;
        if (stopListening && listeningReady) {
            window.removeEventListener('hub:ready', onReady);
            listeningReady = false;
        }
    }
    function onReady() {
        if (!activeSDK || !runtime.$hub?.hasLoaded)
            return;
        checkLauncher();
        cancelStartup();
        recovery?.remove();
        recovery = null;
        PigeSupport.status.error = '';
    }
    function release(clearSession = false) {
        cancelStartup();
        recovery?.remove();
        recovery = null;
        // O SDK remove apenas seus próprios elementos e listeners no documento atual.
        (activeSDK || (clearSession ? lastSDK : null))?.destroy?.({ clearSession });
        if (clearSession) {
            lastSDK = null;
            sessionSource = '';
        }
        activeSDK = null;
        loadedSource = '';
        PigeSupport.status.canOpen = false;
    }
    function dispose() {
        ++generation;
        pending = null;
        retryAt = 0;
        retryArea = null;
        release(true);
        activeScope = '';
        setChecking(false);
        PigeSupport.status.error = '';
    }
    PigeSupport.dispose = dispose;
    function offerRecovery(config, message) {
        if (recovery)
            return;
        cancelStartup(false);
        PigeSupport.status.error = message;
        const button = document.createElement('button');
        button.dataset.pigeSupportRecovery = 'true';
        button.type = 'button';
        button.textContent = (config.launcherTitle || 'Suporte') + ': tentar novamente';
        button.title = message;
        const side = config.position === 'right' ? 'right' : 'left';
        button.style.cssText = `position:fixed;${side}:max(1rem,env(safe-area-inset-${side}));bottom:max(1rem,env(safe-area-inset-bottom));z-index:2147483000;max-width:calc(100vw - 2rem);padding:.7rem 1rem;border:0;border-radius:999px;background:#174576;color:#fff;font:600 1rem/1.35 system-ui;cursor:pointer;`;
        button.hidden = checkingArea;
        button.addEventListener('click', () => {
            if (checkingArea || recovery !== button)
                return;
            const retry = retryArea;
            release();
            retry?.();
        });
        recovery = button;
        document.body.appendChild(button);
    }
    function loadSDK(baseUrl) {
        // Serializa downloads: um script antigo não pode sobrescrever o SDK novo.
        const task = sdkQueue.catch(() => { }).then(async () => {
            const compatible = () => typeof runtime.hubSDK?.run === 'function' && typeof runtime.hubSDK?.destroy === 'function';
            if (sdkSource === baseUrl && compatible())
                return;
            sdkSource = '';
            const download = (refresh = false) => new Promise((resolve, reject) => {
                script?.remove();
                const element = document.createElement('script');
                script = element;
                element.dataset.pigeSupportHub = 'true';
                element.src = baseUrl + '/packs/js/sdk.js?pige_sdk=' + sdkRevision +
                    (refresh ? '&pige_reload=' + Date.now() + '-' + (++sdkRefresh) : '');
                element.defer = true;
                element.async = true;
                element.onload = () => resolve();
                element.onerror = () => { element.remove(); reject(new Error('hub-sdk-download')); };
                document.head.appendChild(element);
            });
            await download();
            // Uma única revalidação recupera uma cópia antiga sem gerar polling/retries infinitos.
            if (!compatible())
                await download(true);
            if (typeof runtime.hubSDK?.run !== 'function')
                throw new Error('hub-sdk-missing');
            if (typeof runtime.hubSDK.destroy !== 'function')
                throw new Error('hub-sdk-lifecycle');
            sdkSource = baseUrl;
        });
        sdkQueue = task;
        return task;
    }
    async function load(schoolId = '', area = 'login', sessionKey = 'public') {
        const scope = JSON.stringify([schoolId, sessionKey]), context = JSON.stringify([scope, area]);
        if (scope !== activeScope) {
            dispose();
            activeScope = scope;
        }
        if (pending?.context === context)
            return pending.promise;
        pending = null;
        const request = ++generation;
        setChecking(true);
        if (!schoolId && area !== 'login') {
            release();
            setChecking(false);
            return;
        }
        if (Date.now() < retryAt) {
            release();
            setChecking(false);
            PigeSupport.status.error = busyMessage;
            return;
        }
        PigeSupport.status.error = '';
        const promise = loadArea(schoolId, area, scope, request, () => { void load(schoolId, area, sessionKey); });
        pending = { context, promise };
        try {
            await promise;
        }
        finally {
            if (pending?.promise === promise)
                pending = null;
        }
    }
    PigeSupport.load = load;
    async function loadArea(schoolId, area, scope, request, retry) {
        let config = null;
        try {
            const path = schoolId ? '/api/v1/schools/' + encodeURIComponent(schoolId) + '/support-widget?area=' + encodeURIComponent(area) : '/api/v1/support-widget';
            const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
            if (request !== generation)
                return;
            if (response.status === 429) {
                const header = response.headers.get('Retry-After')?.trim() || '';
                const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
                retryAt = Date.now() + (Number.isFinite(delay) && delay >= 0 ? delay : 60000);
                release();
                setChecking(false);
                PigeSupport.status.error = busyMessage;
                return;
            }
            if (response.ok)
                config = await response.json();
        }
        catch { /* Indisponibilidade do atendimento não bloqueia o formulário. */ }
        if (request !== generation)
            return;
        retryArea = retry;
        if (!config?.enabled || !config.base_url || !config.website_token) {
            release();
            setChecking(false);
            return;
        }
        let baseUrl;
        try {
            const url = new URL(config.base_url);
            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash)
                throw new Error('URL inválida');
            baseUrl = url.href.replace(/\/+$/, '');
        }
        catch {
            release();
            setChecking(false);
            PigeSupport.status.error = 'Revise o endereço configurado para o atendimento.';
            return;
        }
        const sourceKey = JSON.stringify([scope, baseUrl, config.website_token, config.position, config.type, config.launcherTitle, config.launcherTooltip]);
        const sessionKey = JSON.stringify([scope, baseUrl, config.website_token]);
        if (sourceKey === loadedSource && activeSDK) {
            setChecking(false);
            if (recovery)
                PigeSupport.status.error = recovery.title;
            return;
        }
        release(sessionSource !== '' && sessionKey !== sessionSource);
        try {
            await loadSDK(baseUrl);
            if (request !== generation)
                return;
            const sdk = runtime.hubSDK;
            // O descarte é necessário para trocar escola/conta sem manter a conversa anterior.
            if (!sdk?.run || !sdk.destroy) {
                sdkSource = '';
                throw new Error('hub-sdk-lifecycle');
            }
            runtime.hubSettings = { position: config.position || 'left', type: config.type || 'expanded_bubble', launcherTitle: config.launcherTitle || 'Suporte', launcherTooltip: config.launcherTooltip?.trim() || 'Abrir Conversa' };
            activeSDK = sdk;
            lastSDK = sdk;
            loadedSource = sourceKey;
            sessionSource = sessionKey;
            window.addEventListener('hub:ready', onReady);
            listeningReady = true;
            startupTimer = window.setTimeout(() => offerRecovery(config, 'O atendimento não ficou pronto nesta página. Tente novamente.'), 15000);
            sdk.run({ websiteToken: config.website_token, baseUrl });
            setChecking(false);
            if (runtime.$hub?.hasLoaded)
                onReady();
        }
        catch (error) {
            if (request !== generation)
                return;
            release();
            setChecking(false);
            const reason = error instanceof Error ? error.message : '';
            const message = reason === 'hub-sdk-download' ? 'Não foi possível baixar o SDK do atendimento. Verifique a conexão e tente novamente.' :
                reason === 'hub-sdk-missing' ? 'O script do atendimento não disponibilizou o SDK. Verifique a publicação do HUB.' :
                    reason === 'hub-sdk-lifecycle' ? 'O HUB ainda entregou um SDK antigo após atualizar o cache. Publique o SDK atualizado e tente novamente.' :
                        'O atendimento não iniciou. Tente novamente; se persistir, revise a integração do suporte.';
            offerRecovery(config, message);
        }
    }
    window.addEventListener('pagehide', () => { ++generation; release(); setChecking(false); });
})(PigeSupport || (PigeSupport = {}));
var PigeAutoPix;
(function (PigeAutoPix) {
    const frequencies = { WEEKLY: 'Semanal', MONTHLY: 'Mensal', QUARTERLY: 'Trimestral', SEMIANNUALLY: 'Semestral', ANNUALLY: 'Anual' };
    const labels = { PREPARING: 'Em preparação', CREATED: 'Aguardando o banco', ACTIVE: 'Ativa',
        INSTRUCTION_REFUSED: 'Instrução recusada', INSTRUCTION_CANCELLED: 'Instrução cancelada', CANCELLING: 'Cancelamento solicitado', CANCELLED: 'Cancelada', REFUSED: 'Recusada', EXPIRED: 'Expirada',
        QUEUED: 'Na fila', CREATING: 'Em emissão', WAITING: 'Aguardando confirmação', RECEIVED: 'Recebimento confirmado',
        RELEASED: 'Via anterior disponível para reativação pela Secretaria', PREVIOUS_RECEIVED: 'Pagamento confirmado na via anterior',
        RESTORE_REVIEW: 'Conferência bancária após restauração', SKIPPED: 'Pagamento pontual', AWAITING_REQUEST: 'Aguardando envio', SCHEDULED: 'Agendada', DONE: 'Processada' };
    function use(request, student) {
        let epoch = 0;
        const state = Vue.reactive({ id: '', busy: false, error: '', view: null, accepted: false, frequency: 'MONTHLY', confirmCancel: false });
        function clear() {
            epoch++;
            Object.assign(state, { id: '', busy: false, error: '', view: null, accepted: false, frequency: 'MONTHLY', confirmCancel: false });
        }
        async function send(id, action = '', body) {
            if (!id || !student() || (state.busy && state.id === id))
                return;
            const sid = student(), current = ++epoch;
            state.id = id;
            state.busy = true;
            state.error = '';
            state.confirmCancel = false;
            try {
                const path = '/family/students/' + encodeURIComponent(sid) + '/charges/' + encodeURIComponent(id) + '/pix-automatic';
                const view = await request(path + (action ? '/' + action : ''), action ? { method: 'POST', body: JSON.stringify(body || {}) } : {});
                if (epoch !== current || student() !== sid)
                    return;
                state.view = view;
                state.accepted = false;
                state.confirmCancel = false;
            }
            catch (error) {
                if (epoch === current && student() === sid)
                    state.error = error instanceof Error ? error.message : 'Não foi possível consultar a cobrança.';
            }
            finally {
                if (epoch === current)
                    state.busy = false;
            }
        }
        function open(id) {
            if (state.id === id) {
                clear();
                return;
            }
            clear();
            void send(id);
        }
        function enroll() {
            const v = state.view;
            if (!v?.can_enroll || !state.accepted)
                return;
            return send(state.id, 'enroll', { quote: v.quote, terms_version: v.terms_version, frequency: state.frequency, accepted: true });
        }
        async function cancel() {
            const authorization = state.view?.authorization;
            if (!student() || state.busy || state.confirmCancel || !authorization || !['ACTIVE', 'CREATED'].includes(authorization.status))
                return;
            const charge = state.id, sid = student(), current = epoch, version = authorization.version;
            state.confirmCancel = true;
            try {
                const approved = await PigeDialogs.confirm('Os próximos débitos serão interrompidos. Pagamentos já enviados dependem de confirmação bancária.', { title: 'Cancelar autorização do Pix Automático?', confirmLabel: 'Confirmar cancelamento', cancelLabel: 'Manter autorização', destructive: true });
                if (!approved || current !== epoch || sid !== student() || charge !== state.id || authorization !== state.view?.authorization ||
                    version !== authorization.version || !['ACTIVE', 'CREATED'].includes(authorization.status))
                    return;
                state.confirmCancel = false;
                await send(charge, 'cancel', { version });
            }
            finally {
                if (current === epoch)
                    state.confirmCancel = false;
            }
        }
        const label = (value) => labels[value] || value;
        const money = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        return { state, clear, open, enroll, cancel, refresh: () => send(state.id, 'refresh'), reload: () => send(state.id), frequencies, label, money };
    }
    PigeAutoPix.use = use;
})(PigeAutoPix || (PigeAutoPix = {}));
var PigeFamilyCard;
(function (PigeFamilyCard) {
    function use(request, student) {
        const state = Vue.reactive({ charge: '', view: null, loading: false, error: '', agreed: false, until: '', limit: '', revoke: false });
        let epoch = 0;
        function clear() { epoch++; state.view = null; state.charge = ''; state.loading = false; state.error = ''; state.agreed = false; state.revoke = false; state.until = ''; state.limit = ''; }
        async function load(id) {
            clear();
            const current = epoch, sid = student();
            state.charge = id;
            state.loading = true;
            try {
                const view = await request('/family/students/' + sid + '/charges/' + id + '/cards');
                if (current === epoch && student() === sid) {
                    state.view = view;
                    state.limit = String((view.checkout?.quote.charged_cents || 0) / 100);
                }
            }
            catch (e) {
                if (current === epoch)
                    state.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                if (current === epoch)
                    state.loading = false;
            }
        }
        async function submit(revoke = false) {
            if (state.loading || !state.view || (!revoke && !state.agreed) || (revoke && !state.revoke))
                return;
            const current = epoch, sid = student(), id = state.charge;
            state.loading = true;
            state.error = '';
            const body = revoke ? {} : { terms_version: state.view.terms_version, accepted: state.agreed, ends_on: state.until, limit_cents: Math.round(Number(state.limit.replace(',', '.')) * 100) };
            try {
                await request('/family/students/' + sid + '/charges/' + id + '/cards/' + (revoke ? 'revoke' : 'authorize'), { method: 'POST', body: JSON.stringify(body) });
                if (current === epoch && student() === sid)
                    await load(id);
            }
            catch (e) {
                if (current === epoch)
                    state.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                if (current === epoch)
                    state.loading = false;
            }
        }
        function link(value) {
            try {
                const url = new URL(value);
                return url.protocol === 'https:' && ['asaas.com', 'sandbox.asaas.com'].includes(url.hostname) && url.pathname === '/checkoutSession/show' && !url.username && !url.password && !url.port && /^[A-Za-z0-9_-]+$/.test(url.searchParams.get('id') || '') ? url.href : '';
            }
            catch {
                return '';
            }
        }
        return { state, clear, load, submit, link };
    }
    PigeFamilyCard.use = use;
})(PigeFamilyCard || (PigeFamilyCard = {}));
var PigePortalProtocols;
(function (PigePortalProtocols) {
    const categories = { secretaria: 'Secretaria', pedagogico: 'Pedagógico', financeiro: 'Financeiro', tecnico: 'Suporte técnico' };
    const statuses = { open: 'Aberto', in_progress: 'Em atendimento', waiting: 'Aguardando', completed: 'Concluído', cancelled: 'Cancelado' };
    const channels = { portal: 'No portal', email: 'E-mail', whatsapp: 'WhatsApp' };
    const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const date = (value) => value && Number.isFinite(Date.parse(value)) ? dateFormatter.format(new Date(value)) : '';
    const blank = () => ({ category: 'secretaria', subject: '', message: '', channel: 'portal', file: null });
    PigePortalProtocols.component = { props: ['area', 'schoolId', 'studentId', 'academic', 'financial', 'request', 'download'], render: PigeRenders.portalProtocols, setup(props) {
            const s = Vue.reactive({ view: 'list', busy: false, error: '', notice: '', items: [], ticket: null,
                query: '', term: '', page: 1, pageSize: 20, total: 0, form: blank(), fileVersion: 0, options: { channels: ['portal'] }, optionsError: '', openingChannel: 'portal' });
            const availableCategories = Vue.computed(() => Object.keys(categories).filter(key => key === 'financeiro' ? props.area === 'family' && props.financial :
                key !== 'pedagogico' || props.area === 'teacher' || props.academic !== false));
            const dirty = () => Boolean(s.form.message || s.form.file || (s.view === 'detail' && s.ticket && s.form.channel !== s.ticket.preferred_channel) || (s.view === 'new' && (s.form.subject || s.form.category !== 'secretaria' || s.form.channel !== 'portal')));
            const closed = () => ['completed', 'cancelled'].includes(s.ticket?.status || '');
            const base = '/' + props.area + '/schools/' + encodeURIComponent(props.schoolId) + '/protocols';
            const path = (id) => base + '/' + encodeURIComponent(id);
            const controller = new AbortController();
            let active = true, waitingForDiscard = false, optionsVersion = 0, clientKey = '', lastPayload = '', lastFile = null;
            function reset() { s.form = blank(); s.fileVersion++; clientKey = ''; lastPayload = ''; lastFile = null; }
            function displayError(e) { return e instanceof Error ? e.message : 'Não foi possível concluir a solicitação.'; }
            async function discard() {
                if (waitingForDiscard)
                    return false;
                waitingForDiscard = true;
                const form = s.form, view = s.view, ticket = s.ticket?.id;
                const { subject, category, channel, message, file } = form;
                const approved = await PigeDialogs.confirm('O texto, o anexo e as alterações ainda não enviados serão descartados.', {
                    title: 'Descartar a edição do protocolo?', confirmLabel: 'Descartar edição', cancelLabel: 'Voltar', destructive: true
                });
                waitingForDiscard = false;
                return approved && active && !s.busy && s.form === form && s.view === view && s.ticket?.id === ticket &&
                    subject === form.subject && category === form.category && channel === form.channel && message === form.message && file === form.file;
            }
            function focusTitle() { void Vue.nextTick(() => { if (active)
                document.getElementById('portal-protocol-title')?.focus(); }); }
            async function run(work) {
                if (s.busy || !active)
                    return;
                s.busy = true;
                s.error = '';
                s.notice = '';
                try {
                    await work();
                }
                catch (e) {
                    if (active) {
                        s.error = displayError(e);
                        if ([403, 404].includes(e?.status || 0)) {
                            reset();
                            s.ticket = null;
                            s.items = [];
                            s.total = 0;
                            s.view = 'list';
                        }
                    }
                }
                finally {
                    if (active)
                        s.busy = false;
                }
            }
            function applyOptions(data) {
                const allowed = Object.keys(channels).filter(key => key === 'portal' || data.channels.includes(key));
                const opening = data.opening_channel === undefined ? undefined : allowed.includes(data.opening_channel) ? data.opening_channel : 'portal';
                s.options = { ...data, channels: allowed, opening_channel: opening };
                s.openingChannel = opening || 'portal';
                s.optionsError = '';
            }
            async function options() {
                const version = ++optionsVersion;
                try {
                    const data = await props.request(base + '/options', { signal: controller.signal });
                    if (active && version === optionsVersion)
                        applyOptions(data);
                }
                catch (e) {
                    if (active && version === optionsVersion) {
                        s.options = { channels: ['portal'] };
                        s.optionsError = displayError(e);
                    }
                }
            }
            async function saveOpeningChannel() {
                if (!s.options.opening_channel || !s.options.channels.includes(s.openingChannel))
                    return;
                await run(async () => {
                    const version = ++optionsVersion;
                    const data = await props.request(base + '/opening-channel', { method: 'PUT', body: JSON.stringify({ preferred_channel: s.openingChannel }), signal: controller.signal });
                    if (active && version === optionsVersion) {
                        applyOptions(data);
                        s.notice = 'Preferência de avisos para novos protocolos da escola salva.';
                    }
                });
            }
            const whatsappUrl = Vue.computed(() => {
                const line = s.options.whatsapp_contact;
                if (!line || !/^[1-9]\d{7,14}$/.test(line) || !s.ticket || closed() || !/^PRO-\d+$/.test(s.ticket.number))
                    return '';
                return 'https://wa.me/' + line + '?' + new URLSearchParams({ text: 'Olá, quero falar sobre o protocolo ' + s.ticket.number }).toString();
            });
            async function list(page = 1, search = false) {
                if (s.busy || !active || (dirty() && !await discard()))
                    return;
                const term = search ? s.query.trim() : s.term;
                await run(async () => {
                    const params = new URLSearchParams({ page: String(page) });
                    if (props.studentId)
                        params.set('student_id', props.studentId);
                    if (term)
                        params.set('q', term);
                    const data = await props.request(base + '?' + params, { signal: controller.signal });
                    if (!active)
                        return;
                    const changed = s.view !== 'list';
                    s.view = 'list';
                    s.ticket = null;
                    reset();
                    s.items = data.items;
                    s.total = data.total;
                    s.page = data.page;
                    s.pageSize = data.page_size;
                    s.term = term;
                    if (changed)
                        focusTitle();
                });
            }
            function showNew() { if (s.busy || (props.area === 'family' && !props.studentId))
                return; reset(); s.view = 'new'; s.ticket = null; s.error = ''; s.notice = ''; focusTitle(); }
            function showTicket(data) { reset(); s.ticket = data; s.form.channel = data.preferred_channel; s.view = 'detail'; }
            async function open(id) {
                if (s.busy || !active || (dirty() && !await discard()))
                    return;
                await run(async () => { const data = await props.request(path(id), { signal: controller.signal }); if (active) {
                    showTicket(data);
                    focusTitle();
                } });
            }
            function chooseFile(event) { s.form.file = event.target.files?.[0] || null; }
            async function copyNumber() {
                const ticket = s.ticket;
                if (!ticket)
                    return;
                try {
                    await navigator.clipboard.writeText(ticket.number);
                    if (active && ticket.id === s.ticket?.id)
                        s.notice = 'Número do protocolo copiado.';
                }
                catch {
                    if (active && ticket.id === s.ticket?.id)
                        s.notice = 'Selecione o número ' + ticket.number + ' no cabeçalho para copiá-lo.';
                }
            }
            async function send() {
                const creating = s.view === 'new';
                if ((!creating && (!s.ticket || closed())) || s.busy)
                    return;
                await run(async () => {
                    const message = s.form.message.trim(), subject = s.form.subject.trim();
                    if (message.length < 3 || (creating && subject.length < 2))
                        throw new Error('Informe ao menos dois caracteres no assunto e três na mensagem.');
                    if (s.form.file && s.options.max_attachment_mb && s.form.file.size > s.options.max_attachment_mb * 1024 * 1024)
                        throw new Error('O anexo ultrapassa o limite de ' + s.options.max_attachment_mb + ' MB.');
                    const body = new FormData();
                    body.set('message', message);
                    if (creating) {
                        body.set('subject', subject);
                        body.set('category', s.form.category);
                        body.set('preferred_channel', s.form.channel);
                        if (props.studentId)
                            body.set('student_id', props.studentId);
                    }
                    const target = creating ? base : path(s.ticket.id) + '/messages';
                    const payload = JSON.stringify(creating ? [target, message, subject, s.form.category, s.form.channel] : [target, message]);
                    if (!clientKey || payload !== lastPayload || s.form.file !== lastFile) {
                        clientKey = crypto.randomUUID();
                        lastPayload = payload;
                        lastFile = s.form.file;
                    }
                    body.set('client_key', clientKey);
                    if (s.form.file)
                        body.set('file', s.form.file);
                    const data = await props.request(target, { method: 'POST', body, signal: controller.signal });
                    if (active) {
                        showTicket(data);
                        s.notice = creating ? 'Protocolo ' + data.number + ' aberto.' : 'Resposta registrada.';
                        if (creating)
                            focusTitle();
                    }
                });
            }
            async function changeChannel() {
                const ticket = s.ticket;
                if (!ticket || closed() || !s.options.channels.includes(s.form.channel) || ticket.preferred_channel === s.form.channel)
                    return;
                await run(async () => {
                    const data = await props.request(path(ticket.id) + '/channel', { method: 'PATCH', body: JSON.stringify({ preferred_channel: s.form.channel }), signal: controller.signal });
                    if (active) {
                        s.ticket = data;
                        s.form.channel = data.preferred_channel;
                        s.notice = 'Preferência de avisos atualizada.';
                    }
                });
            }
            async function attachment(file) {
                const ticket = s.ticket;
                if (ticket && file)
                    await run(() => props.download(path(ticket.id) + '/attachments/' + encodeURIComponent(file.id), file.name));
            }
            Vue.onMounted(() => { void options(); void list(); });
            Vue.onUnmounted(() => { active = false; if (waitingForDiscard)
                PigeDialogs.cancelPending(); controller.abort(); reset(); });
            return { s, props, availableCategories, categories, statuses, channels, closed, dirty, date, options, saveOpeningChannel, whatsappUrl, list, showNew, open, chooseFile, copyNumber, send, changeChannel, attachment, chat: PigeSupport.status, openChat: PigeSupport.openChat };
        } };
})(PigePortalProtocols || (PigePortalProtocols = {}));
/** Caixa pessoal já vinculada à conta escolar. O SOGo autentica pelo proxy da própria origem. */
var PigePortalMail;
(function (PigePortalMail) {
    const base = (school) => '/schools/' + encodeURIComponent(school) + '/email';
    function use(request) {
        const state = Vue.reactive({ available: false });
        let version = 0;
        function clear() { version++; state.available = false; }
        async function load(school) {
            clear();
            const current = version;
            if (!school)
                return;
            try {
                const account = await request(base(school) + '/account');
                if (current === version)
                    state.available = account.available === true;
            }
            catch { /* A indisponibilidade do e-mail não interrompe a rotina escolar. */ }
        }
        return { state, clear, load, request };
    }
    PigePortalMail.use = use;
    PigePortalMail.component = { props: ['schoolId', 'request'], render: PigeRenders.portalMail, setup(props) {
            const m = Vue.reactive({ busy: false, opening: false, error: '', password: '', address: '', needsPassword: false });
            const frame = Vue.reactive({ src: 'about:blank' });
            let active = true, timer;
            async function open(connect = false) {
                if (m.busy || m.opening)
                    return;
                m.busy = true;
                m.error = '';
                frame.src = 'about:blank';
                const password = m.password;
                m.password = '';
                try {
                    const path = base(props.schoolId);
                    let account = await props.request(path + '/account');
                    if (!active)
                        return;
                    if (!account.available)
                        throw new Error('Sua caixa institucional está indisponível. Consulte a secretaria.');
                    m.address = account.address;
                    if (connect) {
                        account = await props.request(path + '/connection/linked', { method: 'POST', body: JSON.stringify({ password }) });
                    }
                    else if (account.can_auto_connect) {
                        account = await props.request(path + '/connection/automatic', { method: 'POST' });
                    }
                    if (!active)
                        return;
                    m.needsPassword = !account.connected && !account.can_auto_connect;
                    if (!account.connected) {
                        m.error = account.connection_error || (!m.needsPassword ? 'A conexão ainda está sendo preparada. Tente novamente em instantes.' : '');
                        return;
                    }
                    const result = await props.request(path + '/webmail-ticket', { method: 'POST' });
                    if (!active)
                        return;
                    const action = '/webmail/' + encodeURIComponent(props.schoolId) + '/launch';
                    if (result.action !== action || !result.ticket)
                        throw new Error('Não foi possível iniciar a sessão de e-mail.');
                    // Navegação de formulários pode enviar Origin:null em páginas com no-referrer.
                    // O POST de mesma origem recebe o cookie HttpOnly antes de navegar o quadro.
                    const launch = await fetch(action, {
                        method: 'POST', body: new URLSearchParams({ ticket: result.ticket }), credentials: 'same-origin',
                        mode: 'same-origin', redirect: 'manual', referrerPolicy: 'same-origin', cache: 'no-store'
                    });
                    if (!active)
                        return;
                    if (launch.type !== 'opaqueredirect')
                        throw new Error('O webmail não aceitou o convite de sessão. Tente abrir a caixa novamente.');
                    frame.src = action.replace(/launch$/, 'SOGo/');
                    m.opening = true;
                    timer = window.setTimeout(() => { if (active && m.opening) {
                        m.opening = false;
                        m.error = 'O webmail demorou para responder. Tente abrir a caixa novamente.';
                    } }, 30000);
                }
                catch (error) {
                    if (active) {
                        m.opening = false;
                        m.error = error instanceof Error ? error.message : 'Não foi possível abrir sua caixa institucional.';
                    }
                }
                finally {
                    if (active)
                        m.busy = false;
                }
            }
            function loaded(event) {
                if (!active)
                    return;
                const page = event.target.contentDocument;
                if (!page || page.URL === 'about:blank')
                    return;
                window.clearTimeout(timer);
                m.opening = false;
                if (page.contentType === 'application/json' || page.contentType === 'text/plain') {
                    m.error = 'O webmail não pôde carregar. Tente abrir a caixa novamente.';
                    if (page.contentType === 'application/json') {
                        try {
                            const { detail } = JSON.parse(page.body.innerText);
                            if (typeof detail === 'string')
                                m.error = detail;
                        }
                        catch { /* resposta sem detalhe */ }
                    }
                }
            }
            Vue.onMounted(() => { void open(); });
            Vue.onUnmounted(() => { active = false; window.clearTimeout(timer); m.password = ''; });
            return { m, frame, open, loaded };
        } };
})(PigePortalMail || (PigePortalMail = {}));
/** Interação da faixa de guias compartilhada pelos portais da escola. */
var PigePortalTabs;
(function (PigePortalTabs) {
    function cancelClose() { PigeDialogs.cancelPending(); }
    PigePortalTabs.cancelClose = cancelClose;
    function confirmClose(home, drafts) {
        const text = 'A guia ' + home + ' permanecerá aberta. As outras guias serão fechadas. Alterações e preenchimentos ainda não salvos nessas guias serão descartados. Os dados já salvos serão preservados.';
        return PigeDialogs.confirm(text + (drafts.length ? '\n\nConfira antes de fechar · ' + drafts.join(', ') + '.' : ''), { title: 'Fechar as outras guias?', cancelLabel: 'Voltar', confirmLabel: 'Fechar outras guias', destructive: true });
    }
    PigePortalTabs.confirmClose = confirmClose;
    function reveal() {
        void Vue.nextTick(() => {
            const tab = window.document.querySelector('.work-tabs-list [role="tab"][aria-selected="true"]');
            const rail = tab?.closest('.work-tabs-list');
            if (!tab || !rail)
                return;
            const selected = tab.getBoundingClientRect(), viewport = rail.getBoundingClientRect();
            if (selected.left < viewport.left)
                rail.scrollLeft += selected.left - viewport.left;
            else if (selected.right > viewport.right)
                rail.scrollLeft += selected.right - viewport.right;
        });
    }
    PigePortalTabs.reveal = reveal;
    function keyTarget(event, tabs, section) {
        if (event.target.getAttribute('role') !== 'tab')
            return;
        const i = tabs.indexOf(section), n = tabs.length;
        const index = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[event.key];
        if (index === undefined)
            return;
        event.preventDefault();
        return tabs[index];
    }
    PigePortalTabs.keyTarget = keyTarget;
})(PigePortalTabs || (PigePortalTabs = {}));
var PigeOperator;
(function (PigeOperator) {
    let scriptPromise = null;
    function load() {
        if (!scriptPromise) {
            const style = document.createElement('link');
            style.rel = 'stylesheet';
            style.href = '/assistant-assets/operator.css';
            document.head.append(style);
            scriptPromise = Promise.all(['operator', 'launcher', 'settings'].map(name => new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = '/assistant-assets/' + name + '.js'; script.onload = () => resolve(); script.onerror = () => { script.remove(); reject(new Error('Assistente indisponível.')); }; document.head.append(script); }))).then(() => undefined).catch(e => { scriptPromise = null; throw e; });
        }
        return scriptPromise;
    }
    function useLauncher(options) {
        let avatar, key = '', epoch = 0, alive = true;
        async function update() { const id = options.identity(); if (!id) {
            ++epoch;
            avatar?.destroy();
            avatar = undefined;
            key = '';
            return;
        } if (id !== key) {
            const current = ++epoch;
            avatar?.destroy();
            avatar = undefined;
            key = id;
            try {
                await load();
                if (!alive || current !== epoch)
                    return;
                avatar = window.ARGWSLauncher.mount(document.body, { key: id, toggle: options.toggle });
            }
            catch {
                return;
            }
        } avatar?.update(options.disabled(), options.expanded()); }
        Vue.onMounted(() => { void update(); });
        Vue.watch(() => [options.identity(), options.disabled(), options.expanded()].join('|'), () => { void update(); });
        Vue.onUnmounted(() => { alive = false; ++epoch; avatar?.destroy(); });
    }
    PigeOperator.useLauncher = useLauncher;
    /** Apresentação só das configurações do Gestor; conserva o formulário e transporte do SDK. */
    function settingsActions(element) {
        const form = element.querySelector('form.argws-settings');
        const save = form?.querySelector('button[type="submit"]');
        const reset = form?.querySelector('button[data-action="reset"]');
        if (!form || !save || !reset)
            return () => { };
        const inputs = Array.from(form.querySelectorAll('input[name],select[name]'));
        let persisted;
        const changed = () => Boolean(persisted && inputs.some(input => input.name === 'api_key'
            ? input.value.trim() !== ''
            : input instanceof HTMLInputElement && input.type === 'checkbox'
                ? input.checked !== (persisted?.[input.name] === true)
                : input.value.trim() !== String(persisted?.[input.name] ?? '')));
        const actions = document.createElement('div');
        actions.className = 'actions integration-assistant-actions';
        save.className = 'btn btn-primary';
        reset.className = 'btn btn-secondary';
        form.append(actions);
        actions.append(save, reset);
        const notice = document.createElement('div');
        notice.className = 'alert info integration-discard';
        notice.hidden = true;
        const question = document.createElement('p');
        question.setAttribute('role', 'status');
        question.textContent = 'Descartar as alterações não salvas do assistente?';
        const buttons = document.createElement('div');
        buttons.className = 'actions';
        const keep = document.createElement('button');
        keep.type = 'button';
        keep.className = 'btn btn-secondary';
        keep.textContent = 'Continuar editando';
        const discard = document.createElement('button');
        discard.type = 'button';
        discard.className = 'btn btn-danger';
        discard.textContent = 'Descartar alterações';
        notice.append(question, buttons);
        buttons.append(keep, discard);
        form.append(notice);
        const prompt = (open) => { notice.hidden = !open; actions.hidden = open; (open ? keep : reset).focus(); };
        reset.addEventListener('click', event => {
            if (!changed())
                return;
            event.preventDefault();
            event.stopImmediatePropagation();
            prompt(true);
        }, true);
        keep.addEventListener('click', () => prompt(false));
        discard.addEventListener('click', () => { reset.onclick?.(new MouseEvent('click')); prompt(false); });
        return data => { if (data && typeof data === 'object')
            persisted = data; };
    }
    PigeOperator.component = { props: { root: { type: String, required: true }, transport: { type: Function, required: true }, download: { type: Function, required: true }, period: { type: String, default: 'all' }, unit: { type: String, default: 'all' }, periodLabel: { type: String, default: '' }, unitLabel: { type: String, default: '' }, label: { type: String, default: 'Instituição ativa' }, docked: Boolean, configuration: Boolean, close: Function, settings: Function }, render: PigeRenders.assistantOperator,
        setup(props) {
            const state = Vue.reactive({ target: 'assistant-' + crypto.randomUUID(), error: '' });
            let panel, sequence = 0;
            let controller = new AbortController();
            async function mount() {
                const token = ++sequence;
                panel?.destroy();
                controller.abort();
                controller = new AbortController();
                state.error = '';
                const root = props.root, period = props.period, unit = props.unit;
                try {
                    await load();
                    if (token !== sequence)
                        return;
                    const element = document.getElementById(state.target);
                    if (!element)
                        return;
                    const headers = { 'X-Assistant-Period': period, 'X-Assistant-Unit': unit };
                    async function request(path, options) {
                        if (token !== sequence)
                            throw new DOMException('Contexto alterado', 'AbortError');
                        const body = options.body instanceof FormData ? options.body : options.body === undefined ? undefined : JSON.stringify(options.body);
                        const result = await props.transport(root + '/assistant/v2' + path, { method: options.method, body, headers, signal: options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal, onUploadProgress: options.onUploadProgress });
                        if (token !== sequence)
                            throw new DOMException('Contexto alterado', 'AbortError');
                        return result;
                    }
                    const browser = window;
                    if (props.configuration) {
                        let sync = (data) => { void data; };
                        panel = browser.ARGWSSettings.mount(element, { request: async (options) => {
                                const result = await request('/settings', options);
                                sync(result);
                                return result;
                            }, models: (options) => request('/models', options) });
                        sync = settingsActions(element);
                    }
                    else
                        panel = browser.ARGWSOperator.mount(element, {
                            contextLabel: props.label + ' · ' + (props.periodLabel || (period === 'all' ? 'Todos os anos letivos' : period)) + ' · ' + (props.unitLabel || (unit === 'all' ? 'Todas as unidades' : unit)),
                            request, docked: props.docked, close: props.close,
                            download: async (path, name) => { const expected = '/api/v1' + root + '/assistant/v2/artifacts/'; if (token !== sequence || !path.startsWith(expected))
                                throw Error('Link fora do contexto ativo.'); await props.download(path.slice(7), name, headers); }
                        });
                }
                catch (error) {
                    if (token === sequence)
                        state.error = error instanceof Error ? error.message : 'Assistente indisponível.';
                }
            }
            Vue.onMounted(() => { void mount(); });
            Vue.watch(() => [props.root, props.period, props.unit, props.configuration].join('|'), () => { void mount(); });
            Vue.onUnmounted(() => { ++sequence; controller.abort(); panel?.destroy(); });
            return { state };
        } };
})(PigeOperator || (PigeOperator = {}));
/** Portal privado: shell da aplicação, transporte e autorizações escolares preservados. */
var PigeFamily;
(function (PigeFamily) {
    const operator = Vue.reactive({ open: false });
    const titles = { supplies: 'Lista de material', workshops: 'Atividades Complementares', webmail: 'E-mail', materials: 'Atividades', absences: 'Justificativas de ausência', overview: 'Visão geral', students: 'Alunos que acompanho', academic: 'Vida acadêmica', news: 'Comunicados', agenda: 'Agenda escolar', finance: 'Financeiro', documents: 'Documentos', support: 'Atendimento' };
    const workshopCampaign = new URLSearchParams(location.search).get('campaign') || '';
    function routeSection() { const view = new URLSearchParams(location.search).get('view'); return view && titles[view] ? view : location.pathname.includes('documents') ? 'documents' : location.pathname.includes('finance') ? 'finance' : location.pathname.includes('academic') ? 'academic' : 'overview'; }
    function savedSidebarPreference() {
        try {
            return window.localStorage.getItem('pige-family-sidebar-collapsed') === 'true';
        }
        catch {
            return false;
        }
    }
    function toggleSidebar() {
        rail.close();
        s.sidebarCollapsed = !s.sidebarCollapsed;
        PigePortalTabs.reveal();
        try {
            window.localStorage.setItem('pige-family-sidebar-collapsed', String(s.sidebarCollapsed));
        }
        catch { /* O menu continua utilizável se o armazenamento do navegador estiver bloqueado. */ }
    }
    const s = Vue.reactive({ ready: false, busy: false, error: '', contextError: false, account: null, email: '', password: '', passwordVisible: false, menuOpen: false, sidebarCollapsed: savedSidebarPreference(), feedQuery: '', feedTerm: '', schoolId: '', schools: {}, section: routeSection(), tabs: [], students: [], studentId: new URLSearchParams(location.search).get('student') || '', charges: [], financePage: 1, financePageSize: 30, financeTotal: 0, financeOverdue: 0, financeNote: '', financeError: '', financeLoaded: false, news: [], events: [], feedItems: [], feedTotal: 0, feedPage: 1, feedBusy: false, feedError: '', overviewFeedError: '', selectedPost: null });
    const recentMaterials = Vue.reactive({ items: [], loading: false, error: '' });
    const rail = PigeSidebarRail.use(() => s.sidebarCollapsed);
    let recentSequence = 0;
    function clearRecentMaterials() {
        recentSequence++;
        recentMaterials.items = [];
        recentMaterials.loading = false;
        recentMaterials.error = '';
    }
    async function loadRecentMaterials() {
        clearRecentMaterials();
        const selected = student();
        if (s.section !== 'overview' || !selected || selected.academic_authorized === false)
            return;
        const sequence = recentSequence, school = s.schoolId;
        const current = () => sequence === recentSequence && selected.id === s.studentId && school === s.schoolId;
        recentMaterials.loading = true;
        try {
            const items = await request('/family/students/' + selected.id + '/materials?view=recent');
            if (current())
                recentMaterials.items = items;
        }
        catch (e) {
            if (current())
                recentMaterials.error = e instanceof Error ? e.message : 'Não foi possível consultar as atividades.';
        }
        finally {
            if (current())
                recentMaterials.loading = false;
        }
    }
    let schoolworkSequence = 0;
    const schoolwork = Vue.reactive({ requestedMaterial: '', materialNotice: '', loading: false, error: '', materials: [], absences: [], filter: '', day: '', reason: '', file: null, key: '', receipt: '', fileVersion: 0 });
    function clearSchoolwork() { schoolworkSequence++; schoolwork.requestedMaterial = ''; schoolwork.materialNotice = ''; schoolwork.loading = false; schoolwork.error = ''; schoolwork.materials = []; schoolwork.absences = []; schoolwork.filter = ''; schoolwork.file = null; schoolwork.key = ''; schoolwork.day = ''; schoolwork.reason = ''; schoolwork.receipt = ''; schoolwork.fileVersion++; }
    function pickEvidence(event) { schoolwork.file = event.target.files?.[0] || null; }
    async function loadSchoolwork() {
        const sequence = ++schoolworkSequence, id = s.studentId, section = s.section;
        schoolwork.error = '';
        schoolwork.loading = false;
        if (!id || student()?.academic_authorized === false || !['materials', 'absences'].includes(section) || (section === 'absences' && s.account?.role !== 'guardian'))
            return;
        schoolwork.loading = true;
        const path = '/family/students/' + id + '/' + section;
        const current = () => sequence === schoolworkSequence && s.studentId === id && s.section === section;
        try {
            if (section === 'materials') {
                const items = await request(path);
                if (current()) {
                    schoolwork.materials = items;
                    schoolwork.materialNotice = '';
                    const target = schoolwork.requestedMaterial;
                    if (target && !items.some(item => item.id === target))
                        schoolwork.materialNotice = 'Esta atividade já não está disponível para a matrícula selecionada.';
                }
            }
            else {
                const items = await request(path);
                if (current())
                    schoolwork.absences = items;
            }
        }
        catch (error) {
            if (current())
                schoolwork.error = error instanceof Error ? error.message : 'Não foi possível consultar os registros.';
        }
        finally {
            if (current()) {
                schoolwork.loading = false;
                const target = schoolwork.requestedMaterial;
                if (section === 'materials' && target && !schoolwork.error) {
                    schoolwork.requestedMaterial = '';
                    void Vue.nextTick(() => {
                        if (!current())
                            return;
                        const heading = window.document.getElementById('material-' + target);
                        heading?.focus();
                    });
                }
            }
        }
    }
    async function submitAbsence() {
        await run(async () => {
            const id = s.studentId, current = generation, form = new FormData();
            schoolwork.key ||= crypto.randomUUID();
            form.set('client_key', schoolwork.key);
            form.set('absence_date', schoolwork.day);
            form.set('reason', schoolwork.reason);
            if (schoolwork.file)
                form.set('evidence', schoolwork.file);
            const result = await request('/family/students/' + id + '/absences', { method: 'POST', body: form });
            if (current !== generation || s.studentId !== id)
                return;
            clearSchoolwork();
            schoolwork.receipt = result.number;
            await loadSchoolwork();
        });
    }
    let postTrigger = null;
    let generation = 0, feedGeneration = 0, authEpoch = 0;
    let token = '';
    let refreshing = null;
    class SessionChanged extends Error {
        constructor() { super('A sessão mudou.'); this.name = 'AbortError'; }
    }
    function checkAuth(epoch) { if (epoch !== authEpoch)
        throw new SessionChanged(); }
    function invalidateAuth() { authEpoch++; refreshing = null; }
    function clearPrivate() { rail.close(); PigeDialogs.cancelPending(); generation++; s.tabs = []; savedFeeds.clear(); postTrigger = null; clearRecentMaterials(); mail.clear(); autoPix.clear(); cards.clear(); clearChargeDocuments(); feedGeneration++; clearSchoolwork(); s.students = []; s.charges = []; s.financeTotal = 0; s.financePage = 1; s.financeOverdue = 0; s.financeNote = ''; s.financeError = ''; s.financeLoaded = false; s.news = []; s.events = []; s.feedItems = []; s.feedTotal = 0; s.feedPage = 1; s.feedBusy = false; s.selectedPost = null; s.feedError = ''; s.feedQuery = ''; s.feedTerm = ''; s.overviewFeedError = ''; s.menuOpen = false; }
    async function raw(path, options = {}) { const headers = new Headers(options.headers); headers.set('X-CSRF-Protection', '1'); if (token)
        headers.set('Authorization', 'Bearer ' + token); if (s.schoolId)
        headers.set('X-School-Id', s.schoolId); if (typeof options.body === 'string')
        headers.set('Content-Type', 'application/json'); const operator = window.ARGWSOperator; const send = options.onUploadProgress && operator?.transfer ? operator.transfer : fetch; return send('/api/v1' + path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' }); }
    async function renew() {
        const epoch = authEpoch;
        if (!refreshing || refreshing.epoch !== epoch) {
            const pending = { epoch, promise: Promise.resolve() };
            pending.promise = (async () => {
                const r = await raw('/auth/refresh', { method: 'POST' });
                const data = await r.json();
                checkAuth(epoch);
                if (!r.ok) {
                    invalidateAuth();
                    token = '';
                    s.account = null;
                    clearPrivate();
                    throw new Error('Sua sessão expirou. Entre novamente.');
                }
                if (s.account && (s.account.id !== data.user.id || s.account.role !== data.user.role || (s.schoolId && !data.user.school_ids.includes(s.schoolId)))) {
                    invalidateAuth();
                    token = '';
                    s.account = null;
                    clearPrivate();
                    throw new Error('Seu acesso à escola mudou. Entre novamente.');
                }
                token = data.access_token;
                s.account = data.user;
            })().finally(() => { if (refreshing === pending)
                refreshing = null; });
            refreshing = pending;
        }
        await refreshing.promise;
        checkAuth(epoch);
    }
    async function response(path, options = {}) {
        const epoch = authEpoch;
        let r = await raw(path, options);
        checkAuth(epoch);
        // Login/logout never renew a prior session. An old request cannot replay in a new one.
        if (r.status === 401 && token && !/^\/auth\/(?:login|logout|refresh)$/.test(path)) {
            await r.arrayBuffer();
            checkAuth(epoch);
            await renew();
            checkAuth(epoch);
            r = await raw(path, options);
            checkAuth(epoch);
        }
        if (!r.ok) {
            let detail = 'Não foi possível carregar. Tente novamente.';
            try {
                detail = (await r.json()).detail || detail;
            }
            catch { }
            checkAuth(epoch);
            if (r.status === 403 && s.schoolId && (path.startsWith('/family/students/') || path.startsWith('/profile/learning')))
                void checkStudentAccess();
            throw Object.assign(new Error(detail), { status: r.status });
        }
        return r;
    }
    async function request(path, options = {}) { const epoch = authEpoch; const data = await (await response(path, options)).json(); checkAuth(epoch); return data; }
    async function run(fn) { if (s.busy)
        return; s.busy = true; s.error = ''; try {
        await fn();
    }
    catch (e) {
        if (!(e instanceof SessionChanged))
            s.error = e instanceof Error ? e.message : 'Não foi possível concluir.';
    }
    finally {
        s.busy = false;
    } }
    async function authenticated(data) { token = String(data.access_token || ''); s.account = data.user; s.password = ''; s.passwordVisible = false; s.schoolId = s.account.school_ids[0] || ''; await load(); }
    async function login() { if (s.busy)
        return; invalidateAuth(); clearPrivate(); token = ''; s.account = null; s.schoolId = ''; await run(async () => { const result = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email: s.email, password: s.password }) }); s.password = ''; s.passwordVisible = false; if (await PigeMFA.accept(result))
        return; await authenticated(result); }); }
    async function logout() {
        if (workspaceBusy(s.tabs))
            return;
        if ((drafts(s.tabs).length || s.tabs.includes('webmail')) && !await canLeaveContext('Sair do portal?', 'Sair'))
            return;
        // Invalidate pending renewals before the logout network request, not after it.
        invalidateAuth();
        clearPrivate();
        await run(async () => { try {
            await request('/auth/logout', { method: 'POST' });
        }
        finally {
            token = '';
            s.account = null;
            s.schoolId = '';
            s.studentId = '';
            s.section = 'overview';
            s.password = '';
            s.passwordVisible = false;
            updateLocation();
            PigeMFA.clear();
        } });
    }
    const mail = PigePortalMail.use(request);
    async function load() {
        clearPrivate();
        s.contextError = false;
        const current = generation;
        try {
            const [data] = await Promise.all([
                request('/family/context'),
                mail.load(s.schoolId)
            ]);
            if (current !== generation)
                return;
            s.schools = Object.fromEntries((data.schools || []).map(item => [item.id, item.name]));
            s.students = data.students;
            if (!s.students.some(item => item.id === s.studentId))
                s.studentId = s.students[0]?.id || '';
            const previous = s.section;
            setActiveTab(previous);
            if (s.section !== previous)
                updateLocation();
            void loadRecentMaterials();
            await Promise.all([finance(), overviewFeed(), loadSchoolwork()]);
            if (current === generation && ['news', 'agenda'].includes(s.section))
                await loadFeed();
        }
        catch (error) {
            if (current === generation)
                s.contextError = true;
            throw error;
        }
    }
    let accessCheck = null;
    function checkStudentAccess() {
        if (accessCheck)
            return accessCheck;
        if (!s.account || !s.schoolId || s.contextError)
            return Promise.resolve();
        const scope = generation;
        const fingerprint = (items) => JSON.stringify(items.map(item => [item.id, item.academic_authorized !== false, item.financial_authorized]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
        const pending = (async () => {
            try {
                const result = await request('/family/context');
                if (scope === generation && fingerprint(result.students) !== fingerprint(s.students))
                    await load();
            }
            catch (e) {
                if (scope === generation && e.status === 403) {
                    clearPrivate();
                    s.contextError = true;
                    s.error = 'A escola alterou as permissões deste acesso.';
                }
            }
        })();
        accessCheck = pending;
        void pending.finally(() => { if (accessCheck === pending)
            accessCheck = null; });
        return pending;
    }
    function checkWhenVisible() { if (!window.document.hidden)
        void checkStudentAccess(); }
    const label = (value) => ({ open: 'Aberto', in_progress: 'Em atendimento', waiting: 'Aguardando', draft: 'Em preparação', active: 'Efetivada', suspended: 'Suspensa', completed: 'Concluída', pending: 'Pendente', overdue: 'Vencida', validated: 'Validado', received: 'Recebido', received_external: 'Recebido externamente', confirmed: 'Confirmada', refunded: 'Estornada', partially_refunded: 'Estorno parcial', refund_requested: 'Estorno solicitado', disputed: 'Em contestação', awaiting_review: 'Em análise', failed: 'Falha na emissão', uncertain: 'Em conciliação', waived: 'Dispensado', rejected: 'Revisão necessária', expired: 'Vencido', queued: 'Em processamento', cancelled: 'Cancelada', paid: 'Paga', settled: 'Liquidada', issued: 'Emitida', registered: 'Registrada' }[value] || value);
    const student = () => s.students.find(x => x.id === s.studentId);
    const activeEnrollments = () => student()?.enrollments.filter(item => item.status === 'active') || [];
    function normalized(value) { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim(); }
    function visibleMaterials() {
        const query = normalized(schoolwork.filter);
        return query ? schoolwork.materials.filter(item => normalized(item.title + ' ' + item.body).includes(query)) : schoolwork.materials;
    }
    const pendingDocuments = () => student()?.document_pendencies ?? [];
    const studentView = () => s.account?.role === 'student';
    const portalName = () => studentView() ? 'Portal do aluno' : 'Portal da família';
    const initials = (name) => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toLocaleUpperCase('pt-BR');
    const title = (name = s.section) => studentView() && name === 'students' ? 'Meu cadastro' : studentView() && name === 'academic' ? 'Minha vida escolar' : titles[name] || titles.overview;
    const date = (value) => { if (!value)
        return 'Data não informada'; const d = new Date(value.length === 10 ? value + 'T12:00:00' : value); return Number.isNaN(d.getTime()) ? 'Data não informada' : new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Bahia', day: '2-digit', month: 'short', year: 'numeric', ...(value.length > 10 ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(d); };
    const money = (value) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const autoPix = PigeAutoPix.use(request, () => student()?.financial_authorized ? s.studentId : '');
    const cards = PigeFamilyCard.use(request, () => s.studentId);
    const paymentSources = { asaas: 'Asaas', crm: 'CRM', manual: 'Lançamento da escola' };
    function chargeStatus(charge) {
        if (charge.payment_source === 'crm') {
            if (charge.external_payment_status === 'settled')
                return 'Pagamento identificado no CRM';
            if (charge.external_payment_status === 'cancelled')
                return 'Cancelada no CRM';
            if (charge.external_payment_status === 'unavailable')
                return 'Situação no CRM indisponível';
        }
        return label(charge.status);
    }
    const paymentKinds = { PIX: 'Pix', BOLETO: 'Boleto', CREDIT_CARD: 'Cartão de crédito', MANUAL: 'Cobrança manual' };
    const documentsPanel = Vue.reactive({ chargeId: '', loading: false, error: '', notice: '', data: null });
    let documentRequest = 0, financeRequest = 0;
    function clearChargeDocuments() {
        documentRequest++;
        documentsPanel.chargeId = '';
        documentsPanel.data = null;
        documentsPanel.loading = false;
        documentsPanel.error = '';
        documentsPanel.notice = '';
    }
    function instrumentLink(value) {
        if (!value)
            return '';
        try {
            const url = new URL(value);
            return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
                (url.hostname === 'asaas.com' || url.hostname.endsWith('.asaas.com')) ? url.href : '';
        }
        catch {
            return '';
        }
    }
    async function showChargeDocuments(charge, retry = false) {
        if (documentsPanel.chargeId === charge.id && !retry) {
            clearChargeDocuments();
            return;
        }
        clearChargeDocuments();
        if (!student()?.financial_authorized || !charge.has_payment_documents || !s.charges.some(row => row.id === charge.id))
            return;
        const sequence = documentRequest, school = s.schoolId, selected = s.studentId;
        const current = () => sequence === documentRequest && school === s.schoolId && selected === s.studentId;
        documentsPanel.chargeId = charge.id;
        documentsPanel.loading = true;
        try {
            const data = await request('/family/students/' + encodeURIComponent(selected) + '/charges/' + encodeURIComponent(charge.id) + '/documents');
            if (!current())
                return;
            documentsPanel.data = { ...data, invoice_url: instrumentLink(data.invoice_url), bank_slip_url: instrumentLink(data.bank_slip_url) };
        }
        catch (error) {
            if (current())
                documentsPanel.error = error instanceof Error ? error.message : 'Não foi possível consultar os documentos desta cobrança.';
        }
        finally {
            if (current())
                documentsPanel.loading = false;
        }
    }
    async function copyChargeCode(controlId) {
        const control = window.document.getElementById(controlId);
        if (!control || !documentsPanel.data || !student()?.financial_authorized)
            return;
        const current = documentRequest;
        try {
            await navigator.clipboard.writeText(control.value);
            if (current === documentRequest)
                documentsPanel.notice = 'Código copiado.';
        }
        catch {
            if (current !== documentRequest)
                return;
            control.focus();
            control.select();
            documentsPanel.notice = 'Código selecionado. Use a opção Copiar do seu dispositivo.';
        }
    }
    async function finance(page = 1) {
        const sequence = ++financeRequest;
        clearChargeDocuments();
        s.charges = [];
        s.financeLoaded = false;
        s.financeNote = '';
        s.financeError = '';
        s.financeOverdue = 0;
        s.financeTotal = 0;
        if (!student()?.financial_authorized)
            return;
        const selected = s.studentId, current = generation;
        try {
            const data = await request(`/family/students/${selected}/charges?page=${page}&page_size=${s.financePageSize}`);
            if (sequence !== financeRequest || selected !== s.studentId || current !== generation)
                return;
            s.charges = data.items;
            s.financeTotal = data.total ?? 0;
            s.financeOverdue = data.overdue_count ?? data.items.filter(row => row.status === 'overdue').length;
            s.financePage = page;
            s.financeNote = data.note;
            s.financeLoaded = true;
        }
        catch (e) {
            if (sequence === financeRequest && selected === s.studentId && current === generation)
                s.financeError = e instanceof Error ? e.message : 'Não foi possível carregar o financeiro.';
        }
    }
    function feedPath(kind, page = 1, size = 12, upcoming = false, query = '') {
        const params = new URLSearchParams({ kind, page: String(page), page_size: String(size), upcoming: String(upcoming) });
        if (query.trim())
            params.set('q', query.trim());
        return '/schools/' + encodeURIComponent(s.schoolId) + '/community-feed?' + params;
    }
    let overviewFeedGeneration = -1;
    async function overviewFeed() { if (!s.schoolId || student()?.academic_authorized === false || overviewFeedGeneration === generation)
        return; const current = generation; overviewFeedGeneration = current; try {
        const [news, events] = await Promise.all([request(feedPath('news', 1, 3)), request(feedPath('event', 1, 3, true))]);
        if (current !== generation)
            return;
        s.news = news.items;
        s.events = events.items;
    }
    catch (e) {
        if (current === generation)
            s.overviewFeedError = e instanceof Error ? e.message : 'Não foi possível carregar os comunicados e a agenda.';
    } }
    async function loadFeed(page = 1) { if (!s.schoolId || s.contextError || student()?.academic_authorized === false)
        return; const current = generation, id = ++feedGeneration, kind = s.section === 'agenda' ? 'event' : 'news'; s.feedBusy = true; s.feedError = ''; s.feedItems = []; s.selectedPost = null; try {
        const data = await request(feedPath(kind, page, 12, false, s.feedTerm));
        if (current !== generation || id !== feedGeneration)
            return;
        s.feedItems = data.items;
        s.feedTotal = data.total;
        s.feedPage = page;
    }
    catch (e) {
        if (current === generation && id === feedGeneration)
            s.feedError = e instanceof Error ? e.message : 'Não foi possível carregar as publicações.';
    }
    finally {
        if (id === feedGeneration)
            s.feedBusy = false;
    } }
    async function searchFeed() {
        s.feedTerm = s.feedQuery.trim();
        await loadFeed(1);
    }
    function updateLocation(push = false) {
        const params = new URLSearchParams({ view: s.section });
        if (s.section === 'workshops' && workshopCampaign)
            params.set('campaign', workshopCampaign);
        if (s.studentId)
            params.set('student', s.studentId);
        const scope = { familyAccount: s.account?.id, familySchool: s.schoolId };
        history[push ? 'pushState' : 'replaceState'](scope, '', '/family?' + params);
    }
    function clearStudentWorkspace() {
        rail.close();
        PigeDialogs.cancelPending();
        generation++;
        feedGeneration++;
        clearRecentMaterials();
        autoPix.clear();
        cards.clear();
        clearChargeDocuments();
        clearSchoolwork();
        savedFeeds.clear();
        s.tabs = [];
        s.feedItems = [];
        s.feedTotal = 0;
        s.feedBusy = false;
        s.feedPage = 1;
        s.feedTerm = '';
        s.feedQuery = '';
        s.news = [];
        s.events = [];
        s.overviewFeedError = '';
        s.selectedPost = null;
        s.feedError = '';
        postTrigger = null;
    }
    async function changeStudent() {
        if (s.busy)
            return;
        clearStudentWorkspace();
        setActiveTab(s.section);
        updateLocation();
        void loadRecentMaterials();
        if (s.section === 'overview')
            void overviewFeed();
        await run(async () => { await Promise.all([finance(), loadSchoolwork()]); if (isFeed(s.section))
            await loadFeed(); });
    }
    async function selectStudent(event) {
        const input = event.currentTarget;
        const target = input.value;
        input.value = s.studentId;
        if (!await canLeaveContext() || !s.students.some(item => item.id === target))
            return;
        s.studentId = target;
        await changeStudent();
    }
    async function chooseStudent(id) {
        if (s.busy)
            return;
        if (id !== s.studentId) {
            if (!await canLeaveContext() || !s.students.some(item => item.id === id))
                return;
            s.studentId = id;
            await changeStudent();
            if (s.studentId !== id || !s.account)
                return;
        }
        section('academic');
    }
    async function changeSchool() { if (s.busy)
        return; s.studentId = ''; s.section = 'overview'; await run(load); updateLocation(); }
    async function selectSchool(event) {
        const input = event.currentTarget;
        const target = input.value;
        input.value = s.schoolId;
        if (!await canLeaveContext() || !s.account?.school_ids.includes(target))
            return;
        s.schoolId = target;
        await changeSchool();
    }
    async function refreshWorkspace() { if (await canLeaveContext())
        await run(load); }
    async function download(path, filename, headers) { const current = generation, selected = s.studentId; const r = await response(path, { headers }); const blob = await r.blob(); if (current !== generation || selected !== s.studentId)
        return; const url = URL.createObjectURL(blob); const a = window.document.createElement('a'); a.href = url; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    async function document(file) { await run(() => download('/family/students/' + s.studentId + '/documents/' + file.id, 'documento-escolar')); }
    async function start() { await PigeInstitution.load(); try {
        await renew();
        if (s.account) {
            s.schoolId = s.account.school_ids[0] || '';
            await load();
        }
    }
    catch (e) {
        if (s.account)
            s.error = e instanceof Error ? e.message : 'Não foi possível carregar seus dados.';
    }
    finally {
        s.ready = true;
    } }
    function openPost(post) { postTrigger = window.document.activeElement; s.selectedPost = post; void Vue.nextTick(() => { const target = window.document.getElementById('family-post-detail'); target?.focus(); target?.scrollIntoView({ block: 'start' }); }); }
    function closePost() { s.selectedPost = null; if (postTrigger?.isConnected)
        postTrigger.focus(); postTrigger = null; }
    function resized() { if (window.innerWidth > 800)
        closeMenu(false); PigePortalTabs.reveal(); }
    function closeMenu(restore = true) { s.menuOpen = false; if (restore)
        void Vue.nextTick(() => { if (!s.menuOpen)
            window.document.getElementById('family-menu-toggle')?.focus(); }); }
    function openMenu() { s.menuOpen = true; void Vue.nextTick(() => { if (s.menuOpen)
        window.document.getElementById('family-menu-close')?.focus(); }); }
    function menuKeys(event) { if (!s.menuOpen)
        return; if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu();
    } if (event.key === 'Tab') {
        const elements = Array.from(window.document.querySelectorAll('#family-navigation button:not(:disabled),#family-navigation a[href]')).filter(item => item.getClientRects().length);
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && window.document.activeElement === first) {
            event.preventDefault();
            last?.focus();
        }
        else if (!event.shiftKey && window.document.activeElement === last) {
            event.preventDefault();
            first?.focus();
        }
    } }
    function allowedSection(name) { if (name === 'webmail' && mail.state.available)
        return name; if (name === 'webmail' || (name === 'absences' && s.account?.role !== 'guardian'))
        name = 'overview'; return student()?.academic_authorized === false && name !== 'support' ? (student()?.financial_authorized ? 'finance' : 'support') : name; }
    const sectionIcons = {
        overview: 'dashboard', materials: 'documents', absences: 'documents', news: 'bell',
        agenda: 'clock', finance: 'billing', support: 'school', webmail: 'email',
    };
    const tabIcon = (id) => sectionIcons[id] || id;
    function sidebarGroups() {
        const academic = student()?.academic_authorized !== false;
        const groups = [];
        if (academic)
            groups.push({ id: 'family-learning-menu', label: 'Acompanhamento escolar', icon: 'academic', items: [
                    { id: 'students', label: title('students') },
                    { id: 'workshops', label: title('workshops') },
                    { id: 'materials', label: 'Atividades' }, { id: 'supplies', label: 'Lista de material' },
                    { id: 'academic', label: title('academic') },
                    { id: 'agenda', label: 'Agenda escolar' },
                    { id: 'news', label: 'Comunicados' },
                ] });
        const services = [];
        if (mail.state.available)
            services.push({ id: 'webmail', label: 'E-mail' });
        if (s.account?.role === 'guardian' && academic)
            services.push({ id: 'absences', label: 'Justificativas de ausência' });
        if (student()?.financial_authorized)
            services.push({ id: 'finance', label: 'Financeiro' });
        if (academic)
            services.push({ id: 'documents', label: 'Documentos' });
        services.push({ id: 'support', label: 'Atendimento' });
        groups.push({ id: 'family-services-menu', label: 'Serviços escolares', icon: 'school', items: services });
        return groups;
    }
    const isFeed = (key) => key === 'news' || key === 'agenda';
    const savedFeeds = new Map();
    function rememberFeed() {
        if (!isFeed(s.section))
            return;
        savedFeeds.set(s.section, { query: s.feedQuery, term: s.feedTerm, items: s.feedItems, total: s.feedTotal,
            page: s.feedPage, post: s.selectedPost, loaded: !s.feedError && !s.feedBusy });
    }
    function restoreFeed(key) {
        const saved = savedFeeds.get(key);
        s.feedQuery = saved?.query || '';
        s.feedTerm = saved?.term || '';
        s.feedItems = saved?.items || [];
        s.feedPage = saved?.page || 1;
        s.feedTotal = saved?.total || 0;
        s.selectedPost = saved?.post || null;
        s.feedBusy = false;
        s.feedError = '';
        return saved?.loaded === true;
    }
    function setActiveTab(requested) {
        const home = allowedSection('overview');
        const name = allowedSection(requested);
        if (s.tabs[0] !== home)
            s.tabs = [home];
        s.tabs = s.tabs.filter(id => allowedSection(id) === id);
        if (!s.tabs.includes(name))
            s.tabs.push(name);
        s.section = name;
        PigePortalTabs.reveal();
    }
    function isOpen(key) {
        return (s.section === key || s.tabs.includes(key)) && allowedSection(key) === key;
    }
    let navigationVersion = 0;
    function setView(requested, materialId = '', focusHeading = true) {
        rail.close();
        navigationVersion++;
        const name = allowedSection(requested), changed = s.section !== name;
        let cached = false;
        if (changed) {
            PigeDialogs.cancelPending();
            rememberFeed();
            feedGeneration++;
            s.selectedPost = null;
            postTrigger = null;
        }
        setActiveTab(name);
        closeMenu(false);
        if (changed && isFeed(name))
            cached = restoreFeed(name);
        schoolwork.requestedMaterial = name === 'materials' ? materialId : '';
        schoolwork.materialNotice = '';
        if (materialId)
            schoolwork.filter = '';
        if (name === 'overview') {
            void loadRecentMaterials();
            void overviewFeed();
        }
        if (name === 'materials' || name === 'absences')
            void loadSchoolwork();
        if (isFeed(name) && changed && !cached)
            void loadFeed(s.feedPage);
        if (focusHeading)
            void Vue.nextTick(() => window.document.getElementById('family-title')?.focus());
        return changed;
    }
    function section(name, materialId = '', focusHeading = true) {
        if (!titles[name])
            return;
        if (setView(name, materialId, focusHeading))
            updateLocation(true);
    }
    function financeDraft() {
        const card = cards.state, pix = autoPix.state;
        const initialLimit = String((card.view?.checkout?.quote.charged_cents || 0) / 100);
        return Boolean(pix.accepted || pix.confirmCancel || (pix.view?.can_enroll && pix.frequency !== 'MONTHLY') ||
            card.agreed || card.revoke || card.until || (card.view?.can_authorize && card.limit !== initialLimit));
    }
    function drafts(tabs) {
        const result = [];
        if (tabs.includes('support') && window.document.querySelector?.('#family-protocols [data-workspace-dirty="true"]'))
            result.push('mensagem de atendimento');
        if (tabs.includes('absences') && (schoolwork.day || schoolwork.reason || schoolwork.file))
            result.push('justificativa de ausência');
        if (tabs.includes('finance') && financeDraft())
            result.push('dados financeiros em edição');
        return result;
    }
    function workspaceBusy(tabs) {
        return s.busy || (tabs.includes('support') && Boolean(window.document.querySelector?.('#family-protocols [aria-busy="true"]'))) || (tabs.includes('finance') && (autoPix.state.busy || cards.state.loading));
    }
    function workspaceKey() {
        return JSON.stringify([authEpoch, generation, navigationVersion, s.account?.id, s.schoolId, s.studentId, s.section, s.tabs]);
    }
    async function canLeaveContext(heading = 'Fechar as guias deste contexto?', action = 'Continuar') {
        if (workspaceBusy(s.tabs))
            return false;
        const pending = drafts(s.tabs), mail = s.tabs.includes('webmail');
        if (!pending.length && !mail)
            return true;
        const previous = workspaceKey();
        const message = [pending.length ? 'As alterações em ' + pending.join(' e ') + ' ainda não foram salvas.' : '',
            mail ? 'Confira se as mensagens em edição foram salvas em Rascunhos.' : ''].filter(Boolean).join(' ');
        const confirmed = await PigeDialogs.confirm(message, { title: heading, confirmLabel: action, cancelLabel: 'Voltar', destructive: true });
        return confirmed && previous === workspaceKey() && !workspaceBusy(s.tabs);
    }
    function forget(key) {
        savedFeeds.delete(key);
        if (key === 'finance') {
            autoPix.clear();
            cards.clear();
            clearChargeDocuments();
        }
        if (key === 'absences') {
            schoolwork.day = '';
            schoolwork.reason = '';
            schoolwork.file = null;
            schoolwork.fileVersion++;
            schoolwork.key = '';
            schoolwork.receipt = '';
        }
        if (key === 'materials') {
            schoolwork.filter = '';
            schoolwork.requestedMaterial = '';
            schoolwork.materialNotice = '';
        }
    }
    function focusTab() { void Vue.nextTick(() => window.document.getElementById('family-tab-' + s.section)?.focus()); }
    async function closeTabs(key) {
        const home = s.tabs[0];
        if (!home || s.tabs.length < 2 || key === home || (key && !s.tabs.includes(key)))
            return;
        const closing = key ? [key] : s.tabs.slice(1);
        if (workspaceBusy(closing))
            return;
        const pending = drafts(closing), mailOpen = closing.includes('webmail');
        const previous = workspaceKey();
        if (key) {
            const warnings = [pending.length ? 'As alterações em ' + pending.join(' e ') + ' serão descartadas.' : '',
                mailOpen ? 'Confira se as mensagens em edição foram salvas em Rascunhos.' : ''].filter(Boolean);
            if (warnings.length && !await PigeDialogs.confirm(warnings.join(' '), {
                title: 'Fechar a guia ' + title(key) + '?', confirmLabel: 'Fechar guia', cancelLabel: 'Voltar', destructive: true
            }))
                return;
        }
        else {
            if (mailOpen)
                pending.push('mensagens em edição no E-mail');
            if (!await PigePortalTabs.confirmClose(title(home), pending))
                return;
        }
        if (previous !== workspaceKey() || workspaceBusy(closing))
            return;
        if (closing.includes(s.section)) {
            setView(home, '', false);
            updateLocation(true);
        }
        closing.forEach(forget);
        s.tabs = s.tabs.filter(id => !closing.includes(id));
        focusTab();
    }
    function tabKeys(event) {
        const key = PigePortalTabs.keyTarget(event, s.tabs, s.section);
        if (key) {
            section(key, '', false);
            focusTab();
        }
    }
    let historyRequest = 0;
    async function popstate(event) {
        const request = ++historyRequest;
        if (!s.account)
            return;
        const requested = routeSection(), id = new URLSearchParams(location.search).get('student');
        const ctx = event?.state;
        if (ctx?.familyAccount && (ctx.familyAccount !== s.account.id || ctx.familySchool !== s.schoolId)) {
            updateLocation();
            return;
        }
        const changed = Boolean(id && id !== s.studentId && s.students.some(item => item.id === id));
        if (changed && id) {
            const approved = await canLeaveContext();
            if (request !== historyRequest)
                return;
            if (!approved || !s.students.some(item => item.id === id)) {
                if (s.account)
                    updateLocation();
                return;
            }
            clearStudentWorkspace();
            s.studentId = id;
            const current = ++navigationVersion, scope = generation;
            await finance();
            if (scope !== generation || current !== navigationVersion)
                return;
        }
        setView(requested);
        if (s.section !== requested || (id && id !== s.studentId))
            updateLocation();
    }
    const operationPortal = { props: ['id', 'mode'], render: PigeRenders.operationPortal, setup(props) {
            const data = Vue.reactive({ rows: [], error: '', busy: true });
            const base = '/family/students/' + encodeURIComponent(props.id);
            async function loadOperations() { data.error = ''; data.busy = true; try {
                data.rows = await request(base + (props.mode === 'supplies' ? '/supply-lists' : '/school-finance'));
            }
            catch (e) {
                data.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                data.busy = false;
            } }
            async function supplyPdf(row, pending = false) {
                if (props.mode !== 'supplies' || props.id !== s.studentId || data.busy)
                    return;
                await run(async () => {
                    const current = generation;
                    const path = base + '/supply-lists/' + encodeURIComponent(row.id);
                    if (!row.code) {
                        const prepared = await request(path + '/prepare', { method: 'POST', body: '{}' });
                        if (current !== generation || props.id !== s.studentId)
                            return;
                        row.code = prepared.code;
                    }
                    await download(path + '/print.pdf?pending=' + pending, pending ? 'conferencia-de-materiais.pdf' : 'lista-de-materiais.pdf');
                });
            }
            Vue.onMounted(loadOperations);
            return { data, receiptDate: (day) => day.split('-').reverse().join('/'), supplyPdf, downloading: Vue.computed(() => s.busy), money: (v) => (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), loadOperations,
                receipt: (kind, id) => run(() => download(base + '/operation-receipts/' + kind + '/' + id + '.pdf', 'comprovante.pdf')) };
        } };
    Vue.createApp({ components: { 'assistant-operator': PigeOperator.component, 'workshop-panel': PigeWorkshops.component, 'operation-portal': operationPortal, 'portal-protocols': PigePortalProtocols.component, 'portal-mail': PigePortalMail.component, 'learning-portal': PigeLearning.component }, render: PigeRenders.familyPortal, setup() {
            PigeOperator.useLauncher({ identity: () => s.account?.id ? 'pige-family:' + s.account?.id : '', disabled: () => s.busy || !s.schoolId, expanded: () => operator.open, toggle: () => { operator.open = !operator.open; } });
            Vue.watch(() => [s.schoolId, s.account?.id, s.studentId, student()?.academic_authorized, student()?.financial_authorized, mail.state.available].join('|'), () => rail.close());
            Vue.watch(() => [s.ready, s.account?.id, s.account?.role, s.schoolId].join('|'), () => {
                if (s.account && s.schoolId)
                    void PigeSupport.load(s.schoolId, s.account.role === 'student' ? 'student_portal' : 'guardian_portal', s.account.id);
                else if (s.ready && !s.account)
                    void PigeSupport.load(undefined, 'login');
                else
                    PigeSupport.dispose();
            });
            Vue.watch(() => [s.schoolId, s.account?.id, s.studentId].join('|'), () => { operator.open = false; });
            Vue.onMounted(rail.mount);
            Vue.onUnmounted(rail.dispose);
            Vue.onUnmounted(PigeSupport.dispose);
            Vue.onMounted(() => { window.addEventListener('popstate', popstate); window.document.addEventListener?.('visibilitychange', checkWhenVisible); window.addEventListener('keydown', menuKeys); window.addEventListener('resize', resized); PigeMFA.init(request, authenticated, logout); void start(); });
            Vue.onUnmounted(() => { window.removeEventListener('popstate', popstate); window.document.removeEventListener?.('visibilitychange', checkWhenVisible); window.removeEventListener('keydown', menuKeys); window.removeEventListener('resize', resized); });
            return { operator, s, rail, workshopCampaign, tabIcon, sidebarGroups, chargeStatus, documentsPanel, paymentSources, paymentKinds, showChargeDocuments, copyChargeCode, closeTabs, tabKeys, isOpen, selectSchool, selectStudent, refreshWorkspace, recentMaterials, loadRecentMaterials, toggleSidebar, activeEnrollments, visibleMaterials, mail, autoPix, cards, schoolwork, loadSchoolwork, studentView, portalName, pickEvidence, submitAbsence, label, student, title, initials, date, money, pendingDocuments, finance, login, logout, changeSchool, changeStudent, chooseStudent, document, request, download, section, run, load, loadFeed, searchFeed, openPost, closePost, openMenu, closeMenu, mfa: PigeMFA, identity: PigeInstitution.state };
        } }).mount('#family');
})(PigeFamily || (PigeFamily = {}));

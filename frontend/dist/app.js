"use strict";
var PigeDocumentEditor;
(function (PigeDocumentEditor) {
    const normalize = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    function runStyle(run) {
        return {
            fontWeight: run.bold ? 'bold' : undefined, fontStyle: run.italic ? 'italic' : undefined, textDecoration: run.underline ? 'underline' : undefined,
            fontFamily: run.font === 'serif' ? '"Times New Roman", serif' : run.font === 'sans' ? 'Arial, sans-serif' : run.font === 'mono' ? '"Courier New", monospace' : undefined,
            fontSize: run.size && run.size >= 8 && run.size <= 36 ? run.size + 'pt' : undefined,
            color: run.color && /^#[a-f\d]{6}$/i.test(run.color) ? run.color : undefined,
        };
    }
    PigeDocumentEditor.runStyle = runStyle;
    PigeDocumentEditor.component = {
        props: { id: String, text: String, richText: Object, label: String, placeholder: String, variables: Array, disabled: Boolean,
            withMargins: Boolean, letterheadUrl: String, header: String, footer: String, headerRichText: Object, footerRichText: Object,
            hasSaveAction: Boolean, canPreview: Boolean, canSave: Boolean, documentTitle: String, maxLength: Number, error: String, notice: String },
        emits: ['change', 'preview', 'save', 'change-header', 'change-footer'], render: PigeRenders.documentEditor,
        setup(props, context) {
            const uid = 'writer-' + Vue.useId();
            const findEl = (suffix) => document.getElementById(uid + suffix);
            const ui = Vue.reactive({ panel: '', query: '', term: '', replace: '', hit: -1, zoom: 100, full: false, active: 'body', regionsOpen: false,
                mark: { bold: false, italic: false, underline: false, size: 0, font: '', color: '#182b3f', align: 'left', undo: false, redo: false, selected: false } });
            const fields = Vue.computed(() => {
                const terms = normalize(ui.query).split(/\s+/);
                return (props.variables || []).filter(f => {
                    const text = normalize([f.label, f.group, f.token].join(' '));
                    return terms.every(term => text.includes(term));
                });
            });
            // Uma barra de ferramentas compartilha três regiões com seleção e histórico independentes.
            const regions = props.withMargins ? ['header', 'body', 'footer'] : ['body'];
            const names = { header: 'Cabeçalho', body: 'Corpo do contrato', footer: 'Rodapé' };
            const regionText = (key) => key === 'body' ? props.text || '' : props[key] || '';
            const regionRich = (key) => key === 'body' ? props.richText : key === 'header' ? props.headerRichText : props.footerRichText;
            const stats = Vue.computed(() => {
                const value = regionText(ui.active);
                return { words: value.match(/\S+/g)?.length || 0, chars: value.length, limit: ui.active === 'body' ? props.maxLength : 500 };
            });
            const views = new Map();
            const last = new Map();
            const marks = new Map();
            const engine = () => views.get(ui.active);
            const save = () => { if (!props.disabled && props.canSave)
                context.emit('save'); };
            const focus = () => engine()?.focus();
            const insertText = (s) => engine()?.insert(s);
            const selectRange = (a, b) => engine()?.selectRange(a, b);
            // A largura útil do canvas define a escala de ajuste. O zoom amplia a folha inteira,
            // inclusive as réguas, sem transformar uma única folha em várias páginas.
            const paper = Vue.reactive({ width: 794, height: 1123, top: 162, bottom: 121, left: 83, right: 83, gap: 20, fit: 1, count: 1, current: 1, ruler: true });
            const stride = () => paper.height + paper.gap;
            const zoomFactor = () => paper.fit * (ui.zoom || 100) / 100;
            const indentCM = () => Math.min(4, Math.round((ui.mark.indent || 0) * 254 / 14400) / 10);
            function setIndent(event) {
                const input = event.currentTarget;
                if (props.disabled || ui.active !== 'body')
                    return;
                const twips = Math.round(input.valueAsNumber * 1440 / 2.54);
                engine()?.command('indent', String(twips));
                // As setas do teclado continuam ajustando o marcador, sem perder a seleção.
                input.focus({ preventScroll: true });
            }
            function measurePaper() {
                const pane = findEl('-canvas');
                if (!props.withMargins || !pane || !pane.clientWidth)
                    return;
                const box = getComputedStyle(pane);
                const available = Math.min(794, pane.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight));
                if (available < 100)
                    return;
                const layout = props.richText?.paragraphs[0]?.word_layout;
                // A cópia do Word usa tamanhos em pontos. Ajuste a folha inteira para preservar as seções.
                const width = layout?.top != null || !ui.zoom ? 794 : available;
                paper.fit = available / width;
                const scale = width / 794;
                const inset = (value, mm) => Math.round((value == null ? mm * 794 / 210 : value / 15) * scale);
                paper.width = width;
                paper.height = Math.round(width * 297 / 210);
                paper.left = inset(layout?.left, 22);
                paper.right = inset(layout?.right, 22);
                paper.top = Math.max(inset(layout?.top, 43), 55);
                paper.bottom = Math.max(inset(layout?.bottom, 32), 50);
                Vue.nextTick(() => { views.get('body')?.repaginate(); paperScroll(); });
            }
            const pageStyle = () => props.withMargins ? {
                '--de-sheet': paper.height + 'px', '--de-top': paper.top + 'px', '--de-bottom': paper.bottom + 'px', '--de-gap': paper.gap + 'px',
                '--de-left': paper.left + 'px', '--de-right': paper.right + 'px', '--de-width': paper.width + 'px',
                '--de-length': (stride() * paper.count - paper.gap) + 'px', zoom: zoomFactor()
            } : { zoom: ui.zoom / 100 };
            function paperScroll() {
                if (!props.withMargins)
                    return;
                const canvas = findEl('-canvas'), page = findEl('-paper');
                if (!canvas || !page || !canvas.clientHeight)
                    return;
                const delta = canvas.getBoundingClientRect().top - page.getBoundingClientRect().top + canvas.clientHeight * .45;
                paper.current = Math.min(paper.count, Math.max(1, 1 + Math.floor(delta / (stride() * zoomFactor()))));
            }
            function goPage(num) {
                const canvas = findEl('-canvas'), page = findEl('-paper');
                if (!canvas || !page)
                    return;
                const index = Math.max(1, Math.min(paper.count, num));
                canvas.scrollTop += page.getBoundingClientRect().top - canvas.getBoundingClientRect().top +
                    (index - 1) * stride() * zoomFactor() - (paper.ruler ? 30 : 8);
                paper.current = index;
            }
            let observer;
            Vue.watch(() => ui.zoom, () => Vue.nextTick(() => { measurePaper(); goPage(paper.current); }));
            Vue.watch(() => props.richText?.paragraphs[0]?.word_layout, () => measurePaper());
            function syncEditable() {
                for (const [key, view] of views)
                    view.setDisabled(props.disabled || key !== ui.active);
            }
            function selectRegion(region, scroll = true) {
                if (!regions.includes(region) || props.disabled)
                    return;
                ui.active = region;
                if (region !== 'body')
                    ui.regionsOpen = true;
                ui.hit = -1;
                ui.panel = '';
                syncEditable();
                const selection = marks.get(region);
                if (selection)
                    ui.mark = selection;
                Vue.nextTick(() => {
                    if (ui.active !== region)
                        return;
                    focus();
                    if (!scroll)
                        return;
                    const canvas = findEl('-canvas');
                    if (!canvas)
                        return;
                    // Não deslocar a barra de ferramentas para fora da tela ao editar o rodapé.
                    if (region === 'footer')
                        canvas.scrollTop = canvas.scrollHeight;
                    else if (region === 'header')
                        canvas.scrollTop = 0;
                    else {
                        // Em documentos longos, o corpo pode estar visível enquanto o cursor ficou em outra página.
                        const viewport = canvas.getBoundingClientRect(), caret = engine()?.caretBounds();
                        if (caret && (caret.top < viewport.top || caret.bottom > viewport.bottom))
                            canvas.scrollTop += caret.top - viewport.top - canvas.clientHeight / 3;
                    }
                });
            }
            function toggleRegions() {
                ui.regionsOpen = !ui.regionsOpen;
                ui.panel = '';
                if (!ui.regionsOpen && ui.active !== 'body')
                    selectRegion('body');
            }
            function activateRegion(key) {
                if (key !== ui.active)
                    selectRegion(key, false);
            }
            const close = () => { ui.panel = ''; focus(); };
            const panel = (name) => {
                if (name === ui.panel) {
                    close();
                    return;
                }
                ui.panel = name;
                ui.hit = -1;
                ui.query = '';
                Vue.nextTick(() => findEl('-filter')?.focus());
            };
            const matches = Vue.computed(() => { void regionText(ui.active); return engine()?.matches(ui.term) || []; });
            function seek(direction = 1) {
                const all = matches.value;
                if (!all.length)
                    return;
                ui.hit = ui.hit < 0 ? (direction === 1 ? 0 : all.length - 1) : (ui.hit + direction + all.length) % all.length;
                selectRange(...all[ui.hit]);
            }
            function replaceHit() {
                const m = matches.value[ui.hit];
                if (!m || props.disabled)
                    return;
                selectRange(...m);
                insertText(ui.replace);
                ui.hit = -1;
            }
            const insertField = (field) => { ui.panel = ''; insertText(field.token); };
            const command = (name, value) => engine()?.command(name, value);
            function expand() {
                const elem = findEl('-editor');
                if (!elem)
                    return;
                // A camada nativa não é recortada pelos painéis ou guias de trabalho.
                if (!ui.full) {
                    if (typeof elem.showPopover === 'function') {
                        elem.setAttribute('popover', 'manual');
                        elem.showPopover();
                    }
                    ui.full = true;
                }
                else {
                    if (elem.hasAttribute('popover')) {
                        elem.hidePopover();
                        elem.removeAttribute('popover');
                    }
                    ui.full = false;
                }
                Vue.nextTick(focus);
            }
            function requestPreview() {
                if (props.withMargins && ui.full)
                    expand();
                context.emit('preview');
            }
            function handleKeys(e) {
                if (e.key === 'Escape' && (ui.panel || ui.regionsOpen || ui.full)) {
                    e.preventDefault();
                    e.stopPropagation();
                    if (ui.panel)
                        close();
                    else if (ui.regionsOpen)
                        toggleRegions();
                    else
                        expand();
                }
                else if (e.key === 'Tab' && ui.full) {
                    const visible = Array.from(findEl('-editor').querySelectorAll('button:enabled,input:enabled,select:enabled,[contenteditable=true]')).filter(n => n.offsetWidth);
                    const first = visible[0], end = visible[visible.length - 1];
                    if (first && e.shiftKey && e.target === first) {
                        e.preventDefault();
                        end.focus();
                    }
                    else if (end && !e.shiftKey && e.target === end) {
                        e.preventDefault();
                        first.focus();
                    }
                }
            }
            function refresh(key) {
                const text = regionText(key), rich = regionRich(key);
                const emitted = last.get(key);
                if (emitted && text === emitted.text && rich && emitted.rich_text === Vue.toRaw(rich))
                    return;
                views.get(key)?.load(text, rich ?? null);
            }
            Vue.onMounted(() => {
                if (props.withMargins) {
                    measurePaper();
                    observer = new ResizeObserver(measurePaper);
                    const canvas = findEl('-canvas');
                    if (canvas)
                        observer.observe(canvas);
                }
                for (const key of regions) {
                    const host = findEl('-' + key);
                    if (!host)
                        continue;
                    const id = props.id || uid + '-content';
                    const view = PigeEngine.create(host, {
                        paginated: props.withMargins && key === 'body',
                        onPages: count => { paper.count = count; Vue.nextTick(paperScroll); },
                        id: key === 'body' ? id : id + '-' + key, label: key === 'body' ? props.label || 'Editar documento' : names[key],
                        text: regionText(key), rich: regionRich(key) ?? null, disabled: props.disabled || key !== ui.active, save, find: () => panel('find'),
                        onChange: c => {
                            last.set(key, c);
                            ui.hit = -1;
                            context.emit(key === 'body' ? 'change' : 'change-' + key, c);
                        }, onSelection: s => { marks.set(key, s); if (ui.active === key)
                            ui.mark = s; }
                    });
                    views.set(key, view);
                }
            });
            Vue.watch(() => props.disabled, syncEditable);
            for (const key of regions)
                Vue.watch(() => [regionText(key), regionRich(key)], () => refresh(key));
            Vue.onBeforeUnmount(() => { observer?.disconnect(); views.forEach(view => view.destroy()); views.clear(); });
            return { ui, uid, paper, regionRich, runStyle, indentCM, setIndent, zoomFactor, pageStyle, goPage, paperScroll, stride, fields, stats, regions, names, regionText, selectRegion, toggleRegions, activateRegion, command, expand, requestPreview, close, panel, insertField, save, seek, replaceHit, matches, handleKeys,
                focus, insertText, selectRange, focusAt: (offset) => selectRange(offset, offset),
                sizes: Array.from({ length: 29 }, (_, i) => i + 8),
                alignments: [['left', 'Alinhar à esquerda'], ['center', 'Centralizar'], ['right', 'Alinhar à direita'], ['justify', 'Justificar']] };
        }
    };
})(PigeDocumentEditor || (PigeDocumentEditor = {}));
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
                catalogFacet: '', recordQuery: '', agendaQuery: '', appliedFilters: false,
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
            function resetCatalogSearch() { state.catalogQuery = ''; state.catalogFacet = ''; }
            function groupActivity(groupId) {
                const group = byId.value.get(groupId);
                return byId.value.get(group?.config.activity_id)?.name || '';
            }
            const visibleRows = Vue.computed(() => {
                const q = normalize(state.catalogQuery);
                return list(state.kind).filter(row => {
                    const facet = row.kind === 'activities' ? row.config.type_id : row.kind === 'groups' ? row.config.activity_id : row.kind === 'offers' ? row.config.kind : row.state;
                    return (!state.catalogFacet || facet === state.catalogFacet) &&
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
            async function records() {
                const query = new URLSearchParams(Object.entries(state.filter).filter(([, v]) => v));
                state.regs = await call(base + '/registrations?' + query);
                state.appliedFilters = query.size > 0;
            }
            async function schedule(preserveLesson = false) {
                if (!preserveLesson) {
                    state.roster = [];
                    state.lesson = null;
                }
                state.agenda = await call(base + '/agenda?first=' + state.first + '&last=' + state.last);
            }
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
            const visibleAgenda = Vue.computed(() => {
                const q = admin ? normalize(state.agendaQuery) : '';
                return state.agenda.filter(a => matches(q, [a.name, groupActivity(a.group_id), a.location, ...a.instructors]));
            });
            const rosterRows = Vue.computed(() => state.roster.filter(r => matches(normalize(state.rosterQuery), [r.name])));
            const resultRows = Vue.computed(() => state.tab === 'records' ? filteredRegs.value : state.tab === 'agenda' ? visibleAgenda.value : visibleRows.value);
            const pageSize = 30;
            const pages = Vue.computed(() => Math.max(1, Math.ceil(resultRows.value.length / pageSize)));
            const pageRows = Vue.computed(() => resultRows.value.slice((state.page - 1) * pageSize, state.page * pageSize));
            Vue.watch(() => JSON.stringify([state.kind, state.catalogQuery, state.catalogFacet, state.recordQuery, state.pendingOnly, state.agendaQuery]), () => { state.page = 1; });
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
                pageRows, pages, resultRows, hasFilters, groupActivity,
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
var PigeAPI;
(function (PigeAPI) {
    let token = '';
    let activeSchool = '';
    let scopeEpoch = 0;
    let scopeController = new AbortController();
    let authEpoch = 0;
    let authController = new AbortController();
    let refreshPromise = null;
    function setActiveSchool(schoolId) {
        if (activeSchool === schoolId)
            return;
        activeSchool = schoolId;
        scopeEpoch++;
        scopeController.abort();
        scopeController = new AbortController();
    }
    PigeAPI.setActiveSchool = setActiveSchool;
    function scopeChanged() { return Object.assign(new Error('A entidade ativa foi alterada.'), { name: 'AbortError' }); }
    function checkScope(epoch) { if (epoch !== scopeEpoch)
        throw scopeChanged(); }
    function scopedHeaders(path, initial) {
        const headers = new Headers(initial);
        const pathSchool = path.match(/^\/(?:teacher\/)?schools\/([^/?]+)/)?.[1];
        if (activeSchool && pathSchool && decodeURIComponent(pathSchool) !== activeSchool)
            throw scopeChanged();
        if (activeSchool)
            headers.set('X-School-Id', activeSchool);
        if (token)
            headers.set('Authorization', `Bearer ${token}`);
        return headers;
    }
    function clear() {
        token = '';
        activeSchool = '';
        scopeEpoch++;
        authEpoch++;
        authController.abort();
        authController = new AbortController();
        refreshPromise = null;
        scopeController.abort();
        scopeController = new AbortController();
    }
    PigeAPI.clear = clear;
    function useSession(response) { token = response.access_token; }
    PigeAPI.useSession = useSession;
    async function error(response, epoch) {
        let data = {};
        try {
            data = await response.json();
        }
        catch { /* A origem pode estar indisponível. */ }
        if (epoch !== undefined)
            checkScope(epoch);
        const captions = { name: 'Nome', social_name: 'Nome social', email: 'E-mail', password: 'Senha', phone: 'Telefone', cpf: 'CPF', cnpj: 'CNPJ', birth_date: 'Data de nascimento', student_id: 'Aluno', person_id: 'Pessoa', guardian_id: 'Responsável', academic_year_id: 'Ano letivo', class_group_id: 'Turma', unit_id: 'Unidade', grade_id: 'Série', shift_id: 'Turno', enrolled_on: 'Data da matrícula', due_date: 'Vencimento', amount: 'Valor', description: 'Descrição', postal_code: 'CEP', street: 'Endereço', address_number: 'Número', district: 'Bairro', city: 'Cidade', state: 'Estado', capacity: 'Vagas', starts_on: 'Data inicial', ends_on: 'Data final', date_from: 'Data inicial', date_to: 'Data final', file: 'Arquivo', status: 'Situação', reason: 'Motivo', title: 'Título', legal: 'Responsável legal', financial: 'Responsável financeiro' };
        const fields = data.errors?.map(e => { const key = e.field.split('.').at(-1) || ''; return `${captions[key] || 'Campo informado'}: ${e.message}`; }).join('\n');
        const reference = data.request_id || response.headers.get('X-Request-ID') || '';
        const failure = new Error((fields || data.detail || `Falha de comunicação (${response.status}).`) + (reference ? ' · Referência: ' + reference : ''));
        Object.assign(failure, { status: response.status, fields: data.errors || [] });
        return failure;
    }
    async function refresh() {
        if (!refreshPromise) {
            const epoch = authEpoch;
            const pending = fetch('/api/v1/auth/refresh', { method: 'POST', signal: authController.signal, credentials: 'same-origin', headers: { 'X-CSRF-Protection': '1' } })
                .then(async (response) => {
                if (!response.ok) {
                    const failure = await error(response);
                    if (epoch !== authEpoch)
                        throw scopeChanged();
                    throw failure;
                }
                const data = await response.json();
                if (epoch !== authEpoch)
                    throw scopeChanged();
                useSession(data);
                return data;
            });
            refreshPromise = pending;
            void pending.finally(() => { if (refreshPromise === pending)
                refreshPromise = null; }).catch(() => { });
        }
        return refreshPromise;
    }
    PigeAPI.refresh = refresh;
    async function request(path, options = {}, retry = true) {
        if (!navigator.onLine)
            throw new Error('Sem conexão. Os dados não foram enviados. Reconecte-se antes de salvar.');
        const epoch = scopeEpoch;
        const headers = scopedHeaders(path, options.headers);
        headers.set('X-CSRF-Protection', '1');
        if (options.body && !(options.body instanceof FormData))
            headers.set('Content-Type', 'application/json');
        const signals = options.signal ? [scopeController.signal, options.signal] : [scopeController.signal];
        const operator = window.ARGWSOperator;
        const send = options.onUploadProgress && operator?.transfer ? operator.transfer : fetch;
        const response = await send('/api/v1' + path, { ...options, signal: AbortSignal.any(signals), headers, credentials: 'same-origin', cache: 'no-store' });
        checkScope(epoch);
        if (response.status === 401 && retry && token && (!path.startsWith('/auth/') || path.startsWith('/auth/profile'))) {
            try {
                await refresh();
                checkScope(epoch);
                return await request(path, options, false);
            }
            catch (failure) {
                if (epoch !== scopeEpoch || failure.name === 'AbortError')
                    throw scopeChanged();
                clear();
                window.dispatchEvent(new CustomEvent('pige-session-expired'));
            }
        }
        if (!response.ok)
            throw await error(response, epoch);
        const value = await response.json();
        checkScope(epoch);
        return value;
    }
    PigeAPI.request = request;
    function post(path, body) { return request(path, { method: 'POST', body: JSON.stringify(body) }); }
    PigeAPI.post = post;
    function patch(path, body) { return request(path, { method: 'PATCH', body: JSON.stringify(body) }); }
    PigeAPI.patch = patch;
    async function fileResponse(path, extraHeaders) {
        const epoch = scopeEpoch;
        const send = () => fetch('/api/v1' + path, { headers: scopedHeaders(path, extraHeaders), signal: scopeController.signal, credentials: 'same-origin', cache: 'no-store' });
        let response = await send();
        checkScope(epoch);
        if (response.status === 401 && token) {
            await refresh();
            checkScope(epoch);
            response = await send();
            checkScope(epoch);
        }
        if (!response.ok)
            throw await error(response, epoch);
        return response;
    }
    function downloadName(response, fallback) {
        const disposition = response.headers.get('Content-Disposition') || '';
        const encoded = disposition.match(/filename\*=UTF-8\'\'([^;]+)/i);
        const quoted = disposition.match(/filename="([^"\r\n]+)"/i);
        let name = quoted?.[1] || '';
        try {
            if (encoded)
                name = decodeURIComponent(encoded[1]);
        }
        catch {
            return fallback;
        }
        return name && name.length <= 180 && !/[\/\\\x00-\x1f\x7f]/.test(name) && !name.startsWith('.') ? name : fallback;
    }
    async function objectUrl(path) {
        const epoch = scopeEpoch;
        const blob = await (await fileResponse(path)).blob();
        checkScope(epoch);
        return URL.createObjectURL(blob);
    }
    PigeAPI.objectUrl = objectUrl;
    async function download(path, filename, extraHeaders) {
        const epoch = scopeEpoch;
        const response = await fileResponse(path, extraHeaders);
        const blob = await response.blob();
        checkScope(epoch);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = downloadName(response, filename);
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    PigeAPI.download = download;
    async function downloadPost(path, body, filename) {
        const epoch = scopeEpoch;
        const data = JSON.stringify(body);
        const send = () => fetch('/api/v1' + path, { method: 'POST', headers: scopedHeaders(path, {
                Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-CSRF-Protection': '1'
            }), signal: scopeController.signal, body: data, credentials: 'same-origin', cache: 'no-store' });
        let response = await send();
        checkScope(epoch);
        if (response.status === 401 && token) {
            await refresh();
            checkScope(epoch);
            response = await send();
            checkScope(epoch);
        }
        if (!response.ok)
            throw await error(response, epoch);
        const blob = await response.blob();
        checkScope(epoch);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = downloadName(response, filename);
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    PigeAPI.downloadPost = downloadPost;
})(PigeAPI || (PigeAPI = {}));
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
var PigeOnline;
(function (PigeOnline) {
    PigeOnline.disabilities = { blindness: 'Cegueira', deafness: 'Surdez', deafblindness: 'Surdocegueira', intellectual_disability: 'Deficiência intelectual', low_vision: 'Baixa visão', hearing_impairment: 'Deficiência auditiva', physical_disability: 'Deficiência física', multiple_disabilities: 'Deficiência múltipla', autism: 'Transtorno do espectro autista', giftedness: 'Altas habilidades ou superdotação' };
    PigeOnline.learningDisorders = { dyscalculia: 'Discalculia ou outro transtorno da matemática e raciocínio lógico', dysgraphia: 'Disgrafia', dysorthographia: 'Disortografia ou outro transtorno da escrita e ortografia', speech_disorder: 'Dislalia ou outro transtorno da linguagem e comunicação', dyslexia: 'Dislexia', adhd: 'Transtorno do Déficit de Atenção com Hiperatividade (TDAH)', auditory_processing_disorder: 'Transtorno do Processamento Auditivo Central (TPAC)' };
    PigeOnline.residenceLabels = { parents: 'Pais', mother: 'Mãe', father: 'Pai', other: 'Outros' };
    function studentProfile(saved) {
        const details = { religion: '', resides_with: '', resides_with_other: '', has_health_plan: null, preferred_hospital: '', continuous_medication: null, has_allergies: null, has_disability: null, disabilities: [], has_learning_disorder: null, learning_disorders: [], image_authorization: null, ...saved?.enrollment_details };
        return { nis: '', sus_card: '', health_plan: '', allergies: '', medications: '', health_notes: '', special_needs: '', authorized_transport: '', student_notes: '', ...saved, enrollment_details: { ...details, disabilities: [...details.disabilities], learning_disorders: [...details.learning_disorders] } };
    }
    PigeOnline.studentProfile = studentProfile;
    PigeOnline.answer = (value) => value === true ? 'Sim' : value === false ? 'Não' : 'Não informado';
    function profileRows(saved) {
        if (!saved)
            return [];
        const profile = studentProfile(saved), details = profile.enrollment_details;
        return [['Religião', details.religion], ['Reside com', PigeOnline.residenceLabels[details.resides_with] || ''], ['Outras pessoas com quem reside', details.resides_with_other],
            ['Possui plano de saúde', PigeOnline.answer(details.has_health_plan)], ['Plano de saúde', profile.health_plan], ['Hospital de preferência', details.preferred_hospital],
            ['Condições médicas especiais', profile.health_notes], ['Uso contínuo de medicamentos', PigeOnline.answer(details.continuous_medication)], ['Medicamentos', profile.medications],
            ['Possui alergias', PigeOnline.answer(details.has_allergies)], ['Alergias', profile.allergies], ['Deficiência, TEA ou altas habilidades', PigeOnline.answer(details.has_disability)],
            ['Tipos informados', details.disabilities.map(key => PigeOnline.disabilities[key] || key).join('; ')], ['Transtornos que impactam a aprendizagem', PigeOnline.answer(details.has_learning_disorder)],
            ['Transtornos informados', details.learning_disorders.map(key => PigeOnline.learningDisorders[key] || key).join('; ')], ['Necessidades de apoio', profile.special_needs],
            ['Autorização de uso da imagem', PigeOnline.answer(details.image_authorization)], ['NIS', profile.nis], ['Cartão SUS', profile.sus_card], ['Transporte autorizado', profile.authorized_transport], ['Observações do aluno', profile.student_notes]].filter((row) => Boolean(row[1]));
    }
    PigeOnline.profileRows = profileRows;
    PigeOnline.statuses = { held: 'Vaga reservada · aguardando pagamento', paid: 'Vaga reservada · pagamento recebido', expired: 'Reserva vencida', review: 'Reserva em análise', consumed: 'Reserva convertida em matrícula', released: 'Vaga liberada', draft: 'Rascunho', submitted: 'Enviada', under_review: 'Em análise', changes_requested: 'Correção solicitada', waitlisted: 'Lista de espera', approved: 'Aprovada / em preparação', enrolled: 'Inscrição efetivada', rejected: 'Indeferida', withdrawn: 'Desistência', queued: 'Na fila', pending: 'Aguardando', processing: 'Processando', completed: 'Concluído', confirmed: 'Confirmado / aguardando recebimento', received: 'Recebido', received_external: 'Baixa externa (não bancária)', overdue: 'Vencido', cancelled: 'Cancelado', refunded: 'Estornado', refund_requested: 'Estorno em análise', partially_refunded: 'Estorno parcial', disputed: 'Em disputa', awaiting_review: 'Conferência necessária', failed: 'Falhou', uncertain: 'Resultado incerto', retry: 'Nova tentativa programada', validated: 'Validado', sent: 'Enviada ao provedor', delivered: 'Entregue', read: 'Lida', active: 'Ativa' };
    function label(value) { return PigeOnline.statuses[value] || value; }
    PigeOnline.label = label;
    function dateTime(value) { if (!value)
        return '—'; const timestamp = /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + 'Z'; return new Date(timestamp).toLocaleString('pt-BR', { timeZone: 'America/Bahia', dateStyle: 'short', timeStyle: 'short' }); }
    PigeOnline.dateTime = dateTime;
    function date(value) { return value ? new Date(value.length === 10 ? value + 'T12:00:00Z' : value).toLocaleDateString('pt-BR', { timeZone: 'America/Bahia' }) : '—'; }
    PigeOnline.date = date;
    function money(value) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value)); }
    PigeOnline.money = money;
    // A chave de idempotência não é credencial. getRandomValues também permite
    // validação local; produção continua exigindo HTTPS para sessão/PWA.
    function newId() {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    PigeOnline.newId = newId;
    function person() { return { name: '', social_name: '', cpf: null, birth_date: null, email: '', phone: '', address: '', notes: '', is_guardian: false }; }
    PigeOnline.person = person;
    function publicURL(slug) { return location.origin + '/online?campaign=' + encodeURIComponent(slug); }
    PigeOnline.publicURL = publicURL;
    function safeLink(value) { try {
        const u = new URL(value);
        return u.protocol === 'https:' && !u.username ? u.href : '';
    }
    catch {
        return '';
    } }
    PigeOnline.safeLink = safeLink;
})(PigeOnline || (PigeOnline = {}));
var PigeContractFields;
(function (PigeContractFields) {
    PigeContractFields.kinds = [{ value: 'text', label: 'Texto' }, { value: 'date', label: 'Data · calendário' }, { value: 'money', label: 'Valor em reais' }, { value: 'integer', label: 'Número inteiro' }, { value: 'cpf', label: 'CPF' }, { value: 'cep', label: 'CEP' }, { value: 'email', label: 'E-mail' }, { value: 'uf', label: 'UF' }, { value: 'phone', label: 'Telefone' }];
    PigeContractFields.groups = ['Escola e matrícula', 'Aluno', 'Contratante I', 'Condições financeiras', 'Local e data', 'Contratante II', 'Testemunhas', 'Outros'];
    function group(key) { return key.startsWith('aluno.') ? 'Aluno' : key.startsWith('contratante1.') ? 'Contratante I' : key.startsWith('contratante2.') ? 'Contratante II' : key.startsWith('financeiro.') ? 'Condições financeiras' : key.startsWith('assinatura.') ? 'Local e data' : key.startsWith('testemunha') ? 'Testemunhas' : /^(escola|matricula)\./.test(key) ? 'Escola e matrícula' : 'Outros'; }
    PigeContractFields.group = group;
    function infer(key) { const last = key.split('.').pop() || ''; return ['nascimento', 'data'].includes(last) ? 'date' : ['cpf', 'cep', 'email', 'uf'].includes(last) ? last : ['phone', 'telefone'].includes(last) ? 'phone' : ['financeiro.anuidade', 'financeiro.valor_parcela', 'financeiro.valor_matricula', 'financeiro.valor_contraturno'].includes(key) ? 'money' : ['financeiro.parcelas', 'financeiro.dia_vencimento'].includes(key) ? 'integer' : 'text'; }
    PigeContractFields.infer = infer;
    function meta(preview, key, label) { return preview?.field_meta?.[key] || { label, input_type: infer(key), required: Boolean(preview?.missing_fields.includes(key)), automatic: Boolean(preview?.variables[key]), source: preview?.variables[key] ? 'cadastro' : 'não informado', input_value: preview?.variables[key] || '' }; }
    PigeContractFields.meta = meta;
    function display(value, kind) { if (kind === 'date' && /^\d{2}\/\d{2}\/\d{4}$/.test(value))
        return value.split('/').reverse().join('-'); return value; }
    PigeContractFields.display = display;
    PigeContractFields.component = { props: ['field', 'value', 'locked'], emits: ['change'], render: PigeRenders.contractValue, setup(props, context) {
            const states = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
            function change(event) {
                const target = event.target;
                let value = target.value;
                if (props.field.input_type === 'cpf') {
                    const d = value.replace(/\D/g, '').slice(0, 11);
                    value = d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
                }
                if (props.field.input_type === 'cep')
                    value = value.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
                target.value = value;
                context.emit('change', value);
            }
            function moneyBlur(event) { if (props.field.input_type !== 'money' || props.locked)
                return; const target = event.target; const raw = target.value.trim().replace(/^R\$\s*/, ''); const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw; if (!/^\d+(?:\.\d{1,2})?$/.test(normalized))
                return; const parts = normalized.split('.'); const formatted = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + (parts[1] || '').padEnd(2, '0'); if (formatted !== target.value) {
                target.value = formatted;
                context.emit('change', formatted);
            } }
            const nativeType = () => ({ date: 'date', integer: 'number', email: 'email', phone: 'tel' }[props.field.input_type] || 'text');
            const mode = () => ['cpf', 'cep', 'integer', 'phone'].includes(props.field.input_type) ? 'numeric' : props.field.input_type === 'money' ? 'decimal' : undefined;
            return { props, states, change, moneyBlur, nativeType, mode, display };
        } };
})(PigeContractFields || (PigeContractFields = {}));
var PigeAsaas;
(function (PigeAsaas) {
    const frequencies = { WEEKLY: 'Semanal', BIWEEKLY: 'Quinzenal', MONTHLY: 'Mensal', BIMONTHLY: 'Bimestral', QUARTERLY: 'Trimestral', SEMIANNUALLY: 'Semestral', YEARLY: 'Anual', ANNUALLY: 'Anual' };
    const cardModes = { detached: 'À vista', installment: 'Parcelado', recurrent: 'Recorrente' };
    const statuses = {
        creating: 'Em criação', processing: 'Em processamento', completed: 'Concluída', failed: 'Falhou', uncertain: 'Confirmação pendente',
        subscription_cancelled: 'Assinatura cancelada', cancellation_requested: 'Cancelamento solicitado', invoice: 'Débito autorizado',
        pix_auto_authorize: 'Autorização de Pix Automático', pix_auto_cancel: 'Cancelamento do Pix Automático', pix_auto_cycle: 'Ciclo de Pix Automático',
        card_checkout: 'Emissão de checkout', card_cancel: 'Cancelamento de cartão', card_refund: 'Estorno de cartão', card_invoice: 'Débito em cartão autorizado', refund: 'Estorno',
        adjust: 'Ajuste de cobrança', reactivate: 'Reativação de cobrança', cash_receipt: 'Recebimento externo', queued: 'Na fila', retry: 'Nova tentativa agendada',
        open: 'Aberto', paid: 'Pago', expired: 'Expirado', created: 'Criado', sent: 'Enviado', authorized: 'Autorizado', awaiting_authorization: 'Aguardando autorização', scheduled: 'Agendado', done: 'Concluído', denied: 'Negado', blocked: 'Bloqueado', error: 'Erro', success: 'Concluído', succeeded: 'Concluído', bank_slip: 'Boleto', boleto: 'Boleto', credit_card: 'Cartão de crédito', pix: 'Pix', payment_received: 'Pagamento recebido', payment_confirmed: 'Pagamento confirmado', payment_overdue: 'Pagamento vencido', payment_deleted: 'Pagamento excluído', payment_created: 'Pagamento criado', refund_requested: 'Estorno solicitado'
    };
    function label(value) {
        if (value == null || value === '')
            return '—';
        const key = String(value);
        return frequencies[key] || cardModes[key] || statuses[key.toLowerCase()] || PigeOnline.statuses[key.toLowerCase()] || key;
    }
    function display(value, type = 'text') {
        if (value == null || value === '')
            return '—';
        if (type === 'money' && Number.isFinite(Number(value)))
            return PigeOnline.money(String(value));
        if (typeof value === 'boolean')
            return value ? 'Sim' : 'Não';
        if (type === 'status')
            return label(value);
        if (type === 'date' && /^\d{4}-\d{2}-\d{2}/.test(String(value)))
            return PigeOnline.date(String(value).slice(0, 10));
        if (type === 'datetime' && /^\d{4}-\d{2}-\d{2}/.test(String(value)))
            return PigeOnline.dateTime(String(value));
        return typeof value === 'object' ? '—' : String(value);
    }
    function checkoutLink(raw) {
        try {
            const url = new URL(raw || '');
            const id = url.searchParams.get('id') || '';
            if (url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash &&
                ['asaas.com', 'www.asaas.com', 'sandbox.asaas.com'].includes(url.hostname) && url.pathname === '/checkoutSession/show' &&
                /^[A-Za-z0-9_-]{1,160}$/.test(id) && url.search === '?id=' + id)
                return url.href;
        }
        catch { /* Link ausente ou inválido. */ }
        return '';
    }
    const enc = encodeURIComponent;
    PigeAsaas.component = { props: ['schoolId', 'mode', 'permissions', 'charge'], emits: ['changed'], render: PigeRenders.asaas,
        setup(props, ctx) {
            const root = '/schools/' + enc(props.schoolId), base = root + '/banking/asaas', cardBase = base + '/cards/checkouts';
            const can = (permission) => props.permissions.includes(permission);
            const write = () => can('banking.write');
            const manage = () => props.permissions.includes('integrations.manage');
            const unpaid = () => Math.max(0, Math.round(Number(props.charge?.amount || 0) * 100) - Math.round(Number(props.charge?.manual_paid_amount || 0) * 100)) / 100;
            const s = Vue.reactive({
                busy: false, error: '', warning: '', notice: '', loaded: false, reportId: '', catalog: [], canExport: false, filters: {}, perPage: 25, result: null, extraColumns: false,
                section: 'charges', q: '', status: '', start: '', end: '', dateBasis: 'paymentDate', page: 1, hasMore: false, total: null, monitorRows: [], marked: [], comparison: null, comparedCharge: '', op: null, operations: [], operationOffset: 0, operationTotal: 0,
                diag: null,
                cardRefund: null, cardPage: 1, cardTotal: 0, cards: [], cardMode: 'detached', maxInstallments: 2, cycle: 'MONTHLY', endsOn: '',
                mandates: [], pixPage: 1, pixMore: false, refundAmount: '', refundReason: '',
                settings: null, holidays: '', chargeTab: 'cards', policy: null,
                adjustAmount: props.charge?.amount || '', adjustDate: props.charge?.due_on || '', adjustDescription: props.charge?.description || '', adjustReason: '', cashAmount: props.charge ? unpaid().toFixed(2) : '', cashDate: '', cashReference: '', cashReason: '', reactivateReason: '',
                brand: '', quoteRecurring: false, quoteCount: 1, quote: null,
            });
            let live = true, appliedFilters = '';
            const intentKeys = new Map();
            Vue.onUnmounted(() => { live = false; });
            async function confirmBankAction(message, title, confirmLabel, allowed, destructive = false) {
                const school = props.schoolId, mode = props.mode, charge = props.charge;
                const chargeId = charge?.id, version = charge?.version;
                if (!allowed())
                    return false;
                const approved = await PigeDialogs.confirm(message, { title, confirmLabel, destructive });
                return approved && live && root === '/schools/' + enc(props.schoolId) && props.schoolId === school &&
                    props.mode === mode && props.charge?.id === chargeId && props.charge?.version === version && allowed();
            }
            const report = () => s.catalog.find(item => item.id === s.reportId);
            function resetReport() {
                const def = report();
                s.filters = { ...(def?.defaults || {}) };
                s.result = null;
                s.extraColumns = false;
                appliedFilters = '';
                const dateKey = Object.keys(def?.dates || {})[0];
                if (dateKey && !s.filters.date_field)
                    s.filters.date_field = dateKey;
            }
            const groups = () => [...new Set(s.catalog.map(item => item.group))];
            function reportQuery() {
                const qs = new URLSearchParams();
                for (const [key, val] of Object.entries(s.filters))
                    if (val !== '')
                        qs.set(key, String(val));
                qs.set('per_page', String(s.perPage));
                return qs.toString();
            }
            async function run(action) {
                if (!live || s.busy)
                    return;
                s.busy = true;
                s.error = '';
                s.warning = '';
                s.notice = '';
                try {
                    await action();
                }
                catch (error) {
                    if (live && error?.name !== 'AbortError')
                        s.error = error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
                }
                finally {
                    if (live)
                        s.busy = false;
                }
            }
            function consult(offset = 0, newFilters = true) {
                return run(async () => {
                    const def = report();
                    if (!def || !can('asaas.reports.read'))
                        return;
                    if (newFilters) {
                        appliedFilters = reportQuery();
                        s.result = null;
                    }
                    const result = await PigeAPI.request(base + '/reports/' + enc(def.id) + '?' + appliedFilters + '&offset=' + offset);
                    if (live)
                        s.result = result;
                });
            }
            function exportReport(ext) {
                return run(async () => {
                    if (!s.result || !s.canExport || !can('asaas.reports.read') || !can('asaas.reports.export'))
                        return;
                    const offset = ext === 'pdf' ? s.result.offset : 0;
                    await PigeAPI.download(base + '/reports/' + enc(s.result.id) + '.' + ext + '?' + appliedFilters + '&offset=' + offset, 'asaas-' + s.result.id + '.' + ext);
                });
            }
            let monitorQuery = '';
            async function loadMonitor(page = 1, newFilters = false) {
                if (!can('asaas.monitor.read'))
                    return;
                if (newFilters) {
                    const query = new URLSearchParams({ section: s.section, q: s.q, status: s.status });
                    if (s.start)
                        query.set('start', s.start);
                    if (s.end)
                        query.set('end', s.end);
                    if (s.section === 'remote')
                        query.set('date_basis', s.dateBasis);
                    monitorQuery = query.toString();
                    s.monitorRows = [];
                    s.marked = [];
                    s.comparison = null;
                    s.op = null;
                }
                const result = await PigeAPI.request(base + '/monitor?' + monitorQuery + '&page=' + page + '&page_size=30');
                if (!live)
                    return;
                s.monitorRows = result.items;
                s.page = result.page;
                s.hasMore = result.has_more;
                s.total = result.total;
                s.marked = [];
            }
            async function loadOperations(offset = 0) {
                if (!can('asaas.monitor.read') || !props.charge)
                    return;
                const query = new URLSearchParams({ charge_id: props.charge.id, offset: String(offset), limit: '20' });
                const data = await PigeAPI.request(base + '/operations?' + query);
                if (live) {
                    s.operations = data.items;
                    s.operationOffset = data.offset;
                    s.operationTotal = data.total;
                    s.op = null;
                }
            }
            function inspectOp(id) {
                return run(async () => {
                    if (can('asaas.monitor.read'))
                        s.op = await PigeAPI.request(base + '/operations/' + enc(id));
                });
            }
            function verifyOp() {
                return run(async () => {
                    if (!s.op || s.op.status !== 'uncertain' || !can('asaas.monitor.read') || !can('asaas.reconcile'))
                        return;
                    const op = await PigeAPI.post(base + '/operations/' + enc(s.op.id) + '/reconcile', {});
                    if (props.mode === 'charge')
                        await loadOperations(s.operationOffset);
                    else
                        await loadMonitor(s.page);
                    s.op = op;
                    feedback(op.status, 'Conferência no Asaas');
                });
            }
            function feedback(status, text) {
                const code = (status || '').toLowerCase();
                if (['uncertain', 'creating', 'processing', 'cancellation_requested'].includes(code)) {
                    s.warning = text + ' · ' + label(code) + '. Consulte a situação antes de iniciar outra operação.';
                }
                else if (code === 'failed')
                    s.error = text + ' · ' + label(code) + '. Consulte os detalhes da operação.';
                else
                    s.notice = text + (code ? ' · ' + label(code) : '') + '.';
            }
            function compare(id) { return run(async () => { if (!can('asaas.monitor.read'))
                return; s.comparison = null; s.comparedCharge = id; s.comparison = await PigeAPI.request(base + '/monitor/charges/' + enc(id) + '/compare'); }); }
            function reconcile() {
                return run(async () => {
                    if (!can('asaas.monitor.read') || !can('asaas.reconcile') || !s.marked.length)
                        return;
                    const out = await PigeAPI.post(base + '/monitor/reconcile', { charge_ids: [...s.marked] });
                    await loadMonitor(s.page);
                    s.notice = out.queued + ' cobrança(s) enviada(s) para conciliação.';
                });
            }
            function diagnostics() { return run(async () => { if (can('asaas.monitor.read'))
                s.diag = await PigeAPI.request(base + '/monitor/diagnostics'); }); }
            function intent(key) {
                if (!intentKeys.has(key))
                    intentKeys.set(key, PigeOnline.newId());
                return intentKeys.get(key);
            }
            function refund() {
                return run(async () => {
                    if (!can('asaas.monitor.read') || !can('asaas.refund') || !refundable() || !props.charge)
                        return;
                    const charge = props.charge, amount = s.refundAmount, description = s.refundReason.trim();
                    if (!await confirmBankAction('Solicitar estorno de ' + display(amount, 'money') + ' para esta cobrança?', 'Estornar cobrança', 'Solicitar estorno', () => can('asaas.monitor.read') && can('asaas.refund') && refundable(), true))
                        return;
                    const key = 'refund:' + charge.id + ':' + amount + ':' + description;
                    const result = await PigeAPI.post(base + '/monitor/charges/' + enc(charge.id) + '/refund', { client_key: intent(key), amount, description });
                    feedback(result.status, 'Solicitação de estorno');
                    if (live)
                        ctx.emit('changed');
                });
            }
            async function loadCards(page = 1) {
                const query = new URLSearchParams({ page: String(page), page_size: '25' });
                if (props.charge)
                    query.set('charge_id', props.charge.id);
                const data = await PigeAPI.request(cardBase + '?' + query);
                if (live) {
                    s.cards = data.items;
                    s.cardPage = data.page;
                    s.cardTotal = data.total;
                }
            }
            function createCard() {
                return run(async () => {
                    if (!write() || !props.charge || props.charge.collection_mode !== 'manual' || !['pending', 'overdue'].includes(props.charge.status))
                        return;
                    const body = { charge_id: props.charge.id, mode: s.cardMode };
                    if (s.cardMode === 'installment')
                        body.max_installments = s.maxInstallments;
                    if (s.cardMode === 'recurrent') {
                        body.cycle = s.cycle;
                        body.ends_on = s.endsOn;
                    }
                    body.client_key = intent(JSON.stringify(body));
                    const result = await PigeAPI.post(cardBase, body);
                    await loadCards();
                    feedback(result.status, 'Checkout');
                    if (live)
                        ctx.emit('changed');
                });
            }
            function updateCard(item, action) {
                return run(async () => {
                    if (action === 'sync' && !can('asaas.reconcile'))
                        return;
                    if (action === 'cancel' && !await confirmBankAction('Cancelar este checkout ou a recorrência vinculada?', 'Cancelar checkout', 'Cancelar checkout', () => write() && Boolean(item.can_cancel), true))
                        return;
                    const body = action === 'cancel' ? { client_key: intent('card-cancel:' + item.id) } : {};
                    const out = await PigeAPI.post(cardBase + '/' + enc(item.id) + '/' + action, body);
                    await loadCards(s.cardPage);
                    feedback(out.status, 'Checkout');
                    if (live)
                        ctx.emit('changed');
                });
            }
            function cardReceipt(item, payment) {
                return run(async () => {
                    if (!can('banking.read') || payment.status !== 'RECEIVED')
                        return;
                    await PigeAPI.download(cardBase + '/' + enc(item.id) + '/payments/' + enc(payment.id) + '/receipt.pdf', 'comprovante-cartao.pdf');
                });
            }
            function cardRefundLimit(item, payment) {
                if (!can('asaas.refund') || !can('asaas.monitor.read') || !['RECEIVED', 'CONFIRMED', 'PARTIALLY_REFUNDED'].includes(payment.status))
                    return 0;
                if (item.mode !== 'installment')
                    return Math.round(Number(payment.value) * 100);
                const payments = item.payments || [], total = payments.reduce((sum, p) => sum + Math.round(Number(p.value) * 100), 0);
                if (payments[0]?.id !== payment.id || !payments.every(p => ['RECEIVED', 'CONFIRMED'].includes(p.status)) || total !== item.quote?.charged_cents)
                    return 0;
                return total;
            }
            function openCardRefund(item, payment) {
                const cents = cardRefundLimit(item, payment);
                if (cents <= 0)
                    return;
                const amount = (cents / 100).toFixed(2);
                s.cardRefund = { checkoutId: item.id, paymentId: payment.id, amount, limit: amount, reason: '', full: item.mode === 'installment' };
            }
            function refundCard() {
                return run(async () => {
                    const form = s.cardRefund;
                    if (!form || !can('asaas.refund') || !can('asaas.monitor.read'))
                        return;
                    const payload = { payment_id: form.paymentId, amount: form.amount, description: form.reason.trim() };
                    if (!await confirmBankAction('Solicitar estorno de ' + display(payload.amount, 'money') + ' na transação de cartão selecionada?', 'Estornar transação do cartão', 'Solicitar estorno', () => can('asaas.refund') && can('asaas.monitor.read') && s.cardRefund === form, true))
                        return;
                    const result = await PigeAPI.post(cardBase + '/' + enc(form.checkoutId) + '/refund', { ...payload, client_key: intent('card-refund:' + form.checkoutId + ':' + JSON.stringify(payload)) });
                    s.cardRefund = null;
                    await loadCards(s.cardPage);
                    feedback(result.status, 'Estorno no cartão');
                    if (live)
                        ctx.emit('changed');
                });
            }
            async function loadMandates(page = 1) {
                const query = '?page=' + page + (props.charge ? '&charge_id=' + enc(props.charge.id) : '');
                const data = await PigeAPI.request(base + '/pix-automatic/authorizations' + query);
                if (live) {
                    s.mandates = data.items;
                    s.pixPage = page;
                    s.pixMore = data.has_more;
                }
            }
            function pixAction(item, action) {
                return run(async () => {
                    if (!write())
                        return;
                    const version = item.version, allowed = () => write() && item.version === version;
                    const body = action === 'refresh' ? {} : { version };
                    if (action === 'cancel' && !await confirmBankAction('Solicitar o cancelamento desta autorização de Pix Automático?', 'Cancelar autorização de Pix Automático', 'Cancelar autorização', allowed, true))
                        return;
                    if (action === 'cycles') {
                        const charge = props.charge;
                        if (!charge || !await confirmBankAction('Agendar ' + display(charge.amount, 'money') + ' para ' + display(charge.due_on, 'date') + ' neste mandato?', 'Agendar Pix Automático', 'Agendar pagamento', allowed))
                            return;
                        body.charge_id = charge.id;
                    }
                    const out = await PigeAPI.post(base + '/pix-automatic/authorizations/' + enc(item.id) + '/' + action, body);
                    await loadMandates(s.pixPage);
                    feedback(out.status, 'Pix Automático');
                    if (live)
                        ctx.emit('changed');
                });
            }
            async function loadSettings() { const data = await PigeAPI.request(base + '/pix-automatic/settings'); if (live) {
                s.settings = data;
                s.holidays = data.additional_holidays.join('\n');
            } }
            function saveSettings() {
                return run(async () => {
                    if (!manage() || !s.settings)
                        return;
                    const holidays = s.holidays.split(/[\s,;]+/).filter(Boolean);
                    if (holidays.some(date => !/^\d{4}-\d{2}-\d{2}$/.test(date)))
                        throw new Error('Informe cada feriado como AAAA-MM-DD.');
                    const saved = await PigeAPI.request(base + '/pix-automatic/settings', { method: 'PUT', body: JSON.stringify({ enabled: s.settings.enabled, version: s.settings.version, additional_holidays: [...new Set(holidays)] }) });
                    s.settings = saved;
                    s.holidays = saved.additional_holidays.join('\n');
                    if (s.policy)
                        s.policy.version = saved.version;
                    s.notice = 'Configuração do Pix Automático salva.';
                });
            }
            const policyGroups = [
                { title: 'Meios de pagamento', fields: [['pix_enabled', 'Pix', 'checkbox'], ['boleto_enabled', 'Boleto', 'checkbox'], ['card_enabled', 'Cartão', 'checkbox'], ['card_recurring_enabled', 'Autorizações de cartão recorrente', 'checkbox'], ['interest_percent', 'Juros (%)', 'percent'], ['fine_percent', 'Multa (%)', 'percent'], ['discount_type', 'Tipo de desconto', 'discount'], ['discount_value', 'Desconto', 'decimal'], ['single_minimum_after_discount', 'Mínimo líquido da escola para Pix ou boleto avulso em reais (0 desativa)', 'decimal'], ['discount_days', 'Dias de antecedência do desconto', 'integer']] },
                { title: 'Cartão e parcelamento', fields: [['max_installments', 'Máximo de parcelas', 'integer'], ['card_fee_mode', 'Custo das taxas', 'payer'], ['card_free_installments', 'Parcelas sem repasse', 'integer'], ['card_min_installment', 'Parcela mínima (R$)', 'decimal'], ['card_fee_fixed', 'Tarifa fixa (R$)', 'decimal'], ['card_fee_fixed_mode', 'Aplicar tarifa fixa por', 'fixed'], ['card_fee_percent_1', 'Taxa à vista (%)', 'percent'], ['card_fee_percent_2_6', 'Taxa em 2–6 parcelas (%)', 'percent'], ['card_fee_percent_7_12', 'Taxa em 7–12 parcelas (%)', 'percent'], ['card_fee_percent_13_21', 'Taxa em 13–21 parcelas (%)', 'percent']] },
                { title: 'Ciclo da cobrança', fields: [['sync_lifecycle', 'Sincronizar ciclo da cobrança', 'checkbox'], ['sync_manual_settlement', 'Sincronizar recebimento externo', 'checkbox'], ['cash_settlement_method', 'Quitação integral em dinheiro', 'cash']] },
                { title: 'Conciliação periódica', fields: [
                        ['periodic_reconciliation_enabled', 'Consultar cobranças automaticamente nesta conta', 'checkbox'],
                        ['settled_review_days', 'Revisar recebimentos dos últimos dias (0 desativa)', 'integer', '0', '365'],
                        ['reconciliation_batch_size', 'Máximo de cobranças por execução nesta escola', 'integer', '1', '100']
                    ] },
                { title: 'Antecipação', fields: [['card_anticipation_mode', 'Modalidade', 'anticipation'], ['card_anticipation_manual_rate_1', 'Manual à vista (%)', 'percent'], ['card_anticipation_manual_rate_installments', 'Manual parcelada (%)', 'percent'], ['card_anticipation_automatic_rate_1', 'Automática à vista (%)', 'percent'], ['card_anticipation_automatic_rate_installments', 'Automática parcelada (%)', 'percent'], ['card_anticipation_first_days', 'Prazo inicial (dias)', 'integer']] },
            ];
            const choices = { cash: { receive_in_cash: 'Confirmar recebimento em dinheiro no Asaas', cancel: 'Cancelar via em aberto no Asaas' }, discount: { FIXED: 'Valor fixo (R$)', PERCENTAGE: 'Percentual (%)' }, payer: { absorb: 'Absorvidas pela instituição', customer: 'Repassadas ao pagador' }, fixed: { charge: 'Cobrança', installment: 'Parcela' }, anticipation: { none: 'Sem antecipação', manual: 'Manual', automatic: 'Automática' } };
            async function loadPolicy() { s.policy = await PigeAPI.request(base + '/settings'); }
            function savePolicy() {
                return run(async () => {
                    if (!manage() || !s.policy?.version)
                        return;
                    const saved = await PigeAPI.request(base + '/settings', { method: 'PUT', body: JSON.stringify({ version: s.policy.version, settings: s.policy.settings }) });
                    s.policy = saved;
                    if (s.settings && saved.version)
                        s.settings.version = saved.version;
                    s.notice = 'Política bancária salva.';
                });
            }
            function adjust() {
                return run(async () => {
                    if (!props.charge || !write())
                        return;
                    const body = { version: props.charge.version, amount: s.adjustAmount, due_on: s.adjustDate, description: s.adjustDescription, reason: s.adjustReason.trim() };
                    if (!await confirmBankAction('Enviar os novos dados desta cobrança ao Asaas?', 'Alterar cobrança no Asaas', 'Enviar alteração', write))
                        return;
                    const result = await PigeAPI.post(base + '/charges/' + enc(props.charge.id) + '/adjust', { ...body, client_key: intent('adjust:' + JSON.stringify(body)) });
                    feedback(result.status, 'Ajuste da cobrança');
                    if (live)
                        ctx.emit('changed');
                });
            }
            function settlement(action) {
                return run(async () => {
                    if (!write() || !props.charge)
                        return;
                    const cash = action === 'cash-receipt';
                    const body = { version: props.charge.version, reason: cash ? s.cashReason : s.reactivateReason };
                    if (cash) {
                        body.amount = s.cashAmount;
                        body.paid_on = s.cashDate;
                        body.reference = s.cashReference;
                    }
                    const confirmation = cash ? 'Registrar recebimento externo de ' + display(s.cashAmount, 'money') + ' nesta cobrança?' : 'Solicitar a reativação desta cobrança no Asaas?';
                    if (!await confirmBankAction(confirmation, cash ? 'Registrar recebimento externo' : 'Reativar cobrança', cash ? 'Registrar recebimento' : 'Solicitar reativação', write))
                        return;
                    body.client_key = intent(action + ':' + JSON.stringify(body));
                    const result = await PigeAPI.post(base + '/charges/' + enc(props.charge.id) + '/' + action, body);
                    feedback(result.status, cash ? 'Recebimento externo' : 'Reativação');
                    if (live)
                        ctx.emit('changed');
                });
            }
            function simulate() {
                return run(async () => {
                    if (!props.charge)
                        return;
                    s.quote = null;
                    s.quote = await PigeAPI.post(base + '/quote', { amount: props.charge.amount, installments: s.quoteCount, recurring: s.quoteRecurring, ...(s.brand ? { brand: s.brand } : {}) });
                });
            }
            async function initialize() {
                s.loaded = false;
                if (props.mode === 'reports' && can('asaas.reports.read')) {
                    const data = await PigeAPI.request(base + '/reports/catalog');
                    if (!live)
                        return;
                    s.catalog = data.items;
                    s.canExport = data.can_export;
                    s.reportId = s.catalog.find(x => x.id === 'statement')?.id || s.catalog[0]?.id || '';
                    resetReport();
                }
                else if (props.mode === 'monitor')
                    await loadMonitor(1, true);
                else if (props.mode === 'settings' && manage())
                    await Promise.all([loadSettings(), loadPolicy()]);
                else if (props.mode === 'charge' && s.chargeTab === 'history')
                    await loadOperations();
                else if (props.mode === 'pix' || (props.mode === 'charge' && s.chargeTab === 'pix'))
                    await loadMandates();
                else if (props.mode === 'cards' || (props.mode === 'charge' && s.chargeTab === 'cards'))
                    await loadCards();
                if (live)
                    s.loaded = true;
            }
            function chargeTab(tab) { return run(async () => { s.chargeTab = tab; s.comparison = null; s.op = null; await initialize(); }); }
            const refundable = () => Boolean(props.charge?.remote_payment_id && props.charge.collection_mode === 'provider' && ['PIX', 'CREDIT_CARD'].includes(props.charge.billing_type) && ['received', 'confirmed', 'partially_refunded'].includes(props.charge.status));
            if (props.mode === 'charge') {
                s.refundAmount = props.charge?.amount || '';
                s.chargeTab = props.charge?.collection_mode === 'manual' ? 'cards' : 'review';
            }
            Vue.onMounted(() => { void run(initialize); });
            return { props, s, can, unpaid, loadOperations, verifyOp, cardReceipt, cardRefundLimit, openCardRefund, refundCard, policyGroups, choices, savePolicy, adjust, settlement, simulate, write, manage, report, groups, initialize, resetReport, consult, exportReport, display, label, checkoutLink, run, loadMonitor, inspectOp, compare, reconcile, diagnostics, cardModes, frequencies, loadCards, createCard, updateCard, loadMandates, pixAction, saveSettings, chargeTab, refundable, refund };
        }
    };
})(PigeAsaas || (PigeAsaas = {}));
var PigeExpansion;
(function (PigeExpansion) {
    PigeExpansion.hasUnsavedChanges = () => false;
    const defaultGuardianInstructions = "Leia atentamente antes de iniciar a inscrição.\n\n1. Preencha os dados do aluno e do responsável exatamente como constam nos documentos oficiais.\n2. Informe e-mail e telefone atualizados, pois a instituição poderá utilizá-los para comunicações sobre a inscrição e a matrícula.\n3. Envie somente os documentos solicitados. Ao fotografar, enquadre o documento inteiro, com boa iluminação, sem reflexos e com os dados legíveis.\n4. Quando o sistema sugerir dados a partir da leitura de um documento, confira as informações antes de aplicá-las ao cadastro.\n5. Revise todos os dados antes de enviar a inscrição. Informações incompletas ou divergentes poderão exigir correção ou nova documentação.\n6. A inscrição online não garante vaga nem matrícula. A efetivação depende da análise da instituição, da disponibilidade de vaga e do cumprimento das etapas definidas para este processo.\n7. Acompanhe o andamento pelo Portal dos responsáveis e observe as mensagens, solicitações de ajuste, prazos e documentos pendentes.\n8. Em caso de dúvida ou dificuldade, entre em contato diretamente com a instituição pelos canais oficiais.";
    const defaultPrivacyNotice = "A instituição é responsável pelo tratamento dos dados pessoais informados neste processo de inscrição e matrícula.\n\nOs dados do aluno e de seus responsáveis serão utilizados para receber e analisar a inscrição, conferir documentos, manter contato com a família, organizar o atendimento escolar, preparar e efetivar a matrícula quando aprovada, cumprir obrigações legais e regulatórias e proteger a segurança do processo.\n\nPoderão ser tratados dados de identificação, contato, endereço, informações acadêmicas e documentos necessários à inscrição. Dados pessoais sensíveis somente deverão ser solicitados e utilizados quando forem necessários ao atendimento educacional, à segurança, à acessibilidade, ao cumprimento de obrigação legal ou à proteção dos direitos do aluno, sempre considerando o seu melhor interesse.\n\nA instituição poderá utilizar prestadores indispensáveis à operação do serviço, como hospedagem, armazenamento, comunicação, meios de pagamento e suporte técnico, observando medidas de segurança e confidencialidade. Dados também poderão ser fornecidos a autoridades públicas quando houver obrigação legal ou determinação válida. Os dados não serão comercializados.\n\nAs informações serão mantidas pelo período necessário à análise da inscrição, à execução da relação escolar, ao cumprimento de obrigações legais e à preservação de direitos. Registros que não precisem mais ser mantidos deverão seguir a política de retenção da instituição.\n\nO responsável poderá solicitar à instituição informações sobre o tratamento, correção de dados inexatos e o exercício dos demais direitos aplicáveis previstos na legislação de proteção de dados, pelos canais oficiais de atendimento da escola.\n\nA instituição adota medidas técnicas e administrativas para proteger os dados contra acessos não autorizados, perda, alteração ou divulgação indevida. O envio de dados pela internet, entretanto, exige também que o responsável proteja suas credenciais de acesso e utilize dispositivos confiáveis.\n\nAutorizações opcionais, como o recebimento de comunicações por WhatsApp, devem ser apresentadas separadamente e podem ser alteradas conforme as opções disponibilizadas pela instituição.\n\nAo prosseguir, o responsável declara que leu este aviso e que as informações fornecidas são verdadeiras, sem que essa ciência substitua bases legais específicas exigidas para cada atividade de tratamento.";
    const emptyCampaign = () => ({ fee_enabled: false, fee_amount: '', fee_billing_type: 'PIX', fee_connection_id: '', fee_due_days: 3, academic_year_id: '', id: '', version: 1, slug: '', title: '', instructions: defaultGuardianInstructions, privacy_notice: defaultPrivacyNotice, terms_version: '1', class_group_ids: [], opens_on: new Date().toISOString().slice(0, 10), closes_on: '', active: false, show_student_portal_button: true, require_verified_contact: true, require_documents: false, require_payment_before_enrollment: false, payment_reservation_hours: null, contract_template_id: '' });
    const connectConfig = () => ({ base_url: '', instance: '', send_text_path: '', connection_state_path: '', api_key_header: 'apikey', auth_scheme: '', number_field: 'number', text_field: 'text', message_id_path: 'key.id', contract_confirmed: false });
    PigeExpansion.component = { get components() { return { 'asaas-panel': PigeAsaas.component, 'contract-value-field': PigeContractFields.component, 'signing-panel': PigeSigning.component }; }, props: ['schoolId', 'page', 'permissions', 'role'], emits: ['view-student', 'workshop-campaigns'], render: PigeRenders.expansion, setup(props, context) {
            const s = Vue.reactive({
                bankApplied: '', bankFiltersOpen: false,
                bankTab: props.permissions.includes('banking.read') ? 'charges' : props.permissions.includes('asaas.reports.read') ? 'reports' : 'monitor', identificationFooter: false, confirmFrozenWithoutValues: false, bridgeConfig: { enabled: false, base_url: '', issuer_id: '', account_id: '', environment: 'sandbox' }, bridgeSecret: '', bridgeMessage: '', bridgeCharge: '', bridgeClient: '', bridgeInvoice: '', bridgePayer: '', bridgeBilling: 'PIX', bridgeProvider: 'asaas', bridgeBB: { payer_address: '', payer_district: '', payer_zip: '', payer_city: '', payer_state: '', species: '', acceptance: '' }, bridgeRecovery: {}, bridgeExternal: [], bridgeRequests: [], readiness: null, busy: false, error: '', notice: '', q: '', status: '', page: 1, total: 0, tab: 'queue', rows: [], selected: null, campaigns: [], campaignForm: emptyCampaign(), feeAccounts: [], feeAccountsError: false, editingCampaign: false, groups: [], campaignYears: [], campaignUnits: [], admissionStage: 'documents', contractDraftKey: '', contractDraftVersion: 0, contractDraftIssueRevision: 1, contractDraftDirty: false, finalReadiness: null, contractTargetId: '', contractChangeReason: '', admissionReopenReason: '', contractReopenReason: '', contractTemplates: [], contractFields: [], contractPreview: null, contractValues: {}, contractPreviewStale: false, counts: {}, reason: '', action: 'review', identity: false, existingStudent: '', existingGuardian: '', financialPerson: '', eligiblePayers: [], matchQ: '', studentMatchQ: '', guardianMatchQ: '', matchWarnings: [], matchNotice: '', matchError: '', matchTruncated: false, reviewPreset: '', studentMatches: [], guardianMatches: [], message: '', internal: false, charges: [], bankSummary: [], bankDueFrom: '', bankDueTo: '', bankingStatus: null, webhookEmail: '', showBankOperations: false, selectedCharge: null, bankEvents: [], receiptForm: { amount: '', paid_on: '', payment_method: 'cash', reference: '', client_key: PigeOnline.newId() }, bankReason: '', chargeOpen: false, chargeInitial: '', chargeForm: { admission_id: '', enrollment_id: '', amount: '', due_on: '', description: '', collection_mode: 'manual', billing_type: 'MANUAL', client_key: PigeOnline.newId(), installment_count: 1, use_recurring_card: false, required_for_enrollment: false }, enrollmentQ: '', enrollmentMatches: [], connections: [], jobs: [], jobTotal: 0, jobPage: 1, jobStatus: '', provider: 'asaas', connectionForm: { version: undefined, enabled: false, environment: 'sandbox', api_key: '', webhook_token: '', config: connectConfig() }, editingConnection: false, connect: { configured: false, base_url: '', api_key_configured: false, instance_prefix: 'PG360', host_policy: 'base_url', effective_host: '' }, connectInstances: [], connectTab: 'instances', connectInstanceOpen: '', connectRemote: [], connectInventoryLoaded: false, connectAdoptName: '', connectLegacyReview: false, connectLegacyReason: '', connectUnits: [], connectJobs: [], connectJobTotal: 0, connectJobPage: 1, connectJobStatus: '', connectLabel: '', connectPrimary: false, connectCreatePhone: '', connectPhoneDrafts: {}, connectOperation: { instanceId: '', kind: '' }, connectQr: { instanceId: '', base64: '', code: '', pairingCode: '', pending: false, connected: false, kind: '' }
            });
            let active = true;
            let initialCampaign = emptyCampaign();
            const campaignDirty = () => s.editingCampaign && JSON.stringify(initialCampaign) !== JSON.stringify(s.campaignForm);
            const draftDirty = () => s.contractDraftDirty || campaignDirty();
            if (props.page === 'online')
                PigeExpansion.hasUnsavedChanges = draftDirty;
            const base = () => '/schools/' + props.schoolId;
            const can = (p) => props.permissions.includes(p);
            const str = (v) => v == null ? '' : String(v);
            async function run(action) { if (s.busy)
                return; s.busy = true; s.error = ''; s.notice = ''; try {
                await action();
            }
            catch (e) {
                s.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                s.busy = false;
            } }
            function campaignYearId() { return s.campaignForm.academic_year_id; }
            const previousGroups = new Map();
            let selectedYear = '';
            function changeCampaignYear() {
                const form = s.campaignForm;
                previousGroups.set(selectedYear, form.class_group_ids.slice());
                selectedYear = campaignYearId();
                form.class_group_ids = previousGroups.get(selectedYear)?.slice() || [];
                admissions.groupSearch = '';
                admissions.groupError = '';
                // Um contrato incompatível precisa de uma decisão explícita, nunca desvinculá-lo ao mudar o ano.
                s.error = '';
            }
            function isSigningContract(template) {
                return template.active && template.require_signature &&
                    template.kind.split('_').some(part => ['contract', 'contracts', 'contrato', 'contratos'].includes(part));
            }
            function eligibleContractTemplates() {
                const { academic_year_id, opens_on, closes_on } = s.campaignForm;
                return s.contractTemplates.filter(template => isSigningContract(template) &&
                    (!academic_year_id || !template.academic_year_id || template.academic_year_id === academic_year_id) &&
                    (!closes_on || !template.valid_from || template.valid_from <= closes_on) &&
                    (!opens_on || !template.valid_until || template.valid_until >= opens_on));
            }
            function templateName(id) { return s.contractTemplates.find(template => template.id === id)?.name || (id ? 'Modelo vinculado' : 'Nenhum contrato obrigatório'); }
            function selectedContractVersion() { return Number(s.selected?.contract_template_version || s.selected?.contract?.template_version || 0); }
            function canChangeContract() { return ['admin', 'direction'].includes(props.role || '') && can('admissions.write') && can('documents.generate') && can('documents.read') && s.selected?.status === 'approved' && (s.selected.contract_correction_open || ['draft', 'cancelled'].includes(s.selected.enrollment?.status || '')); }
            function canReopenAdmission() {
                const admission = s.selected;
                return Boolean(admission && can('admissions.write') && (['rejected', 'withdrawn'].includes(admission.status) ||
                    (admission.status === 'enrolled' && ['admin', 'direction'].includes(props.role || '') && can('enrollments.write'))));
            }
            function canReopenAdmissionContract() {
                return Boolean(s.selected?.contract.issued_document_id && ['approved', 'enrolled'].includes(s.selected.status) &&
                    ['admin', 'direction'].includes(props.role || '') && can('admissions.write') && can('documents.generate') && can('documents.read'));
            }
            async function reopenAdmission(contract = false) {
                await run(async () => {
                    const admission = s.selected;
                    if (!admission || !(contract ? canReopenAdmissionContract() : canReopenAdmission()))
                        return;
                    const reason = (contract ? s.contractReopenReason : s.admissionReopenReason).trim();
                    if (reason.length < 3 || reason.length > 1000)
                        throw new Error('Informe o motivo da reabertura entre 3 e 1000 caracteres.');
                    const message = contract
                        ? 'O contrato voltará ao preenchimento. A via anterior e suas assinaturas ficarão preservadas no histórico. A via corrigida deverá ser assinada novamente.'
                        : admission.status === 'enrolled'
                            ? 'A inscrição voltará à preparação para correção. A matrícula, a vaga e as cobranças existentes serão preservadas.'
                            : 'A inscrição voltará para correção e reenvio no portal, mantendo os dados e o histórico do atendimento.';
                    if (!await PigeDialogs.confirm(message, { title: contract ? 'Reabrir contrato?' : 'Reabrir inscrição?', confirmLabel: contract ? 'Reabrir contrato' : 'Reabrir inscrição', cancelLabel: 'Voltar' }))
                        return;
                    if (!active || s.selected?.id !== admission.id || s.selected.version !== admission.version)
                        return;
                    const updated = await PigeAPI.post(base() + '/admissions/' + admission.id + (contract ? '/contract-reopen' : '/reopen'), { version: admission.version, reason });
                    if (!active)
                        return;
                    if (!await openAdmission(admission.id, updated, true))
                        return;
                    s.admissionReopenReason = '';
                    s.contractReopenReason = '';
                    s.reason = '';
                    s.contractPreview = null;
                    s.contractValues = {};
                    s.contractDraftKey = '';
                    s.contractDraftVersion = 0;
                    s.contractDraftIssueRevision = updated.contract?.issue_revision || 1;
                    s.contractDraftDirty = false;
                    s.contractPreviewStale = false;
                    s.admissionStage = contract ? 'contract' : updated.contract_correction_open ? (updated.contract?.required ? 'contract' : 'registry') : 'documents';
                    await queue();
                    s.notice = contract ? 'Contrato reaberto. Prepare o rascunho, corrija os dados e emita a nova via. O histórico anterior foi preservado.' : updated.contract_correction_open ? 'Inscrição reaberta para correção. A matrícula e as cobranças foram preservadas.' : 'Inscrição reaberta. O responsável pode corrigir os dados e reenviar pelo portal.';
                });
            }
            function admissionContractTemplates() { const year = s.selected?.contract.academic_year_id; const today = s.readiness?.server_date || new Date().toISOString().slice(0, 10); return s.contractTemplates.filter(t => isSigningContract(t) && (!t.academic_year_id || t.academic_year_id === year) && (!t.valid_from || t.valid_from <= today) && (!t.valid_until || t.valid_until >= today)); }
            function contractChoiceChanged() { const target = admissionContractTemplates().find(t => t.id === s.contractTargetId); return Boolean(target && (target.id !== s.selected?.contract.template_id || target.version !== selectedContractVersion())); }
            async function reloadContractTemplates() {
                await run(async () => {
                    const admission = s.selected;
                    if (!admission)
                        return;
                    s.contractTemplates = (await PigeAPI.request(base() + '/document-templates?include_inactive=true')).items;
                    const fresh = await PigeAPI.request(base() + '/admissions/' + admission.id);
                    if (!active)
                        return;
                    if (contractChanged(admission, fresh)) {
                        if (!await openAdmission(admission.id, fresh))
                            return;
                    }
                    else {
                        s.selected = fresh;
                    }
                    s.notice = 'Modelos e revisões atualizados. Confira a seleção antes de aplicar.';
                });
            }
            async function changeContract(templateId, revision, reason) {
                const a = s.selected;
                if (!a)
                    return;
                if (reason.trim().length < 10)
                    throw new Error('Informe uma justificativa de pelo menos 10 caracteres para a alteração do contrato.');
                if (s.contractDraftDirty && !await PigeDialogs.confirm('Os preenchimentos ainda não salvos na revisão atual serão descartados.', { title: 'Trocar a revisão do contrato?', confirmLabel: 'Trocar revisão', cancelLabel: 'Continuar editando', destructive: true }))
                    return;
                if (!active)
                    return;
                await PigeAPI.post(base() + '/admissions/' + a.id + '/contract-revision', { version: a.version, template_id: templateId, template_version: revision, reason: reason.trim() });
                if (!active)
                    return;
                await openAdmission(a.id, undefined, true);
                const settings = document.querySelector('.admission-model-settings');
                if (settings)
                    settings.open = false;
                s.reason = '';
                s.notice = 'Nova revisão vinculada. Prepare e emita a via corrigida; a família deverá assinar novamente. O histórico anterior foi preservado.';
            }
            async function applyContractChoice() { await run(async () => { const target = admissionContractTemplates().find(t => t.id === s.contractTargetId); if (!target)
                throw new Error('Selecione um modelo de contrato ativo e compatível com esta matrícula.'); await changeContract(target.id, target.version, s.contractChangeReason); }); }
            const contractHistoryPolicy = Vue.reactive({ value: null });
            async function loadContractHistoryPolicy() { await run(async () => { contractHistoryPolicy.value = await PigeAPI.request(base() + '/contract-history/policy'); }); }
            async function setContractHistoryPolicy(allow) { if (!contractHistoryPolicy.value?.can_manage)
                return; await run(async () => { contractHistoryPolicy.value = await PigeAPI.request(base() + '/contract-history/policy', { method: 'PUT', body: JSON.stringify({ allow_removal: allow }) }); }); }
            async function removeContractHistory(id) {
                await run(async () => {
                    const a = s.selected;
                    if (!a || !contractHistoryPolicy.value?.can_manage || !contractHistoryPolicy.value.allow_removal)
                        return;
                    const reason = await PigeDialogs.prompt('Justifique a retirada desta via sem assinatura. O registro de auditoria será preservado.', { title: 'Retirar via do histórico?', confirmLabel: 'Retirar via', inputLabel: 'Justificativa da retirada', minLength: 10, maxLength: 1000, destructive: true });
                    if (reason === null || !active)
                        return;
                    await PigeAPI.post(base() + '/admissions/' + a.id + '/issued/' + id + '/remove-history', { reason: reason.trim() });
                    await openAdmission(a.id);
                    s.notice = 'Via retirada do histórico operacional. A auditoria foi preservada.';
                });
            }
            async function downloadContractHistory(id) { await run(async () => { const details = await PigeAPI.request(base() + '/issued-documents/' + id + '/signatures'); await PigeAPI.download(base() + '/files/' + details.file_id + '/download', 'contrato-historico.pdf'); }); }
            function contractStatus(status) { return { awaiting_school: 'Aguardando emissão pela escola', company_signed: 'Assinado pela escola · aguardando responsável', pending_validation: 'Assinatura do responsável em revisão', verified: 'Assinatura conferida', rejected: 'Devolvido para correção', unsigned: 'Sem assinatura' }[str(status)] || str(status) || '—'; }
            function contractPreviewKeys() { const preview = s.contractPreview; return preview ? Array.from(new Set([...Object.keys(preview.variables || {}), ...(preview.missing_fields || [])])) : []; }
            function contractFieldLabel(key) { return s.contractFields.find(field => field.key === key)?.label || key; }
            function contractValue(key) { return Object.prototype.hasOwnProperty.call(s.contractValues, key) ? s.contractValues[key] : str(s.contractPreview?.variables?.[key]); }
            function contractAutomatic(key) { return contractFieldMeta(key).automatic; }
            function setContractValue(key, event) { setContractFieldValue(key, event.target.value); }
            function setContractFieldValue(key, value) { s.confirmFrozenWithoutValues = false; s.contractValues[key] = value; s.contractPreviewStale = true; s.contractDraftDirty = true; }
            function contractFieldMeta(key) { return PigeContractFields.meta(s.contractPreview, key, contractFieldLabel(key)); }
            function contractGroupKeys(group, automatic = false) { return contractPreviewKeys().filter(key => PigeContractFields.group(key) === group && contractAutomatic(key) === automatic); }
            async function refreshEnrollmentReadiness() { if (!s.selected)
                return; s.finalReadiness = await PigeAPI.request(base() + '/admissions/' + s.selected.id + '/readiness'); }
            async function reloadContractRegistry() { await run(async () => { const a = s.selected; if (!a?.enrollment_id || !a.contract?.template_id)
                return; const data = { enrollment_id: a.enrollment_id, template_version: selectedContractVersion(), issue_revision: s.contractDraftIssueRevision }; const fresh = await PigeAPI.post(base() + '/document-templates/' + a.contract.template_id + '/preview', data); s.contractValues = Object.fromEntries(Object.entries(s.contractValues).filter(([key]) => !fresh.field_meta?.[key]?.automatic)); s.contractPreview = await PigeAPI.post(base() + '/document-templates/' + a.contract.template_id + '/preview', { ...data, values: s.contractValues }); s.contractPreviewStale = false; s.contractDraftDirty = true; s.notice = 'Dados cadastrais atualizados; campos manuais preservados. Salve o rascunho.'; }); }
            async function closeAdmission() {
                await run(async () => {
                    if (s.contractDraftDirty && !await PigeDialogs.confirm('Os preenchimentos do contrato ainda não salvos serão descartados ao voltar à fila.', { title: 'Voltar à fila de inscrições?', confirmLabel: 'Descartar e voltar', cancelLabel: 'Continuar editando', destructive: true }))
                        return;
                    if (!active)
                        return;
                    s.selected = null;
                    s.contractDraftDirty = false;
                    s.contractDraftKey = '';
                });
            }
            function revealAdmissions(selector) {
                void Vue.nextTick(() => {
                    if (!active)
                        return;
                    const target = document.querySelector('.admissions-page ' + selector);
                    if (!target || !target.getClientRects().length)
                        return;
                    target.focus({ preventScroll: true });
                    target.scrollIntoView({ block: 'start', inline: 'nearest' });
                });
            }
            async function selectAdmissionsTab(tab) {
                if (s.selected)
                    await closeAdmission();
                if (!active || s.selected || s.editingCampaign || s.busy)
                    return;
                s.tab = tab;
                revealAdmissions('.admissions-tabs button[aria-pressed=true]');
            }
            function openStudentRegistry() { if (!s.selected?.student_id)
                return; if (s.contractDraftDirty) {
                s.error = 'Salve o rascunho do contrato antes de abrir o cadastro.';
                return;
            } context?.emit('view-student', s.selected.student_id); }
            async function refreshAdmissionStatus() { await run(async () => { if (s.selected)
                await openAdmission(s.selected.id); }); }
            function showReadinessStage(stage) { s.admissionStage = ['registry', 'documents', 'contract', 'finalize'].includes(stage) ? stage : 'finalize'; if (stage === 'charges') {
                const target = document.getElementById('admission-charges');
                if (target) {
                    target.open = true;
                    revealAdmissions('#admission-charges summary');
                }
            }
            else
                revealAdmissions('.admission-stage-nav button[aria-current=step]'); }
            async function loadContractDraft(templateId, version, enrollmentId) { const key = templateId + ':' + version + ':' + enrollmentId + ':' + (s.selected?.contract.issue_revision || 1); if (s.contractDraftKey === key)
                return; const draft = await PigeAPI.request(base() + '/document-templates/' + templateId + '/preparation?enrollment_id=' + enrollmentId + '&template_version=' + version); s.contractValues = draft.values || {}; s.contractDraftVersion = draft.version; s.contractDraftIssueRevision = draft.issue_revision || 1; s.contractDraftKey = key; s.contractDraftDirty = false; }
            async function saveContractDraft() { await run(async () => { const a = s.selected; if (!a?.enrollment_id || !a.contract?.template_id)
                return; const result = await PigeAPI.request(base() + '/document-templates/' + a.contract.template_id + '/preparation', { method: 'PUT', body: JSON.stringify({ enrollment_id: a.enrollment_id, template_version: selectedContractVersion(), issue_revision: s.contractDraftIssueRevision, version: s.contractDraftVersion, values: s.contractValues }) }); s.contractDraftVersion = result.version; s.contractDraftDirty = false; s.notice = 'Rascunho salvo nesta matrícula e revisão. Você pode retomar o preenchimento.'; }); }
            async function previewFrozenContract() {
                await run(async () => {
                    const admission = s.selected, templateId = admission?.contract?.template_id || admission?.contract_template_id, version = selectedContractVersion();
                    if (!admission?.enrollment_id || !templateId || !version)
                        throw new Error('Contrato congelado ou matrícula da inscrição não encontrados.');
                    await loadContractDraft(templateId, version, admission.enrollment_id);
                    s.confirmFrozenWithoutValues = false;
                    s.contractPreview = await PigeAPI.post(base() + '/document-templates/' + templateId + '/preview', { enrollment_id: admission.enrollment_id, template_version: version, issue_revision: s.contractDraftIssueRevision, values: s.contractValues });
                    s.contractPreviewStale = false;
                });
            }
            async function previewFrozenPdf() {
                await run(async () => {
                    const admission = s.selected, templateId = admission?.contract?.template_id || admission?.contract_template_id, version = selectedContractVersion();
                    if (!admission?.enrollment_id || !templateId || !version)
                        throw new Error('Contrato congelado ou matrícula não encontrados.');
                    await PigeAPI.downloadPost(base() + '/document-templates/' + templateId + '/preview.pdf', { enrollment_id: admission.enrollment_id, template_version: version, issue_revision: s.contractDraftIssueRevision, values: s.contractValues, identification_footer: s.identificationFooter }, 'previa-contrato-' + admission.number + '.pdf');
                });
            }
            async function issueFrozenContract(notifyFamily = false) {
                await run(async () => {
                    const admission = s.selected, templateId = admission?.contract?.template_id || admission?.contract_template_id, version = selectedContractVersion();
                    if (!admission?.enrollment_id || !templateId || !version || !s.contractPreview || s.contractPreviewStale || s.contractPreview.missing_fields.length)
                        throw new Error('Revise a prévia e preencha todos os campos antes de emitir.');
                    if (s.contractPreview.financial_review?.without_values && !s.confirmFrozenWithoutValues)
                        throw new Error('Confirme a emissão sem valores informados ou volte à prévia.');
                    await PigeAPI.post(base() + '/document-templates/' + templateId + '/issue', { enrollment_id: admission.enrollment_id, template_version: version, issue_revision: s.contractDraftIssueRevision, values: s.contractValues, identification_footer: s.identificationFooter, confirm_without_values: s.confirmFrozenWithoutValues, notify_family: notifyFamily });
                    s.confirmFrozenWithoutValues = false;
                    await openAdmission(admission.id);
                    await queue();
                    s.notice = admission.contract.signing_order === 'applicant_first' ? 'Contrato emitido da revisão aprovada. A família pode baixar, assinar fora da aplicação e devolver o PDF. A instituição assina por último na efetivação.' : 'Contrato emitido e assinado pela escola conforme o fluxo histórico. A família pode baixar essa via para adicionar sua assinatura.';
                });
            }
            async function notifyFrozenContract() {
                await run(async () => {
                    const admission = s.selected, documentId = admission?.contract.issued_document_id;
                    if (!admission || !documentId || !can('admissions.write') || !can('documents.generate'))
                        return;
                    if (!await PigeDialogs.confirm('Registrar um aviso sobre a via atual do contrato, sem emitir outro PDF?', { title: 'Notificar família', confirmLabel: 'Notificar', cancelLabel: 'Voltar' }))
                        return;
                    if (!active || s.selected?.id !== admission.id || s.selected?.contract.issued_document_id !== documentId)
                        return;
                    const result = await PigeAPI.post(base() + '/issued-documents/' + documentId + '/notify-family', {});
                    await openAdmission(admission.id);
                    s.notice = result.replayed ? 'O aviso desta via já estava registrado.' : 'Aviso registrado para a família.';
                });
            }
            async function downloadSignedContract() {
                await run(async () => {
                    const documentId = s.selected?.contract?.issued_document_id;
                    if (!documentId)
                        throw new Error('Contrato ainda não emitido.');
                    const details = await PigeAPI.request(base() + '/issued-documents/' + documentId + '/signatures');
                    await PigeAPI.download(base() + '/files/' + details.file_id + '/download', 'contrato-matricula.pdf');
                });
            }
            const emptyFilters = () => ({ q: '', status: '', campaign_id: '', academic_year_id: '', unit_id: '' });
            const admissions = Vue.reactive({
                filter: emptyFilters(), applied: emptyFilters(), loaded: false, summaryLoaded: false, pageSize: 30,
                groupSearch: '', groupError: '', campaignSearch: '', feeLoading: false
            });
            const queueShortcuts = [
                { status: 'submitted', label: 'Enviadas' }, { status: 'under_review', label: 'Em análise' },
                { status: 'changes_requested', label: 'Correções' }, { status: 'waitlisted', label: 'Lista de espera' },
                { status: 'approved', label: 'Aprovadas' }, { status: 'enrolled', label: 'Efetivadas' }
            ];
            const filterPending = () => JSON.stringify(admissions.filter) !== JSON.stringify(admissions.applied);
            const filterActive = () => Object.values(admissions.applied).some(Boolean);
            async function queue(page = s.page, filters = admissions.applied) {
                const query = { ...filters, q: filters.q.trim() };
                async function requestPage(number) {
                    const params = new URLSearchParams({ page: String(number) });
                    for (const [key, value] of Object.entries(query))
                        if (value)
                            params.set(key, value);
                    return PigeAPI.request(base() + '/admissions?' + params);
                }
                const [first, summary] = await Promise.all([
                    requestPage(page),
                    PigeAPI.request(base() + '/admissions-summary').catch(() => null)
                ]);
                // A última inscrição da página pode ter saído da fila após análise.
                const lastPage = Math.max(1, Math.ceil(first.total / (first.page_size || 30)));
                const result = page > lastPage ? await requestPage(lastPage) : first;
                if (!active)
                    return;
                s.page = result.page || Math.min(page, lastPage);
                s.rows = result.items;
                s.total = result.total;
                admissions.pageSize = result.page_size || 30;
                admissions.loaded = true;
                admissions.applied = query;
                admissions.summaryLoaded = Boolean(summary);
                s.counts = summary?.counts || {};
            }
            async function searchAdmissions(changes = {}) {
                await run(async () => {
                    const filters = { ...admissions.filter, ...changes };
                    await queue(1, filters);
                    admissions.filter = { ...admissions.applied };
                    s.tab = 'queue';
                });
            }
            function filterStatus(status) {
                return searchAdmissions({ status: admissions.applied.status === status ? '' : status });
            }
            async function campaignQueue(id) {
                await searchAdmissions({ ...emptyFilters(), campaign_id: id });
                if (s.tab === 'queue')
                    revealAdmissions('.admissions-tabs button[aria-pressed=true]');
            }
            async function queuePage(offset) {
                await run(() => queue(s.page + offset));
                if (!s.error)
                    revealAdmissions('.admissions-queue .x-record');
            }
            function availability(campaignId) {
                const item = s.readiness?.campaigns.find(c => c.id === campaignId);
                if (!item)
                    return 'Disponibilidade não verificada';
                if (item.ready)
                    return 'Recebendo inscrições';
                const reasons = {
                    not_published: 'Não publicado', not_started: 'Abertura futura', closed: 'Prazo encerrado',
                    no_active_groups: 'Sem turma ativa em ano letivo ativo', inactive_school: 'Unidade inativa'
                };
                return item.reasons.map(code => reasons[code] || 'Verifique o processo').join(' · ');
            }
            function bankTabs() {
                return [
                    { id: 'charges', label: 'Cobranças', permission: 'banking.read' },
                    { id: 'reports', label: 'Extrato e relatórios', permission: 'asaas.reports.read' },
                    { id: 'monitor', label: 'Monitoramento e conciliação', permission: 'asaas.monitor.read' },
                    { id: 'cards', label: 'Cartão e recorrências', permission: 'banking.read' },
                    { id: 'pix', label: 'Pix Automático', permission: 'banking.read' }
                ].filter(item => can(item.permission));
            }
            function bankFilters() { return new URLSearchParams({ q: s.q, status: s.status, ...(s.bankDueFrom ? { due_from: s.bankDueFrom } : {}), ...(s.bankDueTo ? { due_to: s.bankDueTo } : {}) }).toString(); }
            function bankFilterChanged() { return s.bankApplied !== bankFilters(); }
            async function clearBankFilters() {
                Object.assign(s, { q: '', status: '', bankDueFrom: '', bankDueTo: '' });
                await search();
            }
            async function bankHealth() { s.bankingStatus = await PigeAPI.request(base() + '/banking-status'); }
            async function bankList() {
                const filters = bankFilters();
                const page = filters === s.bankApplied ? s.page : 1;
                const [result, summary] = await Promise.all([
                    PigeAPI.request(base() + `/bank-charges?page=${page}&${filters}`),
                    PigeAPI.request(base() + '/bank-summary?' + filters)
                ]);
                s.page = page;
                s.bankApplied = filters;
                s.charges = result.items;
                s.total = result.total;
                s.bankSummary = summary.items;
            }
            function bankCards() {
                return [
                    { title: 'A receber', states: ['queued', 'pending', 'confirmed'] }, { title: 'Recebido', states: ['received', 'received_external'] },
                    { title: 'Em atraso', states: ['overdue'] }, { title: 'Exigem atenção', states: ['failed', 'uncertain', 'disputed', 'awaiting_review'] },
                ].map(card => { const items = s.bankSummary.filter(item => card.states.includes(item.status)); return { title: card.title, amount: (items.reduce((total, item) => total + Math.round(Number(item.amount) * 100), 0) / 100).toFixed(2), count: items.reduce((total, item) => total + item.count, 0) }; });
            }
            async function bankPeriod(months) { const today = new Date(), year = today.getFullYear(), month = today.getMonth(); const iso = (value) => [value.getFullYear(), String(value.getMonth() + 1).padStart(2, '0'), String(value.getDate()).padStart(2, '0')].join('-'); s.bankDueFrom = months ? iso(new Date(year, month - months + 1, 1)) : ''; s.bankDueTo = months ? iso(new Date(year, month + 1, 0)) : ''; s.page = 1; await run(bankList); }
            async function reconcileBank() {
                if (bankFilterChanged() || !s.total)
                    return;
                await run(async () => {
                    const result = await PigeAPI.post(base() + '/bank-charges/reconcile?' + s.bankApplied, { reason: 'Conciliação das cobranças selecionadas no painel financeiro.' });
                    await bankHealth();
                    s.notice = result.count ? result.message : 'Não há cobranças emitidas pendentes de conciliação neste filtro.';
                });
            }
            function bankError(code) { return { CRM_EXTERNAL_ISSUE_REQUIRES_REVIEW: 'Já existe uma tentativa de emissão pelo CRM. Confira a cobrança no canal de origem.', PROVIDER_HTTP_401: 'Chave da API inválida ou expirada.', PROVIDER_HTTP_403: 'A conta não autorizou esta operação.', PROVIDER_HTTP_400: 'O banco recusou os dados. Confira CPF, valor e vencimento.', PROVIDER_HTTP_429: 'O banco limitou as consultas. A próxima tentativa será programada.', PROVIDER_TIMEOUT: 'O banco demorou a responder. Confira a conciliação antes de reenviar.', PROVIDER_NETWORK_ERROR: 'Não foi possível comunicar com o banco.', API_KEY_MISSING: 'Cadastre a chave da conta bancária.', PAYMENT_POST_REQUIRES_RECONCILIATION: 'Confira a emissão no banco antes de tentar novamente.', CUSTOMER_POST_REQUIRES_RECONCILIATION: 'Confira o cadastro do pagador no banco antes de tentar novamente.', REMOTE_PAYMENT_NOT_FOUND: 'A cobrança ainda não foi localizada no banco.', BANK_VALUE_MISMATCH: 'O valor no banco diverge do lançamento. Confira a cobrança.', INTEGRATION_DISABLED: 'A integração bancária está desabilitada.', DUPLICATE_BANK_WEBHOOK: 'Há mais de um retorno com o mesmo endereço. Confira a configuração na conta.' }[code] || 'A operação precisa ser conferida pela administração.'; }
            function bankOperation(kind) { return { bank_issue: 'Emissão de cobrança', bank_sync: 'Conciliação', bank_cancel: 'Cancelamento', smtp_email: 'Envio de e-mail', connect_text: 'Mensagem WhatsApp' }[kind] || 'Operação da integração'; }
            async function activateBankWebhook() { await run(async () => { const result = await PigeAPI.post(base() + '/integrations/asaas/webhook', { email: s.webhookEmail }); if (!result.ok)
                throw new Error(result.message + (result.code ? ' ' + bankError(result.code) : '')); await refreshBankAccount(); s.notice = result.message; }); }
            async function jobs() { const result = await PigeAPI.request(base() + `/integration-jobs?category=banking&page=${s.jobPage}&status=${s.jobStatus}`); s.jobs = result.items; s.jobTotal = result.total; }
            const connectTabs = [{ id: 'instances', label: 'Instâncias' }, { id: 'add', label: 'Adicionar' }, { id: 'units', label: 'Unidades' }, { id: 'queue', label: 'Fila de mensagens' }];
            function connectStatus(value) { return { open: 'Conectada', connecting: 'Conectando', close: 'Desconectada', closed: 'Desconectada', created: 'Criada', unknown: 'Não informado' }[value] || PigeOnline.label(value); }
            function connectTabKeys(event) {
                const target = PigePortalTabs.keyTarget(event, connectTabs.map(tab => tab.id), s.connectTab);
                if (target) {
                    s.connectTab = target;
                    document.getElementById('connect-tab-' + target)?.focus();
                }
            }
            async function connectJobs(page = s.connectJobPage) {
                const result = await PigeAPI.request(base() + `/connect/jobs?page=${page}&status=${s.connectJobStatus}`);
                s.connectJobs = result.items;
                s.connectJobTotal = result.total;
                s.connectJobPage = page;
            }
            async function showConnectJobs(page = 1) { await run(() => connectJobs(page)); }
            async function connectLoad() { const result = await PigeAPI.request(base() + '/connect'); s.connect = result.config; s.connectInstances = result.items; s.connectUnits = result.units || []; s.connectLegacyReview = Boolean(result.legacy_binding_requires_review); for (const i of result.items) {
                s.connectPhoneDrafts[i.id] = i.phone || s.connectPhoneDrafts[i.id] || '';
            } await connectJobs(); }
            async function refreshConnectInventory() { const result = await PigeAPI.request(base() + '/connect/remote-instances'); s.connectRemote = result.items; s.connectInventoryLoaded = true; }
            async function connectInventory() { await run(async () => { await refreshConnectInventory(); s.notice = 'Inventário de instâncias do WhatsApp atualizado.'; }); }
            async function connectAdopt(remote) { await run(async () => { const result = await PigeAPI.post(base() + '/connect/instances/adopt', { instance_name: remote.name.trim(), primary: true }); await refreshConnectAfterOperation(result.instance); try {
                await refreshConnectInventory();
            }
            catch (e) {
                s.error = 'Instância vinculada, mas o inventário não pôde ser atualizado: ' + (e instanceof Error ? e.message : String(e));
            } s.connectAdoptName = ''; s.notice = 'Instância vinculada como preferencial desta instituição.'; }); }
            async function connectAdoptNamed() { if (!s.connectAdoptName.trim())
                return; await connectAdopt({ name: s.connectAdoptName }); }
            async function connectReleaseLegacy() {
                await run(async () => {
                    if (!s.connectLegacyReview)
                        return;
                    const reason = await PigeDialogs.prompt('Informe o motivo. Somente os vínculos desta instituição serão removidos. A instância e os vínculos de outras instituições serão preservados.', {
                        title: 'Desvincular a conexão anterior?', inputLabel: 'Motivo da desvinculação', initialValue: s.connectLegacyReason,
                        minLength: 5, maxLength: 1000, confirmLabel: 'Confirmar desvinculação', destructive: true
                    });
                    if (reason === null || !active)
                        return;
                    s.connectLegacyReason = reason;
                    await PigeAPI.post(base() + '/connect/legacy-bindings/release', { reason: reason.trim() });
                    s.connectLegacyReason = '';
                    await connectLoad();
                    s.notice = 'Vínculos anteriores desta instituição removidos. A instância e os vínculos de outras instituições foram preservados.';
                });
            }
            async function connectPrefer(instance) { await run(async () => { await PigeAPI.post(base() + '/connect/instances/' + instance.id + '/prefer', {}); await connectLoad(); s.notice = 'Instância definida como preferencial desta escola.'; }); }
            async function connectPreferUnit(unit, instanceId) { await run(async () => { await PigeAPI.post(base() + '/connect/unit-preference', { unit_id: unit.id, instance_id: instanceId }); await connectLoad(); s.notice = instanceId ? 'Preferência da unidade atualizada.' : 'A unidade voltou a usar a preferência da escola.'; }); }
            async function connectRestart(instance) { await run(async () => { await PigeAPI.post(base() + '/connect/instances/' + instance.id + '/restart', {}); await connectLoad(); s.notice = 'Reinício solicitado para a instância administrada pelo PIGE360.'; }); }
            function clearConnectQr(instanceId) { if (!instanceId || s.connectQr.instanceId === instanceId)
                s.connectQr = { instanceId: '', base64: '', code: '', pairingCode: '', pending: false, connected: false, kind: '' }; }
            function applyConnectQr(value, instanceId, kind) {
                const qr = value.qrcode && typeof value.qrcode === 'object' ? value.qrcode : value;
                const base64 = typeof qr.base64 === 'string' ? qr.base64 : '';
                s.connectQr = { instanceId, base64: /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(base64) ? base64 : base64.startsWith('data:') ? '' : base64 ? 'data:image/png;base64,' + base64 : '', code: typeof qr.code === 'string' ? qr.code : '', pairingCode: typeof qr.pairingCode === 'string' ? qr.pairingCode : '', pending: false, connected: Boolean(value.connected), kind };
                s.connectQr.pending = !s.connectQr.connected && (kind === 'pairing' ? !s.connectQr.pairingCode : kind === 'qr' ? !s.connectQr.base64 : !s.connectQr.base64 && !s.connectQr.code && !s.connectQr.pairingCode);
            }
            async function refreshConnectAfterOperation(instance) {
                if (instance) {
                    const index = s.connectInstances.findIndex(item => item.id === instance.id);
                    if (index < 0)
                        s.connectInstances.push(instance);
                    else
                        s.connectInstances[index] = instance;
                    s.connectPhoneDrafts[instance.id] = instance.phone || s.connectPhoneDrafts[instance.id] || '';
                }
                try {
                    await connectLoad();
                }
                catch (e) {
                    s.error = 'A operação foi concluída, mas não foi possível atualizar a lista: ' + (e instanceof Error ? e.message : String(e));
                }
            }
            async function connectCreate() {
                await run(async () => {
                    s.connectOperation = { instanceId: 'new', kind: 'create' };
                    try {
                        const result = await PigeAPI.post(base() + '/connect/instances', { label: s.connectLabel, phone: s.connectCreatePhone, primary: s.connectPrimary });
                        if (!result.instance?.id)
                            throw new Error('A instância foi criada, mas a resposta não trouxe seu identificador. Atualize a lista antes de tentar novamente.');
                        applyConnectQr(result, result.instance.id, 'create');
                        s.connectLabel = '';
                        s.connectCreatePhone = '';
                        s.connectPrimary = false;
                        await refreshConnectAfterOperation(result.instance);
                        s.notice = s.connectQr.connected ? 'Instância criada e conectada ao WhatsApp.' : s.connectQr.pending ? 'Instância criada. Gere o QR Code ou obtenha o código de pareamento para conectar o WhatsApp.' : 'Instância criada. Use o QR Code ou o código de pareamento exibido abaixo.';
                    }
                    finally {
                        s.connectOperation = { instanceId: '', kind: '' };
                    }
                });
            }
            async function connectSync(instance) { await run(async () => { const result = await PigeAPI.post(base() + '/connect/instances/' + instance.id + '/sync', {}); if (result.qrcode && (result.qrcode.base64 || result.qrcode.code || result.qrcode.pairingCode))
                applyConnectQr(result, instance.id, 'qr'); if (result.instance?.connection_state === 'open')
                clearConnectQr(instance.id); await refreshConnectAfterOperation(result.instance); s.notice = 'Estado da instância consultado.'; }); }
            async function connectQr(instance) {
                await run(async () => {
                    s.connectOperation = { instanceId: instance.id, kind: 'qr' };
                    clearConnectQr(instance.id);
                    try {
                        const result = await PigeAPI.post(base() + '/connect/instances/' + instance.id + '/qr', {});
                        applyConnectQr(result, instance.id, 'qr');
                        await refreshConnectAfterOperation(result.instance);
                        s.notice = s.connectQr.connected ? 'WhatsApp já conectado nesta instância.' : s.connectQr.pending ? (s.connectQr.code ? 'O provedor devolveu somente o texto do QR, sem imagem para escanear. Aguarde e tente novamente.' : 'Ainda não há QR Code disponível. Aguarde alguns instantes e tente novamente.') : 'QR Code pronto para esta instância.';
                    }
                    finally {
                        s.connectOperation = { instanceId: '', kind: '' };
                    }
                });
            }
            async function connectPairingCode(instance) {
                await run(async () => {
                    s.connectOperation = { instanceId: instance.id, kind: 'pairing' };
                    clearConnectQr(instance.id);
                    try {
                        const result = await PigeAPI.post(base() + '/connect/instances/' + instance.id + '/pairing-code', {});
                        applyConnectQr(result, instance.id, 'pairing');
                        await refreshConnectAfterOperation(result.instance);
                        s.notice = s.connectQr.connected ? 'WhatsApp já conectado nesta instância.' : s.connectQr.pending ? 'Ainda não há código de pareamento disponível. Aguarde alguns instantes e tente novamente.' : 'Código de pareamento pronto para o telefone cadastrado.';
                    }
                    finally {
                        s.connectOperation = { instanceId: '', kind: '' };
                    }
                });
            }
            async function connectSavePhone(instance) { await run(async () => { await PigeAPI.post(base() + '/connect/instances/' + instance.id + '/phone', { number: s.connectPhoneDrafts[instance.id] || '' }); await connectLoad(); s.notice = 'Telefone da instância atualizado.'; }); }
            async function connectLogout(instance) { await run(async () => { await PigeAPI.post(base() + '/connect/instances/' + instance.id + '/logout', {}); clearConnectQr(instance.id); await connectLoad(); s.notice = 'Instância deslogada. O cadastro remoto foi preservado.'; }); }
            async function connectDelete(instance) {
                await run(async () => {
                    const remote = instance.managed_by_pige360;
                    const message = remote ? 'A instância ' + instance.name + ' também será excluída no provedor de WhatsApp.' : 'A instância ' + instance.name + ' será desvinculada desta instalação e continuará disponível no provedor de WhatsApp.';
                    const accepted = await PigeDialogs.confirm(message, {
                        title: remote ? 'Excluir instância do WhatsApp?' : 'Desvincular instância do WhatsApp?',
                        confirmLabel: remote ? 'Excluir instância' : 'Desvincular', destructive: true
                    });
                    if (!accepted || !active)
                        return;
                    const result = await PigeAPI.request(base() + '/connect/instances/' + instance.id, { method: 'DELETE' });
                    clearConnectQr(instance.id);
                    await connectLoad();
                    s.notice = result.remote_deleted ? 'Instância criada pelo PIGE360 excluída do provedor de WhatsApp.' : 'Vínculo local removido; a instância preexistente foi preservada no provedor de WhatsApp.';
                });
            }
            async function connectTest() { await run(async () => { const result = await PigeAPI.post(base() + '/connect/test', {}); s.notice = result.message; }); }
            async function connectRetry(job) { await run(async () => { await PigeAPI.post(base() + '/connect/jobs/' + job.id + '/retry', { reason: s.reason }); await connectJobs(); s.notice = 'Mensagem devolvida à fila do WhatsApp.'; }); }
            async function loadCampaigns() {
                const [readiness, campaigns, groups, templates, fields, years, units] = await Promise.all([
                    PigeAPI.request(base() + '/admission-readiness'), PigeAPI.request(base() + '/admission-campaigns'),
                    can('admissions.manage') && can('academic.read') ? PigeAPI.request(base() + '/class-groups') : Promise.resolve([]),
                    can('documents.read') ? PigeAPI.request(base() + '/document-templates?include_inactive=true') : Promise.resolve({ items: [] }),
                    can('documents.read') ? PigeAPI.request(base() + '/document-templates/fields') : Promise.resolve({ fields: [] }),
                    can('academic.read') ? PigeAPI.request(base() + '/academic-years') : Promise.resolve([]),
                    can('academic.read') ? PigeAPI.request(base() + '/units') : Promise.resolve([])
                ]);
                s.readiness = readiness;
                s.campaigns = campaigns;
                s.groups = groups;
                s.contractTemplates = templates.items;
                s.contractFields = fields.fields;
                s.campaignYears = years;
                s.campaignUnits = units;
            }
            async function load() {
                if (props.page === 'online') {
                    const [list, catalog] = await Promise.allSettled([queue(), loadCampaigns()]);
                    if (list.status === 'rejected')
                        throw list.reason;
                    if (catalog.status === 'rejected')
                        throw catalog.reason;
                }
                else if (props.page === 'banking' && can('banking.read')) {
                    await Promise.all([bankList(), bankHealth()]);
                }
                else if (props.page === 'banking') {
                    return;
                }
                else if (props.page === 'connect') {
                    await connectLoad();
                }
                else {
                    await Promise.all([refreshBankAccount(), loadBridge()]);
                }
            }
            async function refreshBankAccount() {
                s.connections = await PigeAPI.request(base() + '/integrations');
                await Promise.all([jobs(), bankHealth()]);
            }
            async function loadBridge() { const [configuration, requests] = await Promise.all([PigeAPI.request(base() + '/crm-bridge/configuration'), PigeAPI.request(base() + '/crm-bridge/requests')]); if (configuration.configuration)
                s.bridgeConfig = configuration.configuration; s.bridgeMessage = configuration.message; s.bridgeRequests = requests.items; const external = await PigeAPI.request(base() + '/crm-bridge/charges'); s.bridgeExternal = external.items; }
            async function saveBridge() { await run(async () => { const { id, secret_configured, ...data } = s.bridgeConfig; await PigeAPI.request(base() + '/crm-bridge/configuration', { method: 'PUT', body: JSON.stringify({ ...data, secret: s.bridgeSecret }) }); s.bridgeSecret = ''; await loadBridge(); s.notice = 'Configuração da ponte salva. Cobranças nativas permanecem independentes.'; }); }
            async function testBridge() { await run(async () => { const result = await PigeAPI.post(base() + '/crm-bridge/connection-test', {}); s.notice = result.message; }); }
            async function issueExternal() { await run(async () => { const payer = Number(s.bridgePayer); if (!Number.isSafeInteger(payer) || payer < 1)
                throw new Error('Informe o ID existente conforme o provedor: cliente da fatura para BB, vínculo do pagador para Asaas.'); await PigeAPI.post(base() + '/crm-bridge/charges', { invoice_request_id: s.bridgeInvoice, payer_id: payer, billing_type: s.bridgeBilling, provider: s.bridgeProvider, ...(s.bridgeProvider === 'banco_brasil' ? { bb_title: s.bridgeBB } : {}) }); await loadBridge(); s.notice = 'Emissão externa enfileirada uma única vez; resultado incerto não é reenviado automaticamente.'; }); }
            async function externalCommand(row, action) {
                await run(async () => {
                    const data = action === 'sync' ? { recovery_id: row.provider === 'banco_brasil' ? '' : s.bridgeRecovery[row.id] || '' } : action === 'reconcile' ? { proof_id: row.receipt.proof_id } : {};
                    if (action === 'reconcile') {
                        const accepted = await PigeDialogs.confirm('O CRM registrará o recebimento integral comprovado por esta prova. A cobrança e a matrícula no PIGE permanecem como estão.', { title: 'Registrar recebimento no CRM?', confirmLabel: 'Registrar recebimento' });
                        if (!accepted || !active)
                            return;
                    }
                    const result = await PigeAPI.post(base() + '/crm-bridge/charges/' + row.id + '/' + action, data);
                    await loadBridge();
                    s.notice = result.last_command.status === 'confirmed' ? 'Comando confirmado pelo CRM; PIGE não alterou pagamento ou matrícula.' : 'Resultado não confirmado. Consulte o estado antes de qualquer nova ação; não haverá repetição automática.';
                });
            }
            async function queueBridge() { await run(async () => { if (!s.bridgeConfig.id)
                throw new Error('Configure a ponte antes de solicitar.'); const client = Number(s.bridgeClient); if (!Number.isSafeInteger(client) || client < 1 || client > 2147483647)
                throw new Error('Informe o ID do cliente existente no CRM para esta cobrança.'); await PigeAPI.post(base() + '/crm-bridge/invoices', { charge_id: s.bridgeCharge, connection_id: s.bridgeConfig.id, client_id: client }); s.bridgeCharge = ''; s.bridgeClient = ''; await loadBridge(); s.notice = 'Fatura local CRM solicitada. Não emite boleto/Pix nem efetua baixa acadêmica.'; }); }
            async function statusBridge(row) { await run(async () => { await PigeAPI.post(base() + '/crm-bridge/requests/' + row.id + '/invoice-status', {}); await loadBridge(); s.notice = 'Estado remoto consultado sem emitir, reenviar ou baixar cobrança.'; }); }
            async function retryBridge(row) { await run(async () => { await PigeAPI.post(base() + '/crm-bridge/requests/' + row.id + '/reconcile', {}); await loadBridge(); s.notice = 'Reenvio do mesmo evento solicitado para conciliação.'; }); }
            async function search() { if (props.page === 'online')
                return searchAdmissions(); s.page = 1; await run(bankList); }
            async function paginate(n) { if (props.page === 'online')
                return queuePage(n); s.page += n; await run(bankList); }
            async function paginateJobs(n) { s.jobPage += n; await run(jobs); }
            function campaignSlug() { if (!s.campaignForm.id && !s.campaignForm.slug)
                s.campaignForm.slug = s.campaignForm.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-|-$/g, ''); }
            function campaignGroupLabel(group) {
                const unit = group.unit_name || s.campaignUnits.find(item => item.id === group.unit_id)?.name;
                return [group.name, group.grade_name, group.shift_name, unit].filter(Boolean).join(' · ');
            }
            function normalized(value) {
                return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
            }
            function matchingCampaigns() {
                const query = normalized(admissions.campaignSearch);
                return s.campaigns.filter(c => normalized(c.title + ' ' + c.slug).includes(query));
            }
            function campaignGroups() {
                const year = campaignYearId();
                if (!s.campaignYears.some(y => y.id === year && y.status === 'active'))
                    return [];
                return s.groups.filter(g => g.academic_year_id === year && g.active !== false &&
                    !s.campaignUnits.some(unit => unit.id === g.unit_id && unit.active === false));
            }
            function visibleGroups() {
                const query = normalized(admissions.groupSearch);
                return campaignGroups().filter(g => normalized(campaignGroupLabel(g)).includes(query));
            }
            function unavailableGroupIds() {
                if (!can('academic.read'))
                    return [];
                const eligible = new Set(campaignGroups().map(g => g.id));
                return s.campaignForm.class_group_ids.filter(id => !eligible.has(id));
            }
            function removeUnavailableGroups() {
                const invalid = new Set(unavailableGroupIds());
                s.campaignForm.class_group_ids = s.campaignForm.class_group_ids.filter(id => !invalid.has(id));
            }
            function chooseVisibleGroups(select) {
                const visible = new Set(visibleGroups().map(g => g.id));
                const current = s.campaignForm.class_group_ids;
                const next = select ? [...new Set([...current, ...visible])] : current.filter(id => !visible.has(id));
                if (next.length > 100) {
                    admissions.groupError = 'Cada processo aceita até 100 turmas. Refine a pesquisa antes de selecionar.';
                    return;
                }
                admissions.groupError = '';
                s.error = '';
                s.campaignForm.class_group_ids = next;
            }
            function templateMismatch() {
                const id = s.campaignForm.contract_template_id;
                return Boolean(id && can('documents.read') && !eligibleContractTemplates().some(t => t.id === id));
            }
            function termsMismatch() {
                const form = s.campaignForm;
                return Boolean(form.id && form.privacy_notice.trim() !== initialCampaign.privacy_notice.trim() &&
                    form.terms_version.trim() === initialCampaign.terms_version.trim());
            }
            function publicationHint() {
                const form = s.campaignForm, today = s.readiness?.server_date;
                if (!form.active)
                    return 'O processo ficará fora do portal para novas inscrições.';
                if (!today || !form.opens_on || !form.closes_on || form.opens_on > form.closes_on)
                    return 'Confira o período de inscrição.';
                if (form.closes_on < today)
                    return 'O prazo já terminou. Publicar não reabre as inscrições.';
                if (form.opens_on > today)
                    return 'Abertura prevista para ' + PigeOnline.date(form.opens_on) + '.';
                return 'Dentro do prazo. Confira a disponibilidade após salvar.';
            }
            function admissionActions() {
                const status = s.selected?.status || '';
                return [{ value: 'review', label: 'Iniciar análise', from: ['submitted', 'waitlisted'] }, { value: 'request_changes', label: 'Solicitar correção', from: ['submitted', 'under_review', 'waitlisted'] }, { value: 'waitlist', label: 'Colocar na lista de espera', from: ['submitted', 'under_review'] }, { value: 'reject', label: 'Indeferir inscrição', from: ['submitted', 'under_review', 'waitlisted', 'changes_requested'] }, { value: 'withdraw', label: 'Registrar desistência', from: ['draft', 'submitted', 'under_review', 'waitlisted', 'changes_requested'] }].filter(item => item.from.includes(status));
            }
            let accountRequest = 0;
            async function loadFeeAccounts() {
                const request = ++accountRequest;
                admissions.feeLoading = true;
                s.feeAccountsError = false;
                s.feeAccounts = [];
                const school = base();
                try {
                    const result = await PigeAPI.request(school + '/admission-fee-accounts');
                    if (active && base() === school && request === accountRequest)
                        s.feeAccounts = result.items;
                }
                catch {
                    if (active && base() === school && request === accountRequest)
                        s.feeAccountsError = true;
                }
                finally {
                    if (request === accountRequest)
                        admissions.feeLoading = false;
                }
            }
            function beginCampaign() {
                s.tab = 'campaigns';
                s.notice = '';
                s.error = '';
                initialCampaign = { ...s.campaignForm, class_group_ids: [...s.campaignForm.class_group_ids] };
                previousGroups.clear();
                selectedYear = campaignYearId();
                admissions.groupSearch = '';
                admissions.groupError = '';
                s.editingCampaign = true;
                revealAdmissions('.admissions-editor');
                void loadFeeAccounts();
            }
            async function closeCampaign() {
                await run(async () => {
                    if (campaignDirty() && !await PigeDialogs.confirm('Os dados alterados neste processo ainda não foram salvos.', { title: 'Descartar alterações do processo?', confirmLabel: 'Descartar e voltar', cancelLabel: 'Continuar editando', destructive: true }))
                        return;
                    if (active)
                        s.editingCampaign = false;
                });
            }
            function newCampaign() {
                if (!can('admissions.manage') || s.editingCampaign)
                    return;
                s.campaignForm = emptyCampaign();
                if (s.readiness?.server_date)
                    s.campaignForm.opens_on = s.readiness.server_date;
                beginCampaign();
            }
            function editCampaign(c) { if (!can('admissions.manage') || s.editingCampaign)
                return; const { id, version, slug, title, instructions, privacy_notice, terms_version, class_group_ids, opens_on, closes_on, active, show_student_portal_button, require_verified_contact, require_documents, require_payment_before_enrollment, payment_reservation_hours, contract_template_id } = c; s.campaignForm = { fee_enabled: !!c.fee_enabled, fee_amount: c.fee_amount || '', fee_billing_type: c.fee_billing_type || 'PIX', fee_connection_id: c.fee_connection_id || '', fee_due_days: c.fee_due_days ?? 3, academic_year_id: c.academic_year_id || str(s.groups.find(g => class_group_ids.includes(g.id))?.academic_year_id), id, version, slug, title, instructions, privacy_notice, terms_version, class_group_ids: [...class_group_ids], opens_on, closes_on, active, show_student_portal_button, require_verified_contact, require_documents, require_payment_before_enrollment, payment_reservation_hours: payment_reservation_hours || null, contract_template_id: contract_template_id || '' }; beginCampaign(); }
            async function saveCampaign() {
                await run(async () => {
                    if (!can('admissions.manage') || !s.editingCampaign)
                        return;
                    const { id, version, ...data } = s.campaignForm;
                    if (!data.class_group_ids.length)
                        throw new Error('Selecione pelo menos uma turma para o processo.');
                    if (!campaignYearId())
                        throw new Error('Selecione turmas de um único ano letivo.');
                    if (data.class_group_ids.length > 100)
                        throw new Error('Cada processo aceita até 100 turmas.');
                    if (unavailableGroupIds().length)
                        throw new Error('Revise as turmas indisponíveis antes de salvar.');
                    if (termsMismatch())
                        throw new Error('Atualize a versão dos termos ao alterar o aviso de privacidade.');
                    if (data.closes_on < data.opens_on)
                        throw new Error('O encerramento deve ser igual ou posterior ao início.');
                    if (templateMismatch())
                        throw new Error('Selecione um contrato ativo que exige assinatura e seja válido para o ano letivo das turmas.');
                    if (data.require_payment_before_enrollment && !data.payment_reservation_hours)
                        throw new Error('Defina o prazo de reserva para pagamento em horas.');
                    if (data.fee_enabled && (!data.fee_connection_id || !Number.isFinite(Number(data.fee_amount)) || Number(data.fee_amount) < 5))
                        throw new Error('Selecione a conta do processo e informe uma taxa de pelo menos R$ 5,00.');
                    if (data.fee_enabled && (admissions.feeLoading || !s.feeAccounts.some(account => account.id === data.fee_connection_id)))
                        throw new Error('Confira a conta da taxa de inscrição antes de salvar.');
                    const payload = { ...data, fee_amount: data.fee_enabled ? String(data.fee_amount) : null, fee_connection_id: data.fee_enabled ? data.fee_connection_id : null, contract_template_id: data.contract_template_id || null };
                    if (id)
                        await PigeAPI.patch(base() + '/admission-campaigns/' + id, { ...payload, version });
                    else
                        await PigeAPI.post(base() + '/admission-campaigns', payload);
                    s.editingCampaign = false;
                    admissions.campaignSearch = '';
                    s.notice = data.active ? 'Processo salvo e publicado. ' + publicationHint() : 'Processo salvo como rascunho. Publique quando estiver pronto para receber inscrições.';
                    await loadCampaigns();
                });
            }
            const reviewPresets = [{ label: 'Iniciar conferência', text: 'Inscrição recebida para conferência dos dados, documentos e vínculos informados.' }, { label: 'Solicitar documento legível', text: 'Solicitamos o reenvio do documento indicado em imagem completa e legível, sem cortes ou reflexos. Confira as pendências no portal.' }, { label: 'Solicitar correção cadastral', text: 'Solicitamos a revisão dos dados indicados pela Secretaria e a confirmação das informações conforme os documentos oficiais.' }, { label: 'Lista de espera', text: 'Inscrição mantida em lista de espera. A família será informada pelo portal quando houver nova atualização sobre a vaga.' }, { label: 'Documentação conferida', text: 'Documento conferido pela Secretaria, com dados legíveis e compatíveis com a finalidade solicitada.' }, { label: 'Documento recusado', text: 'O documento apresentado não permite concluir a conferência. Consulte a orientação da Secretaria e envie uma nova versão.' }, { label: 'Aprovação após conferência', text: 'Identidade, documentos e legitimidade dos vínculos conferidos pela Secretaria. Inscrição aprovada para preparação da matrícula.' }, { label: 'Efetivação após conferência', text: 'Requisitos da matrícula conferidos pela Secretaria. Solicitada a efetivação e a emissão do comprovante.' }, { label: 'Desistência informada', text: 'Desistência informada pelo responsável e registrada pela Secretaria para encerramento da inscrição.' }];
            async function useReviewPreset() {
                const preset = reviewPresets.find(item => item.label === s.reviewPreset);
                if (!preset)
                    return;
                await run(async () => {
                    if (s.reason && !await PigeDialogs.confirm('O texto do modelo substituirá a justificativa que você preencheu.', { title: 'Substituir a justificativa?', confirmLabel: 'Usar modelo', cancelLabel: 'Manter texto', destructive: true }))
                        return;
                    if (active)
                        s.reason = preset.text;
                });
            }
            async function loadMatches() { if (!s.selected || !can('students.read') || !can('people.read'))
                return; try {
                const result = await PigeAPI.request(base() + '/admissions/' + s.selected.id + '/matches?' + new URLSearchParams({ student_q: s.studentMatchQ, guardian_q: s.guardianMatchQ }));
                s.studentMatches = result.students.items;
                s.guardianMatches = result.guardians.items;
                s.matchWarnings = result.warnings;
                s.matchNotice = result.notice;
                s.matchTruncated = result.students.truncated || result.guardians.truncated;
                s.matchError = '';
            }
            catch (e) {
                s.matchError = e instanceof Error ? e.message : String(e);
            } }
            function contractChanged(previous, current) {
                return previous?.contract?.template_id !== current.contract?.template_id || previous?.contract?.template_version !== current.contract?.template_version || previous?.contract?.issue_revision !== current.contract?.issue_revision || previous?.contract_correction_open !== current.contract_correction_open;
            }
            async function openAdmission(id, fetched, revisionConfirmed = false) {
                if (!active)
                    return false;
                const previous = s.selected, changed = previous?.id !== id;
                if (changed && s.contractDraftDirty && !await PigeDialogs.confirm('Os preenchimentos ainda não salvos do contrato serão descartados ao abrir a outra inscrição.', { title: 'Trocar de inscrição?', confirmLabel: 'Trocar inscrição', cancelLabel: 'Continuar editando', destructive: true }))
                    return false;
                if (!active)
                    return false;
                const current = fetched || await PigeAPI.request(base() + '/admissions/' + id);
                if (!active)
                    return false;
                const newRevision = contractChanged(previous, current);
                if (!changed && newRevision && !revisionConfirmed && s.contractDraftDirty && !await PigeDialogs.confirm('A revisão vinculada mudou. Carregar a nova revisão descartará os preenchimentos que ainda não foram salvos.', { title: 'Carregar a nova revisão?', confirmLabel: 'Carregar revisão', cancelLabel: 'Continuar editando', destructive: true }))
                    return false;
                if (!active)
                    return false;
                if (changed) {
                    s.admissionReopenReason = '';
                    s.contractReopenReason = '';
                    s.reason = '';
                    s.message = '';
                    s.internal = false;
                    s.matchQ = '';
                    s.studentMatchQ = '';
                    s.guardianMatchQ = '';
                    s.reviewPreset = '';
                }
                s.selected = current;
                s.identity = false;
                s.studentMatches = [];
                s.guardianMatches = [];
                s.existingStudent = '';
                s.existingGuardian = '';
                s.financialPerson = '';
                s.eligiblePayers = [];
                s.matchError = '';
                s.matchWarnings = [];
                s.matchNotice = '';
                s.matchTruncated = false;
                s.contractTargetId = current.contract?.template_id || '';
                s.contractChangeReason = '';
                if (changed || newRevision) {
                    s.contractPreview = null;
                    s.confirmFrozenWithoutValues = false;
                    s.contractValues = {};
                    s.contractPreviewStale = false;
                    s.contractDraftKey = '';
                    s.contractDraftVersion = 0;
                    s.contractDraftIssueRevision = current.contract?.issue_revision || 1;
                    s.contractDraftDirty = false;
                    s.admissionStage = current.status === 'approved' ? (current.contract?.required ? 'contract' : 'finalize') : current.status === 'enrolled' ? 'finalize' : 'documents';
                }
                await loadMatches();
                s.charges = can('banking.read') ? (await PigeAPI.request(base() + '/bank-charges?admission_id=' + id)).items : [];
                if (!admissionActions().some(item => item.value === s.action))
                    s.action = admissionActions()[0]?.value || '';
                await refreshEnrollmentReadiness();
                return true;
            }
            async function view(id) { await run(async () => { await openAdmission(id); }); if (s.selected && !s.error)
                revealAdmissions('.admission-workspace'); }
            async function action() { await run(async () => { const a = s.selected; if (!a)
                return; await PigeAPI.post(base() + '/admissions/' + a.id + '/actions', { version: a.version, action: s.action, reason: s.reason }); await openAdmission(a.id); await queue(); s.reason = ''; }); }
            async function match() { await run(async () => { s.existingStudent = ''; s.existingGuardian = ''; s.financialPerson = ''; s.eligiblePayers = []; await loadMatches(); }); }
            async function loadEligiblePayers() {
                const id = s.existingStudent, admission = s.selected?.id;
                s.financialPerson = '';
                s.eligiblePayers = [];
                if (!id)
                    return;
                try {
                    const result = await PigeAPI.request(base() + '/students/' + id);
                    if (id === s.existingStudent && admission === s.selected?.id)
                        s.eligiblePayers = result.guardians.filter(link => link.active && link.financial && link.person.active).map(link => link.person);
                }
                catch (e) {
                    if (id === s.existingStudent && admission === s.selected?.id)
                        s.matchError = e instanceof Error ? e.message : String(e);
                }
            }
            async function approve() { await run(async () => { const a = s.selected; if (!a)
                return; await PigeAPI.post(base() + '/admissions/' + a.id + '/approve', { version: a.version, reason: s.reason, identity_confirmed: s.identity, existing_student_id: s.existingStudent || null, existing_guardian_id: s.existingGuardian || null, financial_person_id: s.financialPerson || null }); await openAdmission(a.id); await queue(); s.reason = ''; s.admissionStage = s.selected?.contract?.required ? 'contract' : 'finalize'; s.notice = s.selected?.contract?.required ? 'Inscrição aprovada. Emita o contrato da revisão congelada e aguarde a assinatura do responsável antes de efetivar.' : 'Inscrição aprovada; matrícula criada como rascunho. Confira documentação e cobrança antes de efetivar.'; }); }
            async function reviseContract() { await run(async () => { const a = s.selected, revision = a?.contract.available_template_version; if (!a || !revision || !a.contract.template_id)
                return; await changeContract(a.contract.template_id, revision, s.contractChangeReason || s.reason); }); }
            async function renewReservation() { await run(async () => { const a = s.selected; if (!a)
                return; await PigeAPI.post(base() + '/admissions/' + a.id + '/reservation', { version: a.version, reason: s.reason }); await openAdmission(a.id); await queue(); s.notice = 'Reserva revista após conferência de vagas.'; }); }
            async function finalize() { await run(async () => { const a = s.selected; if (!a)
                return; if (a.contract?.required && a.contract.signature_status !== 'verified')
                throw new Error('A assinatura do responsável precisa ser conferida pela Direção antes da efetivação.'); await PigeAPI.post(base() + '/admissions/' + a.id + '/finalize', { version: a.version, reason: s.reason }); await openAdmission(a.id); await queue(); s.reason = ''; s.notice = a.contract_correction_open ? 'Correção concluída. O vínculo acadêmico e o comprovante original foram preservados.' : 'Matrícula efetivada. Comprovante disponível no portal do responsável.'; }); }
            async function reviewDoc(item, status) { await run(async () => { const a = s.selected; if (!a)
                return; await PigeAPI.post(base() + `/admissions/${a.id}/attachments/${item.id}/review`, { version: item.version, status, note: s.reason }); await openAdmission(a.id); }); }
            async function message() { await run(async () => { if (!s.selected)
                return; await PigeAPI.post(base() + '/admissions/' + s.selected.id + '/messages', { text: s.message, internal: s.internal }); s.message = ''; await openAdmission(s.selected.id); }); }
            async function whatsapp() { await run(async () => { if (!s.selected)
                return; await PigeAPI.post(base() + '/connect/messages', { admission_id: s.selected.id, text: s.message, client_key: PigeOnline.newId() }); s.message = ''; s.notice = 'Envio via WhatsApp enfileirado. Consulte o resultado na fila do WhatsApp.'; }); }
            async function download(path, name) { await run(() => PigeAPI.download(base() + path, name)); }
            function newCharge(admissionId = '') { s.chargeForm = { admission_id: admissionId, enrollment_id: '', amount: '', due_on: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10), description: admissionId ? 'Matrícula' : 'Mensalidade', collection_mode: 'manual', billing_type: 'MANUAL', client_key: PigeOnline.newId(), installment_count: 1, use_recurring_card: false, required_for_enrollment: false }; s.enrollmentMatches = []; s.chargeOpen = true; s.error = ''; s.chargeInitial = JSON.stringify(s.chargeForm); if (!s.bankingStatus)
                void run(bankHealth); }
            async function closeCharge() {
                await run(async () => {
                    if (JSON.stringify(s.chargeForm) !== s.chargeInitial && !await PigeDialogs.confirmDiscard('Os dados preenchidos nesta cobrança serão descartados.'))
                        return;
                    if (active)
                        s.chargeOpen = false;
                });
            }
            function chargeTotal() {
                const amount = Number(s.chargeForm.amount), count = Number(s.chargeForm.installment_count);
                return PigeOnline.money(Number.isFinite(amount * count) ? (amount * count).toFixed(2) : '0');
            }
            async function findEnrollments() { await run(async () => { s.enrollmentMatches = (await PigeAPI.request(base() + '/enrollments?q=' + encodeURIComponent(s.enrollmentQ))).items; }); }
            function changeCollectionMode() { s.chargeForm.use_recurring_card = false; s.chargeForm.billing_type = s.chargeForm.collection_mode === 'manual' ? 'MANUAL' : 'PIX'; }
            function chargeMethod(c) { return c.collection_mode === 'manual' ? 'Cobrança interna' : c.billing_type === 'PIX' ? 'Pix' : 'Boleto'; }
            function chargeStatus(c) { return c.collection_mode === 'manual' && c.status === 'received_external' ? 'Recebido manualmente' : PigeOnline.label(c.status); }
            const receiptMethods = { cash: 'Dinheiro', pix: 'Pix recebido diretamente', transfer: 'Transferência', card: 'Cartão', other: 'Outro' };
            function receiptDate() { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value || '').join('-'); }
            async function createCharge() { await run(async () => { const f = s.chargeForm; const result = await PigeAPI.post(base() + '/bank-charges', { ...f, admission_id: f.admission_id || null, enrollment_id: f.enrollment_id || null, installment_count: Number(f.installment_count) }); s.chargeOpen = false; if (props.page === 'banking')
                await bankList();
            else if (s.selected)
                await openAdmission(s.selected.id); s.notice = result.message; }); }
            async function receiveManualCharge() { await run(async () => { const charge = s.selectedCharge; if (!charge)
                return; const updated = await PigeAPI.post(base() + '/bank-charges/' + charge.id + '/manual-receipt', { ...s.receiptForm, version: charge.version }); s.selectedCharge = updated; s.bankEvents = await PigeAPI.request(base() + '/bank-charges/' + charge.id + '/events'); if (props.page === 'banking')
                await bankList();
            else if (s.selected)
                await openAdmission(s.selected.id); s.notice = 'Recebimento integral registrado. O comprovante está disponível para impressão.'; }); }
            async function receiptPdf() { await run(async () => { if (s.selectedCharge)
                await PigeAPI.download(base() + '/bank-charges/' + s.selectedCharge.id + '/receipt.pdf', 'comprovante-de-recebimento.pdf'); }); }
            async function inspectCharge(c) { await run(async () => { const [charge, events] = await Promise.all([PigeAPI.request(base() + '/bank-charges/' + c.id), PigeAPI.request(base() + '/bank-charges/' + c.id + '/events')]); s.selectedCharge = charge; s.bankReason = ''; s.bankEvents = events; s.receiptForm = { amount: charge.amount, paid_on: receiptDate(), payment_method: 'cash', reference: '', client_key: PigeOnline.newId() }; }); }
            async function chargeAction(action) { await run(async () => { const c = s.selectedCharge; if (!c)
                return; await PigeAPI.post(base() + '/bank-charges/' + c.id + '/' + action, { reason: s.bankReason || (action === 'sync' ? 'Consulta de pagamento solicitada no painel financeiro.' : '') }); s.selectedCharge = null; if (props.page === 'banking')
                await bankList();
            else if (s.selected)
                await openAdmission(s.selected.id); s.notice = c.collection_mode === 'manual' && action === 'cancel' ? 'Cobrança interna cancelada.' : action === 'authorize-reissue' ? 'Reemissão autorizada após conferência. Acompanhe a fila.' : 'Solicitação registrada. Aguarde o processamento e atualize a consulta.'; }); }
            function configure(provider) {
                s.error = '';
                s.notice = '';
                s.provider = provider;
                const current = connectionFor(provider);
                s.connectionForm = {
                    version: current?.version, enabled: current?.enabled || false, environment: current?.environment || 'sandbox',
                    api_key: '', webhook_token: '', config: { ...connectConfig(), ...current?.config }
                };
                s.editingConnection = true;
            }
            async function closeConnection() {
                if (!active || s.busy)
                    return;
                const form = s.connectionForm;
                const current = connectionFor(s.provider);
                const dirty = form.api_key || form.webhook_token || form.enabled !== (current?.enabled || false) || form.environment !== (current?.environment || 'sandbox');
                if (dirty && !await PigeDialogs.confirmDiscard('As alterações da conta bancária serão descartadas.'))
                    return;
                if (!active || s.busy)
                    return;
                form.api_key = '';
                form.webhook_token = '';
                s.editingConnection = false;
                s.error = '';
            }
            async function saveConnection() { await run(async () => { const f = s.connectionForm; await PigeAPI.post(base() + '/integrations/' + s.provider, { ...f, config: s.provider === 'asaas' ? {} : f.config }); f.api_key = ''; f.webhook_token = ''; s.editingConnection = false; await refreshBankAccount(); s.notice = 'Configuração salva. Teste a conexão e ative as atualizações de pagamento.'; }); }
            async function testConnection(provider) { await run(async () => { const r = await PigeAPI.post(base() + '/integrations/' + provider + '/test', {}); await refreshBankAccount(); if (!r.ok)
                throw new Error(bankError(r.code)); s.notice = r.message; }); }
            async function retry(job) { await run(async () => { await PigeAPI.post(base() + '/integration-jobs/' + job.id + '/retry', { reason: s.reason }); await jobs(); }); }
            async function copy(value) { await run(async () => { await navigator.clipboard.writeText(value); s.notice = 'Copiado.'; }); }
            const connectionFor = (provider) => s.connections.find(c => c.provider === provider);
            Vue.onMounted(() => { void run(load); });
            Vue.onUnmounted(() => { active = false; if (PigeExpansion.hasUnsavedChanges === draftDirty)
                PigeExpansion.hasUnsavedChanges = () => false; });
            return { admissions, selectAdmissionsTab, queueShortcuts, searchAdmissions, emptyFilters, filterPending, filterActive, filterStatus, campaignQueue, queuePage, availability,
                matchingCampaigns, visibleGroups, unavailableGroupIds, removeUnavailableGroups, chooseVisibleGroups, templateMismatch, termsMismatch, publicationHint,
                bankTabs, clearBankFilters, bankFilterChanged, showConnectJobs, closeConnection, refreshBankAccount,
                campaignDirty, closeCampaign, loadFeeAccounts, profileRows: PigeOnline.profileRows, dialogTarget: Vue.inject('school-dialog-host', 'body') || 'body', s, props, canReopenAdmission, canReopenAdmissionContract, reopenAdmission, closeAdmission, reloadContractRegistry, openStudentRegistry, contractFieldGroups: PigeContractFields.groups, contractFieldMeta, contractGroupKeys, setContractFieldValue, saveContractDraft, showReadinessStage, refreshAdmissionStatus, reviewPresets, useReviewPreset, saveBridge, testBridge, queueBridge, retryBridge, statusBridge, loadBridge, issueExternal, externalCommand, campaignSlug, campaignGroupLabel, campaignGroups, admissionActions, bankCards, bankPeriod, reconcileBank, bankError, bankOperation, activateBankWebhook, identity: PigeInstitution.state, changeCollectionMode, chargeMethod, chargeStatus, receiptMethods, receiptDate, receiveManualCharge, receiptPdf, closeCharge, chargeTotal, can, str, run, load, search, paginate, paginateJobs, newCampaign, editCampaign, saveCampaign, campaignYearId, changeCampaignYear, eligibleContractTemplates, templateName, selectedContractVersion, canChangeContract, admissionContractTemplates, contractChoiceChanged, reloadContractTemplates, applyContractChoice, downloadContractHistory, contractHistoryPolicy, loadContractHistoryPolicy, setContractHistoryPolicy, removeContractHistory, contractStatus, contractPreviewKeys, contractFieldLabel, contractValue, contractAutomatic, setContractValue, previewFrozenContract, previewFrozenPdf, issueFrozenContract, notifyFrozenContract, downloadSignedContract, view, action, match, approve, loadEligiblePayers, finalize, reviseContract, renewReservation, reviewDoc, message, whatsapp, download, newCharge, findEnrollments, createCharge, inspectCharge, chargeAction, configure, saveConnection, testConnection, retry, copy, connectionFor, jobs, connectTabs, connectStatus, connectTabKeys, connectLoad, connectJobs, connectInventory, connectAdopt, connectAdoptNamed, connectReleaseLegacy, connectPrefer, connectPreferUnit, connectRestart, connectCreate, connectSync, connectQr, connectPairingCode, connectSavePhone, connectLogout, connectDelete, connectTest, connectRetry, clearConnectQr, label: PigeOnline.label, date: PigeOnline.date, dateTime: PigeOnline.dateTime, money: PigeOnline.money, publicURL: PigeOnline.publicURL, safeLink: PigeOnline.safeLink, origin: location.origin, statuses: PigeOnline.statuses };
        } };
})(PigeExpansion || (PigeExpansion = {}));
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
/** Acessibilidade e rolagem do shell. Não interfere no estado dos cadastros.
 * A interface Vue continua sendo a fonte de verdade da abertura e das rotas.
 */
var PigeWorkspace;
(function (PigeWorkspace) {
    function install() {
        const root = document.querySelector('#app');
        if (!root)
            return;
        const compact = window.matchMedia('(max-width: 800px)');
        let opened = false;
        let previousPage = '';
        let previousSidebar = null;
        let locked = null;
        let wasInert = false;
        let pendingFocus = 0;
        let pendingViewport = 0;
        const viewport = window.visualViewport;
        const viewportHost = document.documentElement;
        const sidebar = () => root.querySelector('#school-navigation');
        const toggle = () => root.querySelector('.menu-button');
        const hasDialog = () => Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
        function fitDialogViewport() {
            cancelAnimationFrame(pendingViewport);
            pendingViewport = requestAnimationFrame(() => {
                // O teclado pode reduzir somente o visualViewport (Safari/iOS).
                // Não reposicionar durante pinch zoom: a ampliação continua nativa.
                const fitting = viewport && hasDialog() && Math.abs(viewport.scale - 1) < .05;
                if (!fitting) {
                    viewportHost.style.removeProperty('--dialog-viewport-height');
                    viewportHost.style.removeProperty('--dialog-viewport-top');
                    viewportHost.removeAttribute('data-dialog-short-viewport');
                    return;
                }
                // O ancestral comum também alcança os diálogos teleportados ao body.
                viewportHost.style.setProperty('--dialog-viewport-height', `${Math.round(viewport.height)}px`);
                viewportHost.style.setProperty('--dialog-viewport-top', `${Math.max(0, Math.round(viewport.offsetTop))}px`);
                viewportHost.toggleAttribute('data-dialog-short-viewport', viewport.height < 500);
            });
        }
        function restore() {
            if (locked) {
                locked.inert = wasInert;
                locked = null;
            }
        }
        function focusContent() {
            if (hasDialog())
                return;
            const main = root.querySelector('#main-content');
            if (!main || main.inert)
                return;
            const heading = main.querySelector('.page-header h1');
            if (heading) {
                heading.tabIndex = -1;
                heading.focus({ preventScroll: true });
            }
            else
                main.focus({ preventScroll: true });
        }
        function close() {
            // Aciona o manipulador Vue existente, sem duplicar estado de navegação.
            if (sidebar()?.classList.contains('visible'))
                toggle()?.click();
        }
        function controls() {
            return Array.from(sidebar()?.querySelectorAll('a[href],button,input,[tabindex="0"]') || [])
                .filter(el => !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
        }
        function sync() {
            fitDialogViewport();
            const nav = sidebar();
            if (!nav) {
                restore();
                opened = false;
                previousPage = '';
                return;
            }
            const page = nav.querySelector('nav a[aria-current="page"]')?.getAttribute('href') || '';
            const changed = Boolean(nav === previousSidebar && previousPage && page && page !== previousPage);
            previousSidebar = nav;
            if (page)
                previousPage = page;
            const visible = compact.matches && nav.classList.contains('visible');
            if (visible && !opened) {
                locked = root.querySelector('.main-column');
                if (locked) {
                    wasInert = locked.inert;
                    locked.inert = true;
                }
                // Botão de fechar sempre visível; o restante continua alcançável por Tab.
                requestAnimationFrame(() => {
                    if (opened && nav.isConnected && !hasDialog())
                        nav.querySelector('.sidebar-close')?.focus({ preventScroll: true });
                });
            }
            else if (!visible && opened) {
                restore();
                if (!hasDialog()) {
                    if (compact.matches && !changed)
                        toggle()?.focus({ preventScroll: true });
                    else
                        focusContent();
                }
            }
            opened = visible;
            if (changed) {
                const main = root.querySelector('#main-content');
                if (main)
                    main.scrollTop = 0;
                cancelAnimationFrame(pendingFocus);
                pendingFocus = requestAnimationFrame(() => { if (!opened)
                    focusContent(); });
            }
        }
        root.addEventListener('click', event => {
            if (event.target.closest('[data-focus-content]')) {
                event.preventDefault();
                focusContent();
            }
        });
        document.addEventListener('keydown', event => {
            if (!opened || hasDialog())
                return;
            if (event.key === 'Escape' && event.target instanceof HTMLInputElement && event.target.closest('.menu-search') && event.target.value)
                return;
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopImmediatePropagation();
                close();
                return;
            }
            if (event.key !== 'Tab')
                return;
            const items = controls(), first = items[0], last = items.at(-1);
            if (!first) {
                event.preventDefault();
                return;
            }
            const active = document.activeElement;
            if (event.shiftKey && (active === first || !items.includes(active))) {
                event.preventDefault();
                last?.focus();
            }
            else if (!event.shiftKey && (active === last || !items.includes(active))) {
                event.preventDefault();
                first.focus();
            }
        }, true);
        document.addEventListener('focusin', event => {
            if (opened && !hasDialog() && !sidebar()?.contains(event.target))
                controls()[0]?.focus({ preventScroll: true });
        });
        compact.addEventListener('change', () => { if (!compact.matches)
            close(); sync(); });
        viewport?.addEventListener('resize', fitDialogViewport);
        viewport?.addEventListener('scroll', fitDialogViewport);
        // Inclui abertura/fechamento de teleports sem observar as variáveis no html.
        new MutationObserver(sync).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-current'] });
        sync();
    }
    PigeWorkspace.install = install;
    // Scripts defer encontram #app antes de a aplicação Vue montar o workspace.
    // O observador acompanha login/logout sem reconstruir ou mover o DOM do Vue.
    if (typeof document !== 'undefined' && document.body)
        install();
})(PigeWorkspace || (PigeWorkspace = {}));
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
var PigeDossier;
(function (PigeDossier) {
    PigeDossier.disabilityChoices = [{ value: 'blindness', label: 'Cegueira' }, { value: 'deafness', label: 'Surdez' }, { value: 'deafblindness', label: 'Surdocegueira' }, { value: 'intellectual_disability', label: 'Deficiência intelectual' }, { value: 'low_vision', label: 'Baixa visão' }, { value: 'hearing_impairment', label: 'Deficiência auditiva' }, { value: 'physical_disability', label: 'Deficiência física' }, { value: 'multiple_disabilities', label: 'Deficiência múltipla' }, { value: 'autism', label: 'Transtorno do espectro autista' }, { value: 'giftedness', label: 'Altas habilidades ou superdotação' }];
    PigeDossier.learningDisorderChoices = [{ value: 'dyscalculia', label: 'Discalculia ou outro transtorno da matemática e raciocínio lógico' }, { value: 'dysgraphia', label: 'Disgrafia' }, { value: 'dysorthographia', label: 'Disortografia ou outro transtorno da escrita e ortografia' }, { value: 'speech_disorder', label: 'Dislalia ou outro transtorno da linguagem e comunicação' }, { value: 'dyslexia', label: 'Dislexia' }, { value: 'adhd', label: 'Transtorno do Déficit de Atenção com Hiperatividade (TDAH)' }, { value: 'auditory_processing_disorder', label: 'Transtorno do Processamento Auditivo Central (TPAC)' }];
    function enrollmentDetails(value) {
        const source = value && typeof value === 'object' && !Array.isArray(value) ? JSON.parse(JSON.stringify(value)) : {};
        const text = (key) => typeof source[key] === 'string' ? source[key] : '';
        const answer = (key) => typeof source[key] === 'boolean' ? source[key] : null;
        const choices = (key) => Array.isArray(source[key]) ? source[key].filter((item) => typeof item === 'string') : [];
        return { ...source, religion: text('religion'), resides_with: ['parents', 'mother', 'father', 'other'].includes(text('resides_with')) ? text('resides_with') : '', resides_with_other: text('resides_with_other'), has_health_plan: answer('has_health_plan'), preferred_hospital: text('preferred_hospital'), continuous_medication: answer('continuous_medication'), has_allergies: answer('has_allergies'), has_disability: answer('has_disability'), disabilities: choices('disabilities'), has_learning_disorder: answer('has_learning_disorder'), learning_disorders: choices('learning_disorders'), image_authorization: answer('image_authorization') };
    }
    PigeDossier.enrollmentDetails = enrollmentDetails;
    function enrollmentDetailsSummary(value) {
        const details = enrollmentDetails(value), parts = [];
        const answer = (value) => value === null ? 'Não informado' : value ? 'Sim' : 'Não';
        if (details.religion)
            parts.push('Religião: ' + details.religion);
        if (details.resides_with)
            parts.push('Reside com: ' + ({ parents: 'Pais', mother: 'Mãe', father: 'Pai', other: 'Outros' }[details.resides_with]) + (details.resides_with === 'other' && details.resides_with_other ? ' · ' + details.resides_with_other : ''));
        parts.push('Plano de saúde: ' + answer(details.has_health_plan));
        if (details.preferred_hospital)
            parts.push('Hospital: ' + details.preferred_hospital);
        parts.push('Medicamento contínuo: ' + answer(details.continuous_medication), 'Alergias: ' + answer(details.has_allergies), 'Deficiência, TEA ou altas habilidades: ' + answer(details.has_disability));
        if (details.disabilities.length)
            parts.push(details.disabilities.map(key => PigeDossier.disabilityChoices.find(item => item.value === key)?.label || key).join(', '));
        parts.push('Transtornos da aprendizagem: ' + answer(details.has_learning_disorder));
        if (details.learning_disorders.length)
            parts.push(details.learning_disorders.map(key => PigeDossier.learningDisorderChoices.find(item => item.value === key)?.label || key).join(', '));
        parts.push('Autorização de uso de imagem: ' + answer(details.image_authorization));
        return parts.join(' · ');
    }
    PigeDossier.enrollmentDetailsSummary = enrollmentDetailsSummary;
    function enrollmentDetailsError(value) {
        const details = enrollmentDetails(value);
        if (details.has_disability === false && details.disabilities.length)
            return 'A resposta sobre deficiência, TEA ou altas habilidades está como Não, mas há tipos selecionados. Desmarque os tipos ou ajuste a resposta.';
        if (details.has_learning_disorder === false && details.learning_disorders.length)
            return 'A resposta sobre transtornos da aprendizagem está como Não, mas há tipos selecionados. Desmarque os tipos ou ajuste a resposta.';
        return '';
    }
    PigeDossier.enrollmentDetailsError = enrollmentDetailsError;
    const emptyDraft = () => ({ direction: 'guardian', person_id: '', relationship: 'Responsável', legal: false, financial: false, pickup: false, primary_contact: false, active: true, newMode: false, name: '', cpf: '', birth_date: '', phone: '', email: '', marital_status: '', occupation: '', rg: '', rg_issuer: '', birth_certificate: '', mother_name: '', father_name: '', postal_code: '', street: '', address_number: '', address_complement: '', district: '', city: '', state: '', country: '', address: '' });
    function create() {
        const state = Vue.reactive({ active: false, loading: false, error: '', personId: '', personVersion: 0, photoFileId: undefined, profiles: {}, rows: [], operations: {}, editor: false, editId: '', query: '', matches: [], searching: false, draft: emptyDraft(), page: 1, total: 0 });
        let root = '', sequence = 0, searchSequence = 0, draftId = 0;
        let pending = Promise.resolve();
        let timer = null;
        const businessProfileKeys = ['contact_name', 'category', 'reference', 'notes'];
        const profileFields = { student: ['previous_school', 'nis', 'sus_card', 'inep_code', 'health_plan', 'allergies', 'medications', 'health_notes', 'special_needs', 'authorized_transport', 'student_notes', 'enrollment_details'], teacher: ['registration_number', 'professional_registration', 'employment_type', 'employment_status', 'admission_date', 'termination_date', 'inep_code', 'education_institution', 'degree_course', 'specialization', 'teaching_areas', 'workload_hours', 'profile_notes'], employee: ['employee_number', 'employment_type', 'employment_status', 'admission_date', 'termination_date', 'department', 'job_title', 'work_schedule', 'supervisor_name', 'profile_notes'], supplier: businessProfileKeys, service_provider: businessProfileKeys, customer: businessProfileKeys, partner: businessProfileKeys };
        function eligible(kind) { return ['person', 'guardian', 'student', 'student-edit', 'teacher', 'teacher-edit', 'employee', 'employee-edit'].includes(kind); }
        function primaryKind(kind) { return kind.startsWith('student') ? 'student' : kind.startsWith('teacher') ? 'teacher' : kind.startsWith('employee') ? 'employee' : ''; }
        function start(base, kind, form, target) {
            const current = ++sequence;
            root = base;
            state.active = eligible(kind);
            state.loading = false;
            state.error = '';
            state.rows = [];
            state.operations = {};
            state.profiles = {};
            state.editor = false;
            state.personId = '';
            state.personVersion = 0;
            state.photoFileId = undefined;
            state.page = 1;
            state.total = 0;
            state.matches = [];
            state.query = '';
            state.draft = emptyDraft();
            const person = target?.person || target;
            if (!state.active || !person?.id) {
                pending = Promise.resolve();
                return pending;
            }
            state.personId = person.id;
            state.personVersion = person.version;
            state.loading = true;
            pending = PigeAPI.request(root + '/persons/' + person.id + '/dossier').then(result => {
                if (current !== sequence)
                    return;
                state.personVersion = result.person.version;
                state.photoFileId = result.person.photo_file_id;
                state.profiles = result.profiles;
                state.rows = result.family.items;
                state.total = result.family.total;
                const primary = primaryKind(kind);
                for (const key of Object.keys(form)) {
                    if (key.includes('__')) {
                        const [profile, field] = key.split('__');
                        if (result.profiles[profile])
                            form[key] = field === 'enrollment_details' ? enrollmentDetails(result.profiles[profile][field]) : (result.profiles[profile][field] ?? '');
                    }
                    else if (primary && profileFields[primary].includes(key) && result.profiles[primary])
                        form[key] = key === 'enrollment_details' ? enrollmentDetails(result.profiles[primary][key]) : (result.profiles[primary][key] ?? '');
                    else if (key in result.person)
                        form[key] = result.person[key];
                }
            }).catch(e => { if (current === sequence)
                state.error = e instanceof Error ? e.message : String(e); }).finally(() => { if (current === sequence)
                state.loading = false; });
            return pending;
        }
        function dirty() { return state.active && (Object.keys(state.operations).length > 0 || (state.editor && Boolean(state.draft.person_id || state.draft.name || state.draft.phone))); }
        function begin(student) { state.editor = true; state.editId = ''; state.error = ''; state.query = ''; state.matches = []; state.draft = { ...emptyDraft(), direction: student ? 'guardian' : 'student' }; }
        function edit(row) { state.editId = row.id; state.editor = true; state.error = ''; state.draft = { ...emptyDraft(), ...(row.new_person || {}), ...row, person_id: row.peer.id, newMode: Boolean(row.new_person), name: row.peer.name, cpf: String(row.new_person?.cpf || ''), birth_date: String(row.new_person?.birth_date || ''), phone: String(row.new_person?.phone || ''), email: String(row.new_person?.email || '') }; }
        function toggle(row) { if (row.local) {
            state.rows = state.rows.filter(x => x.id !== row.id);
            delete state.operations[row.id];
            return;
        } row.active = !row.active; state.operations[row.id] = { ...row }; }
        function search() { if (timer)
            clearTimeout(timer); const current = ++searchSequence; state.matches = []; state.draft.person_id = ''; timer = setTimeout(async () => { const q = state.query.trim(); if (q.length < 2)
            return; state.searching = true; try {
            const result = await PigeAPI.request(root + '/persons?entity_kind=individual&active=true&page_size=20&q=' + encodeURIComponent(q) + (state.draft.direction === 'student' ? '&type_code=student' : ''));
            if (current === searchSequence)
                state.matches = result.items.filter(p => p.id !== state.personId && (state.draft.direction !== 'student' || Boolean(p.student_id)));
        }
        catch (e) {
            if (current === searchSequence)
                state.error = e instanceof Error ? e.message : String(e);
        }
        finally {
            if (current === searchSequence)
                state.searching = false;
        } }, 250); }
        function choose(person) { state.draft.person_id = person.id; state.draft.name = String(person.name); state.query = String(person.name); state.matches = []; }
        function stage() {
            const d = state.draft;
            state.error = '';
            if (d.relationship.trim().length < 2) {
                state.error = 'Informe o parentesco ou tipo de relacionamento.';
                return;
            }
            if (!state.editId && !d.person_id && !d.newMode) {
                state.error = 'Selecione uma pessoa ou cadastre uma nova.';
                return;
            }
            if (d.newMode && (d.name.trim().length < 2 || (d.direction === 'student' && !d.birth_date))) {
                state.error = 'Informe o nome e, para aluno, a data de nascimento.';
                return;
            }
            const old = state.rows.find(r => r.id === state.editId), id = old?.id || ('new-' + (++draftId));
            if (!old && !d.newMode && state.rows.some(r => r.peer.id === d.person_id && r.direction === d.direction)) {
                state.error = 'Este vínculo já está na ficha. Use Editar ou Reativar.';
                return;
            }
            const row = { id, version: old?.version, local: old?.local ?? !old, direction: d.direction, peer: { id: d.person_id, name: d.name }, relationship: d.relationship.trim(), legal: d.legal, financial: d.financial, pickup: d.pickup, primary_contact: d.primary_contact, active: d.active };
            if (d.newMode)
                row.new_person = { name: d.name.trim(), cpf: d.cpf || null, birth_date: d.birth_date || null, phone: d.phone, email: d.email, marital_status: d.marital_status, occupation: d.occupation, rg: d.rg, rg_issuer: d.rg_issuer, birth_certificate: d.birth_certificate, mother_name: d.mother_name, father_name: d.father_name, postal_code: d.postal_code, street: d.street, address_number: d.address_number, address_complement: d.address_complement, district: d.district, city: d.city, state: d.state, country: d.country, address: d.address, entity_kind: 'individual', person_types: d.direction === 'student' ? ['student'] : ['guardian'] };
            if (old)
                state.rows.splice(state.rows.indexOf(old), 1, row);
            else
                state.rows.push(row);
            state.operations[id] = row;
            state.editor = false;
            state.editId = '';
            state.draft = emptyDraft();
        }
        function cancelEditor() { state.editor = false; state.draft = emptyDraft(); state.editId = ''; state.error = ''; }
        async function more() { if (!state.personId || state.loading)
            return; state.loading = true; try {
            const result = await PigeAPI.request(root + '/persons/' + state.personId + '/family?page=' + (state.page + 1));
            state.rows.push(...result.items.map(x => state.operations[x.id] || x));
            state.page = result.page;
            state.total = result.total;
        }
        finally {
            state.loading = false;
        } }
        async function save(kind, form, photo, removePhoto = false) {
            await pending;
            if (state.error)
                throw new Error(state.error);
            if (state.editor)
                throw new Error('Conclua o vínculo em edição com “Adicionar à ficha”, ou cancele essa edição.');
            const person = { ...form };
            delete person.photo;
            const profiles = {};
            const primary = primaryKind(kind);
            for (const [profile, keys] of Object.entries(profileFields)) {
                const data = {};
                let changed = false;
                for (const key of keys) {
                    const field = primary === profile ? key : profile + '__' + key;
                    if (field in person) {
                        const value = key === 'enrollment_details' ? enrollmentDetails(person[field]) : person[field];
                        if (key === 'enrollment_details' && (primary === profile || (Array.isArray(form.person_types) && form.person_types.includes(profile)))) {
                            const error = enrollmentDetailsError(value);
                            if (error)
                                throw new Error(error);
                        }
                        delete person[field];
                        const previous = key === 'enrollment_details' ? enrollmentDetails(state.profiles[profile]?.[key]) : state.profiles[profile]?.[key] ?? '';
                        if (JSON.stringify(value ?? '') !== JSON.stringify(previous))
                            changed = true;
                        data[key] = value;
                    }
                }
                if ((primary === profile || (Array.isArray(form.person_types) && form.person_types.includes(profile))) && (changed || !state.profiles[profile]))
                    profiles[profile] = { version: state.profiles[profile]?.version, data };
            }
            const types = Array.isArray(person.person_types) ? person.person_types.map(String) : [];
            if (primary && !types.includes(primary))
                types.push(primary);
            if (kind === 'guardian' && !types.includes('guardian'))
                types.push('guardian');
            person.person_types = types;
            for (const key of ['cpf', 'birth_date', 'rg_issued_on'])
                person[key] = person[key] || null;
            const family = Object.values(state.operations).map(r => ({ ...(r.local ? {} : { link_id: r.id, version: r.version }), direction: r.direction, person_id: r.new_person ? null : r.peer.id, new_person: r.new_person || null, relationship: r.relationship, legal: r.legal, financial: r.financial, pickup: r.pickup, primary_contact: r.primary_contact, active: r.active }));
            const payload = { person_id: state.personId || null, version: state.personVersion || null, person, profiles, family, ...(removePhoto ? { remove_photo: true } : {}) };
            if (photo) {
                const body = new FormData();
                body.set('payload', JSON.stringify(payload));
                body.set('file', photo);
                return PigeAPI.request(root + '/person-dossiers/with-photo', { method: 'POST', body });
            }
            return PigeAPI.post(root + '/person-dossiers', payload);
        }
        return { state, eligible, start, dirty, begin, edit, toggle, search, choose, stage, cancelEditor, more, save };
    }
    PigeDossier.create = create;
})(PigeDossier || (PigeDossier = {}));
/** Câmera compartilhada: quadro inteiro, resolução do sensor e confirmação local. */
var PigeCamera;
(function (PigeCamera) {
    let counter = 0;
    PigeCamera.component = {
        props: { mode: { type: String, default: 'document' }, contextKey: { type: String, default: '' }, title: { type: String, default: '' }, maxBytes: { type: Number, default: 10485760 }, filename: { type: String, default: '' } },
        emits: ['captured', 'close'], render: PigeRenders.camera,
        setup(props, { emit }) {
            const id = 'capture-' + (++counter);
            const s = Vue.reactive({ busy: false, ready: false, error: '', notice: '', preview: '', facing: props.mode === 'portrait' ? 'user' : 'environment', deviceId: '', devices: [], width: 0, height: 0, zoom: 1, zoomMin: 1, zoomMax: 1, zoomStep: .1, torch: false, hasTorch: false, guideWidth: 0, guideHeight: 0 });
            let stream = null, photo = null, epoch = 0, disposed = false;
            let opener = null, previousOverflow = '', observer = null;
            const title = () => props.title || (props.mode === 'portrait' ? 'Fotografar pessoa' : 'Fotografar documento');
            function video() { return document.getElementById(id + '-video'); }
            function updateFrame() { const v = video(); if (!v?.videoWidth || !v.videoHeight)
                return; s.width = v.videoWidth; s.height = v.videoHeight; const scale = Math.min(v.clientWidth / v.videoWidth, v.clientHeight / v.videoHeight), width = v.videoWidth * scale, height = v.videoHeight * scale; s.guideHeight = height * .84; s.guideWidth = props.mode === 'portrait' ? Math.min(width * .62, s.guideHeight * .72) : width * .88; }
            function stopStream() { stream?.getTracks().forEach(t => t.stop()); stream = null; const v = video(); if (v)
                v.srcObject = null; s.ready = false; s.torch = false; s.hasTorch = false; }
            function clearPhoto() { if (s.preview)
                URL.revokeObjectURL(s.preview); s.preview = ''; photo = null; }
            function message(error) {
                const name = error instanceof DOMException ? error.name : error?.name || '';
                if (name === 'NotAllowedError' || name === 'PermissionDeniedError')
                    return 'A câmera não foi autorizada. Libere a permissão do navegador e tente novamente, ou escolha um arquivo.';
                if (name === 'NotFoundError' || name === 'DevicesNotFoundError')
                    return 'Nenhuma câmera foi encontrada neste dispositivo. Conecte uma câmera ou escolha um arquivo.';
                if (name === 'NotReadableError' || name === 'TrackStartError')
                    return 'A câmera está ocupada ou indisponível. Feche outros aplicativos que usam a câmera e tente novamente.';
                if (name === 'OverconstrainedError')
                    return 'Esta câmera não aceitou a configuração. Tente outra câmera ou escolha um arquivo.';
                return error instanceof Error ? error.message : 'Não foi possível abrir a câmera. Tente novamente ou escolha um arquivo.';
            }
            async function start() {
                const stamp = ++epoch;
                observer?.disconnect();
                stopStream();
                clearPhoto();
                s.busy = true;
                s.error = '';
                s.notice = '';
                s.width = 0;
                s.height = 0;
                try {
                    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
                        throw new Error('Para usar a câmera, abra a aplicação por HTTPS. Você também pode escolher um arquivo do dispositivo.');
                    const constraints = { width: { ideal: 3840 }, height: { ideal: 2160 }, ...(s.deviceId ? { deviceId: { exact: s.deviceId } } : { facingMode: { ideal: s.facing } }) };
                    const acquired = await navigator.mediaDevices.getUserMedia({ audio: false, video: constraints });
                    if (disposed || stamp !== epoch) {
                        acquired.getTracks().forEach(t => t.stop());
                        return;
                    }
                    stream = acquired;
                    const track = acquired.getVideoTracks()[0];
                    if (!track)
                        throw new Error('Não foi possível receber a imagem desta câmera.');
                    track.addEventListener('ended', () => { if (stream === acquired) {
                        s.ready = false;
                        s.error = 'A câmera foi desconectada. Tente novamente ou escolha um arquivo.';
                    } });
                    const capabilities = track.getCapabilities?.();
                    s.zoomMin = capabilities?.zoom?.min ?? 1;
                    s.zoomMax = capabilities?.zoom?.max ?? 1;
                    s.zoomStep = capabilities?.zoom?.step || .1;
                    s.zoom = s.zoomMin;
                    s.hasTorch = Boolean(capabilities?.torch);
                    await Vue.nextTick();
                    const element = video();
                    if (!element)
                        throw new Error('A câmera não está disponível nesta tela.');
                    element.srcObject = acquired;
                    await element.play();
                    if (disposed || stamp !== epoch) {
                        acquired.getTracks().forEach(t => t.stop());
                        return;
                    }
                    s.width = element.videoWidth;
                    s.height = element.videoHeight;
                    s.ready = Boolean(s.width && s.height);
                    updateFrame();
                    observer?.disconnect();
                    observer = new ResizeObserver(updateFrame);
                    observer.observe(element);
                    const devices = await navigator.mediaDevices.enumerateDevices();
                    if (disposed || stamp !== epoch)
                        return;
                    s.devices = devices.filter(d => d.kind === 'videoinput').map((d, index) => ({ id: d.deviceId, label: d.label || 'Câmera ' + (index + 1) }));
                    const settings = track.getSettings();
                    s.deviceId = settings.deviceId || s.deviceId;
                    if (settings.facingMode)
                        s.facing = settings.facingMode;
                }
                catch (error) {
                    if (stamp === epoch && !disposed) {
                        stopStream();
                        s.error = message(error);
                    }
                }
                finally {
                    if (stamp === epoch && !disposed)
                        s.busy = false;
                }
            }
            async function changeCamera() { if (s.busy)
                return; await start(); }
            async function flip() {
                if (s.busy)
                    return;
                if (s.devices.length > 1) {
                    const index = s.devices.findIndex(d => d.id === s.deviceId);
                    s.deviceId = s.devices[(index + 1) % s.devices.length].id;
                }
                else {
                    s.deviceId = '';
                    s.facing = s.facing === 'user' ? 'environment' : 'user';
                }
                await start();
            }
            async function zoom() { const track = stream?.getVideoTracks()[0]; if (!track)
                return; try {
                await track.applyConstraints({ advanced: [{ zoom: Number(s.zoom) }] });
            }
            catch {
                s.notice = 'Esta câmera não permite ajustar a aproximação.';
            } }
            async function torch() { const track = stream?.getVideoTracks()[0]; if (!track || s.busy)
                return; try {
                await track.applyConstraints({ advanced: [{ torch: !s.torch }] });
                s.torch = !s.torch;
            }
            catch {
                s.notice = 'A iluminação não está disponível nesta câmera.';
            } }
            async function encode(source, width, height, turn = false) {
                const canvas = document.createElement('canvas');
                const scale = Math.min(1, Math.sqrt((props.mode === 'portrait' ? 16000000 : 30000000) / (width * height)));
                canvas.width = Math.max(1, Math.floor((turn ? height : width) * scale));
                canvas.height = Math.max(1, Math.floor((turn ? width : height) * scale));
                const context = canvas.getContext('2d');
                if (!context)
                    throw new Error('Não foi possível preparar a fotografia.');
                if (turn) {
                    context.translate(canvas.width, 0);
                    context.rotate(Math.PI / 2);
                    context.drawImage(source, 0, 0, canvas.height, canvas.width);
                }
                else
                    context.drawImage(source, 0, 0, canvas.width, canvas.height);
                const limit = Math.max(131072, props.maxBytes);
                let quality = .94;
                for (let attempt = 0; attempt < 12; attempt++) {
                    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
                    if (!blob)
                        throw new Error('Não foi possível preparar a fotografia. Tente novamente.');
                    if (blob.size <= limit) {
                        s.width = canvas.width;
                        s.height = canvas.height;
                        const prefix = (props.filename || (props.mode === 'portrait' ? 'foto' : 'documento')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || 'captura';
                        const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
                        return new File([blob], prefix + '-' + stamp + '.jpg', { type: 'image/jpeg' });
                    }
                    if (quality > .78) {
                        quality -= .08;
                        continue;
                    }
                    const copy = document.createElement('canvas');
                    copy.width = Math.max(1, Math.floor(canvas.width * .82));
                    copy.height = Math.max(1, Math.floor(canvas.height * .82));
                    copy.getContext('2d').drawImage(canvas, 0, 0, copy.width, copy.height);
                    canvas.width = copy.width;
                    canvas.height = copy.height;
                    context.drawImage(copy, 0, 0);
                    quality = .9;
                }
                throw new Error('A fotografia ficou muito grande. Escolha uma imagem menor.');
            }
            async function fromBlob(blob, turn = false) { const url = URL.createObjectURL(blob); try {
                const image = new Image();
                image.src = url;
                await image.decode();
                return await encode(image, image.naturalWidth, image.naturalHeight, turn);
            }
            finally {
                URL.revokeObjectURL(url);
            } }
            async function capture() {
                if (s.busy || !s.ready)
                    return;
                const element = video(), track = stream?.getVideoTracks()[0];
                if (!element?.videoWidth || !track)
                    return;
                s.busy = true;
                s.error = '';
                const stamp = epoch;
                try {
                    let result = null;
                    const Photo = window.ImageCapture;
                    if (Photo) {
                        try {
                            result = await fromBlob(await new Photo(track).takePhoto());
                        }
                        catch { /* Alguns navegadores só oferecem captura do fluxo. */ }
                    }
                    if (!result)
                        result = await encode(element, element.videoWidth, element.videoHeight);
                    if (disposed || stamp !== epoch)
                        return;
                    stopStream();
                    clearPhoto();
                    photo = result;
                    s.preview = URL.createObjectURL(result);
                    await Vue.nextTick();
                    document.getElementById(id + '-confirm')?.focus();
                }
                catch (error) {
                    if (!disposed && stamp === epoch)
                        s.error = message(error);
                }
                finally {
                    if (!disposed && stamp === epoch)
                        s.busy = false;
                }
            }
            async function rotate() { if (!photo || s.busy)
                return; s.busy = true; s.error = ''; const stamp = epoch; try {
                const rotated = await fromBlob(photo, true);
                if (disposed || stamp !== epoch)
                    return;
                clearPhoto();
                photo = rotated;
                s.preview = URL.createObjectURL(rotated);
            }
            catch (error) {
                if (!disposed && stamp === epoch)
                    s.error = message(error);
            }
            finally {
                if (!disposed && stamp === epoch)
                    s.busy = false;
            } }
            async function choose(event) { const input = event.target; const selected = input.files?.[0]; input.value = ''; if (!selected || s.busy)
                return; const stamp = ++epoch; stopStream(); s.busy = true; s.error = ''; try {
                if (selected.size > 30 * 1024 * 1024)
                    throw new Error('Escolha uma fotografia de até 30 MB.');
                if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type))
                    throw new Error('Escolha uma fotografia em JPG, PNG ou WebP.');
                const normalized = await fromBlob(selected);
                if (disposed || stamp !== epoch)
                    return;
                clearPhoto();
                photo = normalized;
                s.preview = URL.createObjectURL(normalized);
            }
            catch (error) {
                if (stamp === epoch && !disposed)
                    s.error = message(error);
            }
            finally {
                if (stamp === epoch && !disposed)
                    s.busy = false;
            } }
            function close() { ++epoch; stopStream(); clearPhoto(); emit('close'); }
            function confirm() { if (!photo || s.busy)
                return; const accepted = photo; ++epoch; stopStream(); clearPhoto(); emit('captured', accepted); emit('close'); }
            function key(event) {
                const dialog = document.getElementById(id);
                if (!dialog)
                    return;
                if (event.key === 'Escape') {
                    event.preventDefault();
                    close();
                    return;
                }
                if (event.key !== 'Tab')
                    return;
                const buttons = Array.from(dialog.querySelectorAll('button,input,select,[tabindex="0"]')).filter(x => !x.matches(':disabled') && x.getClientRects().length);
                const first = buttons[0], last = buttons.at(-1);
                if (!first) {
                    event.preventDefault();
                    return;
                }
                if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
                    event.preventDefault();
                    last?.focus();
                }
                else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
                    event.preventDefault();
                    first.focus();
                }
            }
            function hidden() { if (document.hidden && stream) {
                ++epoch;
                stopStream();
                s.busy = false;
                s.error = 'A câmera foi pausada ao sair da aplicação. Toque em Tentar novamente para continuar.';
            } }
            Vue.onMounted(() => { opener = document.activeElement instanceof HTMLElement ? document.activeElement : null; previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; document.addEventListener('keydown', key); document.addEventListener('visibilitychange', hidden); void start(); void Vue.nextTick(() => document.getElementById(id + '-title')?.focus()); });
            Vue.onUnmounted(() => { disposed = true; ++epoch; observer?.disconnect(); stopStream(); clearPhoto(); document.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', hidden); document.body.style.overflow = previousOverflow; if (opener?.isConnected)
                opener.focus({ preventScroll: true }); });
            Vue.watch(() => props.contextKey, () => close());
            return { dialogTarget: Vue.inject('school-dialog-host', 'body') || 'body', s, id, props, title, start, flip, changeCamera, zoom, torch, capture, rotate, choose, confirm, close };
        }
    };
})(PigeCamera || (PigeCamera = {}));
/** Reutilizável em cadastros/portal. Sugere campos; não salva nem autoriza documentos. */
var PigeAssist;
(function (PigeAssist) {
    let instance = 0;
    const labels = { name: 'Nome / razão social', trade_name: 'Nome fantasia', cpf: 'CPF', cnpj: 'CNPJ', document: 'Documento', birth_date: 'Nascimento', birth_certificate: 'Certidão', rg: 'RG', rg_issuer: 'Órgão emissor', mother_name: 'Nome da mãe', father_name: 'Nome do pai', birth_city: 'Naturalidade', nationality: 'Nacionalidade', postal_code: 'CEP', street: 'Logradouro', address: 'Endereço completo', address_number: 'Número', address_complement: 'Complemento', district: 'Bairro', city: 'Cidade', state: 'UF', country: 'País', email: 'E-mail', phone: 'Telefone', registration_status: 'Situação cadastral', opened_on: 'Abertura', legal_nature: 'Natureza jurídica', main_activity: 'Atividade principal' };
    PigeAssist.component = {
        props: { target: { type: Object, required: true }, fields: { type: Array, default: () => [] }, request: { type: Function, required: true }, root: { type: String, required: true }, lookupRoot: { type: String, default: '' }, ocr: { type: Boolean, default: true }, cnpj: { type: Boolean, default: false }, cep: { type: Boolean, default: true }, mapping: { type: Object, default: () => ({}) }, label: { type: String, default: 'este cadastro' }, source: { type: String, default: '' } },
        components: { 'camera-capture': PigeCamera.component }, emits: ['applied'], render: PigeRenders.assist,
        setup(props, { emit }) {
            const id = 'assist-' + (++instance);
            const s = Vue.reactive({ open: false, busy: false, error: '', notice: '', purpose: 'identity', fileName: '', preview: '', camera: false,
                status: '', jobId: '', rows: [], text: '', warnings: [], source: '', query: '', kind: '', confirmed: false });
            let file = null, sequence = 0, disposed = false, timer = null;
            const targetField = (key) => props.mapping[key] || key;
            const fields = () => new Set(props.fields.length ? props.fields : Object.keys(props.target));
            function stopCamera() { s.camera = false; }
            function clearPreview() { if (s.preview)
                URL.revokeObjectURL(s.preview); s.preview = ''; }
            function resetResult() { s.rows = []; s.text = ''; s.warnings = []; s.source = ''; s.confirmed = false; s.error = ''; s.notice = ''; }
            function proposals(result) {
                const allowed = fields();
                s.text = result.text;
                s.warnings = result.warnings;
                s.rows = result.suggestions.filter(r => allowed.has(targetField(r.field))).map(r => ({ ...r, targetField: targetField(r.field), before: props.target[targetField(r.field)], checked: !props.target[targetField(r.field)] }));
                s.status = s.rows.length ? 'Leitura concluída' : 'Documento precisa de uma nova leitura';
                s.notice = s.rows.length ? s.rows.length + ' campo(s) identificado(s). Confira os valores antes de aplicar.' : 'Não foi possível identificar campos com segurança para esta ficha. Envie o PDF original ou uma foto mais próxima, sem cortes e reflexos.';
            }
            function selectFile(e) { const input = e.target; file = input.files?.[0] || null; input.value = ''; clearPreview(); resetResult(); s.fileName = file?.name || ''; if (file?.type.startsWith('image/'))
                s.preview = URL.createObjectURL(file); if (file)
                void analyze(); }
            function camera() { if (s.busy)
                return; s.open = true; s.error = ''; s.camera = true; }
            function captured(value) { file = value; clearPreview(); resetResult(); s.fileName = value.name; s.preview = URL.createObjectURL(value); s.camera = false; void analyze(); }
            async function rotate() {
                if (!file || !s.preview || s.busy)
                    return;
                const stamp = ++sequence;
                resetResult();
                s.status = '';
                const image = new Image();
                image.src = s.preview;
                await image.decode();
                const canvas = document.createElement('canvas');
                canvas.width = image.naturalHeight;
                canvas.height = image.naturalWidth;
                const ctx = canvas.getContext('2d');
                ctx.translate(canvas.width, 0);
                ctx.rotate(Math.PI / 2);
                ctx.drawImage(image, 0, 0);
                const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', .92));
                if (blob && !disposed && stamp === sequence) {
                    file = new File([blob], 'documento-rotacionado.jpg', { type: 'image/jpeg' });
                    clearPreview();
                    s.preview = URL.createObjectURL(blob);
                    s.fileName = file.name;
                }
            }
            async function poll(job, stamp, owner, started, root) {
                if (disposed || stamp !== sequence || owner !== props.target || root !== props.root)
                    return;
                s.jobId = job.id;
                s.status = job.status === 'queued' ? 'Documento na fila de leitura…' : 'Lendo documento…';
                if (job.status === 'succeeded' && job.result) {
                    proposals(job.result);
                    s.source = 'Leitura local do documento';
                    s.busy = false;
                    return;
                }
                if (['failed', 'cancelled'].includes(job.status)) {
                    s.busy = false;
                    const errors = { pdf_page_limit: 'Envie um PDF sem senha com até 5 páginas.', image_too_small: 'A imagem é pequena demais. Envie o original ou uma foto mais próxima.', image_too_large: 'A imagem excede o tamanho permitido. Envie uma versão de até 30 megapixels.', active_pdf: 'Este PDF contém conteúdo interativo não permitido. Envie uma cópia simples.', processing_timeout: 'A leitura excedeu o tempo disponível. Tente separar as páginas.', FileNotFoundError: 'O serviço de leitura está indisponível. Entre em contato com a administração.', TimeoutExpired: 'Não foi possível concluir a leitura. Tente separar as páginas.' };
                    s.error = errors[job.error_code] || 'Não foi possível ler o documento. Envie outro arquivo ou preencha manualmente.';
                    return;
                }
                if (Date.now() - started > 180000) {
                    s.busy = false;
                    s.error = 'A leitura ainda não terminou. Tente novamente em instantes ou avise a administração. Você pode continuar preenchendo manualmente.';
                    return;
                }
                timer = setTimeout(async () => { try {
                    const next = await props.request(root + '/ocr/jobs/' + job.id);
                    await poll(next, stamp, owner, started, root);
                }
                catch (e) {
                    if (stamp === sequence && root === props.root) {
                        s.busy = false;
                        s.error = e instanceof Error ? e.message : String(e);
                    }
                } }, 1800);
            }
            function openDocument() { ++sequence; stopCamera(); resetResult(); s.open = true; s.kind = ''; }
            async function analyze() {
                if (s.busy)
                    return;
                if (!file && !props.source) {
                    s.error = 'Selecione ou fotografe um documento.';
                    return;
                }
                stopCamera();
                resetResult();
                s.busy = true;
                s.status = 'Enviando documento para leitura…';
                s.open = true;
                const stamp = ++sequence, owner = props.target, root = props.root;
                try {
                    let job;
                    if (!file && props.source)
                        job = await props.request(props.source, { method: 'POST', body: JSON.stringify({ purpose: s.purpose }) });
                    else {
                        const body = new FormData();
                        body.set('purpose', s.purpose);
                        body.set('file', file);
                        job = await props.request(props.root + '/ocr/jobs', { method: 'POST', body });
                    }
                    await poll(job, stamp, owner, Date.now(), root);
                }
                catch (e) {
                    if (stamp === sequence) {
                        s.busy = false;
                        s.error = e instanceof Error ? e.message : String(e);
                    }
                }
            }
            async function cancel() {
                ++sequence;
                if (timer)
                    clearTimeout(timer);
                stopCamera();
                s.busy = false;
                s.status = '';
                if (s.jobId) {
                    const job = s.jobId;
                    s.jobId = '';
                    try {
                        await props.request(props.root + '/ocr/jobs/' + job, { method: 'DELETE' });
                    }
                    catch { /* Expiração já garante descarte no worker. */ }
                }
                resetResult();
                file = null;
                clearPreview();
                s.fileName = '';
                s.open = false;
            }
            function openLookup(kind) { ++sequence; stopCamera(); s.open = true; s.kind = kind; resetResult(); s.query = String(props.target[targetField(kind === 'cep' ? 'postal_code' : 'cnpj')] || ''); }
            async function lookup() {
                if (!s.kind || s.busy)
                    return;
                resetResult();
                s.busy = true;
                const owner = props.target, stamp = ++sequence, query = s.query, kind = s.kind;
                const root = props.root;
                try {
                    const result = await props.request((props.lookupRoot || props.root) + '/lookups/' + kind, { method: 'POST', body: JSON.stringify({ value: query }) });
                    if (disposed || stamp !== sequence || owner !== props.target || query !== s.query || root !== props.root)
                        return;
                    proposals({ text: '', confidence: null, warnings: [result.warning], suggestions: Object.entries(result.data).map(([field, value]) => ({ field, value })) });
                    s.source = result.provider + ' · ' + (result.cached ? 'cache' : 'consulta online') + ' · ' + new Date(result.fetched_at).toLocaleString('pt-BR');
                }
                catch (e) {
                    if (stamp === sequence)
                        s.error = e instanceof Error ? e.message : String(e);
                }
                finally {
                    if (stamp === sequence)
                        s.busy = false;
                }
            }
            function apply() {
                if (!s.confirmed || s.busy)
                    return;
                s.error = '';
                const applied = {};
                for (const row of s.rows.filter(r => r.checked)) {
                    if (!fields().has(row.targetField)) {
                        row.checked = false;
                        continue;
                    }
                    if (props.target[row.targetField] !== row.before) {
                        row.checked = false;
                        s.error = 'Um campo foi alterado durante a conferência. Consulte novamente para evitar sobrescrever sua edição.';
                        continue;
                    }
                    props.target[row.targetField] = row.value;
                    applied[row.targetField] = row.value;
                    row.before = row.value;
                    row.checked = false;
                }
                if (Object.keys(applied).length) {
                    emit('applied', applied);
                    s.notice = 'Campos preenchidos no rascunho. Revise a ficha e use o botão Salvar para persistir.';
                    s.confirmed = false;
                }
            }
            Vue.onUnmounted(() => { disposed = true; ++sequence; if (timer)
                clearTimeout(timer); stopCamera(); clearPreview(); file = null; });
            function resetContext() { ++sequence; if (timer)
                clearTimeout(timer); stopCamera(); resetResult(); clearPreview(); file = null; s.jobId = ''; s.fileName = ''; s.busy = false; s.open = false; s.status = ''; }
            Vue.watch(() => props.root, resetContext);
            Vue.watch(() => props.target, resetContext);
            Vue.watch(() => s.purpose, () => { resetResult(); s.status = ''; });
            Vue.onMounted(() => { if (props.source) {
                s.open = true;
                void analyze();
            } });
            return { s, id, props, labels, selectFile, camera, captured, rotate, stopCamera, openDocument, analyze, cancel, openLookup, lookup, apply };
        }
    };
})(PigeAssist || (PigeAssist = {}));
var PigeDiagnostics;
(function (PigeDiagnostics) {
    PigeDiagnostics.component = { render: PigeRenders.diagnostics, setup() {
            const listId = 'diagnostics-' + Vue.useId();
            function showResults() {
                if (state.error)
                    return;
                void Vue.nextTick(() => {
                    const heading = document.getElementById(listId);
                    heading?.focus({ preventScroll: true });
                    heading?.scrollIntoView({ block: 'start' });
                });
            }
            const state = Vue.reactive({ filtersOpen: window.innerWidth > 600, busy: false, auto: true, refreshError: false, error: '', notice: '', summary: null, rows: [], statistics: null, page: 1, total: 0, truncated: false, unreadable: 0, service: '', level: '', reference: '', since: '', until: '', event: '', code: '', route: '', job: '', minStatus: '', selected: null });
            const query = () => { const q = new URLSearchParams(); for (const [k, v] of Object.entries({ service: state.service, level: state.level, request_id: state.reference.trim(), since: state.since ? new Date(state.since).toISOString() : '', until: state.until ? new Date(state.until).toISOString() : '', event: state.event.trim(), code: state.code.trim(), route: state.route.trim(), job_id: state.job.trim(), min_status: state.minStatus }))
                if (v)
                    q.set(k, v); return q.toString(); };
            async function run(action) { if (state.busy)
                return; state.busy = true; state.error = ''; try {
                await action();
            }
            catch (e) {
                state.error = e instanceof Error ? e.message : 'Não foi possível consultar o diagnóstico.';
            }
            finally {
                state.busy = false;
            } }
            async function events() { const r = await PigeAPI.request('/diagnostics/events?' + query() + '&page=' + state.page); state.selected = null; state.rows = r.items; state.total = r.total; state.truncated = r.truncated; state.unreadable = r.unreadable_records; state.statistics = r.statistics; }
            let timer;
            let disposed = false;
            let polling = false;
            let revision = 0;
            async function poll() {
                if (disposed || polling || state.busy || !state.auto || document.hidden || !state.summary)
                    return;
                polling = true;
                const current = revision;
                try {
                    const summary = await PigeAPI.request('/diagnostics/health');
                    if (!disposed && current === revision) {
                        state.summary = summary;
                        state.refreshError = false;
                    }
                }
                catch {
                    if (!disposed && current === revision)
                        state.refreshError = true;
                }
                finally {
                    polling = false;
                }
            }
            async function load() { ++revision; await run(async () => { state.summary = await PigeAPI.request('/diagnostics/summary'); state.refreshError = false; await events(); }); }
            async function search() { state.page = 1; state.selected = null; await run(events); showResults(); }
            async function page(delta) { const previous = state.page; state.page = Math.max(1, state.page + delta); await run(events); if (state.error)
                state.page = previous;
            else
                showResults(); }
            async function download() { await run(async () => { await PigeAPI.download('/diagnostics/export?' + query(), 'diagnostico-' + new Date().toISOString().replace(/[:.]/g, '-') + '.zip'); state.notice = 'Pacote gerado com os filtros selecionados.'; }); }
            function reset() { Object.assign(state, { service: '', level: '', reference: '', since: '', until: '', event: '', code: '', route: '', job: '', minStatus: '' }); }
            async function preset(value) { reset(); if (value === 'errors')
                state.level = 'ERROR'; if (value === 'day') {
                const d = new Date(Date.now() - 86400000);
                state.since = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            } await search(); }
            async function correlate(item) { reset(); state.reference = item.request_id || ''; state.job = state.reference ? '' : item.job_id || ''; await search(); }
            async function recurrence(item) { state.level = ''; state.reference = ''; state.job = ''; state.event = item.event; state.code = item.code; state.route = item.route; await search(); }
            const pretty = (v) => JSON.stringify(v, null, 2);
            const date = (v) => v ? new Date(v).toLocaleString('pt-BR') : 'Não observado';
            const serviceName = (v) => ({ 'app': 'Aplicação', 'worker': 'Tarefas automáticas', 'worker-ocr': 'Leitura de documentos' }[v] || v);
            const levelName = (v) => ({ 'INFO': 'Informação', 'WARNING': 'Atenção', 'ERROR': 'Erro' }[v] || v);
            const queueName = (v) => ({ 'integrations': 'Integrações', 'communication': 'Comunicações', 'ocr': 'Leitura de documentos' }[v] || v);
            const failures = (items) => Object.entries(items).filter(([k]) => ['failed', 'error', 'dead'].includes(k)).reduce((n, [, v]) => n + v, 0);
            const statusName = (key) => ({ ok: 'Operacional', attention: 'Requer atenção', critical: 'Falha detectada', recent: 'Atividade recente', stale: 'Sinal vencido', not_observed: 'Sem amostra', failed: 'Falha registrada', healthy: 'Saudável', unhealthy: 'Falha na sonda', running: 'Em execução · sem sonda', starting: 'Inicializando', missing: 'Contêiner ausente', restarting: 'Reiniciando', paused: 'Pausado', exited: 'Encerrado', dead: 'Inativo', created: 'Criado', removing: 'Em remoção', unknown: 'Indeterminado', unreadable: 'Falha de leitura' }[key] || key);
            const badge = (key) => ['healthy', 'recent', 'ok'].includes(key) ? 'is-ok' : ['unhealthy', 'failed', 'dead', 'exited', 'missing', 'critical'].includes(key) ? 'is-error' : 'is-warning';
            const probeName = (code) => ({ timeout: 'Tempo da sonda esgotado', probe_failed: 'A sonda retornou falha', heartbeat_missing: 'Sinal de vida ausente', process_missing: 'PID do OCR ausente', probe_io_error: 'Falha ao ler ou consultar o processo', heartbeat_invalid: 'Sinal de vida inválido', clock_mismatch: 'Relógio divergente', heartbeat_stale: 'Sinal de vida vencido' }[code] || '');
            const duration = (seconds) => seconds < 60 ? seconds + ' s' : Math.floor(seconds / 60) + ' min';
            Vue.onUnmounted(() => { disposed = true; window.clearInterval(timer); });
            Vue.onMounted(() => {
                timer = window.setInterval(() => { void poll(); }, 60000);
                const reference = sessionStorage.getItem('pige-diagnostic-reference') || '';
                sessionStorage.removeItem('pige-diagnostic-reference');
                if (/^[a-f0-9]{24}$/.test(reference)) {
                    state.reference = reference;
                    state.filtersOpen = true;
                    void load().then(showResults);
                }
                else
                    void load();
            });
            return { state, listId, showResults, load, search, page, download, pretty, date, reset, preset, correlate, recurrence, serviceName, levelName, queueName, failures, statusName, badge, duration, probeName };
        } };
})(PigeDiagnostics || (PigeDiagnostics = {}));
var PigeDiary;
(function (PigeDiary) {
    const emptyLesson = () => ({ academic_period_id: '', lesson_date: today(), lesson_count: 1, content: '', skills: '', methodology: '', activities: '', homework: '', notes: '' });
    const emptyPlan = (d) => ({ class_group_id: d?.class_group_id || '', component_id: d?.component_id || '', academic_period_id: '', teacher_assignment_id: d?.teacher_assignment_id || '', objectives: '', thematic_units: '', knowledge_objects: '', bncc_references: '', methodology: '', resources: '', assessment_strategy: '', notes: '', status: 'draft' });
    const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const groups = [
        { label: 'Hoje', pages: [{ id: 'dashboard', label: 'Pendências', tab: 'dashboard' }] },
        { label: 'Aulas e chamada', pages: [
                { id: 'diaries', label: 'Aulas', tab: 'diaries' }, { id: 'attendance', label: 'Frequência', tab: 'diaries' },
                { id: 'planning', label: 'Planejamento', tab: 'planning' }
            ] },
        { label: 'Aprendizagem', pages: [
                { id: 'assessments', label: 'Avaliações e recuperação', tab: 'assessments' }, { id: 'opinions', label: 'Pareceres', tab: 'opinions' },
                { id: 'records', label: 'Registros pedagógicos', tab: 'records' }
            ] },
        { label: 'Acompanhamento', pages: [
                { id: 'occurrences', label: 'Ocorrências', tab: 'occurrences' }, { id: 'materials', label: 'Materiais', tab: 'materials' },
                { id: 'communications', label: 'Comunicações', tab: 'communications', permission: 'communications.send' }
            ] },
        { label: 'Fechamento', pages: [
                { id: 'review', label: 'Conferência e retificações', tab: 'diaries' }, { id: 'results', label: 'Consolidação', tab: 'assessments' },
                { id: 'bulletins', label: 'Boletins da turma', tab: 'bulletins', permission: 'diary.reports' },
                { id: 'reports', label: 'Relatórios', tab: 'diaries', permission: 'diary.reports' }
            ] },
        { label: 'Configuração', pages: [
                { id: 'setup', label: 'Períodos', tab: 'setup', permission: 'diary.configure' },
                { id: 'components', label: 'Componentes', tab: 'setup', permission: 'diary.configure' },
                { id: 'catalog', label: 'Catálogo e vigência', tab: 'setup', permission: 'diary.configure' },
                { id: 'new-diary', label: 'Abrir diário', tab: 'setup', permission: 'diary.configure' },
                { id: 'rules', label: 'Regras', tab: 'assessments', permission: 'diary.configure' }
            ] }
    ];
    function pilotForSchool(schoolId) {
        return Boolean(schoolId) && new URLSearchParams(location.search).get('diarioPiloto') === schoolId;
    }
    PigeDiary.pilotForSchool = pilotForSchool;
    function clearPilotContext(schoolId) {
        const url = new URL(location.href);
        if (url.searchParams.get('diarioPiloto') !== schoolId)
            return;
        for (const key of ['diarioPiloto', 'guia', 'diario', 'periodo'])
            url.searchParams.delete(key);
        if (url.hash === '#diario')
            url.hash = '';
        history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
    PigeDiary.clearPilotContext = clearPilotContext;
    PigeDiary.component = { props: ['schoolId', 'schoolName', 'catalogEnabled', 'permissions', 'teacherPortal', 'allowMaterials', 'requestedDiary'], render: PigeRenders.diary, emits: ['busy-change'], setup(props, { emit }) {
            const state = Vue.reactive({
                busy: false, error: '', notice: '', tab: 'diaries', page: 'diaries', diaryFilter: '', lessonPeriod: '', dirty: false,
                diaries: [], selected: null, academicYears: [], periods: [], components: [], groups: [], assignments: [], plans: [],
                calendarIds: [], periodForm: { academic_year_id: '', class_group_id: '', name: '', starts_on: '', ends_on: '', order_index: 1, active: true },
                fields: { version: 0, fields: [], standard_columns: {} }, configFields: [], configVersion: 0, newFieldLabel: '', restoreFieldId: '', newFieldScope: 'lesson',
                componentEditing: null,
                lessonEditing: null, planEditing: null, lessonValues: {}, planValues: {},
                attendanceBase: {},
                componentForm: { name: '', code: '', workload_hours: 0, active: true },
                diaryForm: { class_group_id: '', component_id: '', teacher_assignment_id: '', notes: '' },
                teacherSearch: '', teacherPersonId: '', teacherResults: [], teacherSearched: false,
                planForm: emptyPlan(), lessonForm: emptyLesson(),
                selectedLesson: null, attendance: [],
                assessments: [], assessmentEditing: null, selectedAssessment: null, assessmentBaseline: '', assessmentRoster: [],
                assessmentForm: { academic_period_id: '', title: '', kind: 'activity', assessment_date: today(), value_type: 'numeric', max_score: '10', weight: '1', description: '', skills: '', status: 'published' },
                opinions: [], opinionForm: { academic_period_id: '', enrollment_id: '', text: '', status: 'draft' },
                pedagogicalRecords: [], pedagogicalForm: { enrollment_id: '', record_date: today(), kind: 'observation', text: '' },
                closePeriod: '', closeReason: 'Fechamento pedagógico conferido.', reopenReason: '', reopenPeriod: '',
                summary: null,
                history: { closures: [], revisions: [] },
                dashboard: { items: [], totals: {} },
                assessmentRules: [],
                assessmentRuleForm: { period_id: '', method: 'arithmetic', scale_max: '10', decimal_places: 2, minimum_score: '', minimum_attendance_percent: '', justified_absence_counts_as_present: '', recovery_mode: 'none', concept_scale: '', required_opinion: false, version: null },
                periodResults: [],
                materials: [], materialForm: { client_key: PigeOnline.newId(), kind: 'Atividade', title: '', body: '', enrollment_id: '' },
                occurrences: [],
                communicationRecipients: [], communications: [],
                communicationForm: { enrollment_id: '', academic_period_id: '', occurrence_id: '', recipient_guardian_link_ids: [], title: '', message: '', client_key: PigeOnline.newId() },
                occurrenceForm: { academic_period_id: '', enrollment_id: '', occurrence_date: today(), kind: 'pedagogical', title: '', description: '', status: 'draft' },
                bulletinEnrollment: '', bulletin: null,
                reportFrom: '', reportTo: '', reportType: 'class_diary', reportPeriod: '', reportEnrollment: ''
            });
            Vue.watch(() => state.busy, busy => emit('busy-change', busy));
            const base = () => (props.teacherPortal ? '/teacher' : '') + '/schools/' + props.schoolId;
            const can = (p) => props.permissions.includes(p);
            const catalog = Vue.reactive({ drafts: [], name: '', code: '', hours: 0, reason: '', target: '',
                impact: null });
            async function catalogList() { catalog.drafts = await PigeAPI.request(base() + '/diary-catalog/suggestions'); }
            function catalogImpact() {
                catalog.impact = null;
                catalog.reason = '';
                if (catalog.target)
                    void run(async () => {
                        catalog.impact = await PigeAPI.request(base() + '/diary-catalog/' + catalog.target + '/impact');
                    });
            }
            function suggest() {
                return run(async () => {
                    const row = await PigeAPI.post(base() + '/diary-catalog/suggestions', {
                        name: catalog.name, code: catalog.code, workload_hours: catalog.hours
                    });
                    await catalogList();
                    catalog.name = '';
                    catalog.code = '';
                    catalog.hours = 0;
                    catalog.target = row.id;
                    catalog.impact = await PigeAPI.request(base() + '/diary-catalog/' + row.id + '/impact');
                    catalog.reason = '';
                    state.notice = 'Sugestão guardada em rascunho.';
                });
            }
            async function decide(action) {
                const impact = catalog.impact;
                if (!impact || catalog.reason.trim().length < 3)
                    return;
                const verbs = { retire: 'Desativar', publish: 'Publicar', discard: 'Descartar' };
                const reason = catalog.reason, school = props.schoolId;
                if (!await PigeDialogs.confirm(verbs[action] + ' este componente curricular?', {
                    title: 'Componente curricular', confirmLabel: verbs[action] + ' componente', destructive: action !== 'publish'
                }))
                    return;
                if (!active || props.schoolId !== school || catalog.impact !== impact || catalog.reason !== reason)
                    return;
                return run(async () => {
                    await PigeAPI.post(base() + '/diary-catalog/' + impact.id + '/decisions', { action, version: impact.version, reason });
                    catalog.impact = null;
                    catalog.target = '';
                    catalog.reason = '';
                    await loadBase();
                    await catalogList();
                    state.notice = 'Decisão registrada no histórico do componente.';
                });
            }
            const initial = new URLSearchParams(location.search);
            const pilot = props.catalogEnabled === true || pilotForSchool(props.schoolId);
            const materialsAllowed = () => !props.teacherPortal || props.allowMaterials !== false;
            const navigation = Vue.computed(() => groups.map(group => ({ ...group, pages: group.pages.filter(page => (page.id !== 'bulletins' || props.teacherPortal === true) && (page.id !== 'materials' || materialsAllowed()) && (!page.permission || can(page.permission)) && (page.id !== 'catalog' || props.catalogEnabled === true)) })).filter(group => group.pages.length));
            const activeGroup = Vue.computed(() => navigation.value.find(group => group.pages.some(page => page.id === state.page)));
            const filteredDiaries = Vue.computed(() => {
                const term = state.diaryFilter.trim().toLocaleLowerCase('pt-BR');
                return state.diaries.filter(d => [d.year_name, d.class_name, d.component_name, d.teacher_name].join(' ').toLocaleLowerCase('pt-BR').includes(term));
            });
            const lessons = Vue.computed(() => (state.selected?.lessons || []).filter(lesson => !pilot || !state.lessonPeriod || lesson.academic_period_id === state.lessonPeriod));
            async function filterPeriod(event) {
                const select = event.target;
                const next = select.value;
                select.value = state.lessonPeriod;
                if (workspaceDirty.value && !await confirmLeave())
                    return;
                state.lessonPeriod = next;
                select.value = next;
                state.selectedLesson = null;
                syncLink();
            }
            function pageLink(page) {
                const url = new URL(location.href);
                url.searchParams.set('diarioPiloto', props.schoolId);
                url.searchParams.set('guia', page);
                if (state.lessonPeriod)
                    url.searchParams.set('periodo', state.lessonPeriod);
                else
                    url.searchParams.delete('periodo');
                if (state.selected)
                    url.searchParams.set('diario', String(state.selected.id));
                else
                    url.searchParams.delete('diario');
                url.hash = props.teacherPortal ? 'diario' : '/diary';
                return url.pathname + url.search + url.hash;
            }
            function syncLink() { if (pilot)
                history.replaceState(history.state, '', pageLink(state.page)); }
            let active = true;
            async function confirmLeave() {
                const selected = state.selected, page = state.page, school = props.schoolId;
                const accepted = await PigeDialogs.confirm('Há alterações ainda não salvas no diário. Deseja continuar?', {
                    title: 'Sair da edição do diário?', confirmLabel: 'Continuar', cancelLabel: 'Voltar à edição'
                });
                return accepted && active && props.schoolId === school && state.selected === selected && page === state.page;
            }
            function navigatePage(id) {
                const page = navigation.value.flatMap(group => group.pages).find(item => item.id === id);
                if (!page)
                    return false;
                state.page = page.id;
                state.tab = page.tab;
                return true;
            }
            async function go(id) {
                if (id !== state.page && workspaceDirty.value && !await confirmLeave())
                    return;
                if (navigatePage(id)) {
                    syncLink();
                    if (id === 'catalog')
                        void run(catalogList);
                }
            }
            function show(...pages) { return !pilot || pages.includes(state.page); }
            const draftPages = new Set();
            const tracksDrafts = pilot || props.teacherPortal === true;
            const draftSection = () => pilot ? state.page : state.tab;
            async function save(action) {
                if (state.busy)
                    return;
                const page = draftSection();
                await action();
                if (!state.error && state.notice) {
                    draftPages.delete(page);
                    state.dirty = draftPages.size > 0;
                }
            }
            function markDraft(event) {
                if (tracksDrafts && event.target.closest('form,.x-form,td')) {
                    draftPages.add(draftSection());
                    state.dirty = true;
                }
            }
            async function chooseAnother() {
                if (workspaceDirty.value && !await confirmLeave())
                    return;
                draftPages.clear();
                state.dirty = false;
                state.lessonPeriod = '';
                state.selected = null;
                state.selectedLesson = null;
                syncLink();
            }
            if (pilot && !navigatePage(initial.get('guia') || 'dashboard'))
                navigatePage('dashboard');
            const str = (v) => v == null ? '' : String(v);
            const date = (v) => { const x = str(v); return x ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(x.length === 10 ? x + 'T12:00:00Z' : x)) : '—'; };
            const labels = { archived: 'Arquivado', open: 'Aberto', draft: 'Rascunho', submitted: 'Enviado', reviewed: 'Revisado', closed: 'Fechado', present: 'Presente', absent: 'Falta', justified_absence: 'Falta justificada', active: 'Ativo', suspended: 'Suspenso', published: 'Publicada', final: 'Final', pending: 'Pendente', calculated: 'Calculado', below_minimum: 'Abaixo da média', attendance_below_minimum: 'Frequência abaixo do mínimo', opinion_pending: 'Parecer pendente', concept: 'Conceito', follow_up: 'Acompanhamento', intervention: 'Intervenção', recovery: 'Recuperação', adaptation: 'Adaptação', referral: 'Encaminhamento', observation: 'Observação', positive: 'Positiva', pedagogical: 'Pedagógica', behavioral: 'Comportamental', safety: 'Segurança', other: 'Outra', resultados_avaliativos_pendentes: 'Há notas pendentes', sem_resultado_aplicavel: 'Sem resultado aplicável', chamada_pendente: 'Chamada pendente', conceito_fora_da_escala: 'Conceito fora da escala', peso_avaliativo_ausente: 'Peso não definido', resultado_numerico_ausente: 'Nota não informada', frequencia_abaixo_do_limite: 'Frequência abaixo do mínimo', parecer_final_pendente: 'Parecer final pendente' };
            const label = (v) => labels[str(v)] || str(v) || '—';
            async function run(action) { if (state.busy)
                return; state.busy = true; state.error = ''; state.notice = ''; try {
                await action();
            }
            catch (e) {
                state.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                state.busy = false;
            } }
            async function loadBase() {
                const results = await Promise.all([
                    PigeAPI.request(base() + '/diaries'),
                    PigeAPI.request(base() + '/academic-periods'),
                    PigeAPI.request(base() + '/curriculum-components'),
                    can('diary.configure') ? PigeAPI.request(base() + '/academic-years') : Promise.resolve([]),
                    can('diary.configure') ? PigeAPI.request(base() + '/class-groups') : Promise.resolve([]),
                    can('diary.configure') && can('staff.assignments.read') ? PigeAPI.request(base() + '/teacher-assignments') : Promise.resolve([]),
                    PigeAPI.request(base() + '/diary-dashboard'),
                    PigeAPI.request(base() + '/diary-entry-fields')
                ]);
                state.diaries = results[0];
                state.periods = results[1];
                state.components = results[2];
                state.academicYears = results[3];
                state.groups = results[4];
                state.assignments = results[5];
                state.dashboard = results[6];
                const current = results[7];
                if (compositionDirty.value)
                    state.fields = current;
                else
                    setComposition(current);
                if (!state.periodForm.academic_year_id && state.academicYears.length) {
                    const year = state.academicYears.find(x => x.status === 'active' || x.active) || state.academicYears[0];
                    state.periodForm.academic_year_id = str(year.id);
                }
            }
            async function load() { await run(loadBase); }
            async function loadDiary(d) {
                const endpoint = base() + '/diaries/' + d.id;
                const [selected, summary, history, plans, assessments, rules, occurrences, opinions, records, communications, materials] = await Promise.all([
                    PigeAPI.request(endpoint), PigeAPI.request(endpoint + '/summary'),
                    PigeAPI.request(endpoint + '/history'),
                    PigeAPI.request(base() + '/curriculum-plans?class_group_id=' + encodeURIComponent(d.class_group_id) + '&component_id=' + encodeURIComponent(d.component_id)),
                    PigeAPI.request(endpoint + '/assessments'), PigeAPI.request(endpoint + '/assessment-rules'),
                    PigeAPI.request(endpoint + '/occurrences'), PigeAPI.request(endpoint + '/opinions'),
                    PigeAPI.request(endpoint + '/pedagogical-records'), PigeAPI.request(endpoint + '/communications'),
                    materialsAllowed() ? PigeAPI.request(endpoint + '/materials') : Promise.resolve([])
                ]);
                const changed = state.selected?.id !== d.id;
                state.reopenPeriod = '';
                state.selected = selected;
                state.summary = summary;
                state.history = history;
                state.plans = plans;
                state.assessments = assessments;
                state.assessmentRules = rules;
                state.occurrences = occurrences;
                state.opinions = opinions;
                state.pedagogicalRecords = records;
                state.communications = communications;
                state.selectedLesson = null;
                state.attendance = [];
                state.assessmentEditing = null;
                state.selectedAssessment = null;
                state.assessmentRoster = [];
                state.periodResults = [];
                state.materials = materials;
                if (changed) {
                    state.materialForm = { client_key: PigeOnline.newId(), kind: 'Atividade', title: '', body: '', enrollment_id: '' };
                    resetPlan();
                    resetLesson();
                    state.assessmentForm = { academic_period_id: '', title: '', kind: 'activity', assessment_date: today(), value_type: 'numeric', max_score: '10', weight: '1', description: '', skills: '', status: 'published' };
                    state.opinionForm = { academic_period_id: '', enrollment_id: '', text: '', status: 'draft' };
                    state.pedagogicalForm = { enrollment_id: '', record_date: today(), kind: 'observation', text: '' };
                    state.reportPeriod = '';
                    state.reportEnrollment = '';
                    state.closePeriod = '';
                }
                state.occurrenceForm = { academic_period_id: '', enrollment_id: '', occurrence_date: today(), kind: 'pedagogical', title: '', description: '', status: 'draft' };
                const firstPeriod = periodsFor(d)[0];
                selectRulePeriod(firstPeriod ? str(firstPeriod.id) : '');
                state.communicationRecipients = [];
                state.communicationForm = { enrollment_id: '', academic_period_id: '', occurrence_id: '', recipient_guardian_link_ids: [], title: '', message: '', client_key: PigeOnline.newId() };
            }
            async function selectDiary(d, discardApproved = false) {
                if (state.selected?.id !== d.id && discardApproved !== true && workspaceDirty.value && !await confirmLeave())
                    return;
                await run(async () => {
                    await loadDiary(d);
                    draftPages.clear();
                    state.dirty = false;
                    state.lessonPeriod = '';
                    syncLink();
                });
            }
            function selectRulePeriod(periodId) { const rule = state.assessmentRules.find(x => x.academic_period_id === periodId); state.assessmentRuleForm = { period_id: periodId, method: str(rule?.method) || 'arithmetic', scale_max: str(rule?.scale_max) || '10', decimal_places: Number(rule?.decimal_places ?? 2), minimum_score: str(rule?.minimum_score), minimum_attendance_percent: str(rule?.minimum_attendance_percent), justified_absence_counts_as_present: rule?.justified_absence_counts_as_present == null ? '' : String(rule.justified_absence_counts_as_present), recovery_mode: str(rule?.recovery_mode) || 'none', concept_scale: Array.isArray(rule?.concept_scale) ? rule.concept_scale.join(', ') : '', required_opinion: Boolean(rule?.required_opinion), version: rule?.version == null ? null : Number(rule.version) }; }
            async function saveAssessmentRule() { if (!state.selected || !state.assessmentRuleForm.period_id)
                return; await run(async () => { const f = state.assessmentRuleForm; const body = { method: f.method, scale_max: f.scale_max, decimal_places: f.decimal_places, minimum_score: f.minimum_score || null, minimum_attendance_percent: f.minimum_attendance_percent || null, justified_absence_counts_as_present: f.minimum_attendance_percent ? (f.justified_absence_counts_as_present === 'true') : null, recovery_mode: f.recovery_mode, concept_scale: f.method === 'concept' ? f.concept_scale.split(/[,;]+/).map(x => x.trim()).filter(Boolean) : [], required_opinion: f.required_opinion, version: f.version }; const saved = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/assessment-rules/' + f.period_id, { method: 'PUT', body: JSON.stringify(body) }); state.assessmentRules = state.assessmentRules.filter(x => x.academic_period_id !== f.period_id).concat(saved); selectRulePeriod(f.period_id); state.notice = 'Regra salva. Consolide o período para atualizar os resultados.'; }); }
            async function loadPeriodResults() { if (!state.selected || !state.assessmentRuleForm.period_id)
                return; await run(async () => { const r = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/periods/' + state.assessmentRuleForm.period_id + '/results'); state.periodResults = r.items; }); }
            async function consolidatePeriod() { if (!state.selected || !state.assessmentRuleForm.period_id)
                return; await run(async () => { const r = await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/periods/' + state.assessmentRuleForm.period_id + '/consolidate', { version: state.selected.version }); state.periodResults = r.results; state.notice = 'Período consolidado. ' + r.pending + ' resultado(s) pendente(s).'; await loadBase(); }); }
            async function saveOccurrence() { if (!state.selected)
                return; await run(async () => { const f = state.occurrenceForm; await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/occurrences', { ...f, academic_period_id: f.academic_period_id || null }); state.occurrences = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/occurrences'); state.occurrenceForm = { academic_period_id: f.academic_period_id, enrollment_id: '', occurrence_date: today(), kind: 'pedagogical', title: '', description: '', status: 'draft' }; state.notice = 'Ocorrência registrada no Diário.'; }); }
            async function loadCommunicationRecipients() { if (!state.selected || !state.communicationForm.enrollment_id) {
                state.communicationRecipients = [];
                state.communicationForm.recipient_guardian_link_ids = [];
                return;
            } const query = '?enrollment_id=' + encodeURIComponent(state.communicationForm.enrollment_id); state.communicationRecipients = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/communication-recipients' + query); state.communicationForm.recipient_guardian_link_ids = []; }
            function communicationOccurrenceChanged() { const occurrence = state.occurrences.find(x => x.id === state.communicationForm.occurrence_id); if (occurrence?.academic_period_id)
                state.communicationForm.academic_period_id = str(occurrence.academic_period_id); }
            async function sendCommunication() { if (!state.selected)
                return; await run(async () => { const f = state.communicationForm; const result = await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/communications', { ...f, academic_period_id: f.academic_period_id || null, occurrence_id: f.occurrence_id || null }); state.communications = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/communications'); state.communicationForm = { ...f, occurrence_id: '', recipient_guardian_link_ids: [], title: '', message: '', client_key: PigeOnline.newId() }; state.communicationRecipients = []; state.notice = result.created ? 'Comunicado disponibilizado no portal para ' + result.created + ' conta(s).' : 'Esta operação já havia sido processada; nenhum comunicado duplicado foi criado.'; }); }
            function periodsFor(d) {
                const group = state.groups.find(g => g.id === d.class_group_id);
                const ids = group?.academic_period_ids || d.academic_period_ids;
                return state.periods.filter(p => p.academic_year_id === d.academic_year_id && (Array.isArray(ids) && ids.length ? ids.includes(p.id) : !p.class_calendar_only));
            }
            function loadCalendar() {
                const group = state.groups.find(g => g.id === state.periodForm.class_group_id);
                state.calendarIds = Array.isArray(group?.academic_period_ids) && group.academic_period_ids.length ? [...group.academic_period_ids] :
                    state.periods.filter(p => p.academic_year_id === state.periodForm.academic_year_id && !p.class_calendar_only).map(p => p.id);
            }
            async function saveCalendar() {
                await run(async () => {
                    const group = state.groups.find(g => g.id === state.periodForm.class_group_id);
                    if (!group)
                        return;
                    await PigeAPI.request(base() + '/class-groups/' + group.id + '/calendar', { method: 'PUT', body: JSON.stringify({ period_ids: state.calendarIds, version: group.version }) });
                    await loadBase();
                    loadCalendar();
                    state.notice = 'Calendário da turma atualizado.';
                });
            }
            async function createPeriod() { await run(async () => { await PigeAPI.post(base() + '/academic-periods', state.periodForm); state.periodForm = { class_group_id: state.periodForm.class_group_id, academic_year_id: state.periodForm.academic_year_id, name: '', starts_on: '', ends_on: '', order_index: state.periodForm.order_index + 1, active: true }; await loadBase(); loadCalendar(); state.notice = 'Período letivo criado.'; }); }
            const compositionDirty = Vue.computed(() => JSON.stringify(state.configFields) !== JSON.stringify(state.fields.fields));
            function setComposition(settings) {
                state.fields = settings;
                state.configVersion = settings.version;
                state.configFields = settings.fields.map(field => ({ ...field }));
            }
            const restorableFields = Vue.computed(() => Object.keys(state.fields.standard_columns).filter(id => !state.configFields.some(field => field.id === id)));
            function restoreField() {
                const id = state.restoreFieldId;
                if (!restorableFields.value.includes(id) || state.configFields.length >= 40)
                    return;
                state.configFields.push({ id, scope: id.startsWith('standard-plan-') ? 'plan' : 'lesson', label: state.fields.standard_labels?.[id] || '' });
                state.restoreFieldId = '';
            }
            function addField() {
                const label = state.newFieldLabel.trim();
                if (label.length < 2 || state.configFields.length >= 40)
                    return;
                state.configFields.push({ id: PigeOnline.newId(), label, scope: state.newFieldScope });
                state.newFieldLabel = '';
            }
            function moveField(index, offset) {
                const target = index + offset;
                if (target < 0 || target >= state.configFields.length)
                    return;
                const [field] = state.configFields.splice(index, 1);
                state.configFields.splice(target, 0, field);
            }
            async function saveFields() {
                await run(async () => {
                    const result = await PigeAPI.request(base() + '/diary-entry-fields', { method: 'PUT',
                        body: JSON.stringify({ version: state.configVersion, fields: state.configFields }) });
                    setComposition(result);
                    state.notice = 'Composição atualizada para esta escola.';
                });
            }
            function resetComponent() {
                state.componentEditing = null;
                state.componentForm = { name: '', code: '', workload_hours: 0, active: true };
            }
            function editComponent(row) {
                state.componentEditing = row;
                state.componentForm = { name: str(row.name), code: str(row.code), workload_hours: Number(row.workload_hours), active: Boolean(row.active) };
                focusHeading('diary-component-heading');
            }
            async function createComponent() {
                await run(async () => {
                    const endpoint = base() + '/curriculum-components', editing = state.componentEditing;
                    if (editing)
                        await PigeAPI.request(endpoint + '/' + editing.id, { method: 'PATCH', body: JSON.stringify({ ...state.componentForm, version: editing.version }) });
                    else
                        await PigeAPI.post(endpoint, state.componentForm);
                    resetComponent();
                    await loadBase();
                    state.notice = editing ? 'Componente curricular atualizado.' : 'Componente curricular criado.';
                });
            }
            async function removeComponent(row) {
                if (state.busy || !can('diary.configure'))
                    return;
                const school = props.schoolId, version = row.version;
                const reason = await PigeDialogs.prompt('Componentes com registros serão desativados. Componentes sem vínculos serão excluídos.', {
                    title: 'Retirar ' + row.name + '?', inputLabel: 'Justificativa', minLength: 3, maxLength: 1000,
                    confirmLabel: 'Confirmar retirada', destructive: true
                });
                if (reason === null || !active || props.schoolId !== school || !can('diary.configure') || !state.components.some(item => item.id === row.id && item.version === version))
                    return;
                await run(async () => {
                    const result = await PigeAPI.post(base() + '/curriculum-components/' + row.id + '/remove', { version, reason });
                    if (state.componentEditing?.id === row.id)
                        resetComponent();
                    await loadBase();
                    state.notice = result.action === 'retired' ? 'Componente desativado. Os vínculos históricos foram preservados.' : 'Componente sem vínculos removido.';
                });
            }
            const existingDiary = Vue.computed(() => state.diaries.find(row => row.class_group_id === state.diaryForm.class_group_id && row.component_id === state.diaryForm.component_id));
            const selectedComponent = Vue.computed(() => state.components.find(row => row.id === state.diaryForm.component_id));
            const matchingAssignments = Vue.computed(() => {
                const subject = str(selectedComponent.value?.name).trim().toLocaleLowerCase('pt-BR');
                if (!subject)
                    return [];
                return state.assignments.filter(row => row.active && row.class_group_id === state.diaryForm.class_group_id &&
                    (!str(row.subject_name).trim() || str(row.subject_name).trim().toLocaleLowerCase('pt-BR') === subject));
            });
            function resetTeacherSearch() {
                state.teacherPersonId = '';
                state.teacherResults = [];
                state.teacherSearched = false;
            }
            function syncDiaryAssignment() {
                state.diaryForm.teacher_assignment_id = existingDiary.value?.teacher_assignment_id || '';
                state.teacherSearch = '';
                resetTeacherSearch();
            }
            async function configureTeacher(d) {
                if (pilot) {
                    await go('new-diary');
                    if (state.page !== 'new-diary')
                        return;
                }
                else
                    state.tab = 'setup';
                state.diaryForm.class_group_id = d.class_group_id;
                state.diaryForm.component_id = d.component_id;
                syncDiaryAssignment();
                focusHeading('diary-assignment-heading');
            }
            async function searchTeachers() {
                const term = state.teacherSearch.trim();
                if (term.length < 2)
                    return;
                await run(async () => {
                    resetTeacherSearch();
                    const result = await PigeAPI.request(base() + '/teachers?q=' + encodeURIComponent(term) + '&page_size=30');
                    if (state.teacherSearch.trim() === term) {
                        state.teacherResults = result.items.filter(row => row.person.active);
                        state.teacherSearched = true;
                    }
                });
            }
            async function createDiary() {
                await run(async () => {
                    const current = existingDiary.value;
                    const form = state.diaryForm;
                    let assignment = form.teacher_assignment_id || null;
                    if (state.teacherPersonId && selectedComponent.value) {
                        const row = await PigeAPI.post(base() + '/teacher-assignments', { teacher_person_id: state.teacherPersonId,
                            class_group_id: form.class_group_id, subject_name: str(selectedComponent.value.name), active: true });
                        if (!state.assignments.some(item => item.id === row.id))
                            state.assignments.push(row);
                        assignment = row.id;
                        form.teacher_assignment_id = row.id;
                        resetTeacherSearch();
                    }
                    let diary;
                    if (current) {
                        diary = await PigeAPI.request(base() + '/diaries/' + current.id + '/teacher-assignment', { method: 'PUT', body: JSON.stringify({ version: current.version, teacher_assignment_id: assignment }) });
                    }
                    else {
                        diary = await PigeAPI.post(base() + '/diaries', { ...form, teacher_assignment_id: assignment });
                    }
                    state.diaryForm = { class_group_id: '', component_id: '', teacher_assignment_id: '', notes: '' };
                    state.teacherSearch = '';
                    resetTeacherSearch();
                    await loadBase();
                    await loadDiary(diary);
                    if (pilot) {
                        navigatePage('diaries');
                        syncLink();
                    }
                    else
                        state.tab = 'diaries';
                    state.notice = current ? 'Vínculo docente do diário atualizado.' : 'Diário aberto.';
                });
            }
            function focusHeading(id) {
                void Vue.nextTick(() => document.getElementById?.(id)?.focus());
            }
            function storedFields(row) {
                if (!row)
                    return [];
                const fields = Array.isArray(row.extra_fields) ? row.extra_fields : [];
                const items = fields.map(field => {
                    const value = field.column ? row[field.column] : field.value;
                    return { ...field, value: Array.isArray(value) ? value.join(', ') : str(value) };
                });
                // Documentos anteriores à migração contêm apenas as colunas nativas.
                const scope = row.lesson_date ? 'lesson' : 'plan';
                for (const [id, column] of Object.entries(state.fields.standard_columns)) {
                    if (!id.startsWith('standard-' + scope + '-') || items.some(field => field.id === id) || !row[column])
                        continue;
                    const value = row[column], label = state.fields.standard_labels?.[id];
                    if (label && (!Array.isArray(value) || value.length))
                        items.push({ id, column, label, value: Array.isArray(value) ? value.join(', ') : str(value) });
                }
                return items;
            }
            function editableValues(row, scope) {
                const active = new Set(state.fields.fields.filter(field => field.scope === scope).map(field => field.id));
                return Object.fromEntries(storedFields(row).filter(field => !field.column && active.has(field.id)).map(field => [field.id, field.value]));
            }
            function resetPlan() {
                state.planEditing = null;
                state.planValues = {};
                state.planForm = emptyPlan(state.selected);
            }
            function editPlan(row) {
                resetPlan();
                state.planEditing = row;
                state.planValues = editableValues(row, 'plan');
                for (const key of Object.keys(state.planForm)) {
                    state.planForm[key] = key === 'bncc_references' && Array.isArray(row[key]) ? row[key].join(', ') : str(row[key]);
                }
                focusHeading('diary-plan-heading');
            }
            async function createPlan() {
                if (!state.selected)
                    return;
                await run(async () => {
                    const f = state.planForm, editing = state.planEditing, endpoint = base() + '/curriculum-plans';
                    const body = { ...f, academic_period_id: f.academic_period_id || null, teacher_assignment_id: f.teacher_assignment_id || null,
                        bncc_references: f.bncc_references.split(/[\s,;]+/).filter(Boolean), field_values: state.planValues };
                    if (editing)
                        await PigeAPI.request(endpoint + '/' + editing.id, { method: 'PATCH', body: JSON.stringify({ ...body, version: editing.version }) });
                    else
                        await PigeAPI.post(endpoint, body);
                    state.plans = await PigeAPI.request(endpoint + '?class_group_id=' + encodeURIComponent(f.class_group_id) + '&component_id=' + encodeURIComponent(f.component_id));
                    resetPlan();
                    state.notice = editing ? 'Planejamento atualizado.' : 'Planejamento registrado.';
                });
            }
            function resetLesson() { state.lessonEditing = null; state.lessonValues = {}; state.lessonForm = emptyLesson(); }
            async function editLesson(row) {
                if (pilot && state.page !== 'diaries') {
                    await go('diaries');
                    if (state.page !== 'diaries')
                        return;
                }
                syncLink();
                state.lessonEditing = row;
                state.lessonValues = editableValues(row, 'lesson');
                const { academic_period_id, lesson_date, lesson_count, content, skills, methodology, activities, homework, notes } = row;
                state.lessonForm = { academic_period_id: academic_period_id || '', lesson_date, lesson_count, content, skills, methodology, activities, homework, notes };
                focusHeading('diary-lesson-heading');
            }
            async function createLesson() {
                if (!state.selected)
                    return;
                await run(async () => {
                    const endpoint = base() + '/diaries/' + state.selected.id + '/lessons', editing = state.lessonEditing;
                    const body = { ...state.lessonForm, academic_period_id: state.lessonForm.academic_period_id || null, field_values: state.lessonValues };
                    if (editing)
                        await PigeAPI.request(endpoint + '/' + editing.id, { method: 'PATCH', body: JSON.stringify({ ...body, version: editing.version }) });
                    else
                        await PigeAPI.post(endpoint, body);
                    const period = state.lessonForm.academic_period_id;
                    resetLesson();
                    state.lessonForm.academic_period_id = period;
                    await loadDiary(state.selected);
                    state.notice = editing ? 'Aula atualizada.' : 'Aula registrada.';
                });
            }
            async function removeLesson() {
                const diary = state.selected, lesson = state.lessonEditing;
                if (!diary || !lesson || state.busy || diary.status !== 'open' || !can('diary.write'))
                    return;
                const school = props.schoolId, version = lesson.version;
                const reason = await PigeDialogs.prompt('Somente aulas sem chamada e sem fechamento anterior podem ser removidas.', {
                    title: 'Remover aula de ' + date(lesson.lesson_date) + '?', inputLabel: 'Justificativa', minLength: 3, maxLength: 1000,
                    confirmLabel: 'Confirmar remoção da aula', destructive: true
                });
                if (reason === null || !active || props.schoolId !== school || state.selected !== diary || diary.status !== 'open' || !can('diary.write') || state.lessonEditing !== lesson || lesson.version !== version)
                    return;
                await run(async () => {
                    await PigeAPI.post(base() + '/diaries/' + diary.id + '/lessons/' + lesson.id + '/remove', { version, reason });
                    resetLesson();
                    await loadDiary(diary);
                    state.notice = 'Aula removida do diário.';
                });
            }
            function attendancePath(lesson) { return base() + '/diaries/' + state.selected.id + '/lessons/' + lesson.id + '/attendance'; }
            async function fetchAttendance(lesson) {
                const result = await PigeAPI.request(attendancePath(lesson));
                state.selectedLesson = result.lesson;
                state.attendanceBase = Object.fromEntries(result.roster.map(r => [r.enrollment_id, { status: r.attendance?.status || '', note: r.attendance?.note || '' }]));
                state.attendance = result.roster.map(r => ({ ...r, attendance: r.attendance || { status: '', note: '' } }));
            }
            const changedAttendance = Vue.computed(() => state.attendance.filter(r => {
                const previous = state.attendanceBase[r.enrollment_id], current = r.attendance;
                return current?.status && (previous?.status !== current.status || previous?.note !== current.note);
            }));
            const pendingAttendance = Vue.computed(() => state.attendance.filter(row => !row.attendance?.status).length);
            function markPendingPresent() {
                for (const row of state.attendance)
                    if (row.attendance && !row.attendance.status)
                        row.attendance.status = 'present';
            }
            async function confirmDiscardAttendance() {
                const lesson = state.selectedLesson, selected = state.selected;
                const accepted = await PigeDialogs.confirm('As presenças, faltas e justificativas em edição serão descartadas.', {
                    title: 'Descartar as alterações desta chamada?', confirmLabel: 'Descartar alterações', destructive: true
                });
                return accepted && active && state.selectedLesson === lesson && state.selected === selected;
            }
            async function closeAttendance() {
                if (changedAttendance.value.length && !await confirmDiscardAttendance())
                    return false;
                state.selectedLesson = null;
                state.attendance = [];
                state.attendanceBase = {};
                return true;
            }
            async function openAttendance(lesson) {
                if (!state.selected || (state.selectedLesson && changedAttendance.value.length && !await confirmDiscardAttendance()))
                    return;
                await run(async () => { await fetchAttendance(lesson); focusHeading('diary-attendance-heading'); });
            }
            async function saveAttendance() {
                const lesson = state.selectedLesson;
                if (!state.selected || !lesson || !changedAttendance.value.length)
                    return;
                await run(async () => {
                    const items = changedAttendance.value.map(r => ({ enrollment_id: r.enrollment_id, status: r.attendance.status, note: r.attendance.note,
                        version: r.attendance.version ?? null, expected_empty: r.attendance.version == null }));
                    await PigeAPI.request(attendancePath(lesson), { method: 'PUT', body: JSON.stringify({ items }) });
                    await fetchAttendance(lesson);
                    state.summary = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/summary');
                    state.notice = items.length + ' registro(s) de frequência salvo(s).';
                });
            }
            function editAssessment(assessment) {
                state.assessmentEditing = assessment;
                state.assessmentForm = { academic_period_id: str(assessment.academic_period_id), title: str(assessment.title), kind: str(assessment.kind), assessment_date: str(assessment.assessment_date), value_type: str(assessment.value_type), max_score: str(assessment.max_score), weight: str(assessment.weight), description: str(assessment.description), skills: str(assessment.skills), status: str(assessment.status) };
                state.tab = 'assessments';
            }
            function cancelAssessmentEdit() {
                state.assessmentEditing = null;
                state.assessmentForm = { academic_period_id: state.assessmentForm.academic_period_id, title: '', kind: 'activity', assessment_date: today(), value_type: 'numeric', max_score: '10', weight: '1', description: '', skills: '', status: 'published' };
            }
            async function createAssessment() {
                if (!state.selected)
                    return;
                await run(async () => {
                    const f = state.assessmentForm;
                    const body = { ...f, academic_period_id: f.academic_period_id || null, max_score: f.value_type === 'numeric' ? (f.max_score || null) : null, weight: f.weight || null };
                    const path = base() + '/diaries/' + state.selected.id + '/assessments';
                    const editing = state.assessmentEditing;
                    if (editing)
                        await PigeAPI.request(path + '/' + editing.id, { method: 'PATCH', body: JSON.stringify({ ...body, version: editing.version }) });
                    else
                        await PigeAPI.post(path, body);
                    cancelAssessmentEdit();
                    state.assessments = await PigeAPI.request(path);
                    state.notice = editing ? 'Avaliação atualizada. Consolide o período para atualizar o boletim.' : 'Avaliação criada.';
                });
            }
            function gradeValues() {
                return JSON.stringify(state.assessmentRoster.map(({ enrollment_id, result }) => [enrollment_id, str(result?.numeric_score), str(result?.concept), str(result?.note)]));
            }
            const workspaceDirty = Vue.computed(() => state.dirty || compositionDirty.value || changedAttendance.value.length > 0 ||
                Boolean(state.selectedAssessment && gradeValues() !== state.assessmentBaseline));
            async function openAssessment(a) {
                if (!state.selected)
                    return;
                await run(async () => {
                    const result = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/assessments/' + a.id + '/results');
                    state.selectedAssessment = result.instrument;
                    state.assessmentRoster = result.roster.map(r => ({ ...r, result: r.result || { numeric_score: null, concept: '', note: '' } }));
                    state.assessmentBaseline = gradeValues();
                });
            }
            async function saveAssessmentResults() {
                if (!state.selected || !state.selectedAssessment)
                    return;
                await run(async () => {
                    const numeric = state.selectedAssessment.value_type === 'numeric';
                    const filled = (r) => numeric ? r.result?.numeric_score !== null && r.result?.numeric_score !== undefined && str(r.result.numeric_score).trim() !== '' : Boolean(str(r.result?.concept).trim());
                    if (state.assessmentRoster.some(r => r.result?.id && !filled(r)))
                        throw new Error('Para corrigir uma nota já salva, informe o novo resultado.');
                    const rows = state.assessmentRoster.filter(filled);
                    if (!rows.length)
                        throw new Error('Informe ao menos uma nota ou conceito para salvar.');
                    const assessment = state.selectedAssessment;
                    await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/assessments/' + assessment.id + '/results', { method: 'PUT', body: JSON.stringify({ items: rows.map(r => ({ enrollment_id: r.enrollment_id, numeric_score: numeric ? r.result.numeric_score : null, concept: numeric ? '' : str(r.result?.concept).trim(), note: str(r.result?.note), version: r.result?.version ?? null })) }) });
                    await loadDiary(state.selected);
                    state.notice = rows.length + ' resultado(s) salvo(s).';
                });
            }
            async function saveOpinion() { if (!state.selected)
                return; await run(async () => { await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/opinions', { ...state.opinionForm, academic_period_id: state.opinionForm.academic_period_id || null }); state.opinionForm = { academic_period_id: state.opinionForm.academic_period_id, enrollment_id: '', text: '', status: 'draft' }; state.opinions = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/opinions'); state.notice = 'Parecer salvo.'; }); }
            async function createPedagogicalRecord() { if (!state.selected)
                return; await run(async () => { await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/pedagogical-records', state.pedagogicalForm); state.pedagogicalForm = { enrollment_id: '', record_date: today(), kind: 'observation', text: '' }; state.pedagogicalRecords = await PigeAPI.request(base() + '/diaries/' + state.selected.id + '/pedagogical-records'); state.notice = 'Registro pedagógico incluído.'; }); }
            async function submitDiary() { if (!state.selected)
                return; await run(async () => { await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/submit', { version: state.selected.version }); await loadDiary(state.selected); state.notice = 'Diário enviado para revisão.'; }); }
            async function reviewDiary() { if (!state.selected)
                return; await run(async () => { await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/review', { version: state.selected.version }); await loadDiary(state.selected); state.notice = 'Diário marcado como revisado.'; }); }
            async function closeDiary() { if (!state.selected)
                return; await run(async () => { const period = Boolean(state.closePeriod); await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/close', { academic_period_id: state.closePeriod || null, reason: state.closeReason, version: state.selected.version }); await loadDiary(state.selected); state.notice = period ? 'Período fechado.' : 'Diário fechado.'; }); }
            async function resumeDiary() {
                const diary = state.selected;
                if (!diary)
                    return;
                await run(async () => {
                    await PigeAPI.post(base() + '/diaries/' + diary.id + '/resume', { version: diary.version });
                    await loadDiary(diary);
                    state.notice = 'Lançamentos liberados nos períodos abertos.';
                });
            }
            async function reopenDiary() { if (!state.selected)
                return; await run(async () => { await PigeAPI.post(base() + '/diaries/' + state.selected.id + '/reopen', { academic_period_id: state.reopenPeriod || null, reason: state.reopenReason, version: state.selected.version }); state.reopenReason = ''; await loadDiary(state.selected); state.notice = 'Diário reaberto com registro de retificação.'; }); }
            async function publishMaterial() {
                if (!state.selected)
                    return;
                await run(async () => {
                    const path = base() + '/diaries/' + state.selected.id + '/materials', draft = state.materialForm;
                    await PigeAPI.post(path, { ...draft, enrollment_id: draft.enrollment_id || null });
                    state.materials = await PigeAPI.request(path);
                    state.materialForm = { client_key: PigeOnline.newId(), kind: 'Atividade', title: '', body: '', enrollment_id: '' };
                    state.notice = 'Material publicado no portal do aluno e do responsável.';
                });
            }
            async function printMaterial(id) { if (state.selected)
                await run(() => PigeAPI.download(base() + '/diaries/' + state.selected.id + '/materials/' + id + '/print.pdf', 'material-escolar.pdf')); }
            Vue.watch(() => state.selected?.id, () => { state.bulletinEnrollment = ''; state.bulletin = null; });
            function readBulletin(pdf = false) {
                const enrollment = state.bulletinEnrollment, diary = state.selected?.id;
                if (!pdf)
                    state.bulletin = null;
                if (!props.teacherPortal || !diary || !enrollment || !can('diary.reports'))
                    return;
                const url = base() + '/diaries/' + diary + '/bulletin/' + enrollment;
                return run(async () => {
                    if (pdf) {
                        await PigeAPI.download(url + '?pdf=true', 'boletim-do-componente.pdf');
                        return;
                    }
                    const data = await PigeAPI.request(url);
                    if (active && state.selected?.id === diary && state.bulletinEnrollment === enrollment)
                        state.bulletin = data;
                });
            }
            async function report() { if (state.selected)
                await run(() => { const q = new URLSearchParams(); if (['attendance', 'pedagogical_register'].includes(state.reportType)) {
                    if (state.reportFrom)
                        q.set('date_from', state.reportFrom);
                    if (state.reportTo)
                        q.set('date_to', state.reportTo);
                } if (state.reportPeriod)
                    q.set('academic_period_id', state.reportPeriod); if (state.reportType === 'student_record' && state.reportEnrollment)
                    q.set('enrollment_id', state.reportEnrollment); const query = q.toString(); return PigeAPI.download(base() + '/diaries/' + state.selected.id + '/reports/' + state.reportType + '.pdf' + (query ? '?' + query : ''), 'diario-' + state.reportType + '.pdf'); }); }
            let handled;
            async function openRequestedDiary() {
                const request = props.requestedDiary;
                if (!request || handled === request || state.busy || (request.tab === 'materials' && !materialsAllowed()))
                    return;
                const diary = state.diaries.find(item => item.id === request.id);
                if (!diary)
                    return;
                handled = request;
                if (state.selected?.id !== diary.id) {
                    await selectDiary(diary, request.discardApproved === true);
                    if (!active || props.requestedDiary !== request || state.selected?.id !== diary.id)
                        return;
                }
                else if (!request.discardApproved && workspaceDirty.value && state.page !== request.tab && !await confirmLeave())
                    return;
                const target = request.tab === 'grades' ? 'assessments' : request.tab || 'diaries';
                if (pilot) {
                    navigatePage(target);
                    syncLink();
                }
                else
                    state.tab = target === 'attendance' ? 'diaries' : target;
                if (request.tab === 'grades')
                    focusHeading('diary-grade-heading');
                if (request.tab === 'attendance')
                    focusHeading('diary-lessons-heading');
            }
            Vue.watch(() => props.requestedDiary, openRequestedDiary);
            Vue.watch(() => state.busy, openRequestedDiary);
            Vue.onMounted(async () => {
                await load();
                if (pilot && state.page === 'catalog')
                    await run(catalogList);
                if (props.requestedDiary) {
                    openRequestedDiary();
                    return;
                }
                if (pilot && (!props.teacherPortal || location.hash === '#diario')) {
                    const diary = state.diaries.find(item => item.id === initial.get('diario'));
                    if (diary) {
                        await selectDiary(diary);
                        const period = initial.get('periodo');
                        if (period && state.periods.some(p => p.id === period && p.academic_year_id === diary.academic_year_id)) {
                            state.lessonPeriod = period;
                            syncLink();
                        }
                    }
                    else
                        syncLink();
                }
            });
            Vue.onUnmounted(() => { active = false; emit('busy-change', false); });
            return { props, state, readBulletin, workspaceDirty, existingDiary, matchingAssignments, configureTeacher, syncDiaryAssignment, resetTeacherSearch, searchTeachers, compositionDirty, setComposition, restorableFields, restoreField, addField, moveField, saveFields, editComponent, resetComponent, removeComponent, editLesson, resetLesson, removeLesson, editPlan, resetPlan, storedFields, markPendingPresent, pendingAttendance, changedAttendance, closeAttendance, periodsFor, loadCalendar, saveCalendar, pilot, catalog, catalogImpact, suggest, decide, lessons, filterPeriod, save, navigation, activeGroup, filteredDiaries, pageLink, go, show, chooseAnother, markDraft, publishMaterial, printMaterial, can, str, date, label, load, selectDiary, loadCommunicationRecipients, communicationOccurrenceChanged, sendCommunication, createPeriod, createComponent, createDiary, createPlan, createLesson, openAttendance, saveAttendance, createAssessment, editAssessment, cancelAssessmentEdit, openAssessment, saveAssessmentResults, saveOpinion, createPedagogicalRecord, submitDiary, reviewDiary, closeDiary, resumeDiary, reopenDiary, report, selectRulePeriod, saveAssessmentRule, loadPeriodResults, consolidatePeriod, saveOccurrence };
        } };
})(PigeDiary || (PigeDiary = {}));
var PigeEducacenso;
(function (PigeEducacenso) {
    const reasons = {
        leiaute_e_dominios_sem_homologacao: 'Leiaute e tabelas de domínio pendentes de homologação.',
        declaracao_oficial_sem_comparacao: 'Falta comparar a cobertura com a declaração oficial.',
        selecao_parcial: 'Seleção parcial, destinada ao diagnóstico.',
        selecao_sem_matriculas: 'Seleção sem matrículas na data informada.'
    };
    const statuses = { draft: 'Rascunho', active: 'Ativa', suspended: 'Suspensa', transferred: 'Transferida',
        cancelled: 'Cancelada', completed: 'Concluída', inactive: 'Inativa' };
    function stageLabel(stage) { return stage === 'matricula_inicial' ? 'Matrícula Inicial' : 'Situação do Aluno'; }
    function statusLabel(value) { return value ? (statuses[value] || value) : 'Não informada'; }
    function dateLabel(value) { return value?.slice(0, 10).split('-').reverse().join('/') || '—'; }
    function nameOf(row) { return row.student_name || row.declaration?.student_name || 'Identificação indisponível'; }
    function declaredName(row) { return row.declaration?.student_name || row.student_name || 'Não informado'; }
    function declaredField(row, key) {
        return row.declaration && key in row.declaration ? (row.declaration[key] ?? '') : (row[key] ?? '');
    }
    PigeEducacenso.component = { props: ['schoolId', 'schoolName'], render: PigeRenders.educacenso, setup(props) {
            const root = '/schools/' + encodeURIComponent(props.schoolId), base = root + '/educacenso';
            const state = Vue.reactive({ busy: false, error: '', notice: '', years: [], groups: [],
                year: '', stage: 'matricula_inicial', environment: 'treinamento', day: '', group: '', scope: 'school', q: '',
                results: [], searched: false, searchOffset: 0, total: 0, chosen: null,
                preview: null, draft: null, history: [], offset: 0, archived: false,
                revisions: [], editing: '', editValue: '', editInep: '', editBirth: '', editReason: '', conflict: false,
                file: null, fileKey: 0, reportedStatus: '', tab: 'prepare', visibleRows: 25 });
            let active = true;
            const currentYear = Vue.computed(() => state.years.find(year => year.id === state.year));
            const snapshot = Vue.computed(() => state.tab === 'detail' ? state.draft?.snapshot : state.tab === 'prepare' ? state.preview : null);
            const rows = Vue.computed(() => state.tab === 'detail' ? (state.draft?.rows_display ?? state.draft?.snapshot.rows ?? []) : state.preview?.rows ?? []);
            const editDirty = Vue.computed(() => {
                if (!state.editing)
                    return false;
                const row = rows.value.find(item => item.enrollment_id === state.editing);
                if (!row || state.editReason.trim())
                    return true;
                if (state.draft?.stage === 'situacao_aluno')
                    return state.editValue !== (row.declaration?.status || '');
                return state.editValue !== (row.declaration?.student_name || row.student_name || '') ||
                    state.editInep !== declaredField(row, 'student_inep_code') || state.editBirth !== declaredField(row, 'birth_date');
            });
            const editable = () => !!state.draft && state.draft.status !== 'arquivado' && state.tab === 'detail';
            const fmtClass = (row) => row.class_name || state.groups.find(group => group.id === row.class_group_id)?.name || 'Turma não identificada';
            const query = (suffix = '') => '?environment=' + encodeURIComponent(state.environment) + suffix;
            const draftPath = (id, suffix = '') => base + '/drafts/' + encodeURIComponent(id) + suffix;
            function clearEdit() { state.editing = ''; state.editValue = ''; state.editInep = ''; state.editBirth = ''; state.editReason = ''; state.conflict = false; }
            function resetSearch() {
                state.chosen = null;
                state.results = [];
                state.total = 0;
                state.searched = false;
                state.searchOffset = 0;
                state.preview = null;
                state.visibleRows = 25;
                state.error = '';
                state.notice = '';
            }
            function resetFilters() { state.q = ''; resetSearch(); }
            function yearChanged() { state.group = ''; resetFilters(); }
            function filters() {
                return { year_id: state.year, stage: state.stage, reference_date: state.day,
                    environment: state.environment, class_group_ids: state.group ? [state.group] : null };
            }
            function selection() {
                if (!state.year || !state.day)
                    throw new Error('Informe o ano letivo e a data de referência.');
                if (state.scope === 'single') {
                    if (!state.chosen)
                        throw new Error('Selecione a matrícula de um aluno antes de validar.');
                    return { ...filters(), enrollment_ids: [state.chosen.enrollment_id] };
                }
                return filters();
            }
            async function run(work) {
                if (!active || state.busy)
                    return;
                state.busy = true;
                state.error = '';
                state.notice = '';
                try {
                    await work();
                }
                catch (error) {
                    if (active) {
                        state.error = error.message;
                        if (error.status === 409 && state.tab === 'detail')
                            state.conflict = true;
                    }
                }
                finally {
                    if (active)
                        state.busy = false;
                }
            }
            function search(offset = 0) {
                return run(async () => {
                    if (!state.year || !state.day)
                        throw new Error('Informe o ano letivo e a data de referência para buscar o aluno.');
                    if (state.scope !== 'single')
                        return;
                    state.chosen = null;
                    state.preview = null;
                    state.results = [];
                    state.searched = false;
                    const page = await PigeAPI.post(base + '/enrollments/search', { ...filters(), q: state.q.trim(), offset, limit: 25 });
                    state.results = page.items;
                    state.searchOffset = page.offset;
                    state.total = page.total;
                    state.searched = true;
                });
            }
            function choose(row) { if (state.busy)
                return; state.chosen = row; state.preview = null; state.error = ''; state.notice = ''; }
            async function refreshHistory() {
                state.history = await PigeAPI.request(base + '/drafts' + query('&offset=' + state.offset + '&archived=' + state.archived));
            }
            async function load() {
                await run(async () => {
                    const [years, groups] = await Promise.all([PigeAPI.request(root + '/academic-years'), PigeAPI.request(root + '/class-groups')]);
                    state.years = years;
                    state.groups = groups;
                    state.year = (years.find(y => y.status === 'active') || years[0])?.id || '';
                });
            }
            function preview() {
                return run(async () => {
                    state.preview = null;
                    const data = selection();
                    state.preview = await PigeAPI.post(base + '/preview', data);
                    state.visibleRows = 25;
                });
            }
            async function loadRevisions(id) {
                state.revisions = (await PigeAPI.request(draftPath(id, '/revisions') + query())).items;
            }
            function showDraft(draft) {
                state.draft = draft;
                state.tab = 'detail';
                state.preview = null;
                state.file = null;
                state.reportedStatus = '';
                state.visibleRows = 25;
                state.revisions = [];
                clearEdit();
            }
            async function select(id) {
                const draft = await PigeAPI.request(draftPath(id) + query());
                showDraft(draft);
                await loadRevisions(id);
            }
            function save() {
                return run(async () => {
                    if (!state.preview)
                        return;
                    const draft = await PigeAPI.post(base + '/drafts', selection());
                    state.preview = null;
                    state.offset = 0;
                    state.archived = false;
                    await select(draft.id);
                });
            }
            function open(id) { return run(() => select(id)); }
            function openTab(tab) {
                if (state.busy || state.editing || state.tab === tab)
                    return;
                state.tab = tab;
                state.error = '';
                state.notice = '';
                if (tab === 'history')
                    return run(refreshHistory);
            }
            function page(delta) { return run(async () => { state.offset = Math.max(0, state.offset + delta); await refreshHistory(); }); }
            function historyType(archived) {
                return run(async () => {
                    state.archived = archived;
                    state.offset = 0;
                    state.history = [];
                    await refreshHistory();
                });
            }
            function changeEnvironment() {
                resetFilters();
                state.draft = null;
                state.file = null;
                state.revisions = [];
                state.offset = 0;
                state.history = [];
                state.archived = false;
                state.tab = 'prepare';
                clearEdit();
            }
            function edit(row) {
                if (state.busy || !editable() || state.editing || state.file)
                    return;
                state.editing = row.enrollment_id;
                state.editValue = state.draft.stage === 'matricula_inicial' ? (row.declaration?.student_name || row.student_name || '') : (row.declaration?.status || '');
                state.editInep = declaredField(row, 'student_inep_code');
                state.editBirth = declaredField(row, 'birth_date');
                state.editReason = '';
                state.conflict = false;
                state.error = '';
                state.notice = '';
                Vue.nextTick(() => document.querySelector('.school-task:not([hidden]) .educacenso-editor input, .educacenso-editor input')?.focus());
            }
            async function canDiscardEdit() {
                if (!editDirty.value)
                    return true;
                const id = state.draft?.id, version = state.draft?.version, editing = state.editing;
                const ok = await PigeDialogs.confirm('As alterações em edição serão descartadas.', {
                    title: 'Descartar ajuste?', confirmLabel: 'Descartar ajuste', cancelLabel: 'Continuar editando', destructive: true
                });
                return ok && active && state.draft?.id === id && state.draft?.version === version && state.editing === editing;
            }
            async function cancelEdit() { if (await canDiscardEdit()) {
                clearEdit();
                state.error = '';
            } }
            async function reloadDraft() {
                const id = state.draft?.id;
                if (id && await canDiscardEdit())
                    await open(id);
            }
            function clearFile() { state.file = null; state.fileKey++; }
            function updateRow() {
                return run(async () => {
                    const draft = state.draft;
                    if (!draft || !state.editing || !editable() || state.conflict)
                        return;
                    const value = state.editValue.trim(), reason = state.editReason.trim(), nameStage = draft.stage === 'matricula_inicial';
                    if (!value || value.length > (nameStage ? 200 : 80) || reason.length < 5 || reason.length > 1000)
                        throw new Error('Confira o valor declarado e informe o motivo do ajuste (5 a 1.000 caracteres).');
                    if (!nameStage && Object.hasOwn(statuses, value.toLowerCase()))
                        throw new Error('Informe a situação do aluno na declaração. O estado administrativo da matrícula é exibido em separado.');
                    const original = rows.value.find(row => row.enrollment_id === state.editing);
                    if (!original)
                        throw new Error('A matrícula saiu da revisão. Atualize o rascunho.');
                    const changes = {};
                    if (nameStage) {
                        if (value !== (original.declaration?.student_name || original.student_name || ''))
                            changes.student_name = value;
                        if (state.editInep.trim() !== declaredField(original, 'student_inep_code'))
                            changes.student_inep_code = state.editInep.trim() || null;
                        if (state.editBirth !== declaredField(original, 'birth_date'))
                            changes.birth_date = state.editBirth || null;
                    }
                    else if (value !== (original.declaration?.status || ''))
                        changes.status = value;
                    if (!Object.keys(changes).length)
                        throw new Error('Altere pelo menos um dado da declaração antes de salvar.');
                    const changed = await PigeAPI.patch(draftPath(draft.id, '/rows/' + encodeURIComponent(state.editing)) + query(), { version: draft.version, reason, ...changes });
                    showDraft(changed);
                    state.notice = 'Ajuste registrado no rascunho.';
                    await loadRevisions(changed.id);
                });
            }
            async function remove(row) {
                const draft = state.draft;
                if (!draft || !editable() || state.busy || state.editing || state.file)
                    return;
                const environment = state.environment, version = draft.version;
                const reason = await PigeDialogs.prompt(row ? 'A revisão deixará de incluir a matrícula de ' + nameOf(row) + '. O cadastro do aluno e a situação da matrícula na escola serão preservados.' :
                    'O rascunho ficará disponível em Arquivados para consulta das revisões e evidências. Os cadastros escolares serão preservados.', {
                    title: row ? 'Retirar matrícula do rascunho' : 'Arquivar rascunho', inputLabel: 'Motivo', minLength: 5, maxLength: 1000,
                    confirmLabel: row ? 'Retirar do rascunho' : 'Arquivar rascunho', cancelLabel: 'Voltar', destructive: true
                });
                if (!reason || !active || !editable() || state.draft?.id !== draft.id || state.draft.version !== version || state.environment !== environment)
                    return;
                await run(async () => {
                    const body = { version, reason: reason.trim() };
                    const changed = row ? await PigeAPI.request(draftPath(draft.id, '/rows/' + encodeURIComponent(row.enrollment_id)) + query(), { method: 'DELETE', body: JSON.stringify(body) }) :
                        await PigeAPI.post(draftPath(draft.id, '/archive') + query(), body);
                    showDraft(changed);
                    state.notice = row ? 'Matrícula retirada deste rascunho.' : 'Rascunho arquivado.';
                    await loadRevisions(changed.id);
                });
            }
            function attach() {
                return run(async () => {
                    const draft = state.draft;
                    if (!draft || !editable() || !state.file || state.editing)
                        return;
                    const form = new FormData();
                    form.set('file', state.file);
                    if (state.reportedStatus)
                        form.set('reported_status', state.reportedStatus);
                    await PigeAPI.request(draftPath(draft.id, '/evidence') + query(), { method: 'POST', body: form });
                    state.file = null;
                    await select(draft.id);
                    state.notice = 'Evidência anexada.';
                });
            }
            function diagnostic(version) {
                const draft = state.draft;
                if (draft)
                    return run(() => PigeAPI.download(draftPath(draft.id, '/diagnostico.json') + query('&version=' + (version ?? draft.version)), 'diagnostico-local.json'));
            }
            function studentFile(row) {
                const draft = state.draft;
                if (draft)
                    return run(() => PigeAPI.download(draftPath(draft.id, '/enrollments/' + encodeURIComponent(row.enrollment_id) + '/ficha.pdf') + query('&version=' + draft.version), 'ficha-aluno.pdf'));
            }
            function fileChanged(event) { state.file = event.target.files?.[0] || null; }
            function download(item) { return run(() => PigeAPI.download(root + '/files/' + encodeURIComponent(item.file_id) + '/download', 'evidencia.bin')); }
            Vue.onMounted(load);
            Vue.onUnmounted(() => { active = false; });
            return { props, state, snapshot, rows, currentYear, editDirty, editable, stageLabel, statusLabel, dateLabel, nameOf, declaredName, declaredField, fmtClass, reasons,
                resetSearch, resetFilters, yearChanged, changeEnvironment, search, choose, preview, save, open, openTab, edit, cancelEdit, reloadDraft, updateRow, remove,
                page, historyType, attach, diagnostic, studentFile, fileChanged, clearFile, download };
        } };
})(PigeEducacenso || (PigeEducacenso = {}));
var PigeContracts;
(function (PigeContracts) {
    PigeContracts.hasUnsavedChanges = () => false;
    const margins = (source = {}) => ({ header_rich_text: source.header_rich_text ?? null, footer_rich_text: source.footer_rich_text ?? null });
    const emptyDraft = () => ({ ...margins(), field_options: {}, source_docx_file_id: null, docx_mapping: [], docx_reviewed: false, rich_text: null, name: '', kind: 'educational_contract', header: '', body: '', footer: '', academic_year_id: '', valid_from: '', valid_until: '', active: true, require_signature: true });
    const contractKind = (kind) => kind.split('_').some(token => ['contract', 'contracts', 'contrato', 'contratos'].includes(token));
    const str = (value) => value == null ? '' : String(value);
    const normalize = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
    const kindLabel = (kind) => ({ educational_contract: 'Contrato educacional', declaration: 'Declaração', authorization: 'Autorização', contract: 'Contrato' }[kind] || kind.replaceAll('_', ' '));
    const enrollmentLabel = (status) => ({ draft: 'Rascunho', active: 'Ativa', suspended: 'Suspensa', transferred: 'Transferida', cancelled: 'Cancelada', completed: 'Concluída' }[status] || status);
    const date = (value) => { const raw = str(value); return raw ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(new Date(raw.length === 10 ? raw + 'T12:00:00Z' : raw)) : '—'; };
    function validity(template) {
        if (template.valid_from && template.valid_until)
            return date(template.valid_from) + ' a ' + date(template.valid_until);
        if (template.valid_from)
            return 'Desde ' + date(template.valid_from);
        return template.valid_until ? 'Até ' + date(template.valid_until) : 'Sem limite de datas';
    }
    let editorSequence = 0;
    PigeContracts.component = { get components() { return { 'contract-value-field': PigeContractFields.component, 'signing-panel': PigeSigning.component }; }, props: ['schoolId', 'permissions', 'role', 'enrollmentId', 'issuedId'], render: PigeRenders.contracts, setup(props) {
            const editorId = 'contract-editor-' + (++editorSequence);
            let pendingFocus = '';
            function reveal(section) {
                if (state.busy) {
                    pendingFocus = section;
                    return;
                }
                if (['kind', 'until', 'activation'].includes(section)) {
                    resetProof();
                    state.editorPane = 'options';
                }
                if (section === 'review' || section === 'body' || section.startsWith('mapping-')) {
                    resetProof();
                    state.editorPane = 'edit';
                    state.reviewFilter = '';
                    state.pendingOnly = false;
                }
                void Vue.nextTick(() => {
                    const target = document.getElementById?.(editorId + '-' + section);
                    if (section !== 'body')
                        target?.scrollIntoView({ block: 'nearest' });
                    target?.focus({ preventScroll: true });
                });
            }
            const state = Vue.reactive({
                busy: false, loading: false, error: '', notice: '', tab: props.issuedId ? 'signatures' : 'templates',
                templates: [], applicable: [], years: [], fields: [],
                librarySearch: '', libraryStatus: '', libraryYear: '', preferredId: '', searchedEnrollment: '',
                selected: null, editing: false, draft: emptyDraft(), savedDraft: '', editorPane: 'edit', editableCopy: false,
                proofLoading: false, proofPages: [], proofError: '', showOriginal: false, proofPage: 1, proofZoom: 100,
                reviewFilter: '', pendingOnly: false, copyLetterhead: '',
                docxPrepared: false, docxPreviewed: false, importWarnings: [], importFileName: '', letterheadName: '', letterheadUrl: '',
                enrollmentSearch: '', enrollmentChoices: [], enrollment: null,
                documentEnrollmentId: props.enrollmentId || '', documentIssuedId: props.issuedId || '',
                templateId: '', values: {}, preview: null, identificationFooter: false, previewStale: false,
                draftVersion: 0, issueRevision: 1, templateVersion: 0, correctionMode: false, contractRecords: [], preparations: [], contractsError: '', reopenTarget: null, reopenReason: '', draftDirty: false, previewVisible: false, confirmWithoutValues: false, issued: null
            });
            const identity = PigeInstitution.state;
            let originalWord = null;
            let letterheadFile = null;
            let preparedTemplateId = '';
            const base = () => '/schools/' + props.schoolId;
            const can = (permission) => props.permissions.includes(permission);
            const filtered = Vue.computed(() => {
                const words = normalize(state.librarySearch).split(/\s+/).filter(Boolean);
                return state.templates.filter(template => {
                    if (state.libraryStatus && template.active !== (state.libraryStatus === 'active'))
                        return false;
                    if (state.libraryYear && template.academic_year_id && template.academic_year_id !== state.libraryYear)
                        return false;
                    if (!words.length)
                        return true;
                    const content = normalize([template.name, kindLabel(template.kind), template.kind, yearName(template.academic_year_id)].join(' '));
                    return words.every(word => content.includes(word));
                });
            });
            function pageTemplates() { return filtered.value; }
            function resetFilters() { state.librarySearch = ''; state.libraryStatus = ''; state.libraryYear = ''; }
            function preferredTemplate() { return state.templates.find(t => t.id === state.preferredId); }
            function templateChanged() {
                if (state.correctionMode || !state.templateId)
                    return false;
                return !state.applicable.some(t => t.id === state.templateId && t.active && (!state.templateVersion || t.version === state.templateVersion));
            }
            const changedDraft = Vue.computed(() => state.editing && JSON.stringify(state.draft) !== state.savedDraft);
            const textDirty = () => changedDraft.value;
            const editorDirty = () => textDirty() || Boolean(letterheadFile);
            PigeContracts.hasUnsavedChanges = () => editorDirty() || state.draftDirty;
            let disposed = false;
            async function confirmChange(message, confirmLabel = 'Descartar alterações') {
                if (disposed || state.busy)
                    return false;
                const file = letterheadFile;
                const context = () => JSON.stringify([props.schoolId, props.permissions, state.selected?.id, state.selected?.version, state.editing,
                    state.tab, state.draft, state.savedDraft, state.enrollment?.id, state.templateId, state.draftVersion, state.values, preparedTemplateId]);
                const expected = context();
                const accepted = await PigeDialogs.confirm(message, { title: 'Modelos e contratos', confirmLabel, cancelLabel: 'Voltar', destructive: true });
                return accepted && !disposed && !state.busy && file === letterheadFile && expected === context();
            }
            const templatesResponse = (data) => Array.isArray(data) ? data : data.items || [];
            async function run(action) {
                if (state.busy || disposed)
                    return;
                state.busy = true;
                state.error = '';
                state.notice = '';
                try {
                    await action();
                }
                catch (error) {
                    state.error = error instanceof Error ? error.message : String(error);
                }
                finally {
                    state.busy = false;
                    if (!disposed && pendingFocus) {
                        reveal(pendingFocus);
                        pendingFocus = '';
                    }
                }
            }
            async function load() {
                state.loading = true;
                state.error = '';
                try {
                    const [templates, years, fields] = await Promise.all([
                        PigeAPI.request(base() + '/document-templates?include_inactive=true'),
                        PigeAPI.request(base() + '/academic-years'),
                        PigeAPI.request(base() + '/document-templates/fields')
                    ]);
                    state.templates = templatesResponse(templates);
                    state.years = years;
                    state.fields = fields.fields || [];
                    if (state.enrollment) {
                        await loadApplicable();
                        await loadContracts();
                    }
                }
                catch (error) {
                    state.error = error instanceof Error ? error.message : String(error);
                }
                finally {
                    state.loading = false;
                }
            }
            async function loadApplicable() {
                const enrollment = state.enrollment;
                if (!enrollment) {
                    state.applicable = [];
                    return;
                }
                const data = await PigeAPI.request(base() + '/document-templates?enrollment_id=' + encodeURIComponent(enrollment.id));
                if (state.enrollment?.id !== enrollment.id)
                    return;
                // Uma atualização da biblioteca nunca substitui os dados da revisão já aberta.
                state.applicable = templatesResponse(data);
                if (state.preferredId) {
                    const applicable = state.applicable.find(item => item.id === state.preferredId);
                    if (applicable)
                        activateTemplate(applicable);
                    else
                        state.notice = 'O modelo escolhido não atende ao ano ou à vigência desta matrícula. Selecione outro modelo válido.';
                    state.preferredId = '';
                }
            }
            async function loadContracts() {
                const enrollment = state.enrollment;
                if (!enrollment) {
                    state.contractRecords = [];
                    state.preparations = [];
                    return;
                }
                state.contractsError = '';
                try {
                    const result = await PigeAPI.request(base() + '/enrollments/' + enrollment.id + '/contracts');
                    if (disposed || state.enrollment?.id !== enrollment.id)
                        return;
                    state.contractRecords = result.items || [];
                    state.preparations = result.preparations || [];
                }
                catch (error) {
                    state.contractsError = error instanceof Error ? error.message : String(error);
                }
            }
            function beginReopenContract(item) {
                if (state.busy || !item.can_reopen || !can('documents.generate'))
                    return;
                state.reopenTarget = item;
                state.reopenReason = '';
            }
            async function prepareCorrection(preparation) {
                const enrollment = state.enrollment;
                if (!enrollment)
                    return;
                state.tab = 'issue';
                state.templateId = preparation.template_id;
                state.templateVersion = preparation.template_version;
                state.issueRevision = preparation.issue_revision;
                state.correctionMode = true;
                state.preview = null;
                state.issued = null;
                const draft = await PigeAPI.request(base() + '/document-templates/' + preparation.template_id + '/preparation?' + new URLSearchParams({ enrollment_id: enrollment.id, template_version: String(preparation.template_version) }));
                if (disposed || state.enrollment?.id !== enrollment.id)
                    return;
                state.draftVersion = draft.version;
                state.issueRevision = draft.issue_revision || preparation.issue_revision;
                state.values = draft.values || {};
                state.draftDirty = false;
                preparedTemplateId = preparation.template_id;
                await updatePreview();
            }
            async function leaveCorrection() {
                if (state.busy || disposed)
                    return;
                if (state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo para escolher outro modelo?'))
                    return;
                activateTemplate();
            }
            async function resumePreparation(preparation) {
                if (state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo para retomar este contrato?'))
                    return;
                await run(async () => { await prepareCorrection(preparation); state.notice = 'Rascunho reaberto carregado. Corrija os dados, salve e emita a via corrigida.'; });
            }
            async function reopenContract() {
                await run(async () => {
                    const item = state.reopenTarget, enrollment = state.enrollment, school = props.schoolId, reason = state.reopenReason.trim();
                    if (!item || !enrollment || !item.can_reopen || !can('documents.generate') || !can('documents.read'))
                        return;
                    if (reason.length < 3 || reason.length > 1000)
                        throw new Error('Informe o motivo da reabertura entre 3 e 1000 caracteres.');
                    const notice = 'O contrato voltará ao preenchimento. A via anterior e suas assinaturas ficarão no histórico. A via corrigida deverá ser assinada novamente.' + (state.draftDirty ? ' O preenchimento ainda não salvo será substituído pelo rascunho recuperado.' : '');
                    if (!await PigeDialogs.confirm(notice, { title: 'Reabrir contrato?', confirmLabel: 'Reabrir contrato', cancelLabel: 'Voltar' }))
                        return;
                    if (disposed || props.schoolId !== school || state.enrollment?.id !== enrollment.id || state.reopenTarget !== item)
                        return;
                    const result = await PigeAPI.post(base() + '/issued-documents/' + item.id + '/reopen', { version: item.version, reason });
                    state.reopenTarget = null;
                    state.reopenReason = '';
                    await loadContracts();
                    await prepareCorrection({ ...result, template_name: item.template_name, version: 0 });
                    state.notice = 'Contrato reaberto. Corrija o preenchimento e emita a nova via. O histórico e as assinaturas anteriores foram preservados.';
                });
            }
            const renderContext = () => ({ enrollment_id: state.enrollment.id, template_version: state.templateVersion || state.preview?.template_version, issue_revision: state.issueRevision, values: state.values });
            const contractStatus = (status) => ({ unsigned: 'Sem assinatura', company_signed: 'Assinado pela escola', pending_validation: 'Assinatura em conferência', verified: 'Assinatura conferida', rejected: 'Devolvido para correção' }[status] || status);
            async function downloadContract(item) {
                await run(async () => {
                    const details = await PigeAPI.request(base() + '/issued-documents/' + item.id + '/signatures');
                    await PigeAPI.download(base() + '/files/' + details.file_id + '/download', 'contrato-via-' + item.issue_revision + '.pdf');
                });
            }
            async function beginNew() {
                if (state.busy || disposed)
                    return false;
                if (editorDirty() && !await confirmChange('Descartar alterações não salvas?'))
                    return false;
                resetEditor();
                return true;
            }
            function resetEditor() {
                clearLetterhead();
                resetPanels();
                clearWordCopy();
                state.selected = null;
                state.draft = emptyDraft();
                placeholders().forEach(key => variableOptions(key));
                state.savedDraft = JSON.stringify(state.draft);
                state.importWarnings = [];
                state.importFileName = '';
                state.editing = true;
                state.tab = 'templates';
                state.error = '';
                state.notice = '';
            }
            async function useBuiltin() {
                if (!await beginNew())
                    return;
                await run(async () => {
                    const result = await PigeAPI.request(base() + '/document-template-models');
                    const model = result.items[0];
                    if (!model)
                        throw new Error('Modelo indisponível. Tente novamente.');
                    state.draft = { ...emptyDraft(), ...margins(model), rich_text: model.rich_text || null, name: model.name, kind: model.kind, header: model.header, body: model.body, footer: model.footer, active: false, require_signature: true };
                    state.notice = 'Modelo carregado. Selecione o ano letivo, confira os dados e salve. Os campos da escola, aluno e responsáveis são preenchidos a partir da matrícula; condições financeiras e testemunhas são informadas na emissão.';
                });
            }
            async function beginEdit(item) {
                if (editorDirty() && !await confirmChange('Descartar alterações não salvas?'))
                    return;
                await run(async () => {
                    const template = await PigeAPI.request(base() + '/document-templates/' + item.id);
                    resetPanels();
                    clearWordCopy();
                    state.selected = template;
                    state.docxPrepared = true;
                    state.docxPreviewed = Boolean(template.docx_reviewed);
                    state.draft = { ...margins(template), rich_text: template.rich_text || null, field_options: template.field_options || {}, source_docx_file_id: template.source_docx_file_id || null, docx_mapping: template.docx_mapping || [], docx_reviewed: Boolean(template.docx_reviewed), name: template.name, kind: template.kind, header: str(template.header), body: template.body, footer: str(template.footer), academic_year_id: str(template.academic_year_id), valid_from: str(template.valid_from), valid_until: str(template.valid_until), active: Boolean(template.active), require_signature: Boolean(template.require_signature) || contractKind(template.kind) };
                    placeholders().forEach(key => variableOptions(key));
                    state.savedDraft = JSON.stringify(state.draft);
                    state.importWarnings = [];
                    state.importFileName = '';
                    state.editing = true;
                    state.tab = 'templates';
                    if (template.source_docx_file_id && can('academic.write'))
                        void showProof();
                    else
                        await hydrateLetterhead(template);
                });
            }
            async function cancelEdit() { if (editorDirty() && !await confirmChange('Descartar alterações não salvas?'))
                return; state.editing = false; state.selected = null; resetPanels(); clearWordCopy(); state.importWarnings = []; state.importFileName = ''; clearLetterhead(); }
            function clearLetterhead() { if (state.letterheadUrl)
                URL.revokeObjectURL(state.letterheadUrl); state.letterheadUrl = ''; state.letterheadName = ''; letterheadFile = null; }
            async function hydrateLetterhead(template) { clearLetterhead(); if (template.letterhead_file_id)
                state.letterheadUrl = await PigeAPI.objectUrl(base() + '/files/' + template.letterhead_file_id + '/download'); }
            function letterheadChanged(event) { letterheadFile = event.target.files?.[0] || null; state.letterheadName = letterheadFile?.name || ''; }
            async function uploadLetterhead() {
                if (!state.selected || !letterheadFile)
                    return;
                if (textDirty()) {
                    state.error = 'Salve primeiro as alterações do texto para vincular o timbrado à versão atual.';
                    return;
                }
                if (!/^image\/(png|jpeg)$/.test(letterheadFile.type) || letterheadFile.size > 2 * 1024 * 1024) {
                    state.error = 'Use PNG ou JPEG de até 2 MB para o papel timbrado.';
                    return;
                }
                await run(async () => {
                    const body = new FormData();
                    body.append('file', letterheadFile);
                    const saved = await PigeAPI.request(base() + '/document-templates/' + state.selected.id + '/letterhead', { method: 'POST', body });
                    state.selected = saved;
                    state.templates = state.templates.map(template => template.id === saved.id ? saved : template);
                    await hydrateLetterhead(saved);
                    state.notice = 'Papel timbrado armazenado no modelo. A nova versão será usada nas próximas emissões.';
                });
            }
            async function removeLetterhead() {
                if (!state.selected?.letterhead_file_id || !await confirmChange('Remover o papel timbrado deste modelo para as próximas emissões?', 'Remover timbrado'))
                    return;
                if (textDirty()) {
                    state.error = 'Salve primeiro as alterações do texto para modificar o papel timbrado.';
                    return;
                }
                await run(async () => {
                    const saved = await PigeAPI.request(base() + '/document-templates/' + state.selected.id + '/letterhead', { method: 'DELETE' });
                    state.selected = saved;
                    state.templates = state.templates.map(template => template.id === saved.id ? saved : template);
                    clearLetterhead();
                    state.notice = 'Papel timbrado removido para as próximas emissões.';
                });
            }
            function yearName(id) { return id ? str(state.years.find(year => year.id === id)?.name) || 'Ano indisponível' : 'Todos os períodos'; }
            function syncContractSignature() { if (contractKind(state.draft.kind))
                state.draft.require_signature = true; }
            function changeDocument(change) {
                if (state.busy || !can('academic.write') || state.draft.source_docx_file_id)
                    return;
                state.draft.body = change.text;
                state.draft.rich_text = change.rich_text;
                state.notice = '';
            }
            function validateContent() {
                const draft = state.draft;
                if (draft.body.trim().length < 10 || draft.body.length > 100000) {
                    reveal(draft.source_docx_file_id ? 'review' : 'body');
                    throw new Error('Escreva entre 10 e 100 mil caracteres no conteúdo do modelo.');
                }
                if (draft.header.length > 500 || draft.footer.length > 500) {
                    reveal('body');
                    throw new Error((draft.header.length > 500 ? 'O cabeçalho' : 'O rodapé') + ' aceita até 500 caracteres.');
                }
            }
            function validateDraft() {
                const draft = state.draft;
                if (draft.name.trim().length < 2) {
                    reveal('ident');
                    throw new Error('Informe o nome do modelo com pelo menos dois caracteres.');
                }
                if (!/^[a-z][a-z0-9_]{1,39}$/.test(draft.kind)) {
                    reveal('kind');
                    throw new Error('A categoria deve começar com letra minúscula e conter apenas letras, números e sublinhado (2 a 40 caracteres).');
                }
                validateContent();
                if (draft.valid_from && draft.valid_until && draft.valid_from > draft.valid_until) {
                    reveal('until');
                    throw new Error('A data final não pode ser anterior à inicial.');
                }
            }
            function modelData() {
                const draft = state.draft;
                const field_options = Object.fromEntries(placeholders().map(key => [key, variableOptions(key)]));
                return { ...draft, ...(state.copyLetterhead && !state.selected ? { letterhead_source_id: state.copyLetterhead } : {}),
                    field_options, name: draft.name.trim(), kind: draft.kind.trim(), require_signature: draft.require_signature || contractKind(draft.kind),
                    academic_year_id: draft.academic_year_id || null, valid_from: draft.valid_from || null, valid_until: draft.valid_until || null };
            }
            // O editor permanece montado ao trocar de guia. A prévia é transitória e nunca entra no rascunho.
            let pendingPreview = null;
            let proofFile = '';
            function resetProof() {
                pendingPreview?.abort();
                pendingPreview = null;
                state.proofLoading = false;
                state.proofPages = [];
                state.proofError = '';
                proofFile = '';
                state.proofPage = 1;
                state.showOriginal = false;
            }
            function resetPanels() {
                resetProof();
                state.editorPane = 'edit';
                state.reviewFilter = '';
                state.pendingOnly = false;
                state.proofZoom = 100;
                state.copyLetterhead = '';
            }
            function proofInput(original) {
                if (state.draft.source_docx_file_id) {
                    return { resource: '/document-sources', payload: { ...sourcePayload(), ...(original ? { mapping: [] } : {}) },
                        filename: original ? 'original.pdf' : 'previa-mapeada.pdf' };
                }
                validateContent();
                const data = modelData();
                return { resource: '/document-templates', payload: { ...data, name: data.name || undefined, template_id: state.selected?.id },
                    filename: 'previa-modelo.pdf' };
            }
            async function showProof(original = false) {
                if (!can('academic.write') || disposed)
                    return;
                resetProof();
                state.editorPane = 'preview';
                state.showOriginal = original;
                state.notice = '';
                state.error = '';
                const task = new AbortController();
                pendingPreview = task;
                state.proofLoading = true;
                try {
                    const { resource, payload } = proofInput(original);
                    const data = await PigeAPI.request(base() + resource + '/preview-pages', { method: 'POST', body: JSON.stringify(payload), signal: task.signal });
                    if (task.signal.aborted || disposed)
                        return;
                    if (!data.pages?.length || data.pages.length !== data.page_count || !data.pdf_base64)
                        throw new Error('A prévia está incompleta. Baixe o PDF para conferir o documento.');
                    proofFile = data.pdf_base64;
                    state.proofPages = data.pages;
                    if (!original && state.draft.source_docx_file_id)
                        state.docxPreviewed = true;
                }
                catch (error) {
                    if (task.signal.aborted || disposed)
                        return;
                    state.proofError = error instanceof Error ? error.message : String(error);
                }
                finally {
                    if (pendingPreview === task) {
                        pendingPreview = null;
                        state.proofLoading = false;
                    }
                }
            }
            async function downloadProof() {
                if (!can('academic.write') || state.proofLoading)
                    return;
                await run(async () => {
                    const { resource, payload, filename } = proofInput(state.showOriginal);
                    if (proofFile) {
                        // Baixar o próprio PDF que gerou as páginas, sem renderizar novamente no servidor.
                        const bytes = Uint8Array.from(atob(proofFile), char => char.charCodeAt(0));
                        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
                        const anchor = document.createElement('a');
                        anchor.href = url;
                        anchor.download = filename;
                        anchor.click();
                        setTimeout(() => URL.revokeObjectURL(url), 10000);
                    }
                    else {
                        await PigeAPI.downloadPost(base() + resource + '/preview.pdf', payload, filename);
                        if (!state.showOriginal && state.draft.source_docx_file_id)
                            state.docxPreviewed = true;
                    }
                });
            }
            function proofScroll(event) {
                const viewport = event.currentTarget;
                const middle = viewport.getBoundingClientRect().top + viewport.clientHeight / 2;
                const pages = Array.from(viewport.querySelectorAll('img'));
                const index = pages.findIndex(image => image.getBoundingClientRect().bottom > middle);
                state.proofPage = index < 0 ? pages.length : index + 1;
            }
            function resizeProof() {
                const index = state.proofPage;
                void Vue.nextTick(() => goToPage(index));
            }
            function goToPage(index) {
                const pane = document.getElementById(editorId + '-proof');
                const page = pane?.querySelectorAll('img')[index - 1];
                if (!pane || !page)
                    return;
                pane.scrollTop += page.getBoundingClientRect().top - pane.getBoundingClientRect().top - 12;
                state.proofPage = index;
            }
            const panes = () => [
                { id: 'edit', name: state.draft.source_docx_file_id ? 'Vínculos' : 'Editar' },
                ...(can('academic.write') ? [{ id: 'preview', name: 'Prévia' }] : []),
                { id: 'fields', name: 'Campos' }, { id: 'options', name: 'Opções' }
            ];
            async function openPane(pane) {
                if (state.busy || disposed)
                    return;
                if (pane === state.editorPane)
                    return;
                if (pane === 'preview') {
                    await showProof();
                    return;
                }
                resetProof();
                state.error = '';
                state.notice = '';
                if (pane === 'fields' && state.draft.source_docx_file_id && !state.docxPrepared) {
                    await run(prepareSource);
                    if (state.error)
                        return;
                }
                state.editorPane = pane;
            }
            function switchPane(event) {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
                    return;
                event.preventDefault();
                const tabs = panes(), index = tabs.findIndex(t => t.id === state.editorPane);
                const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
                    (index + tabs.length + (event.key === 'ArrowRight' ? 1 : -1)) % tabs.length;
                document.getElementById(editorId + '-tab-' + tabs[next].id)?.focus();
                void openPane(tabs[next].id);
            }
            const isPending = (item) => !(item.accepted && item.field) && !(item.preserve && item.confidence !== 'explicit');
            function reviewItems() {
                const query = normalize(state.reviewFilter);
                return state.draft.docx_mapping.filter(item => (!state.pendingOnly || isPending(item)) &&
                    (!query || normalize(item.context + ' ' + fieldLabel(item.field) + ' ' + item.field).includes(query)));
            }
            const remaining = () => pendingMappings().filter(item => item.confidence !== 'explicit');
            async function keepRemaining() {
                const items = remaining();
                if (!items.length || !await confirmChange('Manter os ' + items.length + ' trechos pendentes como estão no Word? As lacunas desses trechos continuarão impressas no contrato.', 'Manter texto original'))
                    return;
                for (const item of items) {
                    item.accepted = false;
                    item.preserve = true;
                }
                mappingChanged();
                state.pendingOnly = false;
            }
            function previewModel() { return showProof(); }
            async function save() {
                if (!can('academic.write'))
                    return;
                await run(async () => {
                    if (state.draft.source_docx_file_id) {
                        if (state.draft.active && pendingMappings().length) {
                            firstMapping();
                            throw new Error('Revise os trechos pendentes do Word antes de ativar o modelo.');
                        }
                        if (state.draft.active && !state.draft.docx_reviewed) {
                            reveal('review');
                            throw new Error('Confira o PDF e confirme a revisão antes de ativar.');
                        }
                        await prepareSource();
                    }
                    validateDraft();
                    const data = modelData();
                    const saved = state.selected
                        ? await PigeAPI.patch(base() + '/document-templates/' + state.selected.id, { ...data, version: state.selected.version })
                        : await PigeAPI.post(base() + '/document-templates', data);
                    clearWordCopy();
                    state.copyLetterhead = '';
                    state.draft.field_options = data.field_options;
                    state.selected = saved;
                    placeholders().forEach(key => variableOptions(key));
                    state.savedDraft = JSON.stringify(state.draft);
                    state.importWarnings = [];
                    state.importFileName = '';
                    const result = await PigeAPI.request(base() + '/document-templates?include_inactive=true');
                    state.templates = templatesResponse(result);
                    if (state.enrollment)
                        await loadApplicable();
                    state.notice = 'Modelo salvo. A versão anterior dos documentos já emitidos continua preservada.';
                });
            }
            async function importDocx(event) {
                const input = event.target;
                const file = input.files?.[0];
                input.value = '';
                if (!file)
                    return;
                if (!/\.docx$/i.test(file.name)) {
                    state.error = /\.doc$/i.test(file.name) ? 'Este arquivo é .doc (Word antigo). No Word, use Salvar como → Documento do Word (.docx) e importe de novo.' : 'Escolha um documento Word no formato .docx.';
                    return;
                }
                if (file.size > 8 * 1024 * 1024) {
                    state.error = 'O Word excede 8 MB. Reduza as imagens no documento e tente novamente.';
                    return;
                }
                if (!state.editing && !await beginNew())
                    return;
                if (state.draft.body.trim() && !await confirmChange('Importar outro original e revisar o mapeamento deste modelo?', 'Importar original'))
                    return;
                await run(async () => {
                    const body = new FormData();
                    body.append('file', file);
                    const source = await PigeAPI.request(base() + '/document-sources/inspect', { method: 'POST', body });
                    const prepared = await PigeAPI.post(base() + '/document-sources/prepare', { source_file_id: source.source_file_id, mapping: source.suggestions });
                    clearWordCopy();
                    clearLetterhead();
                    resetPanels();
                    state.draft = { ...state.draft, ...margins(), rich_text: null, body: prepared.body, header: prepared.header || '', footer: prepared.footer || '', name: state.draft.name || source.name, source_docx_file_id: source.source_file_id, docx_mapping: source.suggestions, docx_reviewed: false, active: false };
                    mappingChanged();
                    state.docxPrepared = true;
                    state.importFileName = file.name;
                    void showProof();
                });
            }
            function clearWordCopy() { originalWord = null; state.editableCopy = false; }
            async function makeEditableCopy() {
                if (!can('academic.write') || !state.draft.source_docx_file_id)
                    return;
                await run(async () => {
                    const prepared = await PigeAPI.post(base() + '/document-sources/prepare', sourcePayload());
                    if (disposed)
                        return;
                    if (!prepared.body.trim() || prepared.body.length > 100000)
                        throw new Error('O Word precisa ter texto editável e até 100 mil caracteres.');
                    // A cópia é sempre um novo modelo. Nunca gravar a conversão por cima do DOCX vinculado.
                    originalWord = { selected: state.selected, draft: state.draft, savedDraft: state.savedDraft, previewed: state.docxPreviewed };
                    state.draft = { ...state.draft, name: (state.draft.name.slice(0, 142) + ' (cópia editável)').trim(),
                        field_options: Object.fromEntries(Object.entries(state.draft.field_options).map(([key, options]) => [key, { ...options }])), source_docx_file_id: null, docx_mapping: [], docx_reviewed: false,
                        body: prepared.body, header: prepared.header || '', footer: prepared.footer || '', ...margins(prepared), rich_text: prepared.rich_text || null, active: false };
                    state.selected = null;
                    state.editableCopy = true;
                    state.savedDraft = JSON.stringify(emptyDraft());
                    resetPanels();
                    clearLetterhead();
                    if (prepared.has_letterhead && prepared.letterhead_url) {
                        state.letterheadUrl = prepared.letterhead_url;
                        state.copyLetterhead = originalWord.draft.source_docx_file_id || '';
                    }
                    state.notice = (state.copyLetterhead ? 'Timbre preservado. ' : '') + (prepared.rich_text ? 'Tabelas viram texto. ' : 'Cópia em texto simples. ') + 'Confira as páginas na prévia.';
                    reveal('body');
                });
            }
            async function restoreWord() {
                if (!originalWord || !await confirmChange('Descartar as alterações da cópia e voltar ao Word original?', 'Voltar ao Word'))
                    return;
                const original = originalWord;
                await run(async () => {
                    state.selected = original.selected;
                    state.draft = original.draft;
                    state.savedDraft = original.savedDraft;
                    state.docxPreviewed = original.previewed;
                    clearWordCopy();
                    clearLetterhead();
                    resetPanels();
                    void showProof();
                });
            }
            function mappingChanged() { resetProof(); state.docxPrepared = false; state.docxPreviewed = false; state.draft.docx_reviewed = false; state.draft.active = false; }
            function changeMappingField(item) {
                item.accepted = false;
                item.preserve = false;
                mappingChanged();
            }
            function pendingMappings() {
                return state.draft.docx_mapping.filter(isPending);
            }
            function firstMapping() {
                const next = pendingMappings()[0];
                if (next)
                    reveal('mapping-' + next.id);
            }
            const sourcePayload = () => ({ source_file_id: state.draft.source_docx_file_id, mapping: state.draft.docx_mapping });
            async function prepareSource() { const result = await PigeAPI.post(base() + '/document-sources/prepare', sourcePayload()); state.draft.body = result.body; state.draft.header = result.header || ''; state.draft.footer = result.footer || ''; state.docxPrepared = true; }
            async function downloadOriginal() { await run(() => PigeAPI.download(base() + '/files/' + state.draft.source_docx_file_id + '/download', 'original.docx')); }
            async function importJson(event) {
                const input = event.target;
                const file = input.files?.[0];
                input.value = '';
                if (!file)
                    return;
                if (!/\.json$/i.test(file.name) || file.size > 1024 * 1024) {
                    state.error = 'Selecione um modelo JSON de até 1 MB.';
                    return;
                }
                if (!state.editing && !await beginNew())
                    return;
                if (state.draft.body.trim() && !await confirmChange('Substituir o conteúdo atual pelo modelo JSON?', 'Substituir conteúdo'))
                    return;
                await run(async () => {
                    let parsed;
                    try {
                        parsed = JSON.parse(await file.text());
                    }
                    catch {
                        throw new Error('O arquivo JSON está inválido.');
                    }
                    const outer = parsed;
                    const raw = outer && typeof outer === 'object' && !Array.isArray(outer) && outer.template && typeof outer.template === 'object' ? outer.template : outer;
                    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.name !== 'string' || typeof raw.body !== 'string' || !raw.body.trim())
                        throw new Error('O modelo JSON precisa conter name e body de texto.');
                    if (raw.body.length > 100000 || str(raw.header).length > 500 || str(raw.footer).length > 500)
                        throw new Error('O texto do modelo excede o limite do editor.');
                    if (!state.editing)
                        resetEditor();
                    const requestedYear = str(raw.academic_year || outer?.academic_year || file.name.match(/20\d{2}/)?.[0]);
                    const year = requestedYear ? state.years.find(item => String(item.name).includes(requestedYear)) : undefined;
                    const kind = typeof raw.kind === 'string' ? raw.kind : 'educational_contract', needsA1 = contractKind(kind);
                    clearWordCopy();
                    clearLetterhead();
                    resetPanels();
                    state.draft = { ...margins(), rich_text: null, field_options: raw.field_options && typeof raw.field_options === 'object' && !Array.isArray(raw.field_options) ? raw.field_options : {}, source_docx_file_id: null, docx_mapping: [], docx_reviewed: false, name: raw.name.slice(0, 160), kind, header: str(raw.header), body: raw.body, footer: str(raw.footer), academic_year_id: str(year?.id) || '', valid_from: typeof raw.valid_from === 'string' ? raw.valid_from : '', valid_until: typeof raw.valid_until === 'string' ? raw.valid_until : '', active: false, require_signature: needsA1 || Boolean(raw.require_signature) };
                    state.importFileName = file.name;
                    state.importWarnings = needsA1 && raw.require_signature === false ? ['Este é um contrato: a assinatura A1 da escola foi ativada para cumprir a regra de emissão.'] : [];
                    state.notice = 'Modelo JSON carregado somente no editor. Confira o ano letivo e o texto; após salvar, envie o timbrado e ative quando estiver revisado.';
                    reveal('body');
                });
            }
            function changeMargin(section, change) {
                if (state.busy || !can('academic.write') || state.draft.source_docx_file_id)
                    return;
                state.draft[section] = change.text;
                state.draft[section === 'header' ? 'header_rich_text' : 'footer_rich_text'] = change.text ? change.rich_text : null;
            }
            function previewBlocks(doc) {
                return [
                    { key: 'header', text: doc.header, rich: doc.header_rich_text },
                    { key: 'body', text: 'body' in doc ? doc.body || 'O texto do documento aparecerá aqui.' : doc.content, rich: doc.rich_text },
                    { key: 'footer', text: doc.footer, rich: doc.footer_rich_text }
                ].filter(block => block.text);
            }
            const category = (key) => key.startsWith('aluno.') ? 'Aluno' : key.startsWith('contratante') || key.startsWith('responsavel.') ? 'Responsáveis' : key.startsWith('financeiro.') ? 'Financeiro' : key.startsWith('escola.') ? 'Escola' : key.startsWith('matricula.') ? 'Matrícula' : key.startsWith('assinatura.') || key.startsWith('testemunha') ? 'Assinaturas' : 'Outros';
            const variableList = Vue.computed(() => state.fields.map(field => ({ label: field.label, token: '{{' + field.key + '}}', group: category(field.key) })));
            const documentVariables = () => variableList.value;
            function placeholders() { const matches = (state.draft.header + '\n' + state.draft.body + '\n' + state.draft.footer).matchAll(/\{\{\s*([a-z][a-z0-9_.]*)\s*\}\}/gi); return Array.from(new Set(Array.from(matches, m => m[1]))); }
            function fieldLabel(key) { return state.fields.find(field => field.key === key)?.label || key; }
            function clearSearchResults() { state.enrollmentChoices = []; state.searchedEnrollment = ''; }
            async function searchEnrollments() {
                const q = state.enrollmentSearch.trim();
                clearSearchResults();
                if (q.length < 2)
                    return;
                await run(async () => {
                    const result = await PigeAPI.request(base() + '/enrollments?page_size=20&q=' + encodeURIComponent(q));
                    if (disposed || q !== state.enrollmentSearch.trim())
                        return;
                    state.searchedEnrollment = q;
                    state.enrollmentChoices = result.items;
                });
            }
            async function chooseEnrollment(enrollment) {
                if (state.busy || disposed)
                    return;
                if (state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo desta matrícula?'))
                    return;
                activateTemplate();
                state.enrollment = enrollment;
                state.enrollmentSearch = '';
                clearSearchResults();
                if (state.documentEnrollmentId !== enrollment.id)
                    state.documentIssuedId = '';
                state.documentEnrollmentId = enrollment.id;
                state.applicable = [];
                state.reopenTarget = null;
                state.reopenReason = '';
                state.contractRecords = [];
                state.preparations = [];
                await run(async () => { await loadApplicable(); await loadContracts(); });
            }
            async function clearEnrollment() {
                if (state.busy || disposed)
                    return;
                if (state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo desta matrícula?'))
                    return;
                activateTemplate();
                state.enrollment = null;
                state.applicable = [];
                state.preferredId = '';
                clearSearchResults();
                state.documentEnrollmentId = '';
                state.documentIssuedId = '';
                state.reopenTarget = null;
                state.reopenReason = '';
                state.contractRecords = [];
                state.preparations = [];
                state.error = '';
                state.notice = '';
            }
            function activateTemplate(template) {
                state.templateId = template?.id || '';
                state.templateVersion = template?.version || 0;
                preparedTemplateId = state.templateId;
                state.issueRevision = 1;
                state.correctionMode = false;
                state.preview = null;
                state.values = {};
                state.issued = null;
                state.draftVersion = 0;
                state.draftDirty = false;
                state.previewStale = false;
                state.confirmWithoutValues = false;
            }
            async function startIssue(item) {
                if (disposed || state.busy || state.loading || !item.active || !can('documents.read'))
                    return;
                if (!state.enrollment) {
                    state.preferredId = item.id;
                    state.tab = 'issue';
                    state.notice = '';
                    state.error = '';
                    reveal('student');
                    return;
                }
                const applicable = state.applicable.find(t => t.id === item.id && t.active);
                if (!applicable) {
                    state.error = 'Este modelo não se aplica à matrícula selecionada. Troque a matrícula ou escolha outro modelo em Preencher e emitir.';
                    return;
                }
                if (item.id !== state.templateId || templateChanged() || state.correctionMode) {
                    if (state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo para escolher este modelo?'))
                        return;
                    activateTemplate(applicable);
                }
                state.error = '';
                state.notice = '';
                state.tab = 'issue';
                reveal('model');
            }
            async function selectTemplate(event) {
                const select = event.target;
                const next = select.value;
                select.value = templateChanged() ? '' : state.templateId;
                if ((next === state.templateId && !templateChanged()) || state.busy || state.loading || disposed)
                    return;
                const template = state.applicable.find(item => item.id === next);
                if (next && !template)
                    return;
                if (state.draftDirty && !await confirmChange('Descartar o preenchimento não salvo deste modelo?'))
                    return;
                activateTemplate(template);
                select.value = next;
                state.error = '';
                state.notice = '';
            }
            function previewKeys() { return state.preview ? Array.from(new Set([...Object.keys(state.preview.variables || {}), ...(state.preview.missing_fields || [])])) : []; }
            function displayValue(key) { return Object.prototype.hasOwnProperty.call(state.values, key) ? state.values[key] : str(state.preview?.variables?.[key]); }
            function automaticValue(key) { return fieldMeta(key).automatic; }
            function setValue(key, event) { setFieldValue(key, event.target.value); }
            function setFieldValue(key, value) {
                if (state.busy)
                    return;
                state.confirmWithoutValues = false;
                state.values[key] = value;
                state.previewStale = true;
                state.draftDirty = true;
                state.issued = null;
            }
            function missingValues() {
                return previewKeys().filter(key => fieldMeta(key).required && !displayValue(key).trim());
            }
            function firstMissing() {
                const key = missingValues()[0];
                const input = document.getElementById(editorId + '-field-' + key)?.querySelector('input,select');
                input?.focus();
            }
            function fieldMeta(key) { return PigeContractFields.meta(state.preview, key, fieldLabel(key)); }
            function groupKeys(name, automatic = false) { return previewKeys().filter(key => PigeContractFields.group(key) === name && automaticValue(key) === automatic); }
            function variableOptions(key) { return state.draft.field_options[key] || (state.draft.field_options[key] = { required: false, input_type: PigeContractFields.infer(key) }); }
            async function savePreparation() { if (!state.enrollment || !state.templateId || !can('documents.generate'))
                return; await run(async () => { const result = await PigeAPI.request(base() + '/document-templates/' + state.templateId + '/preparation', { method: 'PUT', body: JSON.stringify({ ...renderContext(), version: state.draftVersion }) }); state.draftVersion = result.version; state.draftDirty = false; state.notice = 'Rascunho salvo nesta matrícula e revisão.'; }); }
            async function updatePreview() {
                const url = base() + '/document-templates/' + state.templateId + '/preview';
                state.confirmWithoutValues = false;
                try {
                    state.preview = await PigeAPI.post(url, renderContext());
                    state.previewStale = false;
                    state.issued = null;
                }
                catch (error) {
                    // O rascunho pode conter dados incompletos. Recupere os controles, sem trocar os valores nem liberar a emissão.
                    if (!disposed && !state.preview && error?.status === 422 && Object.keys(state.values).length) {
                        state.previewStale = true;
                        state.preview = await PigeAPI.post(url, { ...renderContext(), values: {} });
                    }
                    throw error;
                }
            }
            async function preview() {
                if (!state.templateId || !state.enrollment || templateChanged())
                    return;
                await run(async () => {
                    if (!state.preview) {
                        const draft = await PigeAPI.request(base() + '/document-templates/' + state.templateId + '/preparation?' + new URLSearchParams({ enrollment_id: state.enrollment.id, ...(state.templateVersion ? { template_version: String(state.templateVersion) } : {}) }));
                        state.draftVersion = draft.version;
                        state.issueRevision = draft.issue_revision || 1;
                        state.values = draft.values || {};
                    }
                    await updatePreview();
                });
            }
            function previewBlocked() {
                return state.busy || state.loading || templateChanged() || !state.preview || state.previewStale || !!state.preview.missing_fields.length;
            }
            function needsFinancialConfirmation() { return Boolean(state.preview?.financial_review?.without_values && !state.confirmWithoutValues); }
            async function issue(notifyFamily = false) {
                if (!state.templateId || !state.enrollment || !state.preview || !can('documents.generate'))
                    return;
                await run(async () => {
                    if (notifyFamily && (!can('admissions.write') || !state.preview?.can_notify_family || !state.preview.financial_review))
                        return;
                    if (state.previewStale || state.preview?.missing_fields?.length) {
                        throw new Error('Preencha os campos pendentes e gere uma nova prévia antes de emitir.');
                    }
                    if (needsFinancialConfirmation())
                        throw new Error('Confirme a emissão sem valores informados ou preencha os valores e atualize a prévia.');
                    const template = state.applicable.find(item => item.id === state.templateId);
                    if (templateChanged())
                        throw new Error('Selecione a versão vigente do modelo para esta matrícula.');
                    const result = await PigeAPI.post(base() + '/document-templates/' + state.templateId + '/issue', { ...renderContext(), identification_footer: state.identificationFooter, confirm_without_values: state.confirmWithoutValues, notify_family: notifyFamily });
                    state.issued = result;
                    state.draftDirty = false;
                    state.notice = notifyFamily ? 'Contrato publicado. O aviso foi registrado para a família.' : 'PDF emitido e preservado na ficha do aluno, sem aviso à família.';
                    await loadContracts();
                    await downloadIssuedFile(result, (result.template_name || template?.name || 'contrato').replace(/[^a-z0-9_-]+/gi, '-') + '.pdf');
                });
            }
            async function downloadPdfPreview() { if (!state.templateId || !state.enrollment || previewBlocked())
                return; await run(() => PigeAPI.downloadPost(base() + '/document-templates/' + state.templateId + '/preview.pdf', { ...renderContext(), identification_footer: state.identificationFooter, confirm_without_values: state.confirmWithoutValues }, 'previa-documento.pdf')); }
            function canNotify(item) {
                return Boolean(item.can_notify_family && !item.superseded && can('documents.generate') && can('admissions.write'));
            }
            async function notifyContract(item) {
                await run(async () => {
                    const enrollment = state.enrollment, school = props.schoolId;
                    if (disposed || !enrollment || !canNotify(item) || !state.contractRecords.includes(item))
                        return;
                    const approved = await PigeDialogs.confirm('Avisar a família sobre a via ' + item.issue_revision + ' de ' + item.template_name + ' para a matrícula ' + enrollment.number + '?', { title: 'Notificar família', confirmLabel: 'Notificar', cancelLabel: 'Voltar' });
                    if (!approved || disposed || school !== props.schoolId || enrollment !== state.enrollment || !state.contractRecords.includes(item) || !canNotify(item))
                        return;
                    await PigeAPI.post(base() + '/issued-documents/' + item.id + '/notify-family', {});
                    item.can_notify_family = false;
                    state.notice = 'Aviso registrado para a família, sem reemitir o contrato.';
                    await loadContracts();
                });
            }
            async function downloadIssuedFile(issued, name) {
                let fileId = issued.file_id;
                if (issued.signature_status && issued.signature_status !== 'unsigned') {
                    const current = await PigeAPI.request(base() + '/issued-documents/' + issued.id + '/signatures');
                    if (!current.cryptographic_valid)
                        throw new Error('A via assinada não passou na verificação de integridade.');
                    fileId = current.file_id;
                }
                await PigeAPI.download(base() + '/files/' + fileId + '/download', name);
            }
            async function downloadIssued() { if (!state.issued)
                return; await run(() => downloadIssuedFile(state.issued, 'documento-emitido.pdf')); }
            async function activateEnrollment(id) { try {
                const enrollment = await PigeAPI.request(base() + '/enrollments/' + id);
                if (state.editing)
                    return;
                if (!props.issuedId)
                    state.tab = 'issue';
                await chooseEnrollment(enrollment);
            }
            catch (error) {
                state.error = error instanceof Error ? error.message : String(error);
            } }
            Vue.onMounted(() => { void load().then(() => { if (props.enrollmentId)
                void activateEnrollment(props.enrollmentId); }); });
            Vue.onUnmounted(() => { disposed = true; resetProof(); originalWord = null; PigeContracts.hasUnsavedChanges = () => false; clearLetterhead(); });
            const hasDocumentContext = () => Boolean(state.documentEnrollmentId || state.documentIssuedId);
            return { editorId, initialEnrollment: Boolean(props.enrollmentId), reveal, pageTemplates, resetFilters, preferredTemplate, templateChanged, kindLabel, enrollmentLabel, validity, startIssue,
                changeMappingField, pendingMappings, firstMapping, missingValues, firstMissing, previewBlocked, needsFinancialConfirmation, canNotify, clearSearchResults,
                hasDocumentContext, leaveCorrection, loadContracts, beginReopenContract, reopenContract, resumePreparation, contractStatus, downloadContract, state, identity, can, str, date, load, fieldKinds: PigeContractFields.kinds, fieldGroups: PigeContractFields.groups, variableOptions, fieldMeta, groupKeys, setFieldValue, savePreparation, beginNew, useBuiltin, beginEdit, cancelEdit, save, importDocx, showProof, downloadProof, proofScroll, goToPage, resizeProof, panes, openPane, switchPane, reviewItems, keepRemaining, remaining, downloadOriginal, mappingChanged, importJson, changeMargin, previewBlocks, documentVariables, runStyle: PigeDocumentEditor.runStyle, changeDocument, previewModel, makeEditableCopy, restoreWord, yearName, contractKind, syncContractSignature, editorDirty, placeholders, fieldLabel, automaticValue, searchEnrollments, chooseEnrollment, clearEnrollment, selectTemplate, previewKeys, displayValue, setValue, preview, issue, notifyContract, downloadPdfPreview, downloadIssued, letterheadChanged, uploadLetterhead, removeLetterhead };
        } };
})(PigeContracts || (PigeContracts = {}));
var PigeSigning;
(function (PigeSigning) {
    const str = (value) => value == null ? '' : String(value);
    const date = (value) => { const raw = str(value); return raw ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: raw.length === 10 ? undefined : 'short', timeZone: 'America/Bahia' }).format(new Date(raw.length === 10 ? raw + 'T12:00:00Z' : raw)) : '—'; };
    const statuses = { unsigned: 'Sem assinatura', company_signed: 'Assinado pela escola', pending_validation: 'Assinatura do responsável em revisão', verified: 'Conferido pela Direção', rejected: 'Devolvido para correção' };
    const kinds = { enrollment: 'Comprovante de matrícula', declaration: 'Declaração escolar', student_record: 'Ficha do aluno', template: 'Documento personalizado' };
    const areas = { certificate: 'Certificados A1', 'pending-signatures': 'Assinaturas pendentes', 'signature-review': 'Conferência de assinaturas', document: 'Documentos da matrícula' };
    PigeSigning.component = { props: ['schoolId', 'permissions', 'role', 'mode', 'enrollmentId', 'issuedId'], render: PigeRenders.signing, setup(props) {
            const scopeSchoolId = props.schoolId, mode = props.mode || 'document';
            const enrollmentId = props.enrollmentId || '', issuedId = props.issuedId || '';
            let alive = true;
            const state = Vue.reactive({
                busy: false, loading: false, error: '', notice: '',
                alerts: { email_enabled: false, whatsapp_enabled: false, email: '', phone_available: false },
                configured: false, certificate: null, certificateName: '', certificatePassword: '',
                pending: [], pendingTotal: 0, offset: 0, limit: 30, unsigned: [], unsignedTotal: 0, unsignedOffset: 0,
                enrollmentIssued: [], review: null, reviewTitle: '',
                reportName: '', signerCpf: '', validationReference: '', confirmedReview: false, rejectionReason: ''
            });
            let certificateFile = null, reportFile = null;
            const base = () => '/schools/' + scopeSchoolId;
            const isCurrent = () => alive && props.schoolId === scopeSchoolId;
            const isMode = (value) => mode === value;
            const areaLabel = () => areas[mode];
            const can = (permission) => props.permissions.includes(permission);
            const canManageA1 = () => can('schools.manage') && ['admin', 'direction'].includes(props.role);
            const canSign = () => canManageA1() && can('documents.generate');
            const canDecide = () => can('documents.validate') && ['admin', 'direction'].includes(props.role);
            const certificateExpired = () => Boolean(state.certificate && Date.parse(state.certificate.expires_at) <= Date.now());
            const label = (status) => statuses[str(status)] || str(status) || '—';
            const kindLabel = (kind) => kinds[str(kind)] || 'Documento escolar';
            // A instância pertence a uma única escola. Respostas tardias nunca repopulam outra entidade.
            async function request(path, options = {}) {
                if (!isCurrent())
                    throw new Error('A instituição ativa foi alterada.');
                const result = await PigeAPI.request(base() + path, options);
                if (!isCurrent())
                    throw new Error('A instituição ativa foi alterada.');
                return result;
            }
            async function run(action) { if (state.busy || !isCurrent())
                return; state.busy = true; state.error = ''; state.notice = ''; try {
                await action();
            }
            catch (error) {
                if (isCurrent())
                    state.error = error instanceof Error ? error.message : String(error);
            }
            finally {
                if (isCurrent())
                    state.busy = false;
            } }
            async function loadCertificate() {
                if (!canManageA1())
                    return;
                const result = await request('/signing-certificate/a1');
                state.configured = result.configured;
                state.certificate = result.certificate;
            }
            async function loadPending() {
                if (!isMode('signature-review') || !can('documents.validate'))
                    return;
                const result = await request(`/issued-documents/signatures/pending?limit=${state.limit}&offset=${state.offset}`);
                state.pending = result.items;
                state.pendingTotal = result.total;
            }
            async function loadUnsigned() {
                if (!isMode('pending-signatures') || !can('documents.read'))
                    return;
                const result = await request(`/issued-documents/signatures/unsigned?limit=${state.limit}&offset=${state.unsignedOffset}`);
                state.unsigned = result.items;
                state.unsignedTotal = result.total;
            }
            async function unsignedPage(delta) { const next = state.unsignedOffset + delta * state.limit; if (next < 0 || next >= state.unsignedTotal)
                return; state.unsignedOffset = next; await run(loadUnsigned); }
            async function signDocument(id) {
                if (!canSign() || !state.configured || certificateExpired())
                    return;
                await run(async () => { await request('/issued-documents/' + id + '/sign/a1', { method: 'POST' }); await Promise.all([loadUnsigned(), loadEnrollmentIssued()]); await loadReview(id); state.notice = 'Documento assinado pela escola. O PDF original foi preservado.'; });
            }
            async function loadEnrollmentIssued() {
                if (!isMode('document') || !enrollmentId || !can('documents.read'))
                    return;
                const enrollment = await request('/enrollments/' + enrollmentId);
                const result = await request('/students/' + str(enrollment.student_id) + '/documents');
                state.enrollmentIssued = (result.issued || []).filter(row => row.enrollment_id === enrollmentId);
            }
            async function load() {
                if (!isCurrent())
                    return;
                state.loading = true;
                state.error = '';
                try {
                    if (isMode('certificate'))
                        await Promise.all([loadCertificate(), loadAlertPreferences()]);
                    else if (isMode('pending-signatures'))
                        await Promise.all([loadCertificate(), loadUnsigned()]);
                    else if (isMode('signature-review'))
                        await loadPending();
                    else {
                        await Promise.all([loadCertificate(), loadEnrollmentIssued()]);
                        if (issuedId)
                            await loadReview(issuedId);
                    }
                }
                catch (error) {
                    if (isCurrent())
                        state.error = error instanceof Error ? error.message : String(error);
                }
                finally {
                    if (isCurrent())
                        state.loading = false;
                }
            }
            function clearReviewInput() { reportFile = null; state.reportName = ''; state.signerCpf = ''; state.validationReference = ''; state.confirmedReview = false; state.rejectionReason = ''; }
            async function loadReview(id) {
                if (isMode('certificate') || !can('documents.read'))
                    return;
                state.review = null;
                clearReviewInput();
                const item = state.pending.find(row => row.document_id === id) || state.unsigned.find(row => row.document_id === id);
                const document = state.enrollmentIssued.find(row => row.id === id);
                state.reviewTitle = item ? item.student_name + ' · ' + kindLabel(item.kind) : str(document?.template_name) || kindLabel(document?.kind);
                state.review = await request('/issued-documents/' + id + '/signatures');
            }
            async function openReview(id) { await run(() => loadReview(id)); }
            function certificateChanged(event) { certificateFile = event.target.files?.[0] || null; state.certificateName = certificateFile?.name || ''; }
            function clearCertificateInput() { certificateFile = null; state.certificateName = ''; state.certificatePassword = ''; const input = (isCurrent() ? document.getElementById('a1-certificate-file') : null); if (input)
                input.value = ''; }
            async function saveCertificate() {
                if (!isMode('certificate') || !canManageA1() || !isCurrent())
                    return;
                const file = certificateFile, password = state.certificatePassword;
                if (!file || !/\.(pfx|p12)$/i.test(file.name) || file.size > 1024 * 1024) {
                    state.error = 'Selecione um certificado A1 P12/PFX de até 1 MB.';
                    state.certificatePassword = '';
                    return;
                }
                if (!password) {
                    state.error = 'Informe a senha do certificado A1.';
                    return;
                }
                await run(async () => {
                    const form = new FormData();
                    form.append('file', file);
                    form.append('password', password);
                    const saved = await request('/signing-certificate/a1', { method: 'PUT', body: form });
                    state.certificate = saved;
                    state.configured = true;
                    state.notice = 'Certificado A1 da instituição configurado.';
                });
                clearCertificateInput();
            }
            async function removeCertificate() {
                if (!isMode('certificate') || !canManageA1() || !state.configured || !state.certificate)
                    return;
                await run(async () => {
                    const fingerprint = state.certificate.certificate_sha256;
                    const approved = await PigeDialogs.confirm('As próximas assinaturas exigirão um novo certificado A1. Os documentos já assinados serão preservados.', { title: 'Desativar certificado A1?', confirmLabel: 'Desativar', cancelLabel: 'Manter certificado', destructive: true });
                    if (!approved || !isCurrent() || !canManageA1() || !state.configured || !state.certificate || state.certificate.certificate_sha256 !== fingerprint)
                        return;
                    await request('/signing-certificate/a1', { method: 'DELETE' });
                    await loadCertificate();
                    state.notice = 'Certificado A1 desativado. Cadastre um certificado válido para realizar novas assinaturas.';
                });
            }
            async function page(delta) { const next = state.offset + delta * state.limit; if (next < 0 || next >= state.pendingTotal)
                return; state.offset = next; await run(loadPending); }
            async function download(fileId, name = 'documento-assinado.pdf') { await run(() => PigeAPI.download(base() + '/files/' + fileId + '/download', name)); }
            function reportChanged(event) { reportFile = event.target.files?.[0] || null; state.reportName = reportFile?.name || ''; }
            async function validate() {
                if (!state.review || !canDecide())
                    return;
                if (!state.confirmedReview) {
                    state.error = 'Confirme que conferiu o PDF e a identidade no VALIDAR/ITI.';
                    return;
                }
                if (!reportFile || !/\.pdf$/i.test(reportFile.name)) {
                    state.error = 'Anexe o relatório PDF do VALIDAR/ITI.';
                    return;
                }
                if (state.signerCpf.replace(/\D/g, '').length !== 11 || !state.validationReference.trim()) {
                    state.error = 'Informe CPF do responsável e a referência da validação.';
                    return;
                }
                await run(async () => {
                    const id = state.review.document_id, form = new FormData();
                    form.append('signer_cpf', state.signerCpf.replace(/\D/g, ''));
                    form.append('validation_reference', state.validationReference.trim());
                    form.append('report', reportFile);
                    await request('/issued-documents/' + id + '/validate-signature', { method: 'POST', body: form });
                    clearReviewInput();
                    await Promise.all([loadReview(id), loadPending(), loadEnrollmentIssued()]);
                    state.notice = 'Conferência registrada. O relatório e a versão assinada foram preservados no histórico.';
                });
            }
            async function reject() {
                if (!state.review || !canDecide())
                    return;
                if (state.rejectionReason.trim().length < 10) {
                    state.error = 'Descreva o motivo da devolução em ao menos 10 caracteres.';
                    return;
                }
                await run(async () => {
                    const id = state.review.document_id, form = new FormData();
                    form.append('reason', state.rejectionReason.trim());
                    await request('/issued-documents/' + id + '/reject-signature', { method: 'POST', body: form });
                    await Promise.all([loadReview(id), loadPending(), loadEnrollmentIssued()]);
                    state.notice = 'Assinatura devolvida. O responsável poderá reenviar o PDF corrigido.';
                });
            }
            async function loadAlertPreferences() { if (isMode('certificate') && canManageA1())
                state.alerts = await request('/signing-certificate/alert-preferences'); }
            async function saveAlertPreferences() { if (!isMode('certificate') || !canManageA1())
                return; await run(async () => { state.alerts = await request('/signing-certificate/alert-preferences', { method: 'PUT', body: JSON.stringify({ email_enabled: state.alerts.email_enabled, whatsapp_enabled: state.alerts.whatsapp_enabled }) }); state.notice = 'Preferências de aviso atualizadas.'; }); }
            Vue.onMounted(() => { void load(); });
            Vue.onUnmounted(() => { alive = false; clearCertificateInput(); clearReviewInput(); state.certificate = null; state.pending = []; state.unsigned = []; state.enrollmentIssued = []; state.review = null; });
            return { state, isCurrent, isMode, areaLabel, saveAlertPreferences, can, canManageA1, canSign, canDecide, certificateExpired, str, date, label, kindLabel, load, loadPending, openReview, loadUnsigned, unsignedPage, signDocument, certificateChanged, saveCertificate, removeCertificate, page, download, reportChanged, validate, reject };
        } };
})(PigeSigning || (PigeSigning = {}));
var PigeReports;
(function (PigeReports) {
    PigeReports.component = { props: ['schoolId', 'catalogs', 'identity', 'canConfigure', 'canIssue', 'canSign'], render: PigeRenders.reports, setup(props) {
            const state = Vue.reactive({ busy: false, generating: false, catalogSearch: '', area: '', error: '', reportLogo: '', catalog: [], kind: 'enrollments', dateFrom: '', dateTo: '', preset: 'last-three', academicYear: '', classGroup: '', unit: '', status: '', q: '', page: 1, result: null, appliedQuery: '' });
            const kit = Vue.reactive({ active: false, prefs: null, year: '', grade: '', group: '', offset: 0, more: false,
                recipients: [], notice: '' });
            const settingsPath = () => '/schools/' + props.schoolId + '/report-preferences';
            const models = {
                management: 'Relatórios gerenciais', bulletins: 'Boletins', records: 'Fichas escolares',
                diary: 'Diários', enrollment: 'Declarações da ficha de matrícula'
            };
            const designer = Vue.reactive({ active: false, model: 'management', section: 'opening',
                loading: false, saved: '' });
            const snapshot = () => JSON.stringify({ ...kit.prefs, version: undefined });
            const dirty = Vue.computed(() => Boolean(kit.prefs) && designer.saved !== snapshot());
            let live = true;
            Vue.onBeforeUnmount(() => { live = false; });
            async function loadPreferences() {
                if (!props.canConfigure || kit.prefs || designer.loading)
                    return;
                kit.notice = '';
                designer.loading = true;
                try {
                    const prefs = await PigeAPI.request(settingsPath());
                    if (!live)
                        return;
                    kit.prefs = { ...prefs, enrollment_declarations: prefs.enrollment_declarations || '' };
                    designer.saved = snapshot();
                }
                catch (error) {
                    kit.notice = error instanceof Error ? error.message : 'Não foi possível carregar os padrões da escola.';
                }
                finally {
                    designer.loading = false;
                }
            }
            async function openKit() {
                if (state.busy || (!props.canConfigure && !props.canIssue))
                    return;
                kit.active = true;
                state.error = '';
                await loadPreferences();
            }
            function openReports() {
                if (state.busy)
                    return;
                kit.active = false;
                state.error = '';
            }
            async function openDesigner(model) {
                if (!props.canConfigure || state.busy)
                    return;
                if (model) {
                    designer.model = model;
                    designer.section = 'opening';
                }
                designer.active = true;
                kit.notice = '';
                state.error = '';
                await loadPreferences();
                void Vue.nextTick(() => document.querySelector('.report-designer select')?.focus());
            }
            function closeDesigner() {
                designer.active = false;
                state.error = '';
                kit.notice = '';
                void Vue.nextTick(() => document.querySelector('.report-edit-launch')?.focus());
            }
            function currentBlock() {
                const prefs = kit.prefs;
                if (designer.model === 'enrollment') {
                    return { text: prefs?.enrollment_declarations || '', rich_text: prefs?.enrollment_declarations_rich_text || null };
                }
                return prefs?.report_texts?.[designer.model]?.[designer.section] || { text: '', rich_text: null };
            }
            function updateBlock(block) {
                if (!props.canConfigure || !kit.prefs || !designer.active || state.busy)
                    return;
                kit.notice = '';
                state.error = '';
                if (designer.model === 'enrollment') {
                    kit.prefs.enrollment_declarations = block.text;
                    kit.prefs.enrollment_declarations_rich_text = block.rich_text;
                }
                else {
                    const templates = kit.prefs.report_texts ??= {};
                    const template = templates[designer.model] ??= {};
                    template[designer.section] = { text: block.text, rich_text: block.rich_text };
                }
            }
            function editorVariables() {
                const variables = [
                    { label: 'Nome da escola', token: '{{escola.nome}}' },
                    { label: 'Título do relatório', token: '{{relatorio.titulo}}' },
                    { label: 'Data da emissão', token: '{{emissao.data}}' }
                ];
                if (designer.model === 'management')
                    variables.push({ label: 'Período', token: '{{relatorio.periodo}}' });
                if (designer.model === 'enrollment')
                    variables.push({ label: 'Nome do aluno', token: '{{aluno.nome}}' });
                return variables;
            }
            async function previewTemplate() {
                if (!props.canConfigure || !kit.prefs)
                    return;
                kit.notice = '';
                await run(async () => PigeAPI.downloadPost(settingsPath() + '/preview.pdf', { family: designer.model, preferences: kit.prefs }, 'previa-modelo.pdf'));
            }
            async function saveLogo(event) {
                const input = event.target;
                const file = input.files?.[0];
                if (!props.canConfigure || !file || !kit.prefs)
                    return;
                kit.notice = '';
                const body = new FormData();
                body.set('file', file);
                body.set('version', String(kit.prefs.version));
                await run(async () => {
                    const saved = await PigeAPI.request(settingsPath() + '/logo', { method: 'PUT', body });
                    if (kit.prefs)
                        kit.prefs.version = saved.version;
                    state.reportLogo = saved.report_logo;
                    kit.notice = 'Logotipo atualizado para esta escola.';
                });
                input.value = '';
            }
            async function savePreferences() {
                if (!props.canConfigure || !kit.prefs)
                    return;
                kit.notice = '';
                await run(async () => {
                    kit.prefs = await PigeAPI.request(settingsPath(), { method: 'PUT', body: JSON.stringify(kit.prefs) });
                    designer.saved = snapshot();
                    kit.notice = 'Preferências salvas para as próximas emissões.';
                });
            }
            const eligible = () => kit.recipients.filter(item => !item.last_revision);
            const selectedRecipients = () => eligible().filter(item => item.checked);
            function selectPage(event) {
                if (!props.canIssue || !props.canSign || state.busy)
                    return;
                const checked = event.target.checked;
                for (const item of eligible())
                    item.checked = checked;
            }
            function resetRecipients() { kit.recipients = []; kit.offset = 0; kit.more = false; kit.notice = ''; }
            async function findRecipients(offset = 0) {
                await run(async () => {
                    const params = new URLSearchParams({ academic_year_id: kit.year, grade_id: kit.grade, class_group_id: kit.group, offset: String(offset) });
                    const found = await PigeAPI.request(base() + '/bulletins/enrollments?' + params);
                    kit.recipients = found.items.map(item => ({ ...item, checked: false }));
                    kit.offset = offset;
                    kit.more = found.more;
                    kit.notice = found.items.length ? '' : 'Nenhuma matrícula neste recorte.';
                });
            }
            async function previewBulletin(item) {
                await run(async () => {
                    const q = new URLSearchParams();
                    if (kit.prefs) {
                        q.set('model', kit.prefs.bulletin);
                        q.set('color', kit.prefs.color);
                    }
                    await PigeAPI.download(base() + '/bulletins/' + item.id + '/preview.pdf?' + q, 'previa-' + item.number + '.pdf');
                });
            }
            async function signRecipient(item) {
                item.operation ||= crypto.randomUUID();
                const q = new URLSearchParams({ operation: item.operation, expected_revision: String(item.last_revision || 0) });
                try {
                    const result = await PigeAPI.post(base() + '/bulletins/' + item.id + '/issue?' + q, {});
                    item.revision = result.revision;
                    item.last_revision = result.revision;
                    item.checked = false;
                    item.failure = '';
                    item.operation = undefined;
                }
                catch (e) {
                    item.failure = e instanceof Error ? e.message : 'Emissão pendente';
                }
            }
            async function issueSelected() {
                await run(async () => {
                    for (const item of selectedRecipients()) {
                        if (!live || !props.canIssue || !props.canSign || !kit.recipients.includes(item))
                            return;
                        await signRecipient(item);
                    }
                });
            }
            async function reissue(item) {
                await run(async () => {
                    const school = props.schoolId, revision = item.last_revision;
                    const available = () => live && props.canIssue && props.canSign && props.schoolId === school &&
                        Boolean(revision) && item.last_revision === revision && kit.recipients.includes(item);
                    if (!available())
                        return;
                    const approved = await PigeDialogs.confirm('Emitir e assinar uma nova revisão do boletim de ' + item.name + '?', { title: 'Assinar nova revisão do boletim', confirmLabel: 'Emitir e assinar' });
                    if (approved && available())
                        await signRecipient(item);
                });
            }
            const base = () => '/schools/' + props.schoolId + '/reports';
            const modules = () => Array.from(new Set(state.catalog.map(item => item.module)));
            const normalize = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
            const matches = Vue.computed(() => {
                const words = normalize(state.catalogSearch.trim()).split(/\s+/);
                return state.catalog.filter(item => {
                    if (state.area && state.area !== item.module)
                        return false;
                    const text = normalize([item.module, item.title, item.description].join(' '));
                    return words.every(word => text.includes(word));
                });
            });
            function clearCatalog() { state.catalogSearch = ''; state.area = ''; }
            function showCatalog() {
                if (state.busy)
                    return;
                state.result = null;
                state.error = '';
                state.page = 1;
                clearCatalog();
                void Vue.nextTick(() => document.querySelector('.report-catalog input[type=search]')?.focus());
            }
            function chooseReport(kind) {
                if (state.busy || !state.catalog.some(item => item.id === kind))
                    return;
                if (state.kind !== kind) {
                    state.kind = kind;
                    changeKind();
                }
                void Vue.nextTick(() => {
                    const select = document.querySelector('.reports-workspace .report-kind');
                    select?.focus({ preventScroll: true });
                    select?.scrollIntoView({ block: 'start' });
                });
            }
            function clearFilters() {
                if (state.busy)
                    return;
                state.q = '';
                state.status = '';
                state.academicYear = '';
                state.classGroup = '';
                state.unit = '';
                state.preset = 'last-three';
                period();
                state.error = '';
            }
            const extraCount = () => [state.academicYear, state.unit, state.classGroup, state.status, state.q.trim()].filter(Boolean).length;
            const issuedAt = (stamp) => new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' }).format(new Date(stamp));
            const selected = () => state.catalog.find(c => c.id === state.kind);
            const iso = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
            function period() {
                const schoolDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
                const [y, month] = schoolDate.split('-').map(Number), m = month - 1;
                let start, end;
                if (state.preset === 'custom')
                    return;
                if (state.preset === 'month') {
                    start = new Date(y, m, 1);
                    end = new Date(y, m + 1, 0);
                }
                else if (state.preset === 'quarter') {
                    const q = Math.floor(m / 3) * 3;
                    start = new Date(y, q, 1);
                    end = new Date(y, q + 3, 0);
                }
                else if (state.preset === 'year') {
                    start = new Date(y, 0, 1);
                    end = new Date(y, 11, 31);
                }
                else {
                    start = new Date(y, m - 3, 1);
                    end = new Date(y, m, 0);
                }
                state.dateFrom = iso(start);
                state.dateTo = iso(end);
            }
            function query() {
                const q = new URLSearchParams({ date_from: state.dateFrom, date_to: state.dateTo });
                for (const [k, v] of Object.entries({ academic_year_id: state.academicYear, class_group_id: state.classGroup, unit_id: state.unit, status: state.status, q: state.q.trim() }))
                    if (v)
                        q.set(k, v);
                return q.toString();
            }
            function changed() { return Boolean(state.result) && state.appliedQuery !== state.kind + '?' + query(); }
            function changeKind() { state.q = ''; state.status = ''; state.academicYear = ''; state.classGroup = ''; state.unit = ''; state.result = null; state.page = 1; state.error = ''; }
            async function run(action) { if (state.busy)
                return; state.busy = true; state.error = ''; try {
                await action();
            }
            catch (e) {
                state.error = e instanceof Error ? e.message : 'Não foi possível gerar o relatório.';
            }
            finally {
                state.busy = false;
            } }
            async function generate(page = 1) {
                await run(async () => {
                    if (!selected())
                        throw new Error('Selecione um relatório disponível para o seu perfil.');
                    if (!state.dateFrom || !state.dateTo || state.dateFrom > state.dateTo)
                        throw new Error('Informe um período válido, com a data inicial antes da final.');
                    const applied = state.kind + '?' + query();
                    state.generating = true;
                    try {
                        const report = await PigeAPI.request(base() + '/management/' + applied + '&page=' + page + '&page_size=30');
                        if (!live)
                            return;
                        state.result = report;
                        state.appliedQuery = applied;
                        state.page = page;
                        void Vue.nextTick(() => {
                            const target = document.querySelector('.report-result .report-masthead h2');
                            target?.focus({ preventScroll: true });
                            target?.closest('.report-masthead')?.scrollIntoView({ block: 'nearest' });
                        });
                    }
                    finally {
                        state.generating = false;
                    }
                });
            }
            async function download(format) { await run(async () => { if (!state.result || changed())
                throw new Error('Atualize o relatório antes de exportar.'); const [kind, filters] = state.appliedQuery.split('?'); await PigeAPI.download(base() + '/management/' + kind + '.' + format + '?' + filters, 'relatorio-' + kind + '-' + state.result.period.date_from + '-' + state.result.period.date_to + '.' + format); }); }
            function value(v, type) { if (v === null || v === undefined || v === '')
                return '—'; if (type === 'currency')
                return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v)); if (type === 'date')
                return new Date(String(v).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC' }); if (type === 'number' || type === 'integer' || type === 'percent')
                return Number(v).toLocaleString('pt-BR') + (type === 'percent' ? '%' : ''); return String(v); }
            const classes = () => (props.catalogs['class-groups'] || []).filter(c => (!state.academicYear || c.academic_year_id === state.academicYear) && (!state.unit || c.unit_id === state.unit));
            const filterAllowed = (name) => selected()?.filters?.includes(name) || false;
            async function loadCatalog() {
                await run(async () => {
                    const c = await PigeAPI.request(base() + '/catalog');
                    if (!live)
                        return;
                    state.catalog = c.items;
                    state.reportLogo = c.report_logo;
                    if (!c.items.some(i => i.id === state.kind))
                        state.kind = c.items[0]?.id || '';
                });
            }
            Vue.onMounted(() => { period(); void loadCatalog(); });
            return { state, permissions: props, kit, openKit, openReports, loadCatalog, clearFilters, extraCount,
                get matches() { return matches.value; }, showCatalog, chooseReport, clearCatalog, eligible, selectedRecipients, selectPage, designer, models, openDesigner, closeDesigner, currentBlock, updateBlock,
                editorVariables, previewTemplate, get preferencesDirty() { return dirty.value; },
                saveLogo, savePreferences, resetRecipients, findRecipients, previewBulletin, issueSelected, reissue, selected, modules, issuedAt, period, changeKind, generate, download, value, classes, changed, filterAllowed, get catalogs() { return props.catalogs; } };
        } };
})(PigeReports || (PigeReports = {}));
var PigeLegacyImport;
(function (PigeLegacyImport) {
    const labels = { alunos: 'Alunos', responsaveis: 'Pais e responsáveis', aluno_responsaveis: 'Vínculos familiares', professores: 'Professores', colaboradores: 'Funcionários', periodos_letivos: 'Anos letivos', cursos: 'Séries e cursos', disciplinas: 'Disciplinas', turmas: 'Turmas', matriculas: 'Matrículas', documentos_alunos: 'Documentos dos alunos', usuarios: 'Usuários', unidades_escolares: 'Unidades da escola' };
    PigeLegacyImport.component = { props: ['schoolId', 'schoolName', 'units'], emits: ['changed'], render: PigeRenders.legacyImport, setup(props, context) {
            let backup = null, media = null, restoreFile = null;
            const state = Vue.reactive({ restorePlans: [], restoreName: '', backups: [], backupSupported: false, backupTarget: { provider: 'drive', folder: '', access_token: '', version: undefined }, backupKey: PigeOnline.newId(), backupNotice: '', access: null, operations: [], busy: false, error: '', backupName: '', mediaName: '', inventory: null, preview: null, selection: { tables: [], record_ids: {}, include_photos: false, include_media: false, unit_id: '' }, recordTable: '', recordQuery: '', records: null, runs: [], result: null });
            const base = () => '/schools/' + props.schoolId + '/legacy-import';
            const accessBase = () => '/schools/' + props.schoolId + '/portability-access';
            async function loadAccess() { state.access = await PigeAPI.request(accessBase()); if (state.access?.enabled)
                await loadRuns(); if (state.access?.can_manage)
                await loadBackups(true); }
            async function configureAccess() { await run(async () => { if (!state.access)
                return; await PigeAPI.request(accessBase(), { method: 'PUT', body: JSON.stringify({ enabled: !state.access.enabled, version: state.access.version }) }); await loadAccess(); }); }
            async function delegateAccess(grant) { await run(async () => { await PigeAPI.request(accessBase() + '/users/' + grant.user_id, { method: 'PUT', body: JSON.stringify({ enabled: !grant.enabled, version: grant.version }) }); await loadAccess(); }); }
            async function loadBackups(refreshTarget = false) { const [runs, target] = await Promise.all([PigeAPI.request('/backups'), PigeAPI.request('/backups/target/configuration')]); state.restorePlans = await PigeAPI.request('/backups/restore/plans'); state.backups = runs.items; state.backupSupported = runs.supported; if (refreshTarget && target.target)
                state.backupTarget = { ...target.target, access_token: '' }; }
            async function createBackup() { await run(async () => { await PigeAPI.post('/backups', { client_key: state.backupKey }); state.backupKey = PigeOnline.newId(); await loadBackups(); state.backupNotice = 'Backup enfileirado no worker. Atualize o histórico para acompanhar.'; }); }
            async function downloadBackup(id) { await run(() => PigeAPI.download('/backups/' + id + '/download', 'pige360-backup.zip')); }
            async function saveBackupTarget() { await run(async () => { await PigeAPI.request('/backups/target/configuration', { method: 'PUT', body: JSON.stringify(state.backupTarget) }); state.backupTarget.access_token = ''; await loadBackups(true); state.backupNotice = 'Destino salvo. O envio depende de uma ação explícita no backup concluído.'; }); }
            function restoreChange(event) { restoreFile = event.target.files?.[0] || null; state.restoreName = restoreFile?.name || ''; }
            async function prepareRestore(id) { await run(async () => { await PigeAPI.post('/backups/restore/plans', { backup_id: id }); await loadBackups(); }); }
            async function uploadRestore() { await run(async () => { if (!restoreFile)
                return; const form = new FormData(); form.append('file', restoreFile); await PigeAPI.request('/backups/restore/upload', { method: 'POST', body: form }); restoreFile = null; state.restoreName = ''; await loadBackups(); }); }
            async function recoverBackup(id) {
                await run(async () => {
                    const school = props.schoolId, targetVersion = state.backupTarget.version;
                    const available = () => live && props.schoolId === school && state.access?.can_manage &&
                        state.backups.some(item => item.id === id && item.can_recover) && state.backupTarget.version === targetVersion;
                    if (!available())
                        return;
                    const approved = await PigeDialogs.confirm('Para envios legados, confira se a pasta e a conta configuradas são as originais. Se a cópia antiga não for localizada, uma nova cópia poderá ser criada. O pacote local será preservado.', { title: 'Retomar envio do backup?', confirmLabel: 'Conciliar e retomar', cancelLabel: 'Voltar' });
                    if (!approved || !available())
                        return;
                    await PigeAPI.post('/backups/' + id + '/recover', { confirmed_original_destination: true, allow_new_upload: true });
                    await loadBackups();
                });
            }
            async function resumeImport(id) { await run(async () => { await PigeAPI.post(base() + '/operations/' + id + '/resume', {}); await loadRuns(); }); }
            async function sendBackup(id) { await run(async () => { await PigeAPI.post('/backups/' + id + '/send', {}); await loadBackups(); state.backupNotice = 'Consulte o estado do envio no histórico. Um envio incerto exige conferência no destino.'; }); }
            function invalidate() { state.preview = null; state.result = null; state.error = ''; }
            function fileChange(event, kind) { const input = event.target, file = input.files?.[0] || null; if (kind === 'backup') {
                backup = file;
                state.backupName = file?.name || '';
                state.inventory = null;
                state.selection.tables = [];
                state.selection.record_ids = {};
                state.records = null;
                state.recordTable = '';
            }
            else {
                media = file;
                state.mediaName = file?.name || '';
            } invalidate(); }
            function form(includeSelection = true) { const f = new FormData(); if (backup)
                f.append('backup', backup); if (media)
                f.append('container_media', media); if (includeSelection)
                f.append('selection', JSON.stringify(state.selection)); return f; }
            async function run(action) { if (state.busy)
                return; state.busy = true; state.error = ''; try {
                await action();
            }
            catch (e) {
                state.error = e instanceof Error ? e.message : 'Não foi possível concluir a importação.';
            }
            finally {
                state.busy = false;
            } }
            async function analyze() { await run(async () => { if (!backup)
                throw new Error('Selecione o arquivo da aplicação anterior.'); state.inventory = await PigeAPI.request(base() + '/preview', { method: 'POST', body: form(false) }); invalidate(); if (!state.selection.unit_id && props.units.length === 1)
                state.selection.unit_id = props.units[0].id; }); }
            function toggleTable(table) { invalidate(); if (state.selection.tables.includes(table)) {
                state.selection.tables = state.selection.tables.filter(t => t !== table);
                delete state.selection.record_ids[table];
                if (state.recordTable === table) {
                    state.recordTable = '';
                    state.records = null;
                }
            }
            else
                state.selection.tables.push(table); }
            function destinationChanged() { if (state.selection.unit_id) {
                state.selection.tables = state.selection.tables.filter(t => t !== 'unidades_escolares');
                delete state.selection.record_ids.unidades_escolares;
            } invalidate(); }
            async function chooseRecords(table) { state.recordTable = table; state.recordQuery = ''; if (!(table in state.selection.record_ids)) {
                state.selection.record_ids[table] = [];
                invalidate();
            } await loadRecords(1); }
            async function loadRecords(page = 1) { await run(async () => { const f = form(); f.append('table', state.recordTable); f.append('query', state.recordQuery); f.append('page', String(page)); f.append('page_size', '30'); state.records = await PigeAPI.request(base() + '/records', { method: 'POST', body: f }); }); }
            function toggleRecord(id) { const list = state.selection.record_ids[state.recordTable] || []; state.selection.record_ids[state.recordTable] = list.includes(id) ? list.filter(i => i !== id) : [...list, id]; invalidate(); }
            function allRecords(table) { delete state.selection.record_ids[table]; if (state.recordTable === table) {
                state.recordTable = '';
                state.records = null;
            } invalidate(); }
            function count(table, total) { return table in state.selection.record_ids ? state.selection.record_ids[table].length : total; }
            async function review() { await run(async () => { if (!state.selection.tables.length)
                throw new Error('Selecione pelo menos uma categoria para importar.'); state.preview = await PigeAPI.request(base() + '/preview', { method: 'POST', body: form() }); }); }
            async function loadRuns() { const previous = state.operations; [state.runs, state.operations] = await Promise.all([PigeAPI.request(base() + '/runs'), PigeAPI.request(base() + '/operations')]); const completed = state.operations.find(op => op.status === 'completed' && previous.some(old => old.id === op.id && old.status !== 'completed')); if (completed) {
                state.result = completed.result;
                context.emit('changed');
            } }
            async function apply() {
                await run(async () => {
                    const preview = state.preview, school = props.schoolId;
                    if (!preview?.can_apply)
                        throw new Error('Revise a seleção antes de confirmar a importação.');
                    const answer = await PigeDialogs.prompt('Serão importados ' + preview.selected_record_count + ' registro(s) para ' + preview.destination.school_name + '.', { title: 'Confirmar importação', inputLabel: 'Digite IMPORTAR para confirmar', confirmLabel: 'Importar registros', minLength: 7 });
                    if (answer === null || !live || props.schoolId !== school || state.preview !== preview || !state.access?.enabled)
                        return;
                    if (answer.trim().toUpperCase() !== 'IMPORTAR')
                        throw new Error('Digite IMPORTAR para confirmar a operação.');
                    const data = form();
                    data.append('fingerprint', preview.fingerprint);
                    data.append('confirmation', answer.trim().toUpperCase());
                    await PigeAPI.request(base() + '/operations', { method: 'POST', body: data });
                    state.preview = null;
                    state.inventory = null;
                    backup = null;
                    media = null;
                    state.backupName = '';
                    state.mediaName = '';
                    state.selection.tables = [];
                    state.selection.record_ids = {};
                    state.records = null;
                    state.recordTable = '';
                    await loadRuns();
                });
            }
            async function download(id) { await run(() => PigeAPI.download(base() + '/runs/' + id + '/archive', 'importacao-' + id.slice(0, 8) + '.jsonl')); }
            const statusLabel = (value) => ({ pending: 'Na fila', queued: 'Na fila', retry: 'Aguardando retomada', processing: 'Em processamento', completed: 'Concluído', failed: 'Falhou', uncertain: 'Resultado desconhecido', not_sent: 'Não enviado', sending: 'Enviando', sent: 'Confirmado no destino', validating: 'Validando pacote', media: 'Arquivos e fotos', people: 'Pessoas e alunos', guardians: 'Vínculos familiares', academic: 'Estrutura acadêmica', enrollments: 'Matrículas', documents: 'Documentos', inactive_users: 'Contas importadas inativas', archive: 'Histórico de origem' }[value] || value);
            const tableName = (table) => labels[table] || table.replace(/_/g, ' ');
            const categories = () => state.inventory?.tables.filter(t => t.rows > 0 && Boolean(labels[t.name])) || [];
            const extras = () => state.inventory?.tables.filter(t => t.rows > 0 && !labels[t.name]) || [];
            const date = (v) => new Date(String(v)).toLocaleString('pt-BR', { timeZone: 'America/Bahia' });
            let poll, live = true;
            Vue.onBeforeUnmount(() => { live = false; if (poll)
                window.clearInterval(poll); });
            Vue.onMounted(() => { void run(loadAccess); poll = window.setInterval(() => { if (!state.busy && state.access?.enabled)
                void loadRuns().catch(() => { }); if (!state.busy && state.access?.can_manage)
                void loadBackups().catch(() => { }); }, 4000); });
            return { state, statusLabel, restoreChange, prepareRestore, uploadRestore, resumeImport, recoverBackup, run, loadBackups, createBackup, downloadBackup, saveBackupTarget, sendBackup, configureAccess, delegateAccess, fileChange, analyze, toggleTable, destinationChanged, chooseRecords, loadRecords, toggleRecord, allRecords, count, review, apply, download, invalidate, tableName, categories, extras, date, schoolName: props.schoolName, get units() { return props.units; } };
        } };
})(PigeLegacyImport || (PigeLegacyImport = {}));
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
/** Agenda operacional. Os horários e as solicitações não fazem parte do rascunho do site. */
var PigeWebsiteVisits;
(function (PigeWebsiteVisits) {
    const statuses = {
        available: 'Disponível', pending: 'Aguardando confirmação', confirmed: 'Confirmada', cancelled: 'Cancelado'
    };
    const deliveryLabels = {
        skipped: 'Não enviado', unavailable: 'Canal indisponível', pending: 'Na fila', processing: 'Em processamento',
        retry: 'Nova tentativa agendada', completed: 'Aceito para envio', failed: 'Falha no envio', uncertain: 'Envio sem confirmação'
    };
    const pageSize = 10;
    function agenda({ school, transport, formatDate, localDate }) {
        const fresh = () => ({
            slots: [], loaded: false, busy: false, adding: false, day: '', time: '', filter: 'active',
            filterDay: '', page: 1, error: '', message: '', now: Date.now()
        });
        const state = Vue.reactive(fresh());
        let epoch = 0;
        function reset() { epoch++; Object.assign(state, fresh()); }
        const path = () => '/schools/' + school() + '/website/visits';
        const phone = (digits) => digits.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '+55 ($1) $2-$3');
        const date = (slot) => formatDate(slot.starts_at, true);
        const today = () => localDate(new Date().toISOString()).slice(0, 10);
        const past = (slot) => Date.parse(slot.starts_at) <= state.now;
        const canConfirm = (slot) => slot.status === 'pending' && !past(slot);
        const canCancel = (slot) => slot.status === 'pending' || (slot.status !== 'cancelled' && !past(slot));
        const notification = (slot, channel) => deliveryLabels[slot.notifications?.[channel] || 'skipped'];
        const pendingCount = () => state.slots.filter(slot => slot.status === 'pending').length;
        const filtered = Vue.computed(() => {
            const selected = state.slots.filter(slot => {
                if (state.filterDay && localDate(slot.starts_at).slice(0, 10) !== state.filterDay)
                    return false;
                if (state.filter === 'active')
                    return slot.status === 'pending' || (slot.status !== 'cancelled' && !past(slot));
                if (state.filter === 'available' && past(slot))
                    return false;
                return state.filter === 'all' || slot.status === state.filter;
            });
            return selected.sort((a, b) => {
                if (state.filter === 'active' && a.status !== b.status) {
                    if (a.status === 'pending')
                        return -1;
                    if (b.status === 'pending')
                        return 1;
                }
                if (past(a) !== past(b))
                    return past(a) ? 1 : -1;
                return (Date.parse(a.starts_at) - Date.parse(b.starts_at)) * (past(a) ? -1 : 1);
            });
        });
        const count = () => filtered.value.length;
        const pageCount = () => Math.max(1, Math.ceil(count() / pageSize));
        const rows = () => filtered.value.slice((state.page - 1) * pageSize, state.page * pageSize);
        function clearFilter() { state.page = 1; state.filter = 'active'; state.filterDay = ''; }
        function start() { state.day = state.day || today(); state.time = ''; state.adding = true; state.error = ''; state.message = ''; }
        async function run(fn) {
            if (state.busy || !school())
                return;
            const scope = school(), token = ++epoch;
            const current = () => school() === scope && epoch === token;
            state.busy = true;
            state.error = '';
            state.message = '';
            state.now = Date.now();
            try {
                await fn(current);
            }
            catch (error) {
                if (current())
                    state.error = error instanceof Error ? error.message : String(error);
            }
            finally {
                if (current())
                    state.busy = false;
            }
        }
        async function load() {
            await run(async (current) => {
                const result = await transport(path());
                if (!current())
                    return;
                state.slots = result.slots;
                state.loaded = true;
                state.page = Math.min(state.page, pageCount());
            });
        }
        async function create() {
            if (!state.adding || !school() || state.busy)
                return;
            const starts_at = state.day + 'T' + state.time + ':00-03:00';
            if (!Number.isFinite(Date.parse(starts_at)) || Date.parse(starts_at) <= Date.now()) {
                state.error = 'Informe uma data e um horário futuros no horário de Brasília.';
                return;
            }
            await run(async (current) => {
                const slot = await transport(path(), { method: 'POST', body: JSON.stringify({ starts_at }) });
                if (!current())
                    return;
                state.slots.push(slot);
                state.adding = false;
                state.time = '';
                clearFilter();
                state.page = Math.max(1, Math.floor(filtered.value.findIndex(item => item.id === slot.id) / pageSize) + 1);
                state.message = 'Horário disponível em ' + date(slot) + '.';
            });
        }
        async function change(slot, action) {
            const eligible = () => action === 'confirm' ? canConfirm(slot) : canCancel(slot);
            const scope = school(), version = slot.version, token = epoch;
            const valid = () => scope && scope === school() && !state.busy && epoch === token && state.slots.some(item => item.id === slot.id && item.version === version) && eligible();
            state.now = Date.now();
            if (!valid())
                return;
            const label = action === 'confirm' ? 'Confirmar visita' : slot.request ? 'Cancelar visita' : 'Retirar horário';
            const details = slot.request ? ' de ' + slot.request.name : '';
            const delivery = slot.request && !past(slot) ? ' A família será avisada pelos canais configurados, conforme o consentimento informado.' : '';
            const accepted = await PigeDialogs.confirm(label + details + ' em ' + date(slot) + '?' + delivery, { title: label, confirmLabel: label, cancelLabel: 'Voltar', destructive: action === 'cancel' });
            state.now = Date.now();
            if (!accepted || !valid())
                return;
            await run(async (current) => {
                const result = await transport(path() + '/' + slot.id, { method: 'POST', body: JSON.stringify({ action, version }) });
                if (!current())
                    return;
                const index = state.slots.findIndex(item => item.id === slot.id);
                state.slots.splice(index, 1, result);
                state.page = Math.min(state.page, pageCount());
                state.message = action === 'confirm' ? 'Visita confirmada.' : slot.request ? 'Visita cancelada.' : 'Horário retirado da agenda.';
            });
        }
        return { state, reset, load, start, create, change, today, date, phone, statuses, past, canConfirm, canCancel, notification, pendingCount, clearFilter, rows, count, pageCount };
    }
    PigeWebsiteVisits.agenda = agenda;
})(PigeWebsiteVisits || (PigeWebsiteVisits = {}));
/// <reference path="./websiteVisits.ts" />
/** Notícias e agenda com transporte compartilhável entre gestão, portal e página pública. */
var PigeCommunity;
(function (PigeCommunity) {
    const audienceLabels = { public: 'Público — qualquer visitante', authenticated: 'Comunidade escolar autenticada', students: 'Alunos', guardians: 'Pais e responsáveis', teachers: 'Professores' };
    const statusLabels = { draft: 'Rascunho', published: 'Publicado', archived: 'Arquivado' };
    const empty = () => ({ image: null, id: '', version: 1, title: '', summary: '', content: '', kind: 'news', audience: 'authenticated', status: 'draft', pinned: false, publish_at: '', expires_at: '', event_start: '', event_end: '', location: '' });
    async function request(path, options = {}) {
        const response = await fetch('/api/v1' + path, { ...options, credentials: 'same-origin', cache: 'no-store', headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), 'X-CSRF-Protection': '1', ...options.headers } });
        const payload = await response.json();
        if (!response.ok)
            throw new Error(payload.errors?.map((item) => item.message).join(' ') || payload.detail || 'Não foi possível carregar as publicações.');
        return payload;
    }
    PigeCommunity.request = request;
    function date(value, withTime = false) { return value ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Bahia', day: '2-digit', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(new Date(value)) : '—'; }
    function local(value) {
        if (!value)
            return '';
        const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
        return parts.replace(' ', 'T');
    }
    const newImage = () => ({ url: '', alt: '', focal_x: 50, focal_y: 50 });
    const newLink = () => ({ label: '', url: '' });
    const newItem = () => ({ title: '', text: '', image: null, action: null });
    const newDesign = () => ({ pages: [], configured: false, header_sticky: false, mobile_actions: false, show_cnpj: false, eyebrow: '', hero_image: null, hero_gallery: [], primary_action: null, secondary_action: null, menu: [], footer_text: '', sections: [] });
    const sectionLabels = { cards: 'Etapas e cartões', split: 'Texto e fotografia', gallery: 'Galeria de imagens', steps: 'Jornada e passos', cta: 'Convite e botão', news: 'Notícias publicadas', agenda: 'Agenda publicada', text: 'Texto de conteúdo' };
    const emptyFooter = () => ({ address: '', cnpj: '', map_url: '' });
    // Apenas para identificar conteúdo salvo, inclusive quando a API já não oferece o modelo.
    const savedModelNames = new Map([
        ['horizon', 'Institucional'], ['editorial', 'Infância'], ['culture', 'Projetos'], ['campus', 'Comunidade'],
        ['familias', 'Central das famílias'], ['atelier', 'Ateliê'], ['rota', 'Rota'], ['nucleo', 'Núcleo'],
        ['praca', 'Praça da escola'], ['caderno', 'Caderno de campo'], ['revista', 'Revista escolar']
    ]);
    PigeCommunity.component = { props: ['schoolId', 'permissions', 'publicMode', 'portalMode', 'request', 'compact', 'websiteRequest', 'siteOnly'], render: PigeRenders.community, setup(props) {
            const editorSteps = [
                { id: 'content', number: '1', label: 'Conteúdo', description: 'Defina o tipo, público, título, resumo e texto da publicação.' },
                { id: 'media', number: '2', label: 'Imagem', description: 'Adicione uma fotografia acessível ou reutilize uma imagem da biblioteca.' },
                { id: 'publish', number: '3', label: 'Publicação', description: 'Escolha o período, destaque e situação da publicação antes de salvar.' },
            ];
            const missingThumbnails = Vue.reactive(new Set());
            const s = Vue.reactive({ siteGuide: 'models', publishedModel: '', models: [], modelChoice: '', resolvedModel: null, modelPreviewInput: '', modelPreviewPage: '', modelPreviewActive: false, hasModelCheckpoint: false, demoConfirmed: false, sitePageIndex: -1, assets: [], admissionReadiness: null, websiteInitial: '', sectionKind: 'cards', previewHtml: '', previewWidth: '100%', publishedVersion: 0, publishedUrl: '', published: false, hasDraft: false, website: { design: { ...newDesign(), direction: 'asas' }, enabled: false, theme: 'horizon', headline: '', introduction: '', about: '', public_url: '', portal_url: '', notice: '', admission_url: '', brand: { display_name: '', primary_color: '', secondary_color: '', font_family: '' } }, websiteOpen: false, busy: false, error: '', notice: '', items: [], page: 1, total: 0, q: '', kind: '', status: '', upcoming: false, selected: null, editing: false, savedPostStatus: '', editorStep: 'content', initial: '', form: empty() });
            const manage = () => !props.publicMode && !props.portalMode && Boolean(props.permissions?.includes('schools.manage'));
            const endpoint = () => props.portalMode ? '/portal/community-feed' : props.publicMode ? '/public/schools/' + props.schoolId + '/community-feed' : '/schools/' + props.schoolId + (manage() ? '/community-posts' : '/community-feed');
            const transport = (path, options) => (props.request || request)(path, options);
            async function run(action) { if (s.busy)
                return; s.busy = true; s.error = ''; s.notice = ''; try {
                await action();
            }
            catch (error) {
                s.error = error instanceof Error ? error.message : String(error);
            }
            finally {
                s.busy = false;
            } }
            let previewAnchor = '';
            let previewEpoch = 0;
            let previewController = null;
            function closePreview() {
                s.previewHtml = '';
                s.modelPreviewActive = false;
                previewAnchor = '';
                if (previewController) {
                    const controller = previewController;
                    previewController = null;
                    previewEpoch++;
                    controller.abort();
                    s.busy = false;
                }
            }
            async function runPreview(action) {
                if (s.busy)
                    return;
                const epoch = ++previewEpoch, controller = new AbortController();
                previewController = controller;
                const current = () => previewEpoch === epoch && previewController === controller;
                s.busy = true;
                s.error = '';
                s.notice = '';
                try {
                    await action(controller.signal, current);
                }
                catch (error) {
                    if (current() && !controller.signal.aborted)
                        s.error = error instanceof Error ? error.message : String(error);
                }
                finally {
                    if (current()) {
                        previewController = null;
                        s.busy = false;
                    }
                }
            }
            async function load() {
                if (!props.schoolId && !props.portalMode)
                    return;
                const params = new URLSearchParams({ page: String(s.page), page_size: props.compact ? '4' : '12', q: s.q, kind: s.kind, ...(manage() ? { status: s.status } : { upcoming: String(s.upcoming) }) });
                const result = await transport(endpoint() + '?' + params);
                s.items = result.items;
                s.total = result.total;
            }
            // Os dados cadastrais ficam fora do rascunho e nunca são enviados como parte do modelo.
            const footer = Vue.reactive(emptyFooter());
            async function loadWebsite() {
                if (!manage() || props.compact)
                    return;
                const school = props.schoolId;
                const data = await transport('/schools/' + school + '/website');
                if (disposed || school !== props.schoolId || !manage() || props.compact)
                    return;
                Object.assign(footer, emptyFooter(), data.footer);
                if (!footer.address || !/^https:\/\//i.test(footer.map_url))
                    footer.map_url = '';
                const c = data.configuration;
                if (!c)
                    return;
                s.published = c.enabled;
                s.publishedModel = c.enabled ? currentModelId(c) : '';
                s.publishedVersion = c.published_version || 0;
                s.publishedUrl = c.public_url;
                s.hasDraft = Boolean(c.draft);
                s.website = { ...s.website, ...c, design: c.design || newDesign(), ...(c.draft || {}), version: c.version };
                s.website.brand = { display_name: '', primary_color: '', secondary_color: '', font_family: '', ...s.website.brand };
                s.website.design = { ...newDesign(), ...s.website.design };
                s.hasModelCheckpoint = Boolean(c.has_checkpoint);
                s.websiteInitial = JSON.stringify(websitePayload());
            }
            function websitePayload() { const { version, enabled, theme, headline, introduction, about, public_url, portal_url, notice, admission_url, brand, design } = s.website; return { version, enabled, theme, headline, introduction, about, public_url, portal_url, notice, admission_url, brand, design }; }
            let disposed = false;
            const visits = PigeWebsiteVisits.agenda({
                school: () => !disposed && manage() && !props.compact && s.websiteOpen && s.siteGuide === 'visits' ? props.schoolId : '',
                transport, formatDate: date, localDate: local
            });
            Vue.onUnmounted(() => { disposed = true; visits.reset(); });
            Vue.watch(() => [props.schoolId, manage(), props.compact], (scope, previous) => {
                if (scope.some((item, index) => item !== previous[index])) {
                    visits.reset();
                    Object.assign(footer, emptyFooter());
                    if (s.siteGuide === 'visits')
                        s.siteGuide = 'models';
                }
            });
            function hasUnsavedChanges() {
                return (s.editing && JSON.stringify(s.form) !== s.initial) ||
                    Boolean(s.websiteInitial && JSON.stringify(websitePayload()) !== s.websiteInitial);
            }
            async function confirmWebsite(message, confirmLabel, destructive = false) {
                if (disposed || s.busy || !manage())
                    return false;
                const current = () => JSON.stringify([props.schoolId, websitePayload(), s.sitePageIndex, s.modelChoice,
                    s.demoConfirmed, s.websiteOpen, s.modelPreviewInput, s.hasModelCheckpoint]);
                const expected = current();
                const accepted = await PigeDialogs.confirm(message, { title: 'Site institucional', confirmLabel, cancelLabel: 'Voltar', destructive });
                return accepted && !disposed && !s.busy && manage() && current() === expected;
            }
            async function loadSiteAssets() { await run(async () => { const data = await transport('/schools/' + props.schoolId + '/website/assets'); s.assets = data.items; }); }
            async function loadAdmissionReadiness() { if (!manage() || !props.permissions?.includes('admissions.read'))
                return; await run(async () => { s.admissionReadiness = await transport('/schools/' + props.schoolId + '/admission-readiness'); s.notice = 'Situação da matrícula atualizada. O CTA continua apontando para o endereço configurado, sem criar outro processo.'; }); }
            async function removeSiteAsset(asset) { if (!await confirmWebsite('Excluir esta fotografia da biblioteca? Somente fotos sem uso em rascunhos, sites ou publicações podem ser excluídas.', 'Excluir fotografia', true))
                return; if (!s.assets.some(item => item.id === asset.id))
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/assets/' + asset.id, { method: 'DELETE' }); s.assets = s.assets.filter(x => x.id !== asset.id); s.notice = 'Fotografia sem uso excluída.'; }); }
            async function uploadSiteImage(event, target) { const input = event.target; const file = input.files?.[0]; if (!file)
                return; await run(async () => { if (file.size > 3 * 1024 * 1024)
                throw new Error('Escolha uma imagem de até 3 MB.'); if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
                throw new Error('Use uma fotografia JPEG, PNG ou WebP.'); const body = new FormData(); body.append('image', file); const asset = await transport('/schools/' + props.schoolId + '/website/assets', { method: 'POST', body }); target.url = asset.url; s.previewHtml = ''; s.notice = 'Fotografia enviada. Ela só ficará pública quando estiver em um site ou uma publicação pública.'; }); input.value = ''; }
            const siteGuides = [{ id: 'models', label: 'Modelos' }, { id: 'identity', label: 'Identidade e textos' }, { id: 'navigation', label: 'Menu e capa' }, { id: 'pages', label: 'Páginas e seções' }, { id: 'photos', label: 'Fotografias' }, { id: 'visits', label: 'Visitas' }];
            async function chooseSiteGuide(id) {
                if (!s.websiteOpen || !manage() || s.busy || visits.state.busy)
                    return;
                if (s.siteGuide === 'visits' && id !== 'visits')
                    visits.reset();
                s.siteGuide = id;
                if (id === 'visits') {
                    closePreview();
                    s.error = '';
                    s.notice = '';
                    await visits.load();
                }
            }
            function visitUrl() {
                if (!s.published || !s.publishedUrl)
                    return '';
                try {
                    const origin = new URL(s.publishedUrl);
                    return origin.protocol === 'https:' ? origin.origin + '/site/agendar-visita' : '';
                }
                catch {
                    return '';
                }
            }
            function configureVisitLink() {
                const design = s.website.design;
                if (!design || s.busy || !manage())
                    return;
                const label = design.primary_action?.label || '';
                design.primary_action = { label: /visita/i.test(label) ? label : 'Agende uma visita', url: '/site/agendar-visita' };
                s.previewHtml = '';
            }
            async function openModelPreview(event) {
                const editor = event.currentTarget.closest('.community-page');
                await previewModel();
                if (!s.previewHtml || !s.modelPreviewActive)
                    return;
                await Vue.nextTick();
                editor?.querySelector('.website-preview')?.focus();
            }
            function revealInvalidSiteField(event) {
                const field = event.target;
                const group = field.closest('[data-site-guide]');
                if (group?.dataset.siteGuide)
                    s.siteGuide = group.dataset.siteGuide;
                for (let node = field.parentElement; node; node = node.parentElement)
                    if (node instanceof HTMLDetailsElement)
                        node.open = true;
                void Vue.nextTick(() => field.focus());
            }
            async function toggleWebsite() { if (s.busy || visits.state.busy)
                return; if (s.websiteOpen && s.websiteInitial && JSON.stringify(websitePayload()) !== s.websiteInitial && !await confirmWebsite('Fechar a configuração com alterações ainda não salvas? Os campos permanecem nesta tela, mas serão perdidos ao sair.', 'Fechar configuração'))
                return; if (s.siteGuide === 'visits') {
                visits.reset();
                s.siteGuide = 'models';
            } s.websiteOpen = !s.websiteOpen; if (s.websiteOpen && !s.models.length)
                await loadSiteModels(); if (s.websiteOpen && !s.websiteInitial)
                s.websiteInitial = JSON.stringify(websitePayload()); }
            function move(items, index, delta) { const target = index + delta; if (target < 0 || target >= items.length)
                return; [items[index], items[target]] = [items[target], items[index]]; s.previewHtml = ''; }
            async function removeSiteItem(items, index) { const target = items[index]; if (target === undefined)
                return; if (!await confirmWebsite('Remover este item do rascunho? A publicação atual não será alterada até você publicar.', 'Remover item', true))
                return; if (items[index] !== target)
                return; items.splice(index, 1); s.previewHtml = ''; }
            async function loadSiteModels() {
                await run(async () => {
                    const result = await transport('/schools/' + props.schoolId + '/website/models');
                    // Durante a atualização, uma API anterior ainda pode devolver o catálogo completo.
                    const seen = new Set();
                    s.models = result.items.filter(({ id }) => {
                        if (typeof id !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(id) || savedModelNames.has(id) || seen.has(id))
                            return false;
                        seen.add(id);
                        return true;
                    });
                    missingThumbnails.clear();
                    if (!selectedModel()) {
                        s.modelChoice = '';
                        if (s.resolvedModel)
                            clearModelPreview();
                    }
                });
            }
            function currentModelId(website) {
                const design = website.design;
                if (design?.direction && design.direction !== 'standard')
                    return design.direction;
                return design?.pages?.some(page => page.model_origin?.startsWith('familias:')) ? 'familias' : website.theme;
            }
            function coverPhotoLimit() {
                const design = s.website.design;
                if (!design || design.direction === 'asas')
                    return 0;
                if (design.direction !== 'travessia')
                    return 3;
                // The first chapter uses the main image. Only the next two routes have photo overrides.
                const routes = design.sections.find(section => section.id === 'percursos' && section.kind === 'cards' && section.visible !== false);
                return Math.min(2, Math.max(0, (routes?.items.length || 0) - 1));
            }
            function modelName(id) {
                return s.models.find(model => model.id === id)?.name || savedModelNames.get(id) || '';
            }
            async function selectModel(model, event) {
                if (s.busy || !manage() || !s.models.some(item => item.id === model.id))
                    return;
                s.modelChoice = model.id;
                await openModelPreview(event);
            }
            function selectedModel() { return s.models.find(model => model.id === s.modelChoice); }
            function modelInput() { return JSON.stringify({ model_id: s.modelChoice, website: websitePayload() }); }
            function modelReady() { return Boolean(selectedModel() && s.resolvedModel && s.modelPreviewInput === modelInput()); }
            function clearModelPreview() { previewAnchor = ''; s.resolvedModel = null; s.modelPreviewInput = ''; s.modelPreviewPage = ''; s.modelPreviewActive = false; s.previewHtml = ''; }
            function modelNewPages() { const existing = new Set(s.website.design?.pages.map(page => page.slug) || []); return s.resolvedModel?.design?.pages.filter(page => !existing.has(page.slug)) || []; }
            function modelRenames() { const proposed = selectedModel()?.website.design?.menu || []; const resolved = s.resolvedModel?.design?.menu || []; return proposed.flatMap((link, index) => resolved[index] && link.url !== resolved[index].url ? [link.url + ' → ' + resolved[index].url] : []); }
            async function previewModel() { if (!selectedModel()) {
                s.error = 'Carregue e escolha um modelo completo.';
                return;
            } await runPreview(async (signal, current) => { clearModelPreview(); const input = modelInput(); const result = await transport('/schools/' + props.schoolId + '/website/preview-model', { method: 'POST', signal, body: input }); if (!current())
                return; s.resolvedModel = result.website; s.modelPreviewInput = input; s.modelPreviewActive = true; s.previewHtml = result.html; s.notice = 'Confira a capa, as páginas e o menu. Seu rascunho permanece inalterado.'; }); }
            async function previewPage(slug, model) {
                if (model && !modelReady()) {
                    s.error = 'Gere novamente a prévia do modelo após editar o rascunho.';
                    return;
                }
                await runPreview(async (signal, current) => {
                    editorialCheck();
                    const website = model ? s.resolvedModel : websitePayload();
                    const path = '/schools/' + props.schoolId + '/website/preview' + (slug ? '?page=' + encodeURIComponent(slug) : '');
                    const result = await transport(path, { method: 'POST', signal, body: JSON.stringify(website) });
                    if (!current())
                        return;
                    s.modelPreviewActive = model;
                    s.modelPreviewPage = slug;
                    s.previewHtml = result.html;
                });
            }
            function previewDraftPage(event) {
                return previewPage(event.target.value, false);
            }
            function previewModelPage() { return previewPage(s.modelPreviewPage, true); }
            function bindPreviewLinks(event) {
                let frameDoc;
                try {
                    frameDoc = event.currentTarget.contentDocument;
                }
                catch {
                    return;
                }
                if (!frameDoc)
                    return;
                if (previewAnchor) {
                    frameDoc.getElementById(previewAnchor)?.scrollIntoView();
                    previewAnchor = '';
                }
                frameDoc.addEventListener('click', (click) => {
                    if (click.defaultPrevented || click.button !== 0)
                        return;
                    const href = click.target?.closest?.('a[href]')?.getAttribute('href');
                    if (!href)
                        return;
                    click.preventDefault();
                    if (s.busy)
                        return;
                    frameDoc.querySelector('details.mobile-menu[open]')?.removeAttribute('open');
                    if (href === '/site/agendar-visita') {
                        s.notice = 'A prévia não envia pedidos. Cadastre horários em Visitas e use o domínio publicado para abrir o formulário.';
                        return;
                    }
                    if (href.startsWith('#')) {
                        frameDoc.getElementById(href.slice(1))?.scrollIntoView();
                        return;
                    }
                    const match = /^\/([a-z][a-z0-9-]{0,59})?(?:#([a-zA-Z0-9_-]+))?$/.exec(href);
                    const website = s.modelPreviewActive ? s.resolvedModel : s.website;
                    if (!match || (match[1] && !website?.design?.pages.some(page => page.slug === match[1]))) {
                        s.notice = 'Este destino está fora das páginas da prévia privada.';
                        return;
                    }
                    previewAnchor = match[2] || '';
                    if ((match[1] || '') === s.modelPreviewPage) {
                        if (previewAnchor)
                            frameDoc.getElementById(previewAnchor)?.scrollIntoView();
                        else
                            frameDoc.defaultView?.scrollTo(0, 0);
                        previewAnchor = '';
                        return;
                    }
                    void previewPage(match[1] || '', s.modelPreviewActive);
                });
            }
            async function applyModel() { if (!modelReady()) {
                await previewModel();
                if (modelReady())
                    s.notice = 'Confira o mapa e as páginas na prévia. Depois clique novamente em Aplicar para confirmar o rascunho.';
                return;
            } const added = modelNewPages(); const renamed = modelRenames(); if (!await confirmWebsite('Aplicar ao rascunho a página inicial, ' + added.length + ' novas páginas completas e o novo menu? Todas as páginas atuais, identidade e endereços serão preservados.' + (renamed.length ? ' Endereços ajustados para evitar colisões: ' + renamed.join(', ') + '.' : '') + ' O site publicado NÃO muda. As páginas marcadas para inclusão só entrarão no ar após a ação Publicar site. A cópia original antes de testar modelos ficará salva na plataforma, inclusive após sair desta tela.', 'Aplicar modelo'))
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/apply-model', { method: 'POST', body: modelInput() }); await loadWebsite(); s.sitePageIndex = -1; s.demoConfirmed = false; clearModelPreview(); s.notice = 'Página inicial, novas páginas e menu salvos somente em rascunho. Páginas anteriores preservadas; cópia original durável disponível. Nada foi publicado.'; }); }
            async function restoreModelCheckpoint() { if (!s.hasModelCheckpoint || !await confirmWebsite('Restaurar a cópia original antes de testar modelos no rascunho? O site publicado não muda.', 'Restaurar rascunho', true))
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/restore-model', { method: 'POST', body: JSON.stringify({ version: s.website.version }) }); await loadWebsite(); clearModelPreview(); s.sitePageIndex = -1; s.demoConfirmed = false; s.notice = 'Cópia original restaurada e salva no rascunho.'; }); }
            async function markDemoReplaced() { if (!s.website.design || !await confirmWebsite('Você revisou todos os textos e substituiu as fotografias demonstrativas? A publicação ainda exigirá a ação Publicar site.', 'Concluir revisão'))
                return; const hasDemoAssets = JSON.stringify(s.website.design).includes('/public/website-model-assets/'); if (hasDemoAssets) {
                s.error = 'Ainda há imagens demonstrativas. Substitua-as antes de concluir a revisão.';
                return;
            } s.website.design.demonstration = false; s.demoConfirmed = false; s.previewHtml = ''; }
            function editingPage() { return s.website.design?.pages[s.sitePageIndex] || null; }
            function contentSections() { return editingPage()?.sections || s.website.design?.sections || []; }
            function selectSitePage() { s.previewHtml = ''; }
            function addSitePage() { const d = s.website.design; if (!d || d.pages.length >= 20)
                return; let n = 1; while (d.pages.some(p => p.slug === 'pagina-' + n))
                n++; d.pages.push({ slug: 'pagina-' + n, title: 'Nova página', introduction: '', image: null, published: true, sections: [] }); s.sitePageIndex = d.pages.length - 1; s.previewHtml = ''; }
            function moveSitePage(delta) { const pages = s.website.design?.pages; if (!pages)
                return; const page = editingPage(); move(pages, s.sitePageIndex, delta); s.sitePageIndex = page ? pages.indexOf(page) : -1; }
            async function removeSitePage() { const d = s.website.design, p = editingPage(); if (!d || !p || !await confirmWebsite('Remover esta página do rascunho? Links do menu para ela também serão retirados. Revise botões e outros links antes de publicar.', 'Remover página', true))
                return; d.pages.splice(s.sitePageIndex, 1); d.menu = d.menu.filter(link => link.url.split(/[?#]/)[0] !== '/' + p.slug); s.sitePageIndex = -1; s.previewHtml = ''; }
            function addPageToMenu() { const d = s.website.design, p = editingPage(); if (!d || !p || d.menu.length >= 8)
                return; if (!p.published) {
                s.error = 'Marque a página para publicação antes de adicioná-la ao menu.';
                return;
            } if (!d.menu.some(link => link.url === '/' + p.slug))
                d.menu.push({ label: p.title.slice(0, 80), url: '/' + p.slug }); s.previewHtml = ''; }
            function addSection() { const d = s.website.design, sections = contentSections(); if (!d || sections.length >= 20)
                return; if (!editingPage())
                d.configured = true; let n = 1; while (sections.some(x => x.id === 'secao-' + n))
                n++; sections.push({ id: 'secao-' + n, kind: s.sectionKind, visible: true, eyebrow: '', title: '', text: '', image: null, action: null, items: [] }); s.previewHtml = ''; }
            async function inheritBrand() { if (!await confirmWebsite('Restaurar a identidade herdada do PIGE neste rascunho?', 'Restaurar identidade'))
                return; s.website.brand = { display_name: '', primary_color: '', secondary_color: '', font_family: '' }; s.previewHtml = ''; }
            function editorialCheck() { if (/^(https?:\/\/|www\.)/i.test(s.website.headline.trim()))
                throw new Error('Use um título na chamada principal. Informe a URL no endereço do botão.'); }
            function admissionReasonLabel(reason) { return { not_published: 'não publicado', not_started: 'abertura futura', closed: 'prazo encerrado', no_active_groups: 'sem turma ativa', inactive_school: 'unidade inativa' }[reason] || reason; }
            async function saveWebsite() { await run(async () => { await transport('/schools/' + props.schoolId + '/website/draft', { method: 'PUT', body: JSON.stringify(websitePayload()) }); await loadWebsite(); s.notice = 'Rascunho salvo. A versão pública permanece a mesma até você publicar.'; }); }
            async function publishWebsite() {
                if (s.website.design?.demonstration && !s.demoConfirmed) {
                    s.error = 'Confirme explicitamente a publicação de conteúdo demonstrativo ou substitua e revise os exemplos.';
                    return;
                }
                if (!await confirmWebsite(s.website.design?.demonstration ? 'Publicar exemplos demonstrativos com identificação visível?' : 'Publicar este conteúdo no site da escola?', 'Publicar site'))
                    return;
                const schoolId = props.schoolId, path = '/schools/' + schoolId + '/website';
                const confirmDemonstration = s.demoConfirmed;
                await run(async () => {
                    editorialCheck();
                    const saved = await transport(path + '/draft', { method: 'PUT', body: JSON.stringify(websitePayload()) });
                    if (disposed || props.schoolId !== schoolId || !manage())
                        return;
                    await transport(path + '/publish', { method: 'POST', body: JSON.stringify({ version: saved.version, confirm_demonstration: confirmDemonstration }) });
                    await loadWebsite();
                    s.notice = 'Site publicado com sucesso.';
                });
            }
            function previewWebsite() { previewAnchor = ''; return previewPage(editingPage()?.slug || '', false); }
            async function unpublishWebsite() { if (!await confirmWebsite('Retirar o site do ar? O conteúdo será preservado em rascunho.', 'Retirar do ar', true))
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/unpublish', { method: 'POST', body: JSON.stringify(websitePayload()) }); await loadWebsite(); s.notice = 'Site retirado da publicação. Rascunho preservado.'; }); }
            async function search() { if (s.busy)
                return; s.page = 1; await run(load); }
            async function clearFilters() {
                if (s.busy)
                    return;
                s.q = '';
                s.kind = '';
                s.status = '';
                s.upcoming = false;
                await search();
            }
            async function page(delta) { s.page += delta; await run(load); }
            function open(post) { s.selected = post; s.error = ''; }
            function editorStepSummary() { return editorSteps.find(step => step.id === s.editorStep)?.description || ''; }
            function setEditorStep(step) {
                if (!editorSteps.some(item => item.id === step))
                    return;
                s.editorStep = step;
                void Vue.nextTick(() => { const field = document.querySelector('.community-editor [data-editor-step="' + step + '"]'); field?.scrollIntoView?.({ block: 'start' }); });
            }
            function nextEditorStep() { const index = editorSteps.findIndex(step => step.id === s.editorStep); if (index < editorSteps.length - 1)
                setEditorStep(editorSteps[index + 1].id); }
            function previousEditorStep() { const index = editorSteps.findIndex(step => step.id === s.editorStep); if (index > 0)
                setEditorStep(editorSteps[index - 1].id); }
            function edit(post) {
                s.form = post ? { image: post.image ? { ...post.image } : null, id: post.id, version: post.version || 1, title: post.title, summary: post.summary, content: post.content, kind: post.kind, audience: post.audience, status: post.status || 'draft', pinned: post.pinned, publish_at: local(post.publish_at), expires_at: local(post.expires_at), event_start: local(post.event_start), event_end: local(post.event_end), location: post.location } : empty();
                s.savedPostStatus = post?.status || '';
                s.initial = JSON.stringify(s.form);
                s.editing = true;
                s.editorStep = 'content';
                s.selected = null;
                s.error = '';
            }
            function prepareUnpublish() {
                if (s.busy || s.savedPostStatus !== 'published')
                    return;
                s.form.status = 'draft';
                setEditorStep('publish');
            }
            function canDeleteDraft() {
                return Boolean(s.form.id) && s.savedPostStatus === 'draft' && s.form.status === 'draft';
            }
            function postSaveLabel() {
                if (s.form.status === 'published')
                    return 'Salvar e publicar';
                if (s.form.status === 'archived')
                    return 'Salvar como arquivado';
                if (s.savedPostStatus === 'published')
                    return 'Confirmar despublicação';
                return 'Salvar publicação';
            }
            function revealInvalidPostField(event) {
                const field = event.target;
                const panel = field.closest('[data-editor-step]');
                const step = editorSteps.find(item => item.id === panel?.dataset.editorStep);
                if (step) {
                    setEditorStep(step.id);
                    void Vue.nextTick(() => field.focus());
                }
            }
            async function confirmPost(message, title, confirmLabel) {
                const form = s.form, expected = JSON.stringify(form), schoolId = props.schoolId;
                if (disposed || s.busy || !s.editing || !manage())
                    return false;
                const accepted = await PigeDialogs.confirm(message, { title, confirmLabel, cancelLabel: 'Continuar editando', destructive: true });
                return accepted && !disposed && !s.busy && s.editing && manage() && props.schoolId === schoolId &&
                    s.form === form && JSON.stringify(form) === expected;
            }
            async function closeEditor() {
                if (s.busy)
                    return;
                const form = s.form, expected = JSON.stringify(form), schoolId = props.schoolId;
                if (expected !== s.initial && !await PigeDialogs.confirmDiscard())
                    return;
                if (!disposed && !s.busy && s.editing && manage() && props.schoolId === schoolId && s.form === form && JSON.stringify(form) === expected)
                    s.editing = false;
            }
            async function save() {
                if (s.savedPostStatus === 'published' && s.form.status === 'draft' &&
                    !await confirmPost('A notícia ou evento será retirado do mural e continuará disponível em rascunho.', 'Despublicar este conteúdo?', 'Confirmar despublicação'))
                    return;
                await run(async () => {
                    const { id, version, ...form } = s.form;
                    const stamp = (value) => value ? value + ':00-03:00' : null;
                    const payload = { ...form, publish_at: stamp(form.publish_at), expires_at: stamp(form.expires_at), event_start: form.kind === 'event' ? stamp(form.event_start) : null, event_end: form.kind === 'event' ? stamp(form.event_end) : null, location: form.kind === 'event' ? form.location : '', ...(id ? { version } : {}) };
                    await transport('/schools/' + props.schoolId + '/community-posts' + (id ? '/' + id : ''), { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
                    s.editing = false;
                    await load();
                    s.notice = form.status === 'published' ? (form.publish_at && new Date(payload.publish_at) > new Date() ? 'Publicação agendada.' : 'Publicação disponível para o público selecionado.') : form.status === 'archived' ? 'Publicação arquivada.' : 'Rascunho salvo.';
                });
            }
            async function remove() {
                if (!canDeleteDraft() || !await confirmPost('O rascunho desta publicação será excluído definitivamente.', 'Excluir rascunho?', 'Confirmar exclusão'))
                    return;
                await run(async () => { await transport('/schools/' + props.schoolId + '/community-posts/' + s.form.id + '?version=' + s.form.version, { method: 'DELETE' }); s.editing = false; await load(); s.notice = 'Rascunho excluído.'; });
            }
            const scheduled = (post) => post.status === 'published' && Boolean(post.publish_at) && new Date(post.publish_at) > new Date();
            const expired = (post) => Boolean(post.expires_at) && new Date(post.expires_at) <= new Date();
            const paragraphs = (value) => value.split(/\n\s*\n/).filter(Boolean);
            let handledRequest = 0;
            function openRequestedSite() {
                const request = props.websiteRequest || (props.siteOnly ? 1 : 0);
                if (!manage() || !request || request === handledRequest || s.busy)
                    return;
                handledRequest = request;
                if (!s.websiteOpen)
                    void toggleWebsite();
            }
            Vue.watch(() => props.websiteRequest, openRequestedSite);
            Vue.watch(() => s.busy, openRequestedSite);
            Vue.onMounted(() => { void run(async () => { if (!props.siteOnly)
                await load(); await loadWebsite(); }).then(openRequestedSite); });
            return { coverPhotoLimit, footer, visits, visitUrl, configureVisitLink, chooseSiteGuide, selectModel, missingThumbnails, currentModelId, modelName, hasUnsavedChanges, dialogTarget: Vue.inject('school-dialog-host', 'body') || 'body', siteGuides, editorSteps, openModelPreview, revealInvalidSiteField, s, props, manage, run, load, toggleWebsite, loadSiteAssets, loadAdmissionReadiness, removeSiteAsset, uploadSiteImage, move, removeSiteItem, addSection, loadSiteModels, selectedModel, modelReady, clearModelPreview, modelNewPages, modelRenames, previewModel, previewDraftPage, previewModelPage, previewPage, bindPreviewLinks, closePreview, applyModel, restoreModelCheckpoint, markDemoReplaced, editingPage, contentSections, selectSitePage, addSitePage, moveSitePage, removeSitePage, addPageToMenu, inheritBrand, newImage, newLink, newItem, sectionLabels, saveWebsite, publishWebsite, previewWebsite, unpublishWebsite, search, clearFilters, page, open, edit, closeEditor, save, remove, date, audienceLabels, statusLabels, scheduled, expired, paragraphs, prepareUnpublish, canDeleteDraft, postSaveLabel, revealInvalidPostField, admissionReasonLabel, editorStepSummary, setEditorStep, nextEditorStep, previousEditorStep };
        } };
})(PigeCommunity || (PigeCommunity = {}));
var PigeMailcow;
(function (PigeMailcow) {
    const defaults = () => ({ configured: false, enabled: false, base_url: '', domain: '', default_quota_mb: 1024, allow_private_network: false, api_key_configured: false, version: null });
    PigeMailcow.component = { props: ['schoolId'], render: PigeRenders.mailcow, setup(props) {
            const state = Vue.reactive({ busy: false, error: '', notice: '', config: defaults(), draft: defaults(), apiKey: '', testResult: null, mailboxes: [], users: [], showConfig: false, discardConfig: false, showNew: false, discardNew: false, showExisting: false, candidates: [], candidateTotal: 0, candidateOffset: 0, userId: '', localPart: '', quota: 1024, credentials: null });
            const base = () => '/schools/' + props.schoolId + '/mailcow';
            const dirty = Vue.computed(() => state.apiKey.trim() !== '' || ['enabled', 'base_url', 'domain', 'default_quota_mb', 'allow_private_network'].some(key => state.draft[key] !== state.config[key]));
            function openConfig() { state.draft = { ...state.config }; state.apiKey = ''; state.showConfig = true; state.error = ''; }
            function discardConfig() { state.draft = { ...state.config }; state.apiKey = ''; state.discardConfig = false; state.showConfig = false; }
            function closeConfig() { if (dirty.value) {
                state.discardConfig = true;
            }
            else {
                discardConfig();
            } }
            function discardNew() { state.discardNew = false; state.showNew = false; }
            function cancelNew() { if (state.userId || state.localPart || Number(state.quota) !== state.config.default_quota_mb) {
                state.discardNew = true;
            }
            else {
                discardNew();
            } }
            function toggleConfig() { if (state.showConfig)
                closeConfig();
            else
                openConfig(); }
            async function run(action) { if (state.busy)
                return; state.busy = true; state.error = ''; state.notice = ''; try {
                await action();
            }
            catch (e) {
                state.error = e instanceof Error ? e.message : 'Não foi possível concluir a operação.';
            }
            finally {
                state.busy = false;
            } }
            async function load() { const [config, mailboxes, users] = await Promise.all([PigeAPI.request(base() + '/config'), PigeAPI.request(base() + '/mailboxes'), PigeAPI.request('/schools/' + props.schoolId + '/users')]); state.config = config; state.draft = { ...config }; state.mailboxes = mailboxes; state.users = users.filter(user => user.active && user.school_ids.includes(props.schoolId)); state.quota = config.default_quota_mb; if (!config.configured)
                state.showConfig = true; }
            async function refresh() { await run(async () => { if (dirty.value)
                throw new Error('Salve ou cancele as alterações do servidor antes de atualizar.'); await load(); }); }
            async function testSaved() {
                state.testResult = null;
                state.config.last_test_ok = null;
                try {
                    const result = await PigeAPI.post(base() + '/test', {});
                    state.config.last_test_ok = result.ok;
                    state.testResult = result;
                    if (!result.ok)
                        throw new Error(result.message);
                    state.notice = result.message;
                }
                catch (error) {
                    state.config.last_test_ok = false;
                    throw error;
                }
            }
            async function save(testAfter = false) {
                await run(async () => {
                    const c = state.draft;
                    state.config = await PigeAPI.request(base() + '/config', { method: 'PUT', body: JSON.stringify({ enabled: c.enabled, base_url: c.base_url.trim(), domain: c.domain.trim(), default_quota_mb: Number(c.default_quota_mb), allow_private_network: c.allow_private_network, version: c.version, api_key: state.apiKey.trim() }) });
                    state.draft = { ...state.config };
                    state.apiKey = '';
                    state.discardConfig = false;
                    state.testResult = null;
                    state.notice = 'Configuração de e-mail salva.';
                    if (testAfter) {
                        await testSaved();
                    }
                    else {
                        state.showConfig = false;
                    }
                });
            }
            async function test() { await run(async () => { if (dirty.value)
                throw new Error('Há alterações não salvas. Use Salvar e testar para validar a nova configuração.'); await testSaved(); }); }
            function beginNew() { if (state.showNew)
                return; state.showNew = true; state.discardNew = false; state.userId = ''; state.localPart = ''; state.quota = state.config.default_quota_mb; state.error = ''; }
            function selectUser() { state.localPart = state.users.find(user => user.id === state.userId)?.email.split('@')[0] || ''; }
            const availableUsers = Vue.computed(() => state.users.filter(user => !state.mailboxes.some(box => box.user_id === user.id)));
            async function create() { await run(async () => { if (!state.userId)
                throw new Error('Selecione o usuário que receberá a caixa de e-mail.'); await PigeAPI.post(base() + '/mailboxes', { user_id: state.userId, local_part: state.localPart, quota_mb: Number(state.quota) }); state.showNew = false; await load(); state.notice = 'Caixa solicitada. A criação será processada em segundo plano.'; }); }
            async function loadCandidates() { const page = await PigeAPI.request(base() + '/mailboxes/candidates?offset=' + state.candidateOffset + '&limit=20'); state.candidates = page.items; state.candidateTotal = page.total; }
            async function existingPage(offset = 0) { await run(async () => { state.showExisting = true; state.candidateOffset = Math.max(0, offset); await loadCandidates(); }); }
            async function reconcile(candidate) { await run(async () => { await PigeAPI.post(base() + '/mailboxes/reconcile', { user_id: candidate.user_id }); await load(); await loadCandidates(); window.dispatchEvent(new CustomEvent('pige:email-account-changed', { detail: { schoolId: props.schoolId } })); state.notice = 'Caixa existente vinculada. O usuário já pode abrir Meu e-mail e conectar com a senha atual da caixa.'; }); }
            async function action(box, kind) { await run(async () => { await PigeAPI.post(base() + '/mailboxes/' + box.id + '/' + kind, {}); state.mailboxes = await PigeAPI.request(base() + '/mailboxes'); if (kind === 'repair')
                window.dispatchEvent(new CustomEvent('pige:email-account-changed', { detail: { schoolId: props.schoolId } })); state.notice = kind === 'repair' ? 'Vínculo local reparado. O titular pode validar a conexão em Meu e-mail com a senha atual. Conta, senha e mensagens preservadas.' : kind === 'retry' ? 'A criação será tentada novamente.' : 'Situação da caixa atualizada.'; }); }
            async function credentials(box) { await run(async () => { state.credentials = await PigeAPI.post(base() + '/mailboxes/' + box.id + '/credentials', {}); box.credentials_available = false; }); }
            const status = (value) => ({ active: 'Ativa', disabled: 'Desativada', pending: 'Aguardando criação', processing: 'Criando', retry: 'Nova tentativa agendada', failed: 'Requer atenção', uncertain: 'Aguardando conferência', completed: 'Concluída' }[value] || 'Aguardando');
            const issue = (box) => box.error_message || ({ MAILCOW_ADDRESS_CONFLICT: 'Este endereço já existe no servidor e pertence a outro cadastro.', MAILCOW_ACCESS_DENIED: 'A API recusou o acesso. Confira a chave de leitura e escrita e os IPs de saída autorizados no servidor de e-mail.', MAILCOW_DOMAIN_UNAVAILABLE: 'O domínio precisa estar ativo no servidor de e-mail.', MAILCOW_DISABLED: 'A integração está desativada.', MAILCOW_CREATE_REJECTED: 'O servidor recusou a criação. Confira as cotas e a disponibilidade do endereço.', MAILCOW_ADDRESS_BLOCKED: 'O endereço do servidor não atende à configuração de rede.', MAILCOW_NETWORK_ERROR: 'O servidor não respondeu. A criação será tentada novamente.', MAILCOW_REMOTE_MAILBOX_MISSING: 'A caixa não foi encontrada no servidor.' }[box.error_code] || 'Confira a configuração do servidor e tente novamente.');
            const usage = (bytes) => bytes >= 1073741824 ? (bytes / 1073741824).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' GB' : (bytes / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
            let poll;
            let disposed = false;
            Vue.onMounted(() => { void refresh(); poll = window.setInterval(() => { if (!state.busy && state.mailboxes.some(box => ['pending', 'processing', 'retry'].includes(box.job_status))) {
                void PigeAPI.request(base() + '/mailboxes').then(boxes => { if (!disposed)
                    state.mailboxes = boxes; }).catch(() => { });
            } }, 10000); });
            Vue.onUnmounted(() => { disposed = true; if (poll !== undefined)
                window.clearInterval(poll); state.apiKey = ''; state.credentials = null; });
            return { state, dirty, openConfig, closeConfig, toggleConfig, availableUsers, refresh, save, test, discardConfig, discardNew, cancelNew, beginNew, selectUser, create, existingPage, reconcile, action, credentials, status, issue, usage };
        } };
})(PigeMailcow || (PigeMailcow = {}));
var PigeAudit;
(function (PigeAudit) {
    PigeAudit.component = { props: ['schoolId'], render: PigeRenders.audit, setup(props) {
            const listId = 'audit-' + Vue.useId();
            function showResults() {
                if (state.error)
                    return;
                void Vue.nextTick(() => {
                    const heading = document.getElementById(listId);
                    heading?.focus({ preventScroll: true });
                    heading?.scrollIntoView({ block: 'start' });
                });
            }
            const state = Vue.reactive({ filtersOpen: window.innerWidth > 600, busy: false, error: '', notice: '', rows: [], total: 0, page: 1, action: '', entity: '', entityId: '', actor: '', reference: '', since: '', until: '', selected: null, choices: { actions: [], entities: [], actors: [] } });
            const base = () => '/schools/' + props.schoolId + '/audit';
            function query() { const q = new URLSearchParams(); for (const [k, v] of Object.entries({ action: state.action, entity_type: state.entity, entity_id: state.entityId.trim(), actor_id: state.actor, request_id: state.reference.trim(), since: state.since ? new Date(state.since).toISOString() : '', until: state.until ? new Date(state.until).toISOString() : '' }))
                if (v)
                    q.set(k, v); return q.toString(); }
            async function run(fn) { if (state.busy)
                return; state.busy = true; state.error = ''; try {
                await fn();
            }
            catch (e) {
                state.error = e instanceof Error ? e.message : 'Não foi possível consultar a auditoria.';
            }
            finally {
                state.busy = false;
            } }
            async function rows() { const r = await PigeAPI.request(base() + '?' + query() + '&page=' + state.page); state.selected = null; state.rows = r.items; state.total = r.total; }
            async function load() { await run(async () => { state.choices = await PigeAPI.request(base() + '/options'); await rows(); }); }
            async function search() { state.page = 1; state.selected = null; await load(); showResults(); }
            async function page(delta) { const previous = state.page; state.page = Math.max(1, state.page + delta); await run(rows); if (state.error)
                state.page = previous;
            else
                showResults(); }
            function reset() { Object.assign(state, { action: '', entity: '', entityId: '', actor: '', reference: '', since: '', until: '' }); }
            async function clear() { reset(); await search(); }
            async function related(item, kind) { reset(); if (kind === 'record') {
                state.entity = item.entity_type;
                state.entityId = item.entity_id;
            }
            else {
                state.reference = item.request_id;
            } state.filtersOpen = true; await search(); }
            async function download(format) { await run(async () => { await PigeAPI.download(base() + '/export?format=' + format + '&' + query(), 'auditoria-' + new Date().toISOString().replace(/[:.]/g, '-') + '.' + format); state.notice = 'Arquivo de auditoria gerado com os filtros selecionados.'; }); }
            function investigate(item) { if (/^[a-f0-9]{24}$/.test(item.request_id)) {
                sessionStorage.setItem('pige-diagnostic-reference', item.request_id);
                location.hash = '#/diagnostics';
            } }
            const date = (v) => v ? new Date(v).toLocaleString('pt-BR') : '—';
            const pretty = (v) => JSON.stringify(v, null, 2);
            const actionName = (v) => { const parts = v.split('.'); const suffix = parts.pop() || v; const labels = { created: 'Criado', updated: 'Alterado', deleted: 'Excluído', delete: 'Excluído', archived: 'Arquivado', archive: 'Arquivado', restored: 'Restaurado', restore: 'Restaurado', exported: 'Exportado', login: 'Acesso', logout: 'Saída', viewed: 'Consulta', logs_viewed: 'Consulta de eventos', cli_exported: 'Exportado pelo terminal', applied: 'Aplicado', previewed: 'Prévia', configured: 'Configurado', signed: 'Assinado', activated: 'Ativado', cancelled: 'Cancelado', password_changed: 'Senha alterada', connection_test: 'Teste de conexão', mailbox_queued: 'Caixa solicitada', mailbox_retried: 'Nova tentativa', mailbox_credentials_viewed: 'Acesso à caixa consultado', saved: 'Salvo' }; return labels[suffix] || suffix.replace(/_/g, ' '); };
            const entityName = (v) => ({ school: 'Instituição', company: 'Mantenedora', institution: 'Instituição', auth: 'Acesso', audit: 'Auditoria', diagnostics: 'Diagnóstico', legacy_import: 'Portabilidade', mailcow: 'E-mail institucional', persons: 'Pessoa', students: 'Aluno', enrollments: 'Matrícula', schools: 'Instituição', users: 'Usuário', class_groups: 'Turma', academic_years: 'Ano letivo', grades: 'Série', units: 'Unidade', protocols: 'Protocolo', files: 'Arquivo', issued_documents: 'Documento emitido', school_mailboxes: 'Caixa de e-mail', mailcow_configs: 'Serviço de e-mail', connect_configs: 'Comunicação', companies: 'Mantenedora' }[v] || v.replace(/_/g, ' '));
            function changes(item) { const before = item.details.before, after = item.details.after; if (!before || !after || typeof before !== 'object' || typeof after !== 'object' || Array.isArray(before) || Array.isArray(after))
                return []; const a = before, b = after; return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(field => ({ field, before: a[field] ?? '—', after: b[field] ?? '—' })); }
            const value = (v) => typeof v === 'object' ? JSON.stringify(v) : String(v ?? '—');
            Vue.onMounted(() => { void load(); });
            return { state, listId, showResults, load, search, page, clear, related, download, date, pretty, actionName, entityName, changes, value, investigate };
        } };
})(PigeAudit || (PigeAudit = {}));
/** Caixa institucional: o conteúdo recebido é sempre apresentado como texto. */
var PigeEmail;
(function (PigeEmail) {
    const empty = () => ({ to: '', cc: '', bcc: '', subject: '', text: '', attachments: [], in_reply_to: '', draft: null });
    const roles = { inbox: 'Caixa de entrada', sent: 'Enviados', drafts: 'Rascunhos', spam: 'Spam', trash: 'Lixeira', archive: 'Arquivo' };
    const symbols = { inbox: 'inbox', sent: 'send', drafts: 'file-text', spam: 'shield-alert', trash: 'trash-2', archive: 'archive' };
    function date(value, full = false) { const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Data indisponível' : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', ...(full ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit' }).format(d); }
    function size(value) { return value < 1024 ? value + ' B' : value < 1048576 ? (value / 1024).toFixed(0) + ' KB' : (value / 1048576).toFixed(1) + ' MB'; }
    function addresses(value) { return value.split(/[,;\n]/).map(x => x.trim()).filter(Boolean).map(x => x.match(/<([^<>]+)>/)?.[1] || x); }
    function headerAddresses(value) { return (value || '').match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)?.join(', ') || ''; }
    function base64(bytes) { let text = ''; for (let i = 0; i < bytes.length; i += 32768)
        text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(text); }
    let unsavedWork = () => false;
    function hasUnsavedWork() { return unsavedWork(); }
    PigeEmail.hasUnsavedWork = hasUnsavedWork;
    PigeEmail.component = { props: ['schoolId', 'admin'], render: PigeRenders.email, setup(props) {
            const s = Vue.reactive({ busy: false, loading: true, error: '', notice: '', account: null, password: '', connectionAddress: '', folders: [], folder: '', items: [], selected: null, q: '', activeQuery: '', next: null, cursors: [], cursor: null, showFolders: false, showConnection: false, showSettings: false, settings: { imap_host: '', smtp_host: '', smtp_port: 465 }, newFolder: '', showNewFolder: false, folderEdit: false, folderRename: '', moveTo: '', compose: null, composeInitial: '', showCopies: false, composeError: '', composeNotice: '', sendId: '', pendingPayload: null, sendResult: null });
            const base = () => '/schools/' + props.schoolId + '/email';
            const folder = () => s.folders.find(x => x.id === s.folder);
            const folderName = (item) => roles[item.role] || item.name;
            const folderIcon = (item) => symbols[item.role] || 'folder';
            const query = (message, folderId = s.folder) => new URLSearchParams({ folder: folderId, uidvalidity: String(message.uidvalidity) }).toString();
            const messagePath = (message) => base() + '/messages/' + message.uid;
            const dirty = () => Boolean(s.compose && JSON.stringify(s.compose) !== s.composeInitial);
            let disposed = false;
            const composeDirty = () => Boolean(s.compose && (dirty() || s.pendingPayload) && s.sendResult?.status !== 'sent');
            async function confirmMail(message, title, confirmLabel, cancelLabel = 'Voltar') {
                if (disposed || s.busy)
                    return false;
                const current = () => JSON.stringify([props.schoolId, s.account?.address, s.account?.connected, s.folder,
                    s.selected?.uid, s.selected?.uidvalidity, s.folderEdit, s.folderRename, s.sendId, s.sendResult?.status, s.compose]);
                const expected = current();
                const accepted = await PigeDialogs.confirm(message, { title, confirmLabel, cancelLabel, destructive: true });
                return accepted && !disposed && !s.busy && current() === expected;
            }
            function discardCompose(inForm = false) {
                if (s.pendingPayload && ['sending', 'uncertain'].includes(s.sendResult?.status || 'sending')) {
                    return confirmMail('O envio já foi solicitado. Confira a pasta Enviados antes de enviar outra cópia.', 'Fechar a mensagem?', 'Fechar mensagem', 'Continuar aqui');
                }
                const message = 'Salve o rascunho para continuar depois ou descarte as alterações desta mensagem.';
                return inForm ? PigeDialogs.confirmDiscard(message) : confirmMail(message, 'Descartar alterações?', 'Descartar alterações', 'Continuar aqui');
            }
            async function run(action) { if (s.busy)
                return; s.busy = true; s.error = ''; s.notice = ''; try {
                await action();
            }
            catch (error) {
                s.error = error instanceof Error ? error.message : 'Não foi possível concluir a operação.';
                if (s.account?.connected) {
                    try {
                        s.account = await PigeAPI.request(base() + '/account');
                    }
                    catch { /* Preserva o erro original da operação. */ }
                }
            }
            finally {
                s.busy = false;
                s.loading = false;
            } }
            async function loadFolders() { const r = await PigeAPI.request(base() + '/folders'); s.folders = r.items; if (!s.folders.some(x => x.id === s.folder))
                s.folder = s.folders.find(x => x.role === 'inbox')?.id || s.folders[0]?.id || ''; }
            async function loadMessages() { if (!s.folder) {
                s.items = [];
                return;
            } const params = new URLSearchParams({ folder: s.folder, limit: '25', q: s.activeQuery }); if (s.cursor !== null)
                params.set('before_uid', String(s.cursor)); const r = await PigeAPI.request(base() + '/messages?' + params); s.items = r.items; s.next = r.next_before_uid; }
            async function loadAccount() { s.account = await PigeAPI.request(base() + '/account'); s.connectionAddress = s.account.address || s.account.candidate_address || s.connectionAddress; if (s.account.can_auto_connect) {
                s.account = await PigeAPI.post(base() + '/connection/automatic', {});
                s.connectionAddress = s.account.address || s.connectionAddress;
                if (s.account.connection_error)
                    s.error = s.account.connection_error;
            } if (s.account.connected) {
                await loadFolders();
                await loadMessages();
            } }
            async function repair() { await run(async () => { s.account = await PigeAPI.post(base() + '/connection/repair', {}); s.connectionAddress = s.account.address || s.connectionAddress; window.dispatchEvent(new CustomEvent('pige:email-account-changed', { detail: { schoolId: props.schoolId } })); if (s.account.connected) {
                await loadFolders();
                await loadMessages();
                s.notice = 'Conexão reparada e autenticada. A conta, a senha e as mensagens foram preservadas.';
            }
            else {
                s.notice = 'Caixa existente verificada. Informe a senha atual para concluir a conexão; nenhuma conta ou mensagem foi excluída.';
                if (s.account.connection_error)
                    s.error = s.account.connection_error;
            } }); }
            async function refresh() { await run(async () => { await loadAccount(); if (s.account?.connected)
                s.notice = 'Caixa atualizada.'; }); }
            async function reconcile() { await run(async () => { s.account = await PigeAPI.post(base() + '/reconcile', {}); window.dispatchEvent(new CustomEvent('pige:email-account-changed', { detail: { schoolId: props.schoolId } })); s.notice = 'Caixa encontrada. Use a senha atual do e-mail para conectar.'; }); }
            async function connect() { await run(async () => { const address = s.connectionAddress.trim(); await PigeAPI.post(base() + '/connection', { password: s.password, ...(address ? { address } : {}) }); s.password = ''; s.showConnection = false; await loadAccount(); s.notice = 'E-mail conectado.'; }); s.password = ''; }
            async function disconnect() {
                if (!await confirmMail('Desconectar esta caixa de e-mail da aplicação? As mensagens permanecem no servidor.', 'Desconectar e-mail?', 'Desconectar'))
                    return;
                if (composeDirty() && !await discardCompose())
                    return;
                await run(async () => { await PigeAPI.request(base() + '/connection', { method: 'DELETE' }); resetCompose(); s.selected = null; s.items = []; s.folders = []; await loadAccount(); s.notice = 'Conexão encerrada. Suas mensagens permanecem na caixa.'; });
            }
            async function selectFolder(id) { await run(async () => { s.folder = id; s.cursor = null; s.cursors = []; s.selected = null; s.items = []; s.q = ''; s.activeQuery = ''; s.showFolders = false; await loadMessages(); }); }
            async function search() { await run(async () => { s.activeQuery = s.q.trim(); s.cursor = null; s.cursors = []; s.selected = null; await loadMessages(); }); }
            async function nextPage() { if (s.next === null)
                return; await run(async () => { const old = s.cursor; s.cursor = s.next; try {
                await loadMessages();
                s.cursors.push(old);
                s.selected = null;
            }
            catch (e) {
                s.cursor = old;
                throw e;
            } }); }
            async function previousPage() { if (!s.cursors.length)
                return; await run(async () => { const old = s.cursor; s.cursor = s.cursors.at(-1) ?? null; try {
                await loadMessages();
                s.cursors.pop();
                s.selected = null;
            }
            catch (e) {
                s.cursor = old;
                throw e;
            } }); }
            async function open(message) { await run(async () => { s.selected = await PigeAPI.request(messagePath(message) + '?' + query(message)); s.moveTo = ''; if (!message.seen) {
                await PigeAPI.patch(messagePath(message) + '/flags', { folder: s.folder, uidvalidity: message.uidvalidity, seen: true });
                message.seen = true;
                s.selected.seen = true;
                const current = folder();
                if (current)
                    current.unread = Math.max(0, current.unread - 1);
            } await Vue.nextTick(); document.getElementById('email-reading-title')?.focus({ preventScroll: true }); }); }
            async function flag() { const m = s.selected; if (!m)
                return; await run(async () => { await PigeAPI.patch(messagePath(m) + '/flags', { folder: s.folder, uidvalidity: m.uidvalidity, flagged: !m.flagged }); m.flagged = !m.flagged; const row = s.items.find(x => x.uid === m.uid); if (row)
                row.flagged = m.flagged; }); }
            async function unread() { const m = s.selected; if (!m)
                return; await run(async () => { await PigeAPI.patch(messagePath(m) + '/flags', { folder: s.folder, uidvalidity: m.uidvalidity, seen: false }); s.selected = null; await loadFolders(); await loadMessages(); s.notice = 'Mensagem marcada como não lida.'; }); }
            async function move(destination) { const m = s.selected; if (!m || !destination || destination === s.folder)
                return; await run(async () => { await PigeAPI.post(messagePath(m) + '/move', { folder: s.folder, uidvalidity: m.uidvalidity, destination }); s.selected = null; await loadFolders(); await loadMessages(); s.notice = 'Mensagem movida.'; }); }
            function moveRole(role) { const target = s.folders.find(x => x.role === role); if (target)
                void move(target.id);
            else
                s.error = 'Esta pasta ainda não está disponível. Crie uma pasta ou atualize a caixa.'; }
            async function remove() { const m = s.selected; if (!m || !['trash', 'spam'].includes(folder()?.role || '') || !await confirmMail('A mensagem será excluída definitivamente desta pasta.', 'Excluir mensagem?', 'Excluir definitivamente'))
                return; await run(async () => { await PigeAPI.request(messagePath(m) + '?' + query(m) + '&confirm=true', { method: 'DELETE' }); s.selected = null; await loadFolders(); await loadMessages(); s.notice = 'Mensagem excluída definitivamente.'; }); }
            async function newFolder() { await run(async () => { await PigeAPI.post(base() + '/folders', { name: s.newFolder.trim() }); s.newFolder = ''; s.showNewFolder = false; await loadFolders(); s.notice = 'Pasta criada.'; }); }
            function manageFolder() { if (folder()?.role !== 'custom')
                return; s.folderRename = folder()?.name || ''; s.folderEdit = true; }
            async function renameFolder() { if (folder()?.role !== 'custom')
                return; await run(async () => { const renamed = await PigeAPI.patch(base() + '/folders/' + encodeURIComponent(s.folder), { name: s.folderRename.trim() }); s.folder = renamed.id; s.selected = null; s.items = []; s.folderEdit = false; await loadFolders(); await loadMessages(); s.notice = 'Pasta renomeada.'; }); }
            async function deleteFolder() { if (folder()?.role !== 'custom' || !s.folderEdit || !await confirmMail('Apenas pastas vazias podem ser excluídas.', 'Excluir esta pasta?', 'Excluir pasta vazia', 'Manter pasta'))
                return; await run(async () => { await PigeAPI.request(base() + '/folders/' + encodeURIComponent(s.folder) + '?confirm=true', { method: 'DELETE' }); s.folderEdit = false; s.selected = null; s.cursor = null; s.cursors = []; await loadFolders(); await loadMessages(); s.notice = 'Pasta vazia excluída.'; }); }
            async function download(attachment) { const m = s.selected; if (m)
                await run(() => PigeAPI.download(messagePath(m) + '/attachments/' + encodeURIComponent(attachment.part) + '?' + query(m), attachment.filename || 'anexo')); }
            async function begin(mode = 'new') {
                if (s.busy || (composeDirty() && !await discardCompose()))
                    return;
                startCompose(mode);
            }
            function startCompose(mode) { const m = s.selected; const form = empty(); if (m && mode !== 'new') {
                form.subject = (/^(re|res|enc|fw|fwd):/i.test(m.subject) ? '' : mode === 'forward' ? 'Enc: ' : 'Re: ') + m.subject;
                form.text = '\n\n' + (mode === 'forward' ? '---------- Mensagem encaminhada ----------\n' : 'Em ' + date(m.date, true) + ', ' + m.from + ' escreveu:\n') + (mode === 'forward' ? 'De: ' + m.from + '\nPara: ' + m.to + '\nData: ' + date(m.date, true) + '\nAssunto: ' + m.subject + '\n\n' : '') + (m.text || '');
                if (mode !== 'forward') {
                    form.to = headerAddresses(m.from);
                    form.in_reply_to = m.message_id || '';
                    if (mode === 'all') {
                        const own = s.account?.address.toLowerCase();
                        form.cc = Array.from(new Set(addresses(headerAddresses(m.to) + ',' + headerAddresses(m.cc)).filter(x => x.toLowerCase() !== own && !addresses(form.to).includes(x)))).join(', ');
                    }
                }
            } s.compose = form; s.composeInitial = JSON.stringify(empty()); s.showCopies = Boolean(form.cc); s.composeError = ''; s.composeNotice = ''; s.sendId = ''; s.pendingPayload = null; s.sendResult = null; }
            async function copyAttachments(m) { const result = []; let total = 0; for (const a of m.attachments || []) {
                total += a.size;
                if (total > (s.account?.limits?.attachment_bytes || 5242880) || result.length >= 10)
                    throw new Error('Os anexos ultrapassam o limite para edição. Baixe-os e prepare uma nova mensagem.');
                const url = await PigeAPI.objectUrl(messagePath(m) + '/attachments/' + encodeURIComponent(a.part) + '?' + query(m));
                try {
                    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
                    result.push({ filename: a.filename, content_type: a.content_type, content_base64: base64(bytes), size: bytes.length });
                }
                finally {
                    URL.revokeObjectURL(url);
                }
            } return result; }
            async function editDraft() { const m = s.selected; if (!m || (composeDirty() && !await discardCompose()))
                return; await run(async () => { const form = empty(); form.to = headerAddresses(m.to); form.cc = headerAddresses(m.cc); form.bcc = headerAddresses(m.bcc); form.subject = m.subject; form.text = m.text || ''; form.in_reply_to = m.in_reply_to || ''; form.draft = { folder: s.folder, uid: m.uid, uidvalidity: m.uidvalidity }; form.attachments = await copyAttachments(m); s.compose = form; s.composeInitial = JSON.stringify(form); s.showCopies = Boolean(form.cc || form.bcc); s.composeError = ''; s.composeNotice = ''; s.sendId = ''; s.pendingPayload = null; s.sendResult = null; }); }
            async function forward() { const m = s.selected; if (!m || (composeDirty() && !await discardCompose()))
                return; await run(async () => { const attachments = await copyAttachments(m); startCompose('forward'); if (s.compose)
                s.compose.attachments = attachments; }); }
            function resetCompose() { s.compose = null; s.pendingPayload = null; s.sendId = ''; s.sendResult = null; s.composeError = ''; }
            async function closeCompose() {
                if (s.busy || !s.compose)
                    return;
                const compose = s.compose, expected = JSON.stringify(compose);
                if (composeDirty() && !await discardCompose(true))
                    return;
                if (!disposed && !s.busy && s.compose === compose && JSON.stringify(compose) === expected)
                    resetCompose();
            }
            async function addFiles(event) { const input = event.target; const files = Array.from(input.files || []); input.value = ''; if (!s.compose || s.pendingPayload || s.busy)
                return; s.composeError = ''; try {
                let total = s.compose.attachments.reduce((n, a) => n + a.size, 0);
                if (s.compose.attachments.length + files.length > 10)
                    throw new Error('Adicione no máximo 10 anexos.');
                for (const file of files) {
                    total += file.size;
                    if (total > (s.account?.limits?.attachment_bytes || 5242880))
                        throw new Error('Os anexos juntos podem ter no máximo 5 MB.');
                }
                s.busy = true;
                const additions = [];
                for (const file of files)
                    additions.push({ filename: file.name, content_type: file.type || 'application/octet-stream', content_base64: base64(new Uint8Array(await file.arrayBuffer())), size: file.size });
                s.compose.attachments.push(...additions);
            }
            catch (error) {
                s.composeError = error instanceof Error ? error.message : 'Não foi possível anexar o arquivo.';
            }
            finally {
                s.busy = false;
            } }
            function payload(send = false) { const form = s.compose; const to = addresses(form.to), cc = addresses(form.cc), bcc = addresses(form.bcc); const all = [...to, ...cc, ...bcc]; if (send && !all.length)
                throw new Error('Informe ao menos um destinatário.'); if (all.length > (s.account?.limits?.recipients || 50))
                throw new Error('Use no máximo 50 destinatários por mensagem.'); if (all.some(x => !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x)))
                throw new Error('Confira os endereços dos destinatários. Separe cada endereço por vírgula.'); return { to, cc, bcc, subject: form.subject, text: form.text, attachments: form.attachments.map(({ size: _, ...a }) => a), ...(form.in_reply_to ? { in_reply_to: form.in_reply_to } : {}), ...(form.draft ? { draft: form.draft } : {}) }; }
            async function saveDraft() { if (s.busy || !s.compose || s.pendingPayload)
                return; s.busy = true; s.composeError = ''; try {
                const result = await PigeAPI.post(base() + '/drafts', payload());
                s.compose.draft = { folder: result.folder, uid: result.uid, uidvalidity: result.uidvalidity };
                s.composeInitial = JSON.stringify(s.compose);
                s.composeNotice = result.previous_removed === false ? 'Rascunho salvo. A cópia anterior permanece na pasta.' : 'Rascunho salvo.';
                await loadFolders();
            }
            catch (error) {
                s.composeError = error instanceof Error ? error.message : 'Não foi possível salvar o rascunho.';
            }
            finally {
                s.busy = false;
            } }
            async function send() { if (s.busy || !s.compose)
                return; s.composeError = ''; s.composeNotice = ''; try {
                if (!s.pendingPayload) {
                    s.sendId = crypto.randomUUID();
                    s.pendingPayload = { ...payload(true), request_id: s.sendId };
                }
                s.busy = true;
                s.sendResult = await PigeAPI.post(base() + '/send', s.pendingPayload);
                if (s.sendResult.status === 'sent') {
                    s.notice = s.sendResult.sent_saved ? 'Mensagem enviada.' : 'Mensagem enviada; a cópia não pôde ser salva em Enviados.';
                    try {
                        await loadFolders();
                        await loadMessages();
                    }
                    catch { /* O envio confirmado não depende da atualização da listagem. */ }
                }
            }
            catch (error) {
                if (s.pendingPayload) {
                    const status = Number(error.status || 0);
                    const rejected = [400, 401, 403, 404, 409, 413, 422].includes(status);
                    s.sendResult = { status: rejected ? 'failed' : 'uncertain', message_id: '', sent_saved: false, refused: [], message: rejected && error instanceof Error ? error.message : 'A confirmação do envio não chegou. Consulte a situação antes de preparar outra mensagem.' };
                }
                else
                    s.composeError = error instanceof Error ? error.message : 'Confira os dados da mensagem.';
            }
            finally {
                s.busy = false;
            } }
            function editAfterFailure() { if (s.sendResult?.status !== 'failed')
                return; s.pendingPayload = null; s.sendId = ''; s.sendResult = null; }
            async function showSettings() { await run(async () => { s.settings = await PigeAPI.request(base() + '/settings'); s.showSettings = true; }); }
            async function saveSettings() { await run(async () => { s.settings = await PigeAPI.request(base() + '/settings', { method: 'PUT', body: JSON.stringify(s.settings) }); s.showSettings = false; s.notice = 'Configuração de conexão salva.'; await loadAccount(); }); }
            Vue.onMounted(() => { unsavedWork = composeDirty; void run(loadAccount); });
            Vue.onUnmounted(() => { disposed = true; if (unsavedWork === composeDirty)
                unsavedWork = () => false; s.password = ''; s.compose = null; s.pendingPayload = null; });
            return { s, props, folder, folderName, folderIcon, date, size, dirty, composeDirty, repair, refresh, reconcile, connect, disconnect, selectFolder, search, nextPage, previousPage, open, flag, unread, move, moveRole, remove, newFolder, manageFolder, renameFolder, deleteFolder, download, begin, editDraft, forward, closeCompose, addFiles, saveDraft, send, editAfterFailure, showSettings, saveSettings };
        } };
})(PigeEmail || (PigeEmail = {}));
/** Prévia transacional para arquivar, restaurar ou excluir um cadastro. */
var PigeLifecycle;
(function (PigeLifecycle) {
    PigeLifecycle.component = { props: ['schoolId', 'target'], emits: ['completed', 'close'], render: PigeRenders.lifecycle, setup(props, context) {
            const s = Vue.reactive({ busy: false, error: '', preview: null, action: 'archive', reason: '', confirmation: '', acknowledged: false });
            const endpoint = () => '/schools/' + encodeURIComponent(props.schoolId) + '/record-lifecycle/' + encodeURIComponent(props.target.resource) + '/' + encodeURIComponent(props.target.id);
            const allowed = () => Boolean(s.preview?.[s.action + '_allowed']);
            const caption = () => s.action === 'delete' ? 'Excluir definitivamente' : s.action === 'restore' ? 'Restaurar cadastro' : 'Arquivar cadastro';
            async function load() {
                s.busy = true;
                s.error = '';
                try {
                    s.preview = await PigeAPI.request(endpoint());
                    s.action = s.preview.archived ? 'restore' : 'archive';
                    s.acknowledged = false;
                    s.confirmation = '';
                }
                catch (error) {
                    s.error = error instanceof Error ? error.message : 'Não foi possível conferir os vínculos deste cadastro.';
                }
                finally {
                    s.busy = false;
                }
            }
            function choose(action) { s.action = action; s.acknowledged = false; s.confirmation = ''; s.error = ''; }
            function close() { if (!s.busy)
                context.emit('close'); }
            async function submit() {
                if (s.busy || !s.preview || !allowed())
                    return;
                if (s.reason.trim().length < 3) {
                    s.error = 'Informe o motivo com pelo menos 3 caracteres.';
                    return;
                }
                if (!s.acknowledged) {
                    s.error = 'Confirme que conferiu os efeitos desta operação.';
                    return;
                }
                if (s.action === 'delete' && s.confirmation !== s.preview.confirmation) {
                    s.error = 'Digite o nome completo do cadastro para confirmar.';
                    return;
                }
                s.busy = true;
                s.error = '';
                try {
                    const result = await PigeAPI.post(endpoint(), { action: s.action, version: s.preview.version, reason: s.reason.trim(), confirmation: s.confirmation });
                    context.emit('completed', result);
                }
                catch (error) {
                    s.error = error instanceof Error ? error.message : 'Não foi possível concluir a operação. Atualize a prévia e tente novamente.';
                }
                finally {
                    s.busy = false;
                }
            }
            Vue.onMounted(() => { void load(); });
            return { dialogTarget: Vue.inject('school-dialog-host', 'body') || 'body', s, allowed, caption, choose, close, load, submit };
        } };
})(PigeLifecycle || (PigeLifecycle = {}));
var PigeUsers;
(function (PigeUsers) {
    const emptyForm = () => ({ teacher_routines: [], id: '', version: 1, name: '', email: '', password: '', role: 'secretary', person_id: '', active: true, access_profile_id: '', reason: '', create_mailbox: false, mailbox_local_part: '', mailbox_quota_mb: null });
    PigeUsers.component = { props: ['schoolId', 'currentUserId', 'portalTarget'], emits: ['changed'], render: PigeRenders.users, setup(props, context) {
            const s = Vue.reactive({ busy: false, error: '', notice: '', tab: 'users', search: '', status: 'all', portalFilter: null, users: [], profiles: [], catalog: { roles: {}, permissions: [], can_manage_admin: false }, editing: false, form: emptyForm(), personSearch: '', people: [], profileEditing: false, profile: { id: '', version: 1, name: '', description: '', base_role: 'secretary', permissions: [], active: true, reason: '', users_count: 0 }, actionTarget: null, preview: null, action: 'deactivate', actionReason: '', confirmation: '', deleteProfile: null });
            const base = () => '/schools/' + encodeURIComponent(props.schoolId);
            let epoch = 0;
            async function run(work) { if (s.busy)
                return; s.busy = true; s.error = ''; try {
                await work();
            }
            catch (e) {
                s.error = e instanceof Error ? e.message : 'Não foi possível concluir a operação.';
            }
            finally {
                s.busy = false;
            } }
            async function refresh() { const n = ++epoch; const [users, profiles, catalog] = await Promise.all([PigeAPI.request(base() + '/users'), PigeAPI.request(base() + '/access-profiles'), PigeAPI.request(base() + '/access-profiles/catalog')]); if (n !== epoch)
                return; s.users = users; s.profiles = profiles; s.catalog = catalog; }
            let openFromRecord = Boolean(props.portalTarget);
            const load = () => run(async () => {
                await refresh();
                const target = props.portalTarget;
                if (!openFromRecord || !target || target.schoolId !== props.schoolId)
                    return;
                openFromRecord = false;
                s.portalFilter = target;
                if (!linkedUsers().length && !target.creationHint)
                    startUser();
            });
            const linkedUsers = () => s.users.filter(u => u.person_id === s.portalFilter?.personId && u.role === s.portalFilter.role);
            function startUser() {
                const target = s.portalFilter;
                if (target && (target.creationHint || linkedUsers().length))
                    return;
                editUser();
                if (target) {
                    s.form.name = target.name;
                    s.form.email = target.email;
                    s.form.role = target.role;
                    s.form.person_id = target.personId;
                    if (target.role === 'teacher')
                        s.form.teacher_routines = Object.keys(s.catalog.teacher_routines || {});
                    s.people = [{ id: target.personId, name: target.name, cpf: null }];
                }
            }
            const rows = () => (s.portalFilter ? linkedUsers() : s.users).filter(u => (!s.search || [u.name, u.email, u.access_profile_name].some(v => v.toLocaleLowerCase('pt-BR').includes(s.search.toLocaleLowerCase('pt-BR')))) && (s.status === 'all' || (s.status === 'active' && u.active) || (s.status === 'inactive' && !u.active && !u.archived_at) || (s.status === 'archived' && !!u.archived_at)));
            const roleOptions = () => ({ ...s.catalog.roles, ...(s.catalog.can_manage_admin ? { admin: { label: 'Administrador', permissions: [] } } : {}) });
            const matchingProfiles = () => s.profiles.filter(p => p.active && p.base_role === s.form.role);
            const individual = () => ['instructor', 'teacher', 'student', 'guardian'].includes(s.form.role);
            function editUser(user) { s.error = ''; s.notice = ''; s.profileEditing = false; s.actionTarget = null; s.editing = true; s.people = []; s.personSearch = ''; s.form = user ? { ...emptyForm(), ...user, teacher_routines: [...(user.teacher_routines || Object.keys(s.catalog.teacher_routines || {}))], person_id: user.person_id || '', access_profile_id: user.access_profile_id || '', password: '', reason: '' } : emptyForm(); document.querySelector('.users-workspace')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
            function changeRole() { s.form.teacher_routines = s.form.role === 'teacher' ? Object.keys(s.catalog.teacher_routines || {}) : []; s.form.access_profile_id = ''; s.form.person_id = ''; s.people = []; s.personSearch = ''; }
            function changeRoutine(id, event) {
                const routines = new Set(s.form.teacher_routines);
                if (event.target.checked)
                    routines.add(id);
                else {
                    routines.delete(id);
                    if (id === 'diary')
                        routines.delete('materials');
                }
                s.form.teacher_routines = [...routines];
            }
            async function searchPeople() { if (s.personSearch.trim().length < 2)
                return; await run(async () => { const data = await PigeAPI.request(base() + '/persons?q=' + encodeURIComponent(s.personSearch.trim()) + '&page_size=30'); s.people = data.items; }); }
            async function saveUser() {
                await run(async () => {
                    const f = s.form;
                    const payload = { ...(f.role === 'teacher' && s.catalog.teacher_routines ? { teacher_routines: f.teacher_routines } : {}), name: f.name, role: f.role, school_ids: [props.schoolId], person_id: f.person_id || null, access_profile_id: f.access_profile_id || null };
                    let notice = 'Acesso atualizado.';
                    if (f.id) {
                        await PigeAPI.patch(base() + '/users/' + f.id, { ...payload, active: f.active, version: f.version, reason: f.reason });
                    }
                    else {
                        const result = await PigeAPI.post(base() + '/users', {
                            ...payload, email: f.email, password: f.password, reuse_person_access: !!s.portalFilter,
                            create_mailbox: f.create_mailbox, mailbox_school_id: f.create_mailbox ? props.schoolId : null,
                            mailbox_local_part: f.mailbox_local_part, mailbox_quota_mb: f.mailbox_quota_mb,
                        });
                        notice = result.existing_person_access ? 'Esta pessoa já possui acesso com este perfil. Confira a conta abaixo.' : 'Usuário criado. Consulte o estado do convite no cartão do usuário; aceite SMTP não comprova entrega na caixa.';
                    }
                    s.editing = false;
                    await refresh();
                    s.notice = notice;
                    context.emit('changed');
                });
            }
            async function invitation(user, action) { await run(async () => { await PigeAPI.post(base() + '/users/' + user.id + '/invitation/' + action, {}); await refresh(); s.notice = action === 'recover' ? 'Recuperação enfileirada para o e-mail de acesso.' : action === 'resend' ? 'Novo convite enfileirado; o anterior foi revogado.' : 'Convite revogado.'; }); }
            async function actionUser(user) { s.actionTarget = user; s.action = user.archived_at ? 'restore' : user.active ? 'deactivate' : 'activate'; s.actionReason = ''; s.confirmation = ''; s.preview = null; s.editing = false; await run(async () => { s.preview = await PigeAPI.request(base() + '/users/' + user.id + '/lifecycle'); }); }
            async function applyAction() { if (!s.actionTarget || !s.preview)
                return; await run(async () => { await PigeAPI.post(base() + '/users/' + s.actionTarget.id + '/lifecycle', { action: s.action, version: s.preview.version, reason: s.actionReason, confirmation: s.confirmation }); s.actionTarget = null; await refresh(); s.notice = 'Alteração de acesso concluída.'; context.emit('changed'); }); }
            function editProfile(profile) { s.error = ''; s.notice = ''; s.editing = false; s.deleteProfile = null; s.profileEditing = true; s.profile = profile ? { ...profile, permissions: [...profile.permissions], reason: '' } : { id: '', version: 1, name: '', description: '', base_role: 'secretary', permissions: [...(s.catalog.roles.secretary?.permissions || [])], active: true, reason: '', users_count: 0 }; }
            function duplicateRole(roleKey) { const role = s.catalog.roles[roleKey]; if (!role)
                return; s.error = ''; s.notice = ''; s.editing = false; s.deleteProfile = null; s.profileEditing = true; s.profile = { id: '', version: 1, name: role.label + ' personalizado', description: 'Cópia editável do perfil padrão ' + role.label + '.', base_role: roleKey, permissions: [...role.permissions], active: true, reason: '', users_count: 0 }; }
            function duplicateProfile(profile) { s.error = ''; s.notice = ''; s.editing = false; s.deleteProfile = null; s.profileEditing = true; s.profile = { ...profile, id: '', version: 1, name: profile.name + ' — cópia', permissions: [...profile.permissions], active: true, reason: '', users_count: 0 }; }
            function profileBase() { s.profile.permissions = [...(s.catalog.roles[s.profile.base_role]?.permissions || [])]; }
            const permissionGroups = () => [...new Set(s.catalog.permissions.filter(p => s.catalog.roles[s.profile.base_role]?.permissions.includes(p.id)).map(p => p.group))].map(name => ({ name, items: s.catalog.permissions.filter(p => p.group === name && s.catalog.roles[s.profile.base_role]?.permissions.includes(p.id)) }));
            function toggleGroup(name, enabled) { const ids = permissionGroups().find(g => g.name === name)?.items.map(p => p.id) || []; s.profile.permissions = enabled ? [...new Set([...s.profile.permissions, ...ids])] : s.profile.permissions.filter(p => !ids.includes(p)); }
            async function saveProfile() { await run(async () => { const { id, name, description, base_role, permissions, active, version, reason } = s.profile; const payload = { name, description, base_role, permissions: [...permissions], active, version, reason }; if (id)
                await PigeAPI.patch(base() + '/access-profiles/' + id, payload);
            else
                await PigeAPI.post(base() + '/access-profiles', payload); s.profileEditing = false; await refresh(); s.notice = 'Perfil de acesso salvo.'; context.emit('changed'); }); }
            function requestDeleteProfile(profile) { s.deleteProfile = profile; s.profileEditing = false; s.actionReason = ''; s.confirmation = ''; s.error = ''; }
            async function removeProfile() { if (!s.deleteProfile)
                return; await run(async () => { const p = s.deleteProfile; await PigeAPI.post(base() + '/access-profiles/' + p.id + '/delete', { action: 'delete', version: p.version, reason: s.actionReason, confirmation: s.confirmation }); s.deleteProfile = null; await refresh(); s.notice = 'Perfil excluído.'; }); }
            const mailboxLabel = (value) => ({ active: 'Caixa ativa', disabled: 'Caixa desativada', pending: 'Criação enfileirada', retry: 'Aguardando retomada', processing: 'Criando caixa', completed: 'Provisionada', failed: 'Falha na criação', uncertain: 'Resultado do provisionamento desconhecido' }[value] || value);
            const invitationLabel = (value) => ({ pending: 'Aguardando primeiro acesso', used: 'Primeiro acesso concluído', revoked: 'Revogado', expired: 'Expirado' }[value] || value);
            const statusLabel = (u) => u.archived_at ? 'Arquivado' : !u.account_active ? 'Conta inativa' : !u.profile_active ? 'Perfil inativo' : u.active ? 'Ativo' : 'Inativo';
            Vue.onMounted(() => { void load(); });
            Vue.onBeforeUnmount(() => { epoch++; });
            return { s, invitation, load, rows, linkedUsers, startUser, roleOptions, matchingProfiles, individual, editUser, changeRole, changeRoutine, searchPeople, saveUser, actionUser, applyAction, editProfile, duplicateRole, duplicateProfile, profileBase, permissionGroups, toggleGroup, saveProfile, requestDeleteProfile, removeProfile, statusLabel, invitationLabel, mailboxLabel };
        } };
})(PigeUsers || (PigeUsers = {}));
var PigeAcademicPreparation;
(function (PigeAcademicPreparation) {
    PigeAcademicPreparation.component = { props: ['schoolId', 'years'], render: PigeRenders.academicPreparation, setup(props, context) {
            const next = String(new Date().getFullYear() + 1);
            const newYear = () => ({ targetId: '', name: next, starts: next + '-01-01', ends: next + '-12-31' });
            const s = Vue.reactive({ open: false, busy: false, error: '', notice: '', source: '', ...newYear(), plan: null, onlyConflicts: false });
            const payload = () => ({ source_year_id: s.source, target: { name: s.name.trim(), starts_on: s.starts, ends_on: s.ends, status: 'active' } });
            const base = () => '/schools/' + props.schoolId + '/academic-preparation';
            const snapshot = () => JSON.stringify([base(), s.targetId, payload()]);
            let checked = '';
            Vue.watch(snapshot, () => { s.plan = null; s.error = ''; s.onlyConflicts = false; });
            function targetChanged() {
                const year = props.years.find(y => y.id === s.targetId);
                if (year) {
                    s.name = String(year.name);
                    s.starts = String(year.starts_on);
                    s.ends = String(year.ends_on);
                }
                else
                    Object.assign(s, newYear());
                s.plan = null;
            }
            function sourceChanged() {
                if (s.source && s.source === s.targetId)
                    Object.assign(s, newYear());
                s.plan = null;
            }
            function pending() {
                if (!props.years.length)
                    return 'Cadastre o ano de origem e suas turmas antes de preparar outro ano.';
                if (!s.source)
                    return 'Escolha o ano de origem para ver as opções de destino.';
                const source = props.years.find(y => y.id === s.source);
                if (!source)
                    return 'Selecione novamente o ano de origem.';
                const name = s.name.trim().toLocaleLowerCase('pt-BR');
                if (name.length < 2)
                    return 'Informe um nome para o ano de destino.';
                if (s.targetId === s.source || String(source.name).toLocaleLowerCase('pt-BR') === name)
                    return 'Escolha um destino diferente da origem.';
                const target = props.years.find(y => String(y.name).toLocaleLowerCase('pt-BR') === name);
                if (target?.status === 'closed')
                    return 'O ano de destino está fechado. Revise o cadastro ou escolha outro ano.';
                if (target && !s.targetId)
                    return 'Este ano já existe. Selecione-o em “Ano de destino” para usar as datas cadastradas.';
                if (s.targetId && (!target || target.id !== s.targetId || target.starts_on !== s.starts || target.ends_on !== s.ends))
                    return 'Os dados do destino mudaram. Selecione o ano novamente.';
                if (!s.starts || !s.ends || s.ends < s.starts)
                    return 'Confira as datas de início e término do ano de destino.';
                return '';
            }
            async function run(task) { if (s.busy)
                return; s.busy = true; s.error = ''; s.notice = ''; try {
                await task();
            }
            catch (e) {
                s.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                s.busy = false;
            } }
            async function preview() {
                await run(async () => {
                    s.plan = null;
                    if (pending()) {
                        s.error = pending();
                        return;
                    }
                    const before = snapshot();
                    const plan = await PigeAPI.post(base() + '/preview', payload());
                    if (before !== snapshot())
                        return;
                    checked = before;
                    s.plan = plan;
                    s.onlyConflicts = plan.conflicts.length > 0;
                });
            }
            async function apply() {
                const plan = s.plan;
                if (!plan || plan.conflicts.length || pending() || checked !== snapshot())
                    return;
                await run(async () => {
                    const result = await PigeAPI.post(base() + '/apply', { ...payload(), preview_hash: plan.preview_hash });
                    s.notice = `Ano letivo preparado: ${s.name} · ${result.created} turma(s) criada(s), ${result.reused} já existente(s) preservada(s).`;
                    close();
                    context.emit('prepared');
                });
            }
            function close() { Object.assign(s, newYear(), { open: false, source: '', plan: null, error: '', onlyConflicts: false }); }
            return { s, props, preview, apply, targetChanged, sourceChanged, pending, close };
        } };
})(PigeAcademicPreparation || (PigeAcademicPreparation = {}));
var PigeNotificationEmail;
(function (PigeNotificationEmail) {
    const empty = () => ({ mode: 'inherit', host: '', port: 587, username: '', from_address: '', allow_private_network: false, version: null, password_configured: false, available: false, installation_configured: false, checked_at: null, last_error: '' });
    PigeNotificationEmail.component = { props: ['schoolId'], render: PigeRenders.notificationEmail, setup(props) {
            const s = Vue.reactive({ busy: false, error: '', notice: '', open: false, discard: false, config: empty(), form: empty(), password: '', jobs: [], delayed: false, testKey: '' });
            const base = () => '/schools/' + props.schoolId + '/notification-email';
            const dirty = Vue.computed(() => s.password !== '' || ['mode', 'host', 'port', 'username', 'from_address', 'allow_private_network'].some(k => s.form[k] !== s.config[k]));
            async function run(task) { if (s.busy)
                return; s.busy = true; s.error = ''; s.notice = ''; try {
                await task();
            }
            catch (e) {
                s.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                s.busy = false;
            } }
            async function load() { const data = await PigeAPI.request(base()); s.config = data; s.form = { ...data }; s.jobs = data.jobs; s.delayed = data.queue_delayed; }
            async function refresh() { await run(async () => { if (dirty.value)
                throw new Error('Salve ou cancele as alterações antes de atualizar.'); await load(); }); }
            async function save() { await run(async () => { const c = s.form; const data = await PigeAPI.request(base(), { method: 'PUT', body: JSON.stringify({ mode: c.mode, host: c.host, port: Number(c.port), username: c.username, from_address: c.from_address || null, allow_private_network: c.allow_private_network, version: c.version, password: s.password }) }); s.password = ''; s.discard = false; s.config = data; s.form = { ...data }; s.notice = 'Configuração de envio salva. Valide a autenticação e solicite um teste de envio.'; }); }
            async function validate() { await run(async () => { if (dirty.value)
                throw new Error('Salve as alterações antes de validar.'); const result = await PigeAPI.post(base() + '/validate', {}); s.config = result; s.form = { ...result }; if (!result.ok)
                throw new Error('Falha na autenticação SMTP: ' + result.last_error + '. Confira servidor, porta, certificado, usuário e senha.'); s.notice = 'Autenticação SMTP validada. Nenhuma mensagem foi enviada nesta validação.'; }); }
            async function test() { await run(async () => { if (dirty.value)
                throw new Error('Salve as alterações antes do teste.'); s.testKey = s.testKey || PigeOnline.newId(); const result = await PigeAPI.post(base() + '/test', { client_key: s.testKey }); s.testKey = ''; await load(); s.notice = 'Teste enfileirado para ' + result.recipient + '. Atualize a fila e confira o recebimento, inclusive o spam.'; }); }
            function discard() { s.form = { ...s.config }; s.password = ''; s.discard = false; s.open = false; }
            function cancel() { if (dirty.value) {
                s.discard = true;
            }
            else {
                discard();
            } }
            Vue.onMounted(() => { void run(load); });
            return { s, dirty, refresh, save, validate, test, cancel, discard, dateTime: PigeOnline.dateTime };
        } };
})(PigeNotificationEmail || (PigeNotificationEmail = {}));
var PigeEnrollmentWorkflow;
(function (PigeEnrollmentWorkflow) {
    PigeEnrollmentWorkflow.component = { props: ['schoolId', 'permissions', 'role'], emits: ['new-student', 'new-person', 'view-enrollment', 'changed'], components: { 'contracts-panel': PigeContracts.component }, render: PigeRenders.enrollmentWorkflow, setup(props, { emit }) {
            const batchLimit = 100;
            const emptyFinance = () => ({ amount: '', installments: 1, due: '', description: '', required: false });
            const emptyLink = () => ({ person_id: '', relationship: '', legal: true, financial: true, active: true });
            const emptyReceipt = () => ({ amount: '', paid_on: '', payment_method: 'pix', reference: '', client_key: '' });
            const s = Vue.reactive({
                open: false, busy: false, error: '', notice: '', mode: 'single', step: 1, historyOpen: false,
                year: '', grade: '', grades: [], group: '', date: '', years: [], groups: [],
                importedOnly: false, q: '', page: 1, total: 0, students: [],
                selected: [],
                guardians: [], linked: [], personQuery: '', persons: [], link: emptyLink(), searchedPeople: false,
                plan: null, batches: [], batch: null, key: PigeOnline.newId(),
                finance: emptyFinance(), charges: [], financialSaved: false, current: null, documents: [],
                collectionMode: 'manual', billingType: 'PIX', receiptCharge: null, receipt: emptyReceipt()
            });
            const base = () => '/schools/' + props.schoolId;
            const can = (permission) => props.permissions.includes(permission);
            async function run(fn) { if (s.busy)
                return; s.busy = true; s.error = ''; s.notice = ''; try {
                await fn();
            }
            catch (e) {
                s.error = e instanceof Error ? e.message : String(e);
            }
            finally {
                s.busy = false;
            } }
            const yearGroups = () => s.groups.filter(g => g.active && g.academic_year_id === s.year);
            const groups = () => yearGroups().filter(g => !s.grade || g.grade_id === s.grade);
            const groupLabel = (g) => [g.name, g.unit_name, g.shift_name, typeof g.available === 'number' ? g.available + (g.available === 1 ? ' vaga' : ' vagas') : ''].filter(Boolean).join(' · ');
            const enrollment = () => s.mode === 'single' && s.batch?.payload.items.length === 1 ? s.batch.results.find(r => r.status === 'completed')?.enrollment_id || '' : '';
            const payload = () => ({ academic_year_id: s.year, enrolled_on: s.date, activate: false, items: s.selected.map(row => ({ student_id: row.id, class_group_id: row.group, financial_person_id: row.financial || null })) });
            const selectionKey = () => JSON.stringify([props.schoolId, s.key, payload()]);
            const selected = (id) => s.selected.some(r => r.id === id);
            const completed = (batch) => batch.results.filter(r => r.status === 'completed').length;
            const pendingDocuments = () => (s.current?.checklist || []).filter(d => d.required && !d.complete).map(d => d.name).join(', ');
            const canActivate = (row) => can('enrollments.write') && row?.status === 'draft' && Array.isArray(row.actions) && row.actions.includes('activate');
            const canReceive = (charge) => can('banking.write') && !!enrollment() && charge.enrollment_id === enrollment() && charge.collection_mode === 'manual' && ['pending', 'overdue'].includes(String(charge.status));
            function pending() {
                if (!s.years.some(y => y.status === 'active'))
                    return 'Abra um ano letivo na Estrutura acadêmica antes de matricular.';
                if (!s.years.some(y => y.status === 'active' && y.id === s.year))
                    return 'Selecione o período de destino.';
                const validGroups = new Set(yearGroups().map(g => g.id));
                if (!validGroups.size)
                    return 'Este período não tem turmas ativas. Confira a Estrutura acadêmica.';
                if (!s.date)
                    return 'Informe a data da matrícula.';
                if (!s.selected.length)
                    return 'Selecione um aluno para continuar.';
                if (s.selected.length > batchLimit)
                    return 'O limite é de 100 alunos por lote.';
                const missing = s.selected.filter(row => !validGroups.has(row.group)).length;
                return missing ? 'Escolha a turma para ' + missing + ' aluno(s).' : '';
            }
            function capacityWarnings() {
                const counts = new Map();
                for (const row of s.selected)
                    counts.set(row.group, (counts.get(row.group) || 0) + 1);
                return yearGroups().filter(g => typeof g.available === 'number' && (counts.get(g.id) || 0) > g.available)
                    .map(g => [g.name, g.unit_name, g.shift_name].filter(Boolean).join(' · ') + ' — ' + counts.get(g.id) + ' selecionado(s) para ' + g.available + ' vaga(s).');
            }
            let live = true, checked = '';
            Vue.onBeforeUnmount(() => { live = false; });
            function currentEnrollment() {
                const school = props.schoolId, batch = s.batch?.id, studentEnrollment = enrollment();
                return () => live && props.schoolId === school && s.batch?.id === batch && enrollment() === studentEnrollment;
            }
            function clearGuardians() {
                Object.assign(s, { guardians: [], linked: [], personQuery: '', persons: [], link: emptyLink(), searchedPeople: false });
            }
            function resetContext() {
                clearGuardians();
                Object.assign(s, { open: true, historyOpen: false, step: 1, batch: null, plan: null, selected: [], year: '', grade: '', group: '', date: '',
                    key: PigeOnline.newId(), q: '', page: 1, total: 0, importedOnly: false, students: [], years: [], grades: [], groups: [], current: null, documents: [],
                    financialSaved: false, charges: [], finance: emptyFinance(), collectionMode: 'manual', billingType: 'PIX', receiptCharge: null, receipt: emptyReceipt() });
            }
            async function history() { s.batches = (await PigeAPI.request(base() + '/enrollment-batches')).items; }
            async function search(page = 1) {
                const data = await PigeAPI.request(base() + '/students?imported_only=' + s.importedOnly + '&page_size=15&page=' + page + '&q=' + encodeURIComponent(s.q.trim()));
                s.students = data.items;
                s.total = data.total;
                s.page = page;
            }
            async function start(mode) {
                await run(async () => {
                    resetContext();
                    s.mode = mode;
                    const [years, groups, grades] = await Promise.all([PigeAPI.request(base() + '/academic-years'), PigeAPI.request(base() + '/class-groups'), PigeAPI.request(base() + '/grades')]);
                    s.years = years;
                    s.groups = groups;
                    s.grades = grades;
                    await search();
                });
            }
            function changeYear() { s.group = ''; s.grade = ''; s.plan = null; s.selected.forEach(row => row.group = ''); }
            function changeGrade() {
                s.group = '';
                s.plan = null;
                // No lote, alterar o filtro não apaga destinos já atribuídos individualmente.
                if (s.mode === 'single')
                    assignGroup();
            }
            function assignGroup() { s.selected.forEach(row => row.group = s.group); s.plan = null; }
            function remove(id) {
                s.selected = s.selected.filter(r => r.id !== id);
                s.plan = null;
                s.step = 1;
                if (s.mode === 'single')
                    clearGuardians();
            }
            function add(student) {
                s.selected.push({ id: student.id, personId: student.person.id, name: student.person.name, group: s.group, financial: '' });
                s.plan = null;
            }
            function selectPage() {
                if (s.mode !== 'batch' || s.busy)
                    return;
                const rows = s.students.filter(student => !selected(student.id));
                if (s.selected.length + rows.length > batchLimit) {
                    s.error = 'A página excede o limite de 100 alunos. Selecione os alunos individualmente.';
                    return;
                }
                s.error = '';
                rows.forEach(add);
            }
            async function select(student) {
                await run(async () => {
                    if (selected(student.id)) {
                        remove(student.id);
                        return;
                    }
                    if (s.mode === 'batch') {
                        if (s.selected.length >= batchLimit)
                            throw new Error('O limite é de 100 alunos por lote.');
                        add(student);
                        return;
                    }
                    const detail = await PigeAPI.request(base() + '/students/' + student.id);
                    clearGuardians();
                    s.selected = [];
                    add(student);
                    s.linked = detail.guardians.map(g => String(g.person_id));
                    s.guardians = detail.guardians.filter(g => g.financial && g.active);
                    const birth = String(student.person.birth_date || '');
                    if (birth && new Date(birth) <= new Date(new Date().setFullYear(new Date().getFullYear() - 18)))
                        s.guardians.push({ id: student.person.id, version: student.person.version, person_id: student.person.id, name: 'O próprio aluno' });
                });
            }
            async function searchPersons() {
                await run(async () => {
                    s.link.person_id = '';
                    s.persons = [];
                    s.searchedPeople = false;
                    const data = await PigeAPI.request(base() + '/persons?entity_kind=individual&page_size=20&q=' + encodeURIComponent(s.personQuery.trim()));
                    s.persons = data.items.filter(p => p.id !== s.selected[0]?.personId && !s.linked.includes(p.id));
                    s.searchedPeople = true;
                });
            }
            async function linkPerson() {
                if (!can('people.write') || s.mode !== 'single' || !s.selected.length || !s.persons.some(p => p.id === s.link.person_id) || s.link.relationship.trim().length < 2)
                    return;
                await run(async () => {
                    const link = await PigeAPI.post(base() + '/students/' + s.selected[0].id + '/guardians', { ...s.link });
                    if (link.financial)
                        s.guardians.push(link);
                    s.linked.push(String(link.person_id));
                    s.plan = null;
                    s.link = emptyLink();
                    s.persons = [];
                    s.personQuery = '';
                    s.searchedPeople = false;
                    s.notice = 'Vínculo salvo no cadastro único.' + (link.financial ? ' Confira a seleção do responsável financeiro.' : '');
                });
            }
            async function preview() {
                await run(async () => {
                    s.plan = null;
                    if (!can('enrollments.write') || pending()) {
                        s.error = pending();
                        return;
                    }
                    const before = selectionKey();
                    const plan = await PigeAPI.post(base() + '/enrollment-batches/preview', payload());
                    if (!live || before !== selectionKey())
                        return;
                    checked = before;
                    s.plan = plan;
                    s.step = 2;
                });
            }
            async function process() {
                if (!s.batch || !can('enrollments.write') || ['cancelled', 'completed'].includes(s.batch.status))
                    return;
                const previous = completed(s.batch);
                try {
                    for (let i = 0; i < 5; i++) {
                        s.batch = await PigeAPI.post(base() + '/enrollment-batches/' + s.batch.id + '/process', {});
                        if (!live || s.batch.status === 'completed' || s.batch.results.some(r => r.status === 'failed'))
                            break;
                    }
                }
                finally {
                    if (live && completed(s.batch) > previous)
                        emit('changed');
                }
                if (!live)
                    return;
                await history();
                await hydrate();
            }
            async function confirm() {
                await run(async () => {
                    const plan = s.plan, key = s.key, school = props.schoolId, selection = payload();
                    if (!plan || plan.blocked || !plan.eligible || s.batch || !can('enrollments.write'))
                        return;
                    if (checked !== selectionKey() || pending()) {
                        s.plan = null;
                        s.step = 1;
                        s.error = 'A seleção mudou. Simule novamente.';
                        return;
                    }
                    const approved = await PigeDialogs.confirm('Confira a seleção de ' + plan.eligible + ' matrícula(s). Ao confirmar, os vínculos serão criados em preparação.', { title: 'Criar matrículas em preparação?', confirmLabel: 'Criar matrículas' });
                    if (!approved || !live || props.schoolId !== school || s.plan !== plan || s.key !== key || checked !== selectionKey() || !can('enrollments.write'))
                        return;
                    s.batch = await PigeAPI.post(base() + '/enrollment-batches', { ...selection, preview_hash: plan.preview_hash, client_key: key });
                    s.step = 3;
                    if (s.batch.status === 'completed') {
                        emit('changed');
                        await history();
                        await hydrate();
                    }
                    else
                        await process();
                });
            }
            async function cancelBatch() {
                await run(async () => {
                    const batch = s.batch, current = currentEnrollment();
                    if (!batch || !can('enrollments.write'))
                        return;
                    const approved = await PigeDialogs.confirm('Matrículas já criadas serão preservadas.', { title: 'Cancelar os itens pendentes do lote?', confirmLabel: 'Cancelar itens pendentes', destructive: true });
                    if (!approved || !current() || !can('enrollments.write'))
                        return;
                    s.batch = await PigeAPI.post(base() + '/enrollment-batches/' + batch.id + '/cancel', {});
                    await history();
                });
            }
            async function exportBatch() { if (s.batch)
                await run(() => PigeAPI.download(base() + '/enrollment-batches/' + s.batch.id + '/result.csv', 'resultado-matriculas.csv')); }
            async function resume(batch) {
                await run(async () => {
                    const saved = await PigeAPI.request(base() + '/enrollment-batches/' + batch.id);
                    resetContext();
                    s.batch = saved;
                    s.mode = saved.payload.items.length === 1 ? 'single' : 'batch';
                    s.step = 3;
                    await hydrate();
                });
            }
            async function hydrate() {
                const id = enrollment(), current = currentEnrollment();
                if (!id)
                    return;
                const item = await PigeAPI.request(base() + '/enrollments/' + id);
                if (!current())
                    return;
                s.current = item;
                if (can('banking.read')) {
                    const charges = await PigeAPI.request(base() + '/bank-charges?enrollment_id=' + id + '&page_size=100');
                    if (!current())
                        return;
                    s.charges = charges.items;
                    const key = 'enrollment-workflow-' + s.batch.id;
                    const own = s.charges.filter(c => c.client_key === key || String(c.client_key).startsWith(key + ':'));
                    s.financialSaved = own.length > 0;
                    if (own.length) {
                        const first = own[0];
                        s.finance = { amount: String(first.amount), due: String(first.due_on), installments: own.length, description: String(first.description), required: Boolean(first.required_for_enrollment) };
                        s.collectionMode = String(first.collection_mode);
                        s.billingType = first.billing_type === 'BOLETO' ? 'BOLETO' : 'PIX';
                    }
                    if (s.receiptCharge && !s.charges.some(c => c.id === s.receiptCharge?.id && c.version === s.receiptCharge.version && canReceive(c)))
                        s.receiptCharge = null;
                }
                if (can('documents.read')) {
                    const documents = await PigeAPI.request(base() + '/students/' + item.student_id + '/documents');
                    if (current())
                        s.documents = documents.issued.filter(d => d.enrollment_id === id);
                }
            }
            const canCharge = () => can('banking.write') && !!s.current && !['cancelled', 'transferred'].includes(String(s.current.status));
            const financePending = () => s.finance.required && s.finance.installments > 1 ? 'Para exigir quitação antes da efetivação, registre uma cobrança avulsa.' : '';
            async function finance() {
                await run(async () => {
                    const id = enrollment(), batch = s.batch, current = currentEnrollment();
                    if (!id || !batch)
                        throw new Error('Conclua primeiro a matrícula em preparação.');
                    if (!canCharge() || s.financialSaved || financePending())
                        return;
                    const mode = s.collectionMode;
                    const payload = { enrollment_id: id, amount: s.finance.amount, due_on: s.finance.due, description: s.finance.description,
                        installment_count: s.finance.installments, required_for_enrollment: s.finance.required, collection_mode: mode,
                        billing_type: mode === 'manual' ? 'MANUAL' : s.billingType, client_key: 'enrollment-workflow-' + batch.id };
                    if (mode === 'provider') {
                        const approved = await PigeDialogs.confirm('Enviar ' + payload.installment_count + ' parcela(s), total de ' + total() + ', ao provedor bancário desta escola?', { title: 'Solicitar cobranças ao provedor', confirmLabel: 'Solicitar cobranças' });
                        if (!approved || !current() || !canCharge() || s.financialSaved)
                            return;
                    }
                    const result = await PigeAPI.post(base() + '/bank-charges', payload);
                    if (!current())
                        return;
                    s.charges = result.items;
                    s.financialSaved = true;
                    await hydrate();
                    s.notice = mode === 'manual' ? 'Obrigações internas registradas como pendentes. Nenhum pagamento foi registrado.' : 'Solicitação de cobrança registrada. Acompanhe o processamento pelo provedor.';
                });
            }
            function beginReceipt(charge) { if (!canReceive(charge))
                return; s.receiptCharge = charge; s.receipt = { amount: String(charge.amount), paid_on: '', payment_method: 'pix', reference: '', client_key: PigeOnline.newId() }; }
            async function receive() {
                await run(async () => {
                    const charge = s.receiptCharge, current = currentEnrollment();
                    if (!charge || !canReceive(charge))
                        return;
                    const payload = { ...s.receipt, version: charge.version };
                    const approved = await PigeDialogs.confirm('Esta ação registra o pagamento integral da cobrança ' + String(charge.description || 'selecionada') + '.', { title: 'Confirmar recebimento integral?', confirmLabel: 'Registrar recebimento' });
                    if (!approved || !current() || !canReceive(charge) || s.receiptCharge !== charge || charge.version !== payload.version)
                        return;
                    await PigeAPI.post(base() + '/bank-charges/' + charge.id + '/manual-receipt', payload);
                    if (!current())
                        return;
                    s.receiptCharge = null;
                    await hydrate();
                    s.notice = 'Recebimento registrado. O estado acadêmico e as assinaturas permanecem independentes.';
                });
            }
            function total() { const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s.finance.amount); if (!match || !Number.isInteger(s.finance.installments) || s.finance.installments < 1 || s.finance.installments > 24)
                return '—'; const cents = BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0')); const value = cents * BigInt(s.finance.installments || 1); return 'R$ ' + (value / 100n).toString() + ',' + (value % 100n).toString().padStart(2, '0'); }
            async function activate() {
                await run(async () => {
                    const id = enrollment(), current = currentEnrollment();
                    if (!id || !canActivate(s.current))
                        return;
                    const approved = await PigeDialogs.confirm('Confira os documentos, o contrato e o financeiro antes de efetivar a matrícula.', { title: 'Efetivar esta matrícula?', confirmLabel: 'Efetivar matrícula' });
                    if (!approved || !current() || !can('enrollments.write'))
                        return;
                    const path = base() + '/enrollments/' + id;
                    const item = await PigeAPI.request(path);
                    if (!current() || !can('enrollments.write'))
                        return;
                    if (!canActivate(item) || item.version !== s.current?.version) {
                        await hydrate();
                        throw new Error('A matrícula mudou. Confira os dados atualizados antes de efetivar.');
                    }
                    await PigeAPI.post(path + '/movements', { version: item.version, action: 'activate', reason: 'Revisão explícita do assistente de matrícula manual.' });
                    if (!current())
                        return;
                    emit('changed');
                    await hydrate();
                    s.notice = 'Matrícula efetivada após validação dos requisitos.';
                });
            }
            Vue.onMounted(() => { void run(history); });
            return { s, props, can, run, hydrate, batchLimit, groupLabel, pending, capacityWarnings, completed, pendingDocuments, canActivate, canReceive, canCharge, financePending,
                date: PigeOnline.date, dateTime: PigeOnline.dateTime, money: PigeOnline.money, label: PigeOnline.label,
                viewEnrollment: (id) => emit('view-enrollment', id), selected, selectPage, remove, yearGroups,
                newStudent: () => emit('new-student'), newPerson: () => emit('new-person'), searchPersons, linkPerson, groups, enrollment, start, changeYear, changeGrade, assignGroup, search, select, preview, confirm, process, resume, cancelBatch, exportBatch, finance, beginReceipt, receive, total, activate };
        } };
})(PigeEnrollmentWorkflow || (PigeEnrollmentWorkflow = {}));
var PigeAssistant;
(function (PigeAssistant) {
    PigeAssistant.component = {
        props: { root: { type: String, required: true }, status: { type: Object, required: true } },
        emits: ['changed'],
        render: PigeRenders.assistantCore,
        setup(props, { emit }) {
            const state = Vue.reactive({ busy: false, error: '', actions: [], checked: false, summary: null, preview: null, amount: '', due: '' });
            const charge = Vue.reactive({ query: '', enrollment: '', description: '', mode: 'manual', count: 1, key: crypto.randomUUID(), items: [], total: 0, operation: null });
            let seq = 0;
            function clear() { ++seq; state.busy = false; state.error = ''; state.actions = []; state.checked = false; state.summary = null; state.preview = null; state.amount = ''; state.due = ''; charge.operation = null; charge.items = []; charge.query = ''; charge.enrollment = ''; charge.description = ''; charge.mode = 'manual'; charge.count = 1; charge.key = crypto.randomUUID(); }
            Vue.watch(() => props.root, clear);
            Vue.watch(() => props.status.enabled, clear);
            Vue.onUnmounted(() => { ++seq; });
            Vue.watch(() => [charge.enrollment, charge.description, charge.mode, charge.count, state.amount, state.due], () => { if (!charge.operation)
                charge.key = crypto.randomUUID(); });
            function path(endpoint) { return props.root + '/assistant/' + endpoint; }
            async function run(work) {
                if (state.busy)
                    return;
                const id = ++seq, root = props.root;
                const valid = () => id === seq && root === props.root;
                state.busy = true;
                state.error = '';
                try {
                    await work(valid);
                }
                catch (error) {
                    if (valid())
                        state.error = error instanceof Error ? error.message : 'Operação indisponível.';
                }
                finally {
                    if (valid())
                        state.busy = false;
                }
            }
            async function toggle() {
                return run(async (valid) => {
                    const status = await PigeAPI.request(path('settings'), { method: 'PUT', body: JSON.stringify({ enabled: !props.status.enabled, version: props.status.version }) });
                    if (valid()) {
                        clear();
                        emit('changed', status);
                    }
                });
            }
            async function load() {
                state.summary = null;
                state.preview = null;
                state.actions = [];
                state.checked = false;
                return run(async (valid) => {
                    const result = await PigeAPI.request(path('catalog'));
                    if (valid()) {
                        state.actions = result.actions;
                        state.checked = true;
                    }
                });
            }
            async function summary() {
                state.summary = null;
                return run(async (valid) => {
                    const result = await PigeAPI.post(path('summary'), {});
                    if (valid())
                        state.summary = result;
                });
            }
            async function preview() {
                state.preview = null;
                const value = state.amount.trim().replace(',', '.');
                if (!/^[0-9]{1,6}(?:\.[0-9]{1,2})?$/.test(value) || !state.due) {
                    state.error = 'Informe o valor em reais e a data de vencimento.';
                    return;
                }
                const [reais, centavos = ''] = value.split('.'), amount_cents = Number(reais) * 100 + Number(centavos.padEnd(2, '0'));
                if (amount_cents < 1 || amount_cents > 10_000_000) {
                    state.error = 'Use um valor de R$ 0,01 a R$ 100.000,00.';
                    return;
                }
                return run(async (valid) => {
                    const result = await PigeAPI.post(path('charge-preview'), { amount_cents, due_on: state.due });
                    if (valid())
                        state.preview = result;
                });
            }
            async function searchEnrollments() {
                return run(async (valid) => {
                    const data = await PigeAPI.request(props.root + '/enrollments?page_size=50&q=' + encodeURIComponent(charge.query));
                    if (valid()) {
                        charge.items = data.items;
                        charge.total = data.total;
                    }
                });
            }
            async function prepareCharge() {
                const amount = state.amount.trim().replace(',', '.');
                if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(amount) || !state.due || !charge.enrollment) {
                    state.error = 'Selecione a matrícula, o valor e o vencimento.';
                    return;
                }
                return run(async (valid) => {
                    const data = await PigeAPI.post(path('operations/create-charge/preview'), {
                        enrollment_id: charge.enrollment, description: charge.description, amount, due_on: state.due,
                        installment_count: charge.count, collection_mode: charge.mode === 'manual' ? 'manual' : 'provider',
                        billing_type: charge.mode === 'manual' ? 'MANUAL' : charge.mode, client_key: charge.key,
                    });
                    if (valid())
                        charge.operation = data;
                });
            }
            async function confirmCharge() {
                const op = charge.operation;
                if (!op || op.status !== 'pending')
                    return;
                return run(async (valid) => {
                    const data = await PigeAPI.post(path('operations/' + op.id + '/confirm'), { preview_hash: op.preview_hash, confirm: true });
                    if (valid())
                        charge.operation = data;
                });
            }
            async function cancelCharge() {
                const op = charge.operation;
                if (!op)
                    return;
                if (op.status === 'confirmed') {
                    charge.operation = null;
                    charge.key = crypto.randomUUID();
                    return;
                }
                return run(async (valid) => {
                    await PigeAPI.post(path('operations/' + op.id + '/cancel'), {});
                    if (valid()) {
                        charge.operation = null;
                        charge.key = crypto.randomUUID();
                    }
                });
            }
            const brl = (amount) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amount / 100);
            return { state, charge, toggle, load, summary, preview, brl, searchEnrollments, prepareCharge, confirmCharge, cancelCharge };
        },
    };
})(PigeAssistant || (PigeAssistant = {}));
var PigeOperations;
(function (PigeOperations) {
    const f = (name, label, type = 'text', required = false, initial) => ({
        name,
        label,
        type: ['file_id', 'photo_id'].includes(name) ? 'attachment' : type,
        required,
        initial,
    });
    const opt = (name, label, source, required = false) => ({
        name,
        label,
        type: 'lookup',
        source,
        required,
    });
    const pick = (name, label, choices, initial) => ({
        name,
        label,
        type: 'select',
        choices,
        initial: initial || choices[0],
    });
    const repeat = (name, label, children, required = false) => ({
        name,
        label,
        type: 'rows',
        children,
        required,
    });
    const name = f('name', 'Descrição', 'text', true), reason = f('reason', 'Motivo', 'text', true), day = f('day', 'Data', 'date', true), amount = f('amount', 'Valor (R$)', 'money', true);
    const product = opt('product_id', 'Produto', 'produtos', true), person = opt('person_id', 'Pagador ou fornecedor', 'pessoas', true), student = opt('student_id', 'Aluno', 'alunos'), group = opt('class_id', 'Turma', 'turmas');
    const location = opt('location_id', 'Local', 'locations', true), account = opt('account_id', 'Conta de caixa ou banco', 'accounts', true), title = opt('title_id', 'Título', 'titles', true);
    const lot = f('lot', 'Lote'), ref = f('reference', 'Referência do documento'), qty = f('quantity', 'Quantidade', 'quantity', true);
    const list = opt('list_id', 'Lista', 'lists', true), when = f('due', 'Vencimento', 'date', true);
    const itemFields = [
        f('label', 'Descrição do item', 'text', true),
        f('quantity', 'Quantidade', 'integer', true, 1),
        f('price', 'Preço unitário (R$)', 'money', true),
    ];
    const billFields = [
        name,
        person,
        student,
        opt('unit_id', 'Unidade', 'unidades'),
        group,
        when,
        f('competence', 'Competência', 'date', true),
        f('installments', 'Parcelas', 'integer', true, 1),
        f('category', 'Categoria'),
        f('center', 'Centro de custo'),
        f('service', 'Serviço'),
        ref,
        repeat('items', 'Itens', itemFields, true),
        f('discount', 'Desconto (R$)', 'money'),
        f('interest', 'Juros (R$)', 'money'),
        repeat('allocations', 'Rateio', [
            f('label', 'Centro de custo', 'text', true),
            f('amount', 'Valor (R$)', 'money', true),
        ]),
        f('file_id', 'Referência do anexo'),
    ];
    const action = (name, path, permission, fields, preset) => ({
        name,
        path,
        permission,
        fields,
        preset,
    });
    const billKind = pick('side', 'Operação', ['receber', 'pagar']);
    const decision = (source, label) => [opt('id', label, source, true), reason];
    const editProduct = [
        f('description', 'Descrição', 'text', true),
        f('code', 'Código interno'),
        f('barcode', 'Código de barras'),
        f('category', 'Categoria'),
        f('subcategory', 'Subcategoria'),
        f('brand', 'Marca'),
        f('manufacturer', 'Fabricante'),
        f('reference', 'Referência'),
        f('unit', 'Unidade-base'),
        repeat('packages', 'Embalagens', [
            f('name', 'Embalagem', 'text', true),
            f('factor', 'Quantidade na unidade-base', 'quantity', true),
            f('barcode', 'Código de barras'),
        ]),
        repeat('suppliers', 'Fornecedores', [
            opt('person_id', 'Fornecedor', 'pessoas', true),
            f('reference', 'Código do fornecedor'),
        ]),
        f('cost', 'Custo (R$)', 'money'),
        f('price', 'Preço de venda (R$)', 'money'),
        repeat('unit_prices', 'Preços por unidade escolar', [
            opt('id', 'Unidade', 'unidades', true),
            f('price', 'Preço (R$)', 'money', true),
        ]),
        f('for_sale', 'Disponível para venda', 'check'),
        f('stockable', 'Item estocável', 'check'),
        f('ncm', 'NCM'),
        f('cest', 'CEST'),
        f('origin', 'Origem fiscal'),
        f('taxable_gtin', 'GTIN tributável'),
        f('taxable_unit', 'Unidade tributável'),
        f('taxable_factor', 'Conversão tributável', 'quantity'),
        f('fiscal_profile', 'Perfil fiscal e versão'),
        f('technical', 'Ficha técnica', 'textarea'),
        f('notes', 'Observação', 'textarea'),
        f('photo_id', 'Referência da foto'),
        f('active', 'Ativo', 'check', false, true),
    ];
    const stockFields = [
        pick('kind', 'Operação', [
            'entrada',
            'abertura',
            'doação',
            'devolução',
            'consumo',
            'dispensação',
            'perda',
            'transferência',
            'devolução fornecedor',
            'requisição',
            'atendimento',
            'liberar reserva',
            'inventário',
        ]),
        product,
        location,
        opt('target_id', 'Local de destino da transferência', 'locations'),
        opt('request_id', 'Requisição para atender ou liberar', 'requests'),
        qty,
        lot,
        f('package', 'Embalagem utilizada'),
        f('expires', 'Validade', 'date'),
        f('serial', 'Série'),
        ref,
        student,
        group,
        f('sector', 'Setor de destino'),
        f('receiver', 'Quem recebeu'),
        reason,
        f('file_id', 'Referência do anexo'),
    ];
    const cashFields = [
        pick('kind', 'Operação', [
            'baixa',
            'tarifa',
            'crédito',
            'adiantamento',
            'devolução',
            'transferência',
            'saída',
        ]),
        account,
        opt('target_id', 'Conta de destino da transferência', 'accounts'),
        opt('title_id', 'Título para baixa', 'titles'),
        day,
        amount,
        f('method', 'Forma'),
        opt('person_id', 'Titular do crédito', 'pessoas'),
        ref,
        reason,
        f('file_id', 'Referência do comprovante'),
    ];
    PigeOperations.pages = {
        finOverview: 'Visão geral financeira',
        finReceive: 'Contas a receber',
        finInvoices: 'Faturas',
        finRules: 'Recorrências',
        finPay: 'Contas a pagar e despesas',
        finCash: 'Caixa e contas bancárias',
        finMatch: 'Conciliação',
        finReports: 'Relatórios financeiros',
        finSettings: 'Configurações financeiras',
        products: 'Produtos e materiais',
        supplyLists: 'Listas escolares',
        supplyDesk: 'Recepção por aluno',
        stockPlaces: 'Almoxarifados',
        stockRequests: 'Requisições e dispensação',
        stockLedger: 'Movimentações e Kardex',
        stockCount: 'Inventário',
        stockReports: 'Relatórios de estoque',
    };
    function permission(page) {
        return page.startsWith('fin')
            ? 'finance.read'
            : page.startsWith('stock')
                ? 'stock.read'
                : 'materials.read';
    }
    PigeOperations.permission = permission;
    const actions = {
        products: [
            action('Novo produto', 'products', 'materials.catalog', editProduct),
            action('Importar produtos', 'product-import', 'materials.catalog', [
                f('productCSV', 'Arquivo CSV com descrição e códigos', 'file'),
            ]),
            action('Conferir seleção para venda', 'sale-eligibility', 'materials.read', [
                repeat('ids', 'Produtos disponíveis para venda', [opt('id', 'Produto', 'sale', true)], true),
            ]),
        ],
        supplyLists: [
            action('Montar lista', 'lists', 'materials.lists', [
                name,
                opt('year_id', 'Ano letivo', 'anos', true),
                pick('audience', 'Lista por', ['Turma', 'Série', 'Aluno']),
                opt('grade_id', 'Série', 'séries', true),
                opt('class_id', 'Turma', 'turmas', true),
                opt('student_id', 'Aluno', 'alunos', true),
                f('period', 'Período', 'text', true),
                opt('previous_id', 'Revisão da lista', 'lists'),
                repeat('items', 'Materiais', [
                    product,
                    qty,
                    f('unit', 'Unidade'),
                    f('due', 'Prazo', 'date'),
                    f('optional', 'Opcional', 'check'),
                    opt('substitute', 'Substituto autorizado', 'produtos'),
                ], true),
            ]),
            action('Publicar lista', 'list-publications', 'materials.lists', [list]),
            action('Cadastrar produto rápido', 'products', 'materials.catalog', [editProduct[0]]),
        ],
        supplyDesk: [
            action('Registrar conferência', 'deliveries', 'materials.receive', [
                { ...student, required: true },
                opt('list_id', 'Lista', 'applicableLists', true),
                opt('product_id', 'Produto', 'listProducts', true),
                opt('substitute_id', 'Equivalência', 'produtos'),
                qty,
                day,
                pick('kind', 'Operação', [
                    'entrega',
                    'devolução',
                    'uso pelo aluno',
                    'dispensa',
                    'reabrir dispensa',
                    'destinação coletiva',
                ]),
                opt('location_id', 'Local para destinação coletiva', 'locations'),
                f('condition', 'Condição'),
                reason,
                f('file_id', 'Referência do anexo'),
            ]),
        ],
        stockPlaces: [
            action('Autorizar professores a solicitar material', 'teacher-request-access', 'stock.manage', [
                location,
                repeat('teachers', 'Professores autorizados', [opt('id', 'Professor', 'usuarios', true)]),
            ]),
            action('Configurar valorização', 'stock-valuation', 'stock.manage', [
                pick('method', 'Método', ['Sem valorização', 'Custo de referência']),
            ]),
            action('Novo local', 'locations', 'stock.manage', [
                name,
                opt('unit_id', 'Unidade', 'unidades'),
                f('shelf', 'Endereço ou prateleira'),
                repeat('minimum', 'Estoque mínimo', [product, qty]),
                repeat('maximum', 'Estoque máximo', [product, qty]),
                repeat('managers', 'Responsáveis pelo local', [opt('id', 'Usuário', 'usuarios', true)]),
            ]),
        ],
        stockLedger: [
            action('Registrar movimentação', 'stock-movements', 'stock.issue', stockFields),
            action('Estornar movimento', 'stock-reversals', 'stock.adjust', decision('movements', 'Movimento')),
        ],
        stockRequests: [
            action('Reservar ou atender material', 'stock-movements', 'stock.issue', stockFields, {
                kind: 'requisição',
            }),
        ],
        stockCount: [
            action('Registrar contagem', 'stock-movements', 'stock.inventory', stockFields.filter((x) => !['kind', 'target_id', 'request_id'].includes(x.name)), { kind: 'inventário' }),
            action('Efetivar ajuste', 'inventory-adjustments', 'stock.adjust', decision('inventories', 'Contagem')),
        ],
        finReceive: [
            action('Novo recebível', 'titles', 'finance.write', billFields, { side: 'receber' }),
            action('Vincular fatura', 'invoices', 'finance.write', [...billFields, repeat('title_ids', 'Títulos existentes', [title], true)], { side: 'receber' }),
            action('Emitir Pix ou boleto', 'instruments', 'finance.write', [
                title,
                pick('channel', 'Canal escolhido', ['crm-finance', 'asaas-existente']),
                pick('billing_type', 'Meio', ['PIX', 'BOLETO']),
            ]),
        ],
        finInvoices: [
            action('Nova fatura', 'invoices', 'finance.write', billFields, { side: 'receber' }),
            action('Efetivar documento', 'invoice-actions/efetivar', 'finance.write', decision('invoices', 'Documento')),
            action('Cancelar documento', 'invoice-actions/cancelar', 'finance.reverse', decision('invoices', 'Documento')),
        ],
        finRules: [
            action('Nova recorrência', 'recurrences', 'finance.write', [
                billKind,
                ...billFields,
                f('interval', 'Intervalo em meses', 'integer', true, 1),
                f('end', 'Término', 'date'),
                f('automatic', 'Gerar ciclos automaticamente', 'check'),
                {
                    name: 'instrument',
                    label: 'Emissão opcional por ciclo',
                    type: 'select',
                    choices: ['', 'PIX', 'BOLETO'],
                },
                {
                    name: 'channel',
                    label: 'Canal para emissão por ciclo',
                    type: 'select',
                    choices: ['', 'crm-finance', 'asaas-existente'],
                },
            ]),
            ...['gerar', 'pausar', 'retomar', 'encerrar', 'reajustar'].map((v) => action(v[0].toUpperCase() + v.slice(1) + ' recorrência', 'recurrence-actions/' + v, v === 'reajustar' ? 'finance.approve' : 'finance.write', [
                opt('id', 'Regra', 'recurrences', true),
                when,
                reason,
                ...(v === 'reajustar' ? [f('new_price', 'Novo valor (R$)', 'money', true)] : []),
            ])),
        ],
        finPay: [
            action('Lançar despesa', 'titles', 'finance.write', billFields, { side: 'pagar' }),
            action('Aprovar despesa', 'invoice-actions/aprovar', 'finance.approve', decision('expenses', 'Despesa')),
            action('Efetivar despesa', 'invoice-actions/efetivar', 'finance.write', decision('expenses', 'Despesa')),
        ],
        finCash: [
            action('Cadastrar caixa ou conta', 'accounts', 'finance.configure', [
                name,
                pick('kind', 'Tipo', ['caixa', 'banco']),
                f('opening', 'Saldo inicial (R$)', 'money'),
                f('cutoff', 'Data de corte', 'date', true),
                opt('unit_id', 'Unidade', 'unidades'),
                repeat('users', 'Acesso restrito aos usuários', [opt('id', 'Usuário', 'usuarios', true)]),
            ]),
            action('Registrar movimento de caixa', 'cash', 'finance.settle', cashFields),
            action('Estornar baixa ou movimento', 'cash-reversals', 'finance.reverse', [
                ...decision('entries', 'Lançamento'),
                day,
            ]),
            action('Fechar período', 'account-closings', 'finance.close', [
                account,
                f('end', 'Até a data', 'date', true),
                f('balance', 'Saldo conferido (R$)', 'money', true),
                reason,
            ]),
            action('Reabrir período', 'account-reopenings', 'finance.reopen', decision('closings', 'Fechamento')),
        ],
        finMatch: [
            action('Importar extrato com prévia', 'statements/preview', 'finance.reconcile', [
                account,
                pick('format', 'Formato', ['CSV', 'OFX']),
                f('content', 'Arquivo de extrato', 'file', true),
                pick('delimiter', 'Separador CSV', [';', ',']),
                pick('decimal_separator', 'Separador decimal', [',', '.']),
                pick('date_format', 'Formato de data', ['%Y-%m-%d', '%d/%m/%Y']),
                ...['date_column', 'amount_column', 'memo_column', 'id_column'].map((v, i) => f(v, ['Coluna de data', 'Coluna de valor', 'Coluna de descrição', 'Coluna de identificador'][i], 'text', false, ['data', 'valor', 'descricao', 'id'][i])),
                f('start', 'Data inicial', 'date'),
                f('end', 'Data final', 'date'),
            ]),
            action('Conciliar movimento', 'statement-matches', 'finance.reconcile', [
                opt('line_id', 'Linha do extrato', 'statementLines', true),
                pick('kind', 'Classificação', [
                    'títulos',
                    'tarifa',
                    'crédito',
                    'adiantamento',
                    'saída',
                    'transferência',
                    'devolução',
                ]),
                opt('target_id', 'Conta de destino', 'accounts'),
                repeat('allocations', 'Vínculos', [
                    opt('entry_id', 'Baixa existente', 'entries'),
                    opt('title_id', 'Título a baixar', 'titles'),
                    amount,
                ]),
                f('fee', 'Tarifa descontada (R$)', 'money'),
                reason,
            ]),
        ],
        finSettings: [
            action('Alterar política', 'finance-policy', 'finance.configure', [
                f('approval', 'Exigir aprovação de despesa', 'check'),
                f('native_issue', 'Permitir emissão pelo Asaas já integrado', 'check'),
                f('auto_match', 'Conciliar automaticamente apenas referência inequívoca', 'check'),
                f('window', 'Janela de datas (dias)', 'integer', true, 5),
            ]),
        ],
    };
    actions.finReceive.push(action('Registrar recebimento', 'cash', 'finance.settle', [account, title, day, amount, f('method', 'Forma'), ref, reason], { kind: 'baixa' }));
    actions.finPay.push(action('Registrar pagamento', 'cash', 'finance.settle', [account, title, day, amount, f('method', 'Forma'), ref, reason], { kind: 'baixa' }));
    actions.finInvoices.push(action('Efetivar faturas em lote', 'draft-batches/preview', 'finance.write', [
        repeat('ids', 'Faturas em rascunho', [opt('id', 'Fatura', 'draftInvoices', true)], true),
    ]));
    actions.finMatch.push(action('Registrar divergência', 'statement-divergences', 'finance.reconcile', [
        opt('line_id', 'Movimento', 'statementLines', true),
        reason,
    ]));
    actions.supplyDesk.push(action('Corrigir conferência', 'delivery-corrections', 'materials.receive', [
        opt('id', 'Protocolo de entrega', 'deliveries', true),
        day,
        reason,
    ]));
    actions.finCash.push(action('Aplicar crédito em título', 'credit-applications', 'finance.approve', [
        opt('entry_id', 'Crédito de origem', 'entries', true),
        title,
        amount,
        day,
        reason,
    ]));
    actions.finPay.push(action('Registrar despesa já paga', 'paid-expenses', 'finance.settle', [
        ...billFields,
        account,
        day,
        f('method', 'Forma'),
        reason,
    ]));
    const newKey = () => PigeOnline.newId();
    const money = (v) => Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v / 100);
    const initial = (fields) => Object.fromEntries(fields.map((x) => [
        x.name,
        x.type === 'rows'
            ? x.required
                ? [initial(x.children)]
                : []
            : (x.initial ?? (x.type === 'check' ? false : '')),
    ]));
    const states = {
        open: 'Em aberto',
        overdue: 'Vencido',
        paid: 'Quitado',
        partial: 'Parcial',
        cancelled: 'Cancelado',
        posted: 'Efetivado',
        pending: 'Pendente',
        divergent: 'Divergente',
        matched: 'Conciliado',
        draft: 'Rascunho',
        active: 'Ativo',
        paused: 'Pausado',
        closed: 'Encerrado',
        approved: 'Aprovado',
        reserved: 'Reservado',
        review: 'Em revisão',
        published: 'Publicado',
        superseded: 'Versão anterior',
        reopened: 'Reaberto',
    };
    PigeOperations.field = {
        name: 'operation-field',
        props: ['field', 'form', 'options', 'lookup'],
        render: PigeRenders.operationField,
        setup() {
            return { initial, fieldId: Vue.useId() };
        },
    };
    const pageSize = 30;
    const pager = {
        props: ['rows', 'title', 'remote', 'busy'],
        render: PigeRenders.operationPager,
        setup(props) {
            const local = Vue.reactive({ page: 1 });
            const last = Vue.computed(() => Math.max(1, Math.ceil(props.rows.length / pageSize)));
            const number = Vue.computed(() => props.remote?.page ?? Math.min(local.page, last.value));
            const offset = () => (number.value - 1) * pageSize;
            const visible = Vue.computed(() => props.remote ? props.rows : props.rows.slice(offset(), offset() + pageSize));
            const summary = Vue.computed(() => {
                if (props.remote?.more || number.value > 1 && props.remote)
                    return 'Registros ' + (offset() + 1) + ' a ' + (offset() + props.rows.length);
                return props.rows.length + (props.rows.length === 1 ? ' registro' : ' registros');
            });
            Vue.watch(() => props.rows, () => { local.page = 1; });
            async function move(delta, event) {
                const list = event.currentTarget.closest('.record-list');
                const next = number.value + delta;
                if (props.remote)
                    await props.remote.load(next);
                else
                    local.page = next;
                await Vue.nextTick();
                list?.focus({ preventScroll: true });
                list?.scrollIntoView({ block: 'start' });
            }
            return { visible, number, last, summary, move };
        },
    };
    const billingGroups = [
        ['Lançamento', ['side', 'name', 'person_id', 'student_id', 'due', 'competence', 'installments']],
        ['Itens e valores', ['items', 'discount', 'interest', 'title_ids']],
        ['Recorrência', ['interval', 'end', 'automatic', 'instrument', 'channel']],
        ['Pagamento', ['account_id', 'day', 'method', 'reason']],
        ['Classificação', ['unit_id', 'class_id', 'category', 'service', 'center', 'allocations']],
        ['Documentos', ['reference', 'file_id']],
    ];
    const formGroups = {
        products: [
            ['Identificação', ['description', 'code', 'barcode', 'category', 'subcategory', 'brand', 'unit', 'active', 'stockable']],
            ['Preços e venda', ['for_sale', 'cost', 'price', 'unit_prices']],
            ['Fornecimento', ['manufacturer', 'reference', 'packages', 'suppliers']],
            ['Dados fiscais', ['ncm', 'cest', 'origin', 'taxable_gtin', 'taxable_unit', 'taxable_factor', 'fiscal_profile']],
            ['Ficha técnica', ['technical', 'notes', 'photo_id']],
        ],
        lists: [
            ['Público e período', ['name', 'year_id', 'audience', 'grade_id', 'class_id', 'student_id', 'period', 'previous_id']],
            ['Materiais', ['items']],
        ],
        deliveries: [
            ['Conferência', ['student_id', 'list_id', 'product_id', 'kind', 'quantity', 'day', 'reason', 'location_id']],
            ['Complementos', ['substitute_id', 'condition', 'file_id']],
        ],
        locations: [
            ['Local e acesso', ['name', 'unit_id', 'shelf', 'managers']],
            ['Limites de estoque', ['minimum', 'maximum']],
        ],
        'stock-movements': [
            ['Movimentação', ['kind', 'product_id', 'location_id', 'target_id', 'request_id', 'quantity', 'lot', 'reason']],
            ['Rastreabilidade', ['package', 'expires', 'serial', 'reference', 'file_id']],
            ['Destino', ['student_id', 'class_id', 'sector', 'receiver']],
        ],
        titles: billingGroups, invoices: billingGroups, recurrences: billingGroups, 'paid-expenses': billingGroups,
        'statements/preview': [
            ['Extrato', ['account_id', 'format', 'content', 'start', 'end']],
            ['Formato CSV', ['delimiter', 'decimal_separator', 'date_format', 'date_column', 'amount_column', 'memo_column', 'id_column']],
        ],
        accounts: [
            ['Dados da conta', ['name', 'kind', 'opening', 'cutoff', 'unit_id']],
            ['Acessos', ['users']],
        ],
        cash: [
            ['Movimento', ['kind', 'account_id', 'target_id', 'title_id', 'day', 'amount', 'reason', 'method']],
            ['Complementos', ['person_id', 'reference', 'file_id']],
        ],
    };
    PigeOperations.component = {
        props: ['schoolId', 'page', 'permissions', 'request', 'download'],
        components: { 'operation-field': PigeOperations.field, 'operation-pager': pager },
        render: PigeRenders.operations,
        setup(props) {
            const base = '/schools/' + props.schoolId + '/operations';
            const s = Vue.reactive({
                form: null,
                values: {},
                options: {},
                data: {},
                stock: {},
                products: [],
                lists: [],
                checklists: [],
                receptionLists: [],
                student: '',
                account: '',
                lines: [],
                report: { headers: [], rows: [] },
                kind: 'faturamento',
                start: '',
                end: '',
                category: '',
                filter: '',
                financeQuery: '',
                materialQuery: '',
                audienceFilter: '',
                studentQuery: '',
                reportView: 'saldos',
                appliedStockQuery: '',
                activeFilter: '',
                saleFilter: '',
                person: '',
                classId: '',
                unitId: '',
                service: '',
                status: '',
                product: '',
                place: '',
                movementKind: '',
                lot: '',
                quick: '',
                detail: null,
                error: '',
                notice: '',
                busy: false,
                key: '',
                edit: '',
                section: 0,
                resumeWarning: false,
                filtersOpen: false,
                productPage: 1,
                moreProducts: false,
                productQuery: '',
                financeFilter: '',
                appliedReportQuery: '',
                appliedReportKind: '',
                context: null,
                preview: null,
            });
            const can = (p) => props.permissions.includes(p);
            const call = (path, body, method = 'POST') => props.request(base + path, body ? { method, body: JSON.stringify(body) } : {});
            const dialogTarget = Vue.inject('school-dialog-host', 'body') || 'body';
            let initialDialog = '';
            const dialogValues = () => JSON.stringify([s.values, s.quick], (_key, value) => value instanceof File ? [value.name, value.size, value.lastModified] : value);
            const dialogDirty = () => Boolean(s.form && dialogValues() !== initialDialog);
            const dialogTitle = () => s.form ? (s.edit ? 'Editar produto' : s.form.name) : props.page === 'supplyLists' ? 'Itens da lista' : 'Detalhe do lançamento';
            // Minimizar mantém a tela original montada. Somente o fechamento explícito
            // pode descartar o formulário e seus valores, inclusive quando está oculto.
            function clearDialog(closing = false) {
                const host = typeof dialogTarget === 'string' ? document.body : dialogTarget;
                if (!closing && (s.form || (s.detail && host.querySelector('[data-task-paused] .operation-dialog')))) {
                    s.resumeWarning = true;
                    return false;
                }
                s.resumeWarning = false;
                s.form = null;
                s.context = null;
                s.detail = null;
                s.preview = null;
                s.quick = '';
                s.error = '';
                return true;
            }
            function openDetail(row) {
                if (!clearDialog())
                    return;
                s.detail = row;
            }
            async function closeDialog() {
                if (s.busy)
                    return;
                if (dialogDirty() && !await PigeDialogs.confirmDiscard())
                    return;
                if (!s.busy)
                    clearDialog(true);
            }
            function submitLabel() {
                const path = s.form?.path || '';
                if (path.endsWith('/preview'))
                    return 'Ver prévia';
                if (path === 'products')
                    return 'Salvar produto';
                if (path === 'instruments')
                    return 'Solicitar emissão';
                if (path === 'sale-eligibility')
                    return 'Verificar seleção';
                if (path === 'product-import')
                    return 'Importar produtos';
                if (path === 'titles')
                    return 'Registrar título';
                return s.form?.name || 'Registrar';
            }
            const choices = (k) => s.options[k] || [];
            function set(k, rows) {
                s.options[k] = rows.map((r) => ({
                    id: r.id,
                    name: k === 'entries' ? [r.reference || s.data.titles?.find((t) => t.id === r.title_id)?.label || r.kind, financeDay(r.day), financeAmount(r.amount)].filter(Boolean).join(' · ') : r.name || r.label || r.description || r.reference || r.memo || r.id,
                }));
            }
            const searchId = new Map();
            async function lookup(k, q = '') {
                if (['pessoas', 'alunos', 'turmas', 'anos', 'séries', 'unidades', 'produtos', 'usuarios'].includes(k)) {
                    const id = (searchId.get(k) || 0) + 1;
                    searchId.set(k, id);
                    const year = s.form?.path === 'lists' && ['turmas', 'alunos'].includes(k) ? s.values.year_id : undefined;
                    if (year === '') {
                        set(k, []);
                        return;
                    }
                    const rows = await call('/options/' + encodeURIComponent(k) + '?q=' + encodeURIComponent(q)
                        + (year ? '&year_id=' + encodeURIComponent(year) : ''));
                    if (id !== searchId.get(k) || year && (s.form?.path !== 'lists' || s.values.year_id !== year))
                        return;
                    // Um filtro em outra linha não pode apagar produtos, pessoas ou unidades já selecionados.
                    const selected = new Set();
                    function collect(fields, values) {
                        for (const field of fields) {
                            const value = values[field.name];
                            if (field.source === k && value)
                                selected.add(value);
                            if (field.children)
                                for (const child of value || [])
                                    collect(field.children, child);
                        }
                    }
                    if (s.form)
                        collect(s.form.fields, s.values);
                    const retained = choices(k).filter(v => selected.has(v.id) && !rows.some((row) => row.id === v.id));
                    const options = [...rows, ...retained];
                    // O vínculo salvo pode estar fora dos primeiros resultados da busca.
                    const missing = [...selected].filter(value => !options.some(item => item.id === value));
                    for (let i = 0; i < missing.length; i += 100) {
                        const params = new URLSearchParams({ limit: '100' });
                        if (year)
                            params.set('year_id', year);
                        const ids = missing.slice(i, i + 100);
                        for (const value of ids)
                            params.append('selected_id', value);
                        try {
                            const linked = await call('/options/' + encodeURIComponent(k) + '?' + params);
                            options.push(...linked.filter(item => ids.includes(item.id)));
                        }
                        catch {
                            // A opção de vínculo atual mantém o valor mesmo se a consulta auxiliar falhar.
                        }
                        if (id !== searchId.get(k) || year && (s.form?.path !== 'lists' || s.values.year_id !== year))
                            return;
                    }
                    set(k, options);
                }
            }
            async function filterChoices(k, q) {
                try {
                    await lookup(k, q);
                }
                catch (e) {
                    s.error = e instanceof Error ? e.message : String(e);
                }
            }
            const formList = () => (actions[props.page] || []).filter((v) => can(v.permission));
            async function guarded(fn) {
                if (s.busy)
                    return;
                s.busy = true;
                s.error = '';
                try {
                    await fn();
                }
                catch (e) {
                    s.error = e instanceof Error ? e.message : String(e);
                }
                finally {
                    s.busy = false;
                }
            }
            const titleReport = Vue.computed(() => ['receber', 'pagar', 'previsto'].includes(s.kind));
            const supportsAccount = Vue.computed(() => ['caixa', 'conciliação'].includes(s.kind));
            const supportsDetails = Vue.computed(() => !['auditoria', 'conciliação'].includes(s.kind));
            function switchReport() {
                if (!titleReport.value)
                    s.status = '';
                if (!supportsAccount.value)
                    s.account = '';
                if (!supportsDetails.value)
                    Object.assign(s, { person: '', student: '', unitId: '', classId: '', service: '', category: '' });
                return guarded(getReport);
            }
            // A última linha de totalização vem do servidor e é comum a todas as páginas.
            const reportTotal = Vue.computed(() => {
                const rows = s.report.rows;
                const last = rows[rows.length - 1];
                return s.appliedReportKind !== 'auditoria' && last?.[0] === 'TOTAL' ? last : null;
            });
            const reportRows = Vue.computed(() => reportTotal.value ? s.report.rows.slice(0, -1) : s.report.rows);
            const reportRecords = Vue.computed(() => {
                const source = [...(s.data.invoices || []), ...(s.data.titles || []), ...(s.data.entries || [])];
                return new Map(source.map((row) => [row.id, row]));
            });
            const reportAmounts = new Set([
                'Bruto', 'Descontos', 'Juros', 'Cancelado', 'Líquido', 'Valor', 'Liquidado', 'Saldo', 'Movimento', 'Recebido',
                'Pago', 'Valor no extrato', 'Abertura no caixa', 'Fechamento no caixa', 'Conciliado', 'Pendente', 'Divergente',
            ]);
            function reportCell(index, value) {
                const column = s.report.headers[index];
                if (value === '' || value == null)
                    return '';
                if (column === 'Situação')
                    return states[value] || value;
                if (reportAmounts.has(column) && Number.isFinite(Number(value)))
                    return money(Number(value) * 100);
                if (['Competência', 'Data', 'Vencimento', 'Data de caixa'].includes(column))
                    return financeDay(String(value));
                return value;
            }
            const reportQuery = () => new URLSearchParams(Object.fromEntries(Object.entries({
                start: s.start,
                end: s.end,
                category: s.category,
                account_id: s.account,
                person_id: s.person,
                student_id: s.student,
                class_id: s.classId,
                unit_id: s.unitId,
                service: s.service,
                status: s.status,
            }).filter(([, v]) => v))).toString();
            const stockQuery = () => new URLSearchParams(Object.fromEntries(Object.entries({
                product_id: s.product,
                location_id: s.place,
                kind: s.movementKind,
                lot: s.lot,
                class_id: s.classId,
                student_id: s.student,
                sector: s.service,
            }).filter(([, v]) => v))).toString();
            async function quickProduct() {
                const r = await call('/products', { description: s.quick });
                s.quick = '';
                await lookup('produtos', r.description);
                const empty = s.values.items.find((item) => !item.product_id);
                if (empty) {
                    empty.product_id = r.id;
                    if (empty.quantity === '')
                        empty.quantity = 1;
                }
                else
                    s.values.items.push({ product_id: r.id, quantity: 1, unit: '', due: '', optional: false });
            }
            async function getReport() {
                const kind = s.kind, query = reportQuery();
                s.report = await call('/report/' + encodeURIComponent(kind) + '?' + query);
                s.appliedReportQuery = query;
                s.appliedReportKind = kind;
            }
            function resetReport() {
                Object.assign(s, { start: '', end: '', category: '', account: '', person: '', student: '', classId: '', unitId: '', service: '', status: '' });
                return guarded(getReport);
            }
            // A API do catálogo aceita offset sem total. O registro adicional indica a próxima página.
            async function loadProducts(page, query = s.productQuery) {
                const offset = (page - 1) * pageSize;
                const rows = await call('/products?offset=' + offset + '&limit=' + (pageSize + 1) + '&' + query);
                if (!rows.length && page > 1)
                    return loadProducts(1, query);
                s.productQuery = query;
                s.productPage = page;
                s.moreProducts = rows.length > pageSize;
                s.products = rows.slice(0, pageSize);
            }
            const catalogPager = Vue.computed(() => ({
                page: s.productPage, more: s.moreProducts, load: (page) => guarded(() => loadProducts(page)),
            }));
            async function searchProducts() {
                const query = new URLSearchParams({ q: s.filter, category: s.category });
                if (s.activeFilter)
                    query.set('active', s.activeFilter);
                if (s.saleFilter)
                    query.set('for_sale', s.saleFilter);
                await loadProducts(1, query.toString());
            }
            function clearStatementLines() {
                s.lines = [];
                set('statementLines', []);
            }
            function selectStatementAccount(event) {
                const select = event.target;
                if (s.busy) {
                    select.value = s.account;
                    return;
                }
                void guarded(async () => {
                    s.account = select.value;
                    s.financeQuery = '';
                    s.financeFilter = '';
                    await reload();
                });
            }
            async function reload() {
                const statementAccount = props.page === 'finMatch' ? s.account : '';
                if (props.page === 'finMatch')
                    clearStatementLines();
                if (props.page.startsWith('fin')) {
                    s.data = await call('/finance');
                    for (const k of ['accounts', 'titles', 'invoices', 'recurrences', 'entries', 'closings'])
                        set(k, s.data[k]);
                    set('draftInvoices', s.data.invoices.filter((v) => v.kind === 'invoice' && v.state === 'draft'));
                    set('expenses', s.data.invoices.filter((v) => v.kind === 'expense'));
                    if (statementAccount && can('finance.reconcile')) {
                        const lines = await call('/statement-lines/' + statementAccount);
                        if (s.account === statementAccount) {
                            s.lines = lines;
                            set('statementLines', lines.filter(x => x.state !== 'matched'));
                        }
                    }
                    if (props.page === 'finReports')
                        await getReport();
                }
                else {
                    if (props.page === 'products')
                        await searchProducts();
                    if (props.page.startsWith('supply')) {
                        s.lists = await call('/lists');
                        set('lists', s.lists);
                        if (!s.student) {
                            s.checklists = [];
                            set('deliveries', []);
                        }
                        if (s.student) {
                            s.checklists = await call('/students/' + s.student + '/lists');
                            set('deliveries', s.checklists.flatMap((l) => l.items.flatMap((i) => i.history.map((e) => ({
                                id: e.id,
                                name: i.description + ' · ' + e.day + ' · ' + e.kind + ' · ' + e.id,
                            })))));
                        }
                    }
                    if (can('stock.read') && (props.page.startsWith('stock') || props.page === 'supplyDesk')) {
                        const query = stockQuery();
                        s.stock = await call('/stock?' + query);
                        s.appliedStockQuery = query;
                        for (const k of ['locations', 'movements', 'requests', 'inventories'])
                            set(k, s.stock[k]);
                    }
                }
            }
            function fieldsFlat(fs) {
                return fs.flatMap((v) => [v, ...fieldsFlat(v.children || [])]);
            }
            async function startForm(form, row, context) {
                if (!clearDialog())
                    return false;
                s.form = form;
                s.edit = row?.id || '';
                s.section = 0;
                s.key = newKey();
                s.notice = '';
                s.error = '';
                s.values = { ...initial(form.fields), ...form.preset };
                if (row && props.page === 'products') {
                    Object.assign(s.values, structuredClone(Vue.toRaw(row.specs)), row);
                    s.values.unit_prices = Object.entries(row.specs.unit_prices || {}).map(([id, v]) => ({
                        id,
                        price: Number(v) / 100,
                    }));
                    for (const k of ['price', 'cost'])
                        s.values[k] = row.specs[k] == null ? '' : row.specs[k] / 100;
                }
                if (form.path === 'sale-eligibility') {
                    const catalog = await call('/products?limit=500&' + s.productQuery);
                    set('sale', catalog.filter((p) => p.active && p.for_sale));
                }
                if (form.path === 'stock-valuation')
                    s.values.method = s.stock.valuation;
                if (form.path === 'finance-policy')
                    Object.assign(s.values, s.data.policy);
                if (s.student && 'student_id' in s.values && form.path !== 'lists')
                    s.values.student_id = s.student;
                if (s.account && 'account_id' in s.values)
                    s.values.account_id = s.account;
                if (context) {
                    s.context = { field: context.field, row: context.row };
                    Object.assign(s.values, context.preset, { [context.field]: context.row.id });
                }
                initialDialog = dialogValues();
                await Promise.all([
                    ...new Set(fieldsFlat(form.fields)
                        .map((v) => v.source)
                        .filter(Boolean)),
                ].map((v) => lookup(v)));
                return true;
            }
            function financeAction(path, row, suggestion) {
                const form = actions[props.page]?.find(f => f.path === path);
                if (!form || !can(form.permission))
                    return;
                let field = 'id', preset = {};
                if (path === 'cash') {
                    if (!['finReceive', 'finPay'].includes(props.page) || row.balance <= 0)
                        return;
                    field = 'title_id';
                    preset = { amount: row.balance / 100 };
                }
                else if (path.startsWith('statement-')) {
                    if (row.state === 'matched' || !s.account || row.account_id !== s.account)
                        return;
                    field = 'line_id';
                    if (suggestion) {
                        const item = row.suggestions?.find((x) => x.id === suggestion.id && x.type === suggestion.type);
                        if (!item)
                            return;
                        preset = { kind: 'títulos', allocations: [{ [item.type === 'cash' ? 'entry_id' : 'title_id']: item.id, amount: Math.abs(item.amount) / 100 }] };
                    }
                }
                return guarded(() => startForm(form, undefined, { field, row, preset }));
            }
            const expensesForReview = Vue.computed(() => (s.data.invoices || []).filter((d) => d.kind === 'expense' && ['draft', 'approved'].includes(d.state)));
            const targets = { Turma: 'class_id', Série: 'grade_id', Aluno: 'student_id' };
            function visibleFields() {
                const form = s.form;
                if (!form)
                    return [];
                if (s.context)
                    return form.fields.filter(f => f.name !== s.context.field);
                if (form.path !== 'lists')
                    return form.fields;
                return form.fields.filter(f => !Object.values(targets).includes(f.name) || targets[s.values.audience] === f.name);
            }
            const sections = Vue.computed(() => {
                if (!s.form)
                    return [];
                const remaining = new Map(visibleFields().map(f => [f.name, f]));
                const groups = [];
                for (const [title, names] of formGroups[s.form.path] || []) {
                    const fields = names.filter(name => remaining.has(name)).map(name => remaining.get(name));
                    if (!fields.length)
                        continue;
                    for (const field of fields)
                        remaining.delete(field.name);
                    groups.push({ title, fields });
                }
                if (remaining.size)
                    groups.push({ title: groups.length ? 'Outros dados' : dialogTitle(), fields: [...remaining.values()] });
                return groups;
            });
            function showSection(index, event) {
                s.section = index;
                const button = event.currentTarget;
                button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                button.closest('.modal-workspace')?.querySelector('.modal-body')?.scrollTo(0, 0);
            }
            async function submitForm(event) {
                const form = event.currentTarget;
                const invalid = form.querySelector('input:invalid,select:invalid,textarea:invalid');
                if (invalid) {
                    s.section = Number(invalid.closest('[data-operation-section]')?.dataset.operationSection || 0);
                    await Vue.nextTick();
                    form.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                    invalid.reportValidity();
                    return;
                }
                if (!s.preview)
                    await submit();
            }
            Vue.watch(() => [s.form?.path, s.values.year_id, s.values.audience], () => {
                if (s.form?.path !== 'lists')
                    return;
                for (const k of Object.values(targets))
                    s.values[k] = '';
                const source = { Turma: 'turmas', Série: 'séries', Aluno: 'alunos' }[s.values.audience];
                if (source)
                    lookup(source).catch((e) => { s.error = e.message; });
            });
            Vue.watch(() => [s.form?.path, s.values.student_id], async () => {
                if (s.form?.path !== 'deliveries')
                    return;
                const id = s.values.student_id;
                s.values.list_id = '';
                s.values.product_id = '';
                s.receptionLists = [];
                set('applicableLists', []);
                set('listProducts', []);
                if (!id)
                    return;
                try {
                    const rows = await call('/students/' + encodeURIComponent(id) + '/lists');
                    if (s.form?.path !== 'deliveries' || s.values.student_id !== id)
                        return;
                    s.receptionLists = rows;
                    set('applicableLists', rows.map(l => ({ id: l.id, name: l.name + ' · ' + l.audience.kind + ': ' + l.audience.name + ' · ' + l.audience.year + ' · ' + l.period })));
                }
                catch (e) {
                    if (s.values.student_id === id)
                        s.error = String(e);
                }
            });
            Vue.watch(() => s.values.list_id, () => {
                if (s.form?.path !== 'deliveries')
                    return;
                s.values.product_id = '';
                const row = s.receptionLists.find(l => l.id === s.values.list_id);
                set('listProducts', (row?.items || []).map((i) => ({ id: i.product_id, name: i.description })));
            });
            async function publishList(row) {
                if (!await startForm(actions.supplyLists[1]))
                    return;
                s.values.list_id = row.id;
                initialDialog = dialogValues();
            }
            function serialize(fields, values) {
                const out = {};
                for (const field of fields) {
                    const v = values[field.name];
                    if (field.type === 'rows') {
                        out[field.name] = (v || []).map((row) => serialize(field.children, row));
                        continue;
                    }
                    if (v === '' || v == null)
                        continue;
                    out[field.name] =
                        field.type === 'money' ? Math.round(Number(v) * 100) : field.type === 'integer' ? Number(v) : v;
                }
                return out;
            }
            async function payload() {
                const form = s.form, v = Object.assign({}, form.preset, serialize(form.path === 'lists' ? visibleFields() : form.fields, s.values));
                delete v.audience;
                if (form.path !== 'products' && form.path !== 'sale-eligibility' && form.path !== 'instruments')
                    v.key = s.key;
                for (const k of ['file_id', 'photo_id'])
                    if (v[k] instanceof File) {
                        const file = new FormData();
                        file.append('file', v[k]);
                        const purpose = props.page === 'products'
                            ? 'product'
                            : props.page === 'supplyDesk'
                                ? 'delivery'
                                : props.page.startsWith('stock')
                                    ? 'stock'
                                    : 'finance';
                        v[k] = (await props.request(base + '/uploads/' + purpose, { method: 'POST', body: file })).id;
                    }
                if (form.path === 'paid-expenses') {
                    const { account_id, day, method, reason, key, ...expense } = v;
                    const allocations = Object.fromEntries((expense.allocations || []).map((r) => [r.label, r.amount]));
                    return {
                        account_id,
                        day,
                        method,
                        reason,
                        key,
                        expense: { ...expense, key, side: 'pagar', allocations },
                    };
                }
                if (v.file_id === '')
                    delete v.file_id;
                if (form.path === 'products' && s.edit)
                    v.version = s.values.version;
                if (v.ids)
                    v.ids = v.ids.map((r) => r.id);
                if (v.title_ids)
                    v.title_ids = v.title_ids.map((r) => r.title_id);
                if (v.teachers)
                    v.teachers = v.teachers.map((r) => r.id);
                if (v.managers)
                    v.managers = v.managers.map((r) => r.id);
                if (v.unit_prices)
                    v.unit_prices = Object.fromEntries(v.unit_prices.map((r) => [r.id, r.price]));
                if (v.users)
                    v.users = v.users.map((r) => r.id);
                for (const k of ['minimum', 'maximum'])
                    if (v[k])
                        v[k] = Object.fromEntries(v[k].map((r) => [r.product_id, r.quantity]));
                if (v.allocations && form.path !== 'statement-matches')
                    v.allocations = Object.fromEntries(v.allocations.map((r) => [r.label, r.amount]));
                if (form.path === 'lists')
                    v.items = v.items.map(({ substitute, ...r }) => ({
                        ...r,
                        substitutes: substitute ? [substitute] : [],
                    }));
                if (form.path === 'statements/preview') {
                    const file = v.content;
                    v.filename = file.name;
                    const bytes = new Uint8Array(await file.arrayBuffer());
                    if (bytes.length > 4000000)
                        throw Error('O extrato excede 4 MB.');
                    let raw = '';
                    for (let i = 0; i < bytes.length; i += 8192)
                        raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
                    v.file_base64 = btoa(raw);
                    delete v.content;
                }
                if (form.path === 'product-import') {
                    const file = v.productCSV;
                    if (!file)
                        throw Error('Selecione um arquivo CSV.');
                    v.content = await file.text();
                    delete v.productCSV;
                }
                return v;
            }
            // A remoção e a inclusão de linhas não emitem um evento input.
            Vue.watch(() => s.form?.path === 'draft-batches/preview' ? JSON.stringify(s.values.ids) : '', () => { s.preview = null; });
            async function submit(confirm = false) {
                if (confirm && !s.preview)
                    return;
                await guarded(async () => {
                    const form = s.form;
                    const body = await payload();
                    const path = form.path === 'product-import'
                        ? 'product-csv'
                        : form.path.endsWith('/preview') && confirm
                            ? form.path.replace('/preview', '/confirm')
                            : form.path;
                    const res = await call('/' + path + (s.edit ? '/' + s.edit : ''), body, s.edit ? 'PUT' : 'POST');
                    if (form.path.endsWith('/preview') && !confirm) {
                        s.preview = res;
                        return;
                    }
                    s.notice =
                        res.stage === 'aguardando_fatura'
                            ? 'Fatura enviada à ponte. Após a confirmação do CRM, use o mesmo título para emitir.'
                            : res.eligible
                                ? 'Seleção disponível para venda.'
                                : form.path === 'products' ? 'Produto salvo.'
                                    : form.path === 'lists' ? 'Lista salva.'
                                        : form.path === 'deliveries' ? 'Conferência registrada.'
                                            : 'Operação registrada.';
                    if (form.path === 'deliveries')
                        s.student = body.student_id;
                    s.form = null;
                    s.preview = null;
                    await reload();
                });
            }
            async function reserveDemand(row) {
                if (!await startForm(actions.stockRequests[0]))
                    return;
                Object.assign(s.values, row.data, { kind: 'requisição', request_id: row.id });
                set('requests', [...s.stock.requests, row]);
                initialDialog = dialogValues();
            }
            function records() {
                let rows = [];
                switch (props.page) {
                    case 'products':
                        return s.products;
                    case 'supplyLists':
                        return s.lists;
                    case 'finInvoices':
                        return (s.data.invoices || []).filter((v) => v.kind === 'invoice');
                    case 'finPay':
                    case 'finReceive':
                        return (s.data.titles || []).filter((v) => v.side === (props.page === 'finPay' ? 'pagar' : 'receber'));
                    case 'finCash':
                        return s.data.entries || [];
                    case 'finMatch':
                        return s.lines;
                    case 'finRules':
                        return s.data.recurrences || [];
                    case 'stockPlaces':
                        return s.stock.locations || [];
                    case 'stockCount':
                        return s.stock.inventories || [];
                    case 'stockRequests':
                        return s.stock.requests || [];
                    case 'stockLedger':
                        return s.stock.movements || [];
                    default:
                        return rows;
                }
            }
            const readable = (r) => r.name || r.label || r.description || r.memo || r.data?.description || r.reference || r.kind;
            const resultLabel = (r) => states[r.status || r.state] || r.status || r.state || '';
            const financeColumns = {
                finReceive: ['Lançamento', 'Vencimento', 'Valor', 'Saldo a receber', 'Situação'],
                finPay: ['Lançamento', 'Vencimento', 'Valor', 'Saldo a pagar', 'Situação'],
                finInvoices: ['Fatura', 'Competência', 'Valor total', 'Parcelas', 'Situação'],
                finRules: ['Recorrência', 'Próximo ciclo', 'Intervalo', 'Situação'],
                finCash: ['Movimento', 'Data', 'Conta', 'Valor'],
                finMatch: ['Histórico', 'Data', 'Valor', 'Sugestões', 'Situação'],
            };
            const financeDay = (value) => value?.match(/^\d{4}-\d{2}-\d{2}/) ? value.slice(0, 10).split('-').reverse().join('/') : value || '—';
            const financeAmount = (value) => value == null ? '—' : money(value);
            const accountName = (id) => (s.data.accounts || []).find((a) => a.id === id)?.name || '—';
            function financeCells(r) {
                const label = readable(r) || '—';
                switch (props.page) {
                    case 'finReceive':
                    case 'finPay': return [label, financeDay(r.due), financeAmount(r.amount), financeAmount(r.balance), resultLabel(r) || '—'];
                    case 'finInvoices': return [label, financeDay(r.data?.competence), financeAmount(r.data?.total), String(r.data?.installments ?? '—'), resultLabel(r) || '—'];
                    case 'finRules': return [label, financeDay(r.data?.next), r.data?.interval ? r.data.interval + ' mês(es)' : '—', resultLabel(r) || '—'];
                    case 'finCash': return [label, financeDay(r.day), accountName(r.account_id), financeAmount(r.amount)];
                    case 'finMatch': return [label, financeDay(r.day), financeAmount(r.amount), (r.suggestions || []).map((v) => v.ref + ' ' + money(v.amount)).join(' · ') || '—', resultLabel(r) || '—'];
                    default: return [];
                }
            }
            const listSearch = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
            // Same list vocabulary and controls as Cadastro Único, without changing the ledger or its scopes.
            const materialPages = {
                products: 'Descrição, código ou código de barras', supplyLists: 'Nome da lista, público ou período',
                supplyDesk: 'Material ou lista do aluno', stockPlaces: 'Nome do local, prateleira, produto ou lote',
                stockRequests: 'Material, local, lote, situação ou setor', stockLedger: 'Material, operação, local, lote ou motivo',
                stockCount: 'Material, local, lote ou situação', stockReports: 'Material, local ou lote',
            };
            const available = Vue.computed(() => {
                const forms = formList();
                if (props.page === 'stockPlaces')
                    return [...forms.filter(v => v.path === 'locations'), ...forms.filter(v => v.path !== 'locations')];
                return forms;
            });
            const columns = {
                products: ['Material', 'Código', 'Código de barras', 'Categoria', 'Situação', 'Uso'],
                supplyLists: ['Lista', 'Público', 'Ano letivo', 'Período', 'Situação'],
                stockPlaces: ['Local', 'Prateleira', 'Responsáveis'],
                balances: ['Material', 'Local', 'Lote', 'Físico', 'Reservado', 'Disponível'],
                stockRequests: ['Material', 'Local', 'Lote', 'Quantidade solicitada', 'Setor', 'Situação'],
                demands: ['Solicitação docente', 'Local', 'Quantidade', 'Motivo'],
                stockLedger: ['Material', 'Data', 'Operação', 'Local', 'Lote', 'Variação física', 'Saldo anterior', 'Saldo final', 'Motivo'],
                stockCount: ['Material', 'Local', 'Lote', 'Saldo na contagem', 'Contado', 'Diferença', 'Situação'],
            };
            const formatQty = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
            const quantity = (n) => n == null ? '—' : formatQty.format(n / 1000);
            const nameMaps = Vue.computed(() => {
                const locations = new Map((s.stock.locations || []).map((r) => [r.id, r.name]));
                const products = new Map(choices('produtos').map((r) => [r.id, r.name]));
                for (const r of s.stock.movements || [])
                    if (r.data?.description)
                        products.set(r.product_id, r.data.description);
                return { locations, products };
            });
            function materialCells(key, r) {
                const d = r.data || {}, a = r.audience || {}, place = nameMaps.value.locations.get(r.location_id || d.location_id) || '—';
                const name = r.name || d.description || r.description || '—', lot = r.lot || d.lot || '—', status = resultLabel(r) || '—';
                switch (key) {
                    case 'products': return [name, r.code || '—', r.specs?.barcode || '—', r.specs?.category || '—', r.active ? 'Ativo' : 'Inativo', r.for_sale ? 'Disponível para venda' : 'Uso interno'];
                    case 'supplyLists': return [name, [a.kind, a.name].filter(Boolean).join(': ') || '—', a.year || '—', d.period || '—', status];
                    case 'stockPlaces': return [name, d.shelf || '—', d.managers?.length ? d.managers.length + ' vinculado(s)' : 'Sem restrição por responsável'];
                    case 'balances': return [nameMaps.value.products.get(r.product_id) || 'Produto ' + r.product_id, place, lot, quantity(r.physical), quantity(r.reserved), quantity(r.available)];
                    case 'demands': return [name, place, d.quantity ?? '—', d.reason || '—'];
                    case 'stockRequests': return [name, place, lot, quantity(d.requested), d.sector || '—', status];
                    case 'stockCount': return [name, place, lot, quantity(d.before), quantity(d.counted), quantity(d.counted - d.before), status];
                    case 'stockLedger': return [name, financeDay(r.created_at), r.kind, place, lot, quantity(r.delta), quantity(r.before), quantity(r.after), d.reason || '—'];
                    default: return [];
                }
            }
            const materialGroups = Vue.computed(() => {
                const key = props.page, query = listSearch(s.materialQuery);
                function group(section, title, rows) {
                    const entries = rows.map(row => ({ row, cells: materialCells(section, row) }))
                        .filter(({ row, cells }) => (section !== 'supplyLists' || !s.audienceFilter || row.audience?.kind === s.audienceFilter)
                        && (!query || listSearch(cells.join(' ')).includes(query)));
                    return { section, title, entries, headers: columns[section], total: rows.length };
                }
                if (!materialPages[key] || key === 'supplyDesk')
                    return [];
                const balance = () => group('balances', 'Saldos por material e local', s.stock.balances || []);
                if (key === 'stockReports')
                    return [s.reportView === 'kardex' ? group('stockLedger', 'Histórico do Kardex', s.stock.movements || []) : balance()];
                const main = group(key, PigeOperations.pages[key], records());
                if (key === 'stockPlaces')
                    return [main, balance()];
                if (key === 'stockRequests')
                    return [main, group('demands', 'Solicitações docentes pendentes', s.stock.demands || [])];
                return [main];
            });
            const materialTotal = () => materialGroups.value.reduce((n, g) => n + g.entries.length, 0);
            const checklistResults = Vue.computed(() => {
                const q = listSearch(s.materialQuery);
                return s.checklists.map(l => ({ ...l, items: (l.items || []).filter((i) => !q || listSearch(l.name + ' ' + i.description).includes(q)) })).filter(l => l.items.length);
            });
            function materialForm(path, row, kind) {
                const form = actions[props.page]?.find(f => f.path === path);
                if (!form || !can(form.permission))
                    return;
                return guarded(async () => {
                    if (!await startForm(form))
                        return;
                    if (path === 'stock-movements')
                        Object.assign(s.values, { kind, request_id: row.id, product_id: row.data.product_id, location_id: row.data.location_id, lot: row.data.lot });
                    else
                        s.values.id = row.id;
                    initialDialog = dialogValues();
                });
            }
            async function searchReceptionStudent() {
                s.student = '';
                s.checklists = [];
                s.materialQuery = '';
                set('deliveries', []);
                await lookup('alunos', s.studentQuery);
            }
            async function switchReceptionStudent() {
                s.checklists = [];
                set('deliveries', []);
                s.materialQuery = '';
                await reload();
            }
            function resetMaterialFilters() {
                s.materialQuery = '';
                s.audienceFilter = '';
                if (props.page === 'products') {
                    s.filter = '';
                    s.category = '';
                    s.activeFilter = '';
                    s.saleFilter = '';
                    return guarded(reload);
                }
                if (props.page === 'stockReports') {
                    s.product = '';
                    s.place = '';
                    s.movementKind = '';
                    s.lot = '';
                    s.classId = '';
                    s.student = '';
                    s.service = '';
                    return guarded(reload);
                }
            }
            const financeOptions = Vue.computed(() => Array.from(new Set(records().map(resultLabel).filter(Boolean))).sort());
            const financeRows = Vue.computed(() => {
                const query = listSearch(s.financeQuery);
                return records().filter(r => (!s.financeFilter || (props.page === 'finCash' ? r.account_id : resultLabel(r)) === s.financeFilter) &&
                    (!query || listSearch(financeCells(r).join(' ')).includes(query)));
            });
            Vue.watch(() => [s.filter, s.financeQuery, s.financeFilter, s.category, s.saleFilter, s.activeFilter,
                s.materialQuery, s.audienceFilter, s.studentQuery], () => { s.notice = ''; });
            const dashboardTotals = () => {
                const titles = (s.data.titles || []);
                const total = (test) => titles.filter(test).reduce((n, r) => n + (r.balance ?? 0), 0);
                const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date());
                return [
                    { label: 'Saldo a receber', value: total(r => r.side === 'receber'), icon: 'billing' },
                    { label: 'Saldo a pagar', value: total(r => r.side === 'pagar'), icon: 'records' },
                    { label: 'Recebíveis pendentes com vencimento passado', value: total(r => r.side === 'receber' && (r.status === 'overdue' || r.status === 'partial' && r.due < today)), icon: 'clock' },
                    { label: 'Saldo das contas acessíveis', value: (s.data.accounts || []).reduce((n, r) => n + (r.balance ?? 0), 0), icon: 'bank' },
                ];
            };
            async function download(path, filename) {
                await guarded(() => props.download(base + path, filename));
            }
            Vue.onMounted(() => guarded(async () => {
                await reload();
                if (props.page === 'supplyDesk')
                    await lookup('alunos');
                if (['finReports', 'stockReports'].includes(props.page))
                    await Promise.all(['pessoas', 'alunos', 'unidades', 'turmas', 'produtos'].map((k) => lookup(k)));
            }));
            return {
                s,
                pages: PigeOperations.pages,
                reserveDemand,
                formList,
                can,
                reload, selectStatementAccount,
                guarded,
                startForm, financeAction, expensesForReview,
                submit,
                choices,
                sections, showSection, submitForm, catalogPager, financeOptions, resetReport,
                publishList,
                lookup: filterChoices,
                materialPages, available, materialCells, materialGroups, materialTotal, checklistResults, quantity, materialForm, resetMaterialFilters, searchReceptionStudent, switchReceptionStudent,
                records, financeColumns, financeCells, financeRows, financeDay, financeAmount, accountName, dashboardTotals,
                readable,
                resultLabel,
                money,
                getReport, switchReport, titleReport, supportsAccount, supportsDetails, reportRows, reportTotal, reportRecords, reportCell,
                reportQuery,
                stockQuery,
                quickProduct,
                dialogTarget,
                dialogDirty,
                dialogTitle,
                closeDialog,
                openDetail,
                submitLabel,
                download,
                editProduct: actions.products[0],
            };
        },
    };
})(PigeOperations || (PigeOperations = {}));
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
var PigeUI;
(function (PigeUI) {
    const protocolLabels = {
        sources: { manager: 'Gestão escolar', family: 'Portal do aluno e responsável', teacher: 'Portal do professor' },
        categories: { secretaria: 'Secretaria', pedagogico: 'Pedagógico', financeiro: 'Financeiro', tecnico: 'Suporte técnico' },
        channels: { portal: 'Portal', email: 'E-mail', whatsapp: 'WhatsApp' },
        events: { created: 'Protocolo aberto', updated: 'Protocolo atualizado', note: 'Nota interna', message: 'Mensagem', reply: 'Resposta da equipe' },
    };
    const text = (value) => value === null || value === undefined ? '' : String(value);
    const statusLabels = { legacy_import: 'Portabilidade', active: 'Ativo', archived: 'Arquivado', draft: 'Rascunho', suspended: 'Suspenso', transferred: 'Transferido', cancelled: 'Cancelado', completed: 'Concluído', pending: 'Pendente', received: 'Recebido', validated: 'Validado', rejected: 'Rejeitado', expired: 'Vencido', waived: 'Dispensado', open: 'Aberto', in_progress: 'Em atendimento', waiting: 'Aguardando', closed: 'Fechado', admin: 'Administrador', direction: 'Direção', coordination: 'Coordenação', finance: 'Financeiro', secretary: 'Secretaria', teacher: 'Professor', student: 'Aluno', guardian: 'Responsável', viewer: 'Consulta', leave: 'Afastado', inactive: 'Inativo', clt: 'CLT', public: 'Serviço público', temporary: 'Temporário', substitute: 'Substituto', intern: 'Estágio', outsourced: 'Terceirizado', other: 'Outro' };
    const searchText = (value) => text(value).trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const menuTerms = {
        stockLedger: 'kardex cardex movimentações de estoque', supplyDesk: 'entrega recebimento materiais aluno',
        supplyLists: 'lista escolar material', banking: 'boletos pix cobranças', workshopAgenda: 'chamada frequência',
        email: 'parâmetros smtp contas', community: 'avisos comunicados', 'community/site': 'página inicial modelos',
        academic: 'turma turno serie unidade ano letivo', online: 'inscricao pre matricula processo campanha',
        enrollments: 'matricula rematricula transferencia', contracts: 'contrato modelo documento emitir word',
        'pending-signatures': 'assinar assinatura', students: 'aluno ficha', guardians: 'responsavel familiar',
    };
    const catalogLabels = { 'units': 'Unidades', 'academic-years': 'Anos letivos', 'grades': 'Séries e etapas', 'shifts': 'Turnos', 'class-groups': 'Turmas', 'document-types': 'Tipos de documento' };
    const registryPages = ['people', 'students', 'teachers', 'employees', 'guardians', 'suppliers', 'providers', 'customers', 'partners'];
    const businessTypes = { suppliers: { code: 'supplier', singular: 'fornecedor', category: 'Categoria de fornecimento' }, providers: { code: 'service_provider', singular: 'prestador de serviços', category: 'Especialidade / serviço' }, customers: { code: 'customer', singular: 'cliente', category: 'Categoria do cliente' }, partners: { code: 'partner', singular: 'sócio', category: 'Vínculo societário' } };
    const workshopPages = Object.keys(PigeWorkshops.managerViews);
    const pageLabels = { ...PigeOperations.pages, assistant: 'Assistente · IA', ...Object.fromEntries(workshopPages.map(page => [page, page === 'workshops' ? 'Cadastros de atividades' : PigeWorkshops.managerViews[page].label])), educacenso: 'Educacenso', diagnostics: 'Diagnóstico', online: 'Inscrições online', banking: 'Cobranças', integrations: 'Bancária', connect: 'WhatsApp', email: 'E-mail', webmail: 'E-mail', dashboard: 'Visão geral', help: 'Guia de uso', people: 'Cadastro único', students: 'Alunos', teachers: 'Professores', employees: 'Funcionários', guardians: 'Pais e responsáveis', suppliers: 'Fornecedores', providers: 'Prestadores de serviços', customers: 'Clientes', partners: 'Sócios', academic: 'Estrutura acadêmica', diary: 'Diário Escolar', enrollments: 'Matrículas', documents: 'Pendências documentais', contracts: 'Modelos e contratos', protocols: 'Protocolos', community: 'Notícias e eventos', 'community/site': 'Site da escola', certificate: 'Certificados A1', 'pending-signatures': 'Assinaturas pendentes', 'signature-review': 'Conferência de assinaturas', reports: 'Relatórios', settings: 'Instituição', users: 'Usuários e acessos', audit: 'Auditoria', 'legacy-import': 'Portabilidade de dados' };
    const financeNav = [
        { page: 'finOverview', icon: 'balance' }, { page: 'banking', icon: 'billing' },
        { page: 'finReceive', icon: 'pay-in' }, { page: 'finInvoices', icon: 'invoice' },
        { page: 'finRules', icon: 'repeat' }, { page: 'finPay', icon: 'pay-out' },
        { page: 'finCash', icon: 'cash' }, { page: 'finMatch', icon: 'reconcile' },
        { page: 'finReports', icon: 'pie' }, { page: 'finSettings', icon: 'sliders' },
    ];
    const financePages = financeNav.map(item => item.page);
    const materialPages = ['supplyLists', 'supplyDesk'];
    const stockPages = ['stockPlaces', 'stockRequests', 'stockLedger', 'stockCount', 'stockReports'];
    const tabIconAliases = {
        supplyLists: 'checklist', supplyDesk: 'reception',
        stockPlaces: 'places', stockRequests: 'request', stockLedger: 'ledger', stockCount: 'inventory', stockReports: 'stock-summary',
        workshops: 'catalog', workshopOffers: 'offer', workshopRecords: 'registration', workshopAgenda: 'calendar',
        integrations: 'bank', connect: 'whatsapp',
        ...Object.fromEntries(financeNav.map(({ page, icon }) => [page, icon])),
        help: 'academic', enrollments: 'enrollment', contracts: 'contract',
        'pending-signatures': 'clock', 'signature-review': 'signed', community: 'bell', 'community/site': 'website',
        settings: 'school', users: 'access', 'legacy-import': 'portability',
    };
    const tabIcon = (key) => tabIconAliases[key] || key;
    const integrationPages = ['connect', 'email', 'integrations', 'educacenso'];
    const administrationPages = ['diagnostics', 'audit', 'legacy-import', 'assistant'];
    const documentPages = ['documents', 'contracts', 'pending-signatures', 'signature-review'];
    const configurationPages = ['certificate'];
    const navigationGroups = [
        [[...registryPages, 'products'], 'Cadastros'], [materialPages, 'Materiais'], [stockPages, 'Estoque'],
        [financePages, 'Financeiro'], [integrationPages, 'Integrações'], [administrationPages, 'Administração do sistema'],
        [configurationPages, 'Configurações'], [workshopPages, 'Secretaria / Atividades'], [documentPages, 'Documentos'],
        [['settings', 'users'], 'Instituição'], [['community', 'community/site'], 'Publicidade'],
    ];
    const pageGroup = (page) => navigationGroups.find(([pages]) => pages.includes(page))?.[1] || 'Secretaria';
    const supportAreas = [{ value: 'online_enrollment', label: 'Matrícula online' }, { value: 'student_portal', label: 'Portal do aluno' }, { value: 'teacher_portal', label: 'Portal do professor' }, { value: 'guardian_portal', label: 'Portal dos responsáveis' }, { value: 'news', label: 'Notícias e eventos' }, { value: 'login', label: 'Tela de login' }, { value: 'internal', label: 'Aplicação interna' }];
    const blankSupport = () => ({ id: '', school_id: '', enabled: false, enabled_areas: ['online_enrollment'], base_url: '', position: 'left', widget_type: 'expanded_bubble', launcher_title: 'Atendimento', launcher_tooltip: 'Abrir Conversa', token_configured: false, version: 1 });
    const institutionTabs = [{ id: 'general', label: 'Dados da escola' }, { id: 'identity', label: 'Identidade visual' }, { id: 'security', label: 'Segurança' }, { id: 'support', label: 'Atendimento' }];
    const catalogDescriptions = { 'units': 'Locais de atendimento da escola', 'academic-years': 'Calendário e períodos de matrícula', 'grades': 'Etapas e séries oferecidas', 'shifts': 'Horários de funcionamento', 'class-groups': 'Turmas, capacidade e ocupação', 'document-types': 'Documentos exigidos dos alunos' };
    const blankModal = () => ({ kind: '', title: '', fields: [], form: {}, target: null, action: '', error: '' });
    const sidebarStorageKey = 'pige-sidebar-collapsed';
    function savedSidebarPreference() {
        try {
            return localStorage.getItem(sidebarStorageKey) === 'true';
        }
        catch {
            return false;
        }
    }
    const taskState = Vue.reactive({ pages: [], active: 'dashboard', home: 'dashboard', paused: false,
        sidebarCollapsed: savedSidebarPreference() });
    const rail = PigeSidebarRail.use(() => taskState.sidebarCollapsed);
    function toggleSidebar() {
        rail.close();
        taskState.sidebarCollapsed = !taskState.sidebarCollapsed;
        try {
            localStorage.setItem(sidebarStorageKey, String(taskState.sidebarCollapsed));
        }
        catch { /* A preferência permanece nesta sessão se o navegador restringir o armazenamento. */ }
    }
    function sidebarRail() { return rail.enabled(); }
    const guideSelection = Vue.reactive({ topic: 'navigation' });
    const walkthroughs = [
        { id: 'navigation', title: 'Organizar o menu e as guias', image: 'navegacao',
            steps: ['No computador, selecione Recolher menu lateral. Aponte para o ícone de um grupo ou clique nele para ver as opções ao lado da barra. No gestor, abra Cadastros e escolha Alunos. Para voltar a ver todos os nomes na barra, use Expandir menu lateral.',
                'Pelo teclado, use Tab até o ícone do grupo, pressione a seta para a direita e percorra as opções com as setas para cima e para baixo. Esc fecha o painel e devolve o foco ao ícone. Com o mouse, você também pode clicar fora para fechar.',
                'No Portal do Aluno e Responsável, procure as atividades em Acompanhamento escolar → Atividades. No Portal do Professor, abra Rotina docente → Minha programação para consultar a agenda. Cada acesso mostra as rotinas liberadas pela escola.',
                'Em Buscar no menu, digite o nome de uma área ou tarefa. No celular, toque em Abrir menu para pesquisar. Use Fechar menu para voltar ao conteúdo sem sair da guia atual.',
                'Selecione o nome de uma guia para retomar a tarefa. O × ao lado do nome fecha essa guia. Para manter só a inicial, dê um duplo clique em Visão geral ou use Fechar outras guias.',
                'Ao ver o aviso, escolha Voltar se precisar salvar algo. Para descartar os rascunhos das guias que serão fechadas e manter a inicial, confirme em Fechar outras guias.'],
            alt: 'Menu do gestor recolhido, com o painel Cadastros aberto e a opção Alunos ao lado dos ícones.',
            caption: 'Gestor da escola de demonstração com o grupo Cadastros aberto. Selecione Alunos no painel para abrir a lista.' },
        { id: 'dashboard', page: 'dashboard', title: 'Acompanhar a rotina da escola', image: 'visao-geral',
            steps: ['Confira os quatro indicadores da instituição ativa. Use Inscrições para abrir a fila da Secretaria ou Contratos para preparar os documentos.',
                'Em Matrículas recentes, selecione o aluno para abrir a matrícula ou use Ver todas para consultar a lista.',
                'Em O que precisa de atenção?, abra a fila de documentos, protocolos ou turmas.'],
            alt: 'Visão geral com os quatro indicadores da escola, matrículas recentes e acompanhamento da Secretaria.',
            caption: 'Os atalhos de cadastro, matrícula e acompanhamento respeitam o acesso do operador.' },
        { id: 'users', page: 'users', title: 'Criar o acesso ao portal', image: 'usuarios',
            steps: ['Cadastre a pessoa em Alunos, Professores ou Pais e responsáveis. Na ficha do aluno, use Responsáveis para registrar os vínculos legal e financeiro que se aplicam àquela pessoa.',
                'Abra Gerenciar acesso ao portal na ficha ou entre em Usuários e acessos e escolha + Criar usuário. Confira o e-mail que receberá o convite, o Perfil base e a Pessoa vinculada.',
                'Para o perfil Professor, marque as Rotinas do Portal do Professor que a pessoa poderá usar. Para liberar E-mail institucional, vincule também a caixa pessoal da escola. Para uma caixa nova, marque Criar uma caixa de e-mail institucional.',
                'Selecione Salvar acesso e confira a situação do convite na lista. O professor define a senha no Portal do Professor. Alunos e responsáveis fazem isso no Portal do Aluno e Responsável.',
                'Se o primeiro acesso estiver pendente, use Reenviar convite e oriente a pessoa a abrir a mensagem mais recente. Quem já ativou a conta pode escolher Esqueci minha senha no próprio portal. Você também pode usar Enviar recuperação de senha na lista de usuários.'],
            alt: 'Formulário Criar usuário com perfil Professor e uma pessoa fictícia selecionada em Pessoa vinculada.',
            caption: 'O perfil define as permissões. A pessoa vinculada identifica de quem são a ficha e as atribuições.' },
        { id: 'census-individual', page: 'educacenso', title: 'Conferir a declaração de um aluno no Educacenso', image: 'educacenso-individual',
            steps: ['Abra Educacenso e confira a instituição e o ambiente. Em Dados a declarar, escolha a etapa, o ano letivo e a data de referência. Em Abrangência, selecione Um aluno.',
                'Busque pelo nome ou número de matrícula. Confira o aluno e a turma antes de selecionar o vínculo. Use Validar prévia e, depois de conferir o resultado, Guardar rascunho.',
                'No rascunho, Editar dados permite ajustar o nome, o código Inep e a data de nascimento na etapa Matrícula Inicial ou a situação na etapa Situação do Aluno. Informe o motivo e salve. Baixar ficha do aluno gera o PDF da revisão salva. O ajuste preserva o cadastro escolar.',
                'Para consultar as alterações, abra o Histórico no mesmo ambiente. O diagnóstico JSON de uma revisão conserva os dados daquela versão. O envio oficial ao INEP é uma etapa externa.'],
            alt: 'Rascunho de treinamento do Educacenso com uma matrícula selecionada e opções de revisão da declaração.',
            caption: 'Confira o ano, a data de referência e a matrícula antes de ajustar os dados da declaração.' },
        { id: 'diary', page: 'diary', title: 'Preparar a turma para o diário do professor', image: 'diario',
            steps: ['No Diário Escolar, abra Configuração. Cadastre o componente curricular e os períodos letivos da escola.',
                'Em Abrir diário ou vincular professor, escolha a turma e o componente. Selecione uma atribuição existente ou pesquise um professor cadastrado.',
                'Use Abrir diário. Se o diário já existir, confira a pessoa selecionada e use Salvar vínculo docente. Para o professor lançar as aulas e a frequência, confira também se a rotina Diário de classe está liberada em Usuários e acessos.'],
            alt: 'Configuração do diário mostrando turma, componente e uma professora fictícia selecionada para a atribuição.',
            caption: 'A mesma pessoa vinculada ao login do professor precisa estar atribuída a esta turma e componente.' },
        { id: 'teacher', page: 'diary', title: 'Fazer chamada e planejar uma aula no Portal do Professor', image: 'professor',
            steps: ['Entre no Portal do Professor e localize a turma e o componente em Minhas turmas. Se a turma estiver ausente, peça à coordenação que confira a pessoa, a turma e o componente vinculados. Se faltar a rotina Diário de classe no menu, peça ao gestor que confira o acesso docente.',
                'Escolha Planejar aula para registrar o planejamento da turma. Use Abrir diário para selecionar a aula e conferir seu conteúdo.',
                'Em Fazer chamada, selecione a aula e registre a frequência de cada aluno. Confira os lançamentos antes de salvar. Se sua turma aparece e falta um desses atalhos, peça ao gestor que confira as permissões de lançamento do seu perfil.'],
            alt: 'Portal do Professor com a turma atribuída e os botões Abrir diário, Fazer chamada e Planejar aula para Ciências.',
            caption: 'Os atalhos abrem a atividade na turma e no componente do professor.' },
        { id: 'family', title: 'Orientar a família sobre atividades e cobranças', image: 'portal-aluno',
            steps: ['Na Visão geral, confira a turma e o ano letivo. Quem acompanha mais de um aluno deve escolher o dependente antes de consultar as atividades.',
                'Em Atividades recentes, abra o título para ler o material. Use Baixar para imprimir para obter o PDF. Ver todas as atividades abre a lista completa.',
                'Para consultar uma cobrança, o responsável com vínculo financeiro ativo escolhe o aluno e abre Financeiro. Confira descrição, vencimento, valor e situação.',
                'Se você for o pagador e houver um documento disponível, escolha Consultar documentos da cobrança. No Asaas, abra a fatura ou o boleto disponível, ou copie o Pix. Na integração com o CRM, copie o Pix, a linha digitável ou o código de barras que aparecer.'],
            alt: 'Visão geral de um aluno fictício do 3º Ano A, com os botões Consultar boletim e Ver atividades e uma lista de atividades recentes.',
            caption: 'O painel reúne materiais da turma e atividades individuais do aluno selecionado.' },
        { id: 'protocols', page: 'protocols', title: 'Abrir e responder um protocolo nos portais', image: 'atendimento',
            steps: ['No portal do professor, aluno ou responsável, entre em Atendimento e escolha Novo protocolo. No portal da família, selecione antes o aluno a que o pedido se refere.',
                'Escolha a categoria, escreva o assunto e a mensagem e, se necessário, anexe um PDF, JPG ou PNG. Em Abrir protocolo, o sistema registra o pedido e gera um número que começa com PRO-.',
                'No gestor, abra Protocolos e localize o número. Em Ver atendimento, escolha Responder ao solicitante para enviar uma mensagem ao portal. Use Adicionar nota interna para registrar algo restrito à equipe.',
                'O solicitante abre o assunto em Meus protocolos para ler o Histórico do protocolo. Enquanto estiver aberto para respostas, pode escrever em Sua resposta e escolher Enviar resposta.',
                'A preferência por e-mail ou WhatsApp, quando disponível, envia avisos de atualização. Em Avisos de novos protocolos abertos pela escola, o titular também pode escolher como receber a primeira mensagem da Secretaria.',
                'Para registrar uma resposta no histórico, escreva no portal. Se escolher o chat, use Copiar número do protocolo e cole a referência na conversa. No WhatsApp, o atalho já prepara uma mensagem com esse número.'],
            alt: 'Protocolo fictício com três mensagens entre a escola e o responsável, um anexo, o formulário de resposta e a preferência de avisos.',
            caption: 'O histórico identifica quem escreveu cada mensagem e permite baixar os anexos daquela conversa.' },
        { id: 'bulletin', title: 'Ler e imprimir o boletim escolar', image: 'boletim-aluno',
            steps: ['Na Visão geral, escolha Consultar boletim. No menu, o aluno também pode abrir Minha vida escolar. Para o responsável com acesso acadêmico, a opção se chama Vida acadêmica.',
                'Confira o nome, a turma e o ano. Se houver mais de uma matrícula, use Matrícula para escolher. O filtro Período e turma permite consultar um fechamento por vez quando houver mais de um.',
                'Leia a nota ou o conceito de cada componente e a frequência do mesmo período. Não publicado indica que o período ainda não foi publicado. Não apurada indica que a frequência ainda não pôde ser calculada.',
                'Para imprimir, escolha Baixar boletim PDF e abra o arquivo. Essa via reúne todos os resultados publicados da matrícula, inclusive ao filtrar a tela. Quando a escola emitir uma via oficial com certificado A1, escolha a revisão em Vias oficiais assinadas.'],
            alt: 'Boletim fictício em grade integrada com cinco componentes, quatro bimestres, notas, conceitos, frequência e parecer de Arte.',
            caption: 'No exemplo, Arte usa conceitos. As outras disciplinas usam notas e o quarto bimestre aguarda publicação.' },
        { id: 'online', page: 'online', title: 'Abrir e acompanhar a matrícula online', image: 'matricula-online',
            steps: ['Abra Inscrições online, selecione Processos e link público e use + Novo processo. Informe ano letivo, turmas e datas. Confira os termos para as famílias.',
                'Marque Publicar processo no portal quando a escola quiser receber inscrições. Confira a oferta e o prazo antes de compartilhar o link. A escola pode deixar a cobrança desativada. Para cobrar a inscrição, configure a conta bancária, o valor e a modalidade Pix ou boleto.',
                'Em Inscrições recebidas, abra o protocolo enviado pela família, confira os documentos e vínculos e registre a decisão. Após a aprovação, confira as pendências antes de efetivar a matrícula.'],
            alt: 'Painel de processos de matrícula online com o nome, as datas e as ações de uma campanha de exemplo.',
            caption: 'Uma campanha publicada e dentro do prazo oferece as turmas disponíveis para as famílias.' },
        { id: 'enrollments', page: 'enrollments', title: 'Conferir e efetivar uma matrícula', image: 'matricula',
            steps: ['Em Matrículas, use + Nova matrícula ou abra a ficha de um aluno e escolha + Matricular aluno.',
                'Selecione aluno, turma, data e tipo de entrada. Se houver pagador, confira se a pessoa escolhida tem vínculo financeiro com esse aluno.',
                'Leia o Resumo da matrícula. Salvar rascunho permite continuar depois, com a vaga disponível. Efetivar matrícula confirma a vaga após validar a capacidade e as exigências da escola.'],
            alt: 'Resumo da matrícula com aluno fictício, turma e situação da vaga antes de salvar.',
            caption: 'O resumo reúne os dados que a Secretaria deve verificar antes da efetivação.' },
    ];
    const assistantStatus = Vue.reactive({
        school: '', user: '', value: { enabled: false, can_configure: false, configured: false, version: null },
    });
    let assistantStatusRequest = 0;
    const desks = new Map();
    const shell = document.querySelector('#app');
    let parking;
    let primaryDesk;
    let currentDesk;
    function moveDesk(target, node) {
        if (node.isConnected && typeof target.moveBefore === 'function')
            target.moveBefore(node, null);
        else
            target.appendChild(node);
    }
    let portalRequestNumber = 0;
    let menuScroll = 0;
    function rememberMenu(desk) {
        const menu = desk.node.querySelector('.sidebar-scroll[role="region"]');
        if (menu)
            menuScroll = menu.scrollTop;
    }
    function restoreMenu(desk) {
        const menu = desk.node.querySelector('.sidebar-scroll[role="region"]');
        if (menu)
            menu.scrollTop = menuScroll;
    }
    function activateDesk(desk) {
        if (!shell || desk === currentDesk)
            return;
        rail.close();
        currentDesk.context.operator.open = false;
        desk.context.operator.open = false;
        rememberMenu(currentDesk);
        currentDesk.scroll = currentDesk.node.querySelector('main')?.scrollTop || 0;
        currentDesk.context.state.menuOpen = false;
        moveDesk(parking, currentDesk.node);
        moveDesk(shell, desk.node);
        currentDesk = desk;
        taskState.active = desk.context.state.page;
        taskState.paused = false;
        desk.node.querySelectorAll('[data-task-paused]').forEach(el => el.removeAttribute('data-task-paused'));
        history.replaceState({}, '', '#/' + taskState.active);
        void Vue.nextTick(() => {
            if (currentDesk !== desk)
                return;
            const tab = desk.node.querySelector('[data-work-tab][aria-selected="true"]');
            tab?.focus({ preventScroll: true });
            tab?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            restoreMenu(desk);
            const main = desk.node.querySelector('main');
            if (main)
                main.scrollTop = desk.scroll;
        });
    }
    function removeDesk(key) {
        const desk = desks.get(key);
        if (!desk || desk === primaryDesk)
            return;
        desk.context.dispose();
        desk.app.unmount();
        desk.node.remove();
        desks.delete(key);
        taskState.pages = taskState.pages.filter(page => page !== key);
    }
    function resetDesks() {
        PigePortalTabs.cancelClose();
        if (!shell || !primaryDesk)
            return;
        activateDesk(primaryDesk);
        for (const key of [...desks.keys()])
            removeDesk(key);
        desks.clear();
        taskState.pages = [];
        taskState.paused = false;
        primaryDesk.changed.clear();
        primaryDesk.node.querySelectorAll('[data-task-paused]').forEach(el => el.removeAttribute('data-task-paused'));
    }
    function pinHome(page) {
        if (!primaryDesk)
            return;
        taskState.home = page;
        taskState.active = page;
        taskState.pages = [page];
        desks.set(page, primaryDesk);
    }
    async function openDesk(page, portalTarget) {
        if (!currentDesk.context.pageAllowed(page) || currentDesk.context.state.schoolLoading)
            return;
        const existing = desks.get(page);
        if (existing) {
            if (portalTarget) {
                if (existing.node.querySelector('.users-workspace[aria-busy="true"]')) {
                    currentDesk.context.state.error = 'Aguarde a operação em Usuários e acessos antes de abrir outro cadastro.';
                    return;
                }
                const origin = currentDesk;
                if (hasDraft(existing) && !await PigeDialogs.confirm('A edição em Usuários e acessos será descartada para abrir a ficha de ' + portalTarget.name + '.', { title: 'Abrir outro cadastro?', confirmLabel: 'Descartar e abrir', cancelLabel: 'Continuar editando', destructive: true }))
                    return;
                if (currentDesk !== origin || desks.get(page) !== existing || origin.context.state.schoolId !== portalTarget.schoolId ||
                    !origin.context.pageAllowed(page) || deskBusy(existing))
                    return;
                existing.changed.clear();
                existing.context.state.portalTarget = portalTarget;
            }
            const returning = existing !== currentDesk;
            activateDesk(existing);
            existing.context.state.menuOpen = false;
            if (returning && page === 'dashboard')
                await existing.context.safe(existing.context.loadPage);
            return;
        }
        const desk = mountDesk(page, primaryDesk.context, portalTarget);
        desks.set(page, desk);
        taskState.pages.push(page);
        activateDesk(desk);
        await desk.context.safe(desk.context.loadPage);
    }
    function fieldValue(field) {
        if (field instanceof HTMLInputElement && (field.type === 'checkbox' || field.type === 'radio'))
            return String(field.checked);
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)
            return field.value;
        return field.textContent || '';
    }
    function hasDraft(desk) {
        for (const field of desk.changed) {
            if (!desk.node.contains(field) || desk.initial.get(field) === fieldValue(field))
                desk.changed.delete(field);
        }
        return desk.changed.size > 0 || Boolean(desk.node.querySelector('[data-workspace-dirty="true"]')) ||
            Boolean(desk.context.state.modal.kind && desk.context.modalDirty()) || desk.context.contractDirty() ||
            (desk.context.state.page === 'webmail' && PigeEmail.hasUnsavedWork());
    }
    function deskBusy(desk) {
        return desk.context.state.busy || Boolean(desk.node.querySelector('[aria-busy="true"]'));
    }
    async function closeDesk(page) {
        const desk = desks.get(page);
        if (!desk || desk === primaryDesk)
            return;
        if (deskBusy(desk)) {
            await PigeDialogs.alert('Aguarde o término da operação nesta guia antes de fechá-la.', { title: 'Operação em andamento' });
            return;
        }
        if ((hasDraft(desk) || desk.context.state.modal.kind) && !await PigeDialogs.confirm('As alterações ainda não salvas em ' + pageLabels[page] + ' serão descartadas.', { title: 'Fechar esta guia?', confirmLabel: 'Fechar guia', cancelLabel: 'Voltar', destructive: true }))
            return;
        if (desks.get(page) !== desk || deskBusy(desk))
            return;
        if (desk === currentDesk)
            activateDesk(primaryDesk);
        removeDesk(page);
        await Vue.nextTick();
        currentDesk.node.querySelector('[data-work-tab][aria-selected="true"]')?.focus({ preventScroll: true });
    }
    async function confirmWorkspaceExit(title, confirmLabel) {
        const origin = currentDesk, school = origin.context.state.schoolId;
        const open = [...desks.values()];
        if (open.some(deskBusy)) {
            await PigeDialogs.alert('Aguarde o término das operações nas guias abertas antes de continuar.', { title: 'Operação em andamento' });
            return false;
        }
        const drafts = open.filter(hasDraft);
        if (drafts.length && !await PigeDialogs.confirm('Há alterações ainda não salvas em ' + drafts.map(desk => pageLabels[desk.context.state.page]).join(', ') + '. Ao continuar, essas alterações serão descartadas.', { title, confirmLabel, cancelLabel: 'Voltar', destructive: true }))
            return false;
        return currentDesk === origin && currentDesk.context.state.schoolId === school && open.length === desks.size &&
            open.every(desk => desks.get(desk.context.state.page) === desk && !deskBusy(desk));
    }
    async function closeOtherDesks() {
        const others = [...desks.entries()].filter(([, desk]) => desk !== primaryDesk);
        if (!others.length)
            return;
        if (others.some(([, desk]) => deskBusy(desk))) {
            await PigeDialogs.alert('Aguarde o término das operações em andamento para fechar as guias.', { title: 'Operação em andamento' });
            return;
        }
        const drafts = others.filter(([, desk]) => hasDraft(desk) || desk.context.state.modal.kind ||
            (desk.context.state.page === 'webmail' && PigeEmail.hasUnsavedWork()));
        const home = pageLabels[taskState.home];
        if (!await PigePortalTabs.confirmClose(home, drafts.map(([key]) => pageLabels[key])))
            return;
        if (others.some(([key, desk]) => desks.get(key) !== desk || deskBusy(desk)))
            return;
        activateDesk(primaryDesk);
        for (const [key] of others)
            removeDesk(key);
        void Vue.nextTick(() => primaryDesk.node.querySelector('[data-work-tab][aria-selected="true"]')?.focus({ preventScroll: true }));
    }
    // Cada guia possui sua própria barra. Ao ativar a inicial, o segundo clique
    // pode chegar a outro nó, sem que o navegador gere o evento dblclick.
    let homeClickAcrossDesks = null;
    function selectWorkspaceTab(page, event) {
        const previous = homeClickAcrossDesks;
        homeClickAcrossDesks = null;
        if (page === taskState.home && event.detail === 1) {
            if (taskState.active === page && previous && event.timeStamp - previous.time < 500 &&
                Math.abs(event.clientX - previous.x) < 5 && Math.abs(event.clientY - previous.y) < 5) {
                closeOtherDesks();
                return;
            }
            if (taskState.active !== page)
                homeClickAcrossDesks = { time: event.timeStamp, x: event.clientX, y: event.clientY };
        }
        void currentDesk.context.navigate(page);
    }
    function resumeForm() {
        currentDesk.node.querySelectorAll('[data-task-paused]').forEach(el => el.removeAttribute('data-task-paused'));
        taskState.paused = false;
    }
    function scrollTabs(event, direction) {
        const rail = event.currentTarget.parentElement?.querySelector('.work-tabs-list');
        if (rail)
            rail.scrollBy({ left: direction * Math.max(140, rail.clientWidth * .7), behavior: 'smooth' });
    }
    function keyTabs(event) {
        const index = taskState.pages.indexOf(taskState.active);
        const count = taskState.pages.length;
        const to = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : event.key === 'ArrowRight' ? (index + 1) % count : event.key === 'ArrowLeft' ? (index + count - 1) % count : -1;
        if (to >= 0) {
            event.preventDefault();
            void openDesk(taskState.pages[to]);
        }
    }
    function createDesk(dialogHost) {
        const operator = Vue.reactive({ open: false });
        const dossier = PigeDossier.create();
        const state = Vue.reactive({
            guideSelection,
            guideChoices() {
                return walkthroughs.filter(item => (item.id !== 'dashboard' || !isProfileRole()) && (!item.page || (pageAllowed(item.page) && (item.id !== 'diary' || can('diary.configure')))));
            },
            currentGuide() {
                return state.guideChoices().find(item => item.id === guideSelection.topic) || walkthroughs[0];
            },
            embeddingProbe: { busy: false, message: '', frame_policy: '', x_frame_options: '' },
            portalTarget: null, websiteRequest: 0, workshopCampaignRequest: 0, assistSource: '', institutionTab: 'general', adminMenuOpen: false, archiveFilter: 'active', schoolLoading: false, documentsOpen: true, workshopsOpen: false, configurationOpen: false, financeOpen: false, materialsOpen: false, stockOpen: false, publicityOpen: false,
            lifecycleTarget: null,
            academicFilter: { year: '', unit: '', grade: '', shift: '' },
            listFiltersOpen: false,
            menuQuery: '', menuMatches: [],
            emailAvailable: false, certificateAlerts: [],
            sogoStarting: false, sogoError: '', sogoFallback: false,
            webmailDefault: 'sogo',
            webmailOverride: 'inherit',
            ready: false, configured: true, embedded: window.self !== window.top, online: navigator.onLine, loginBusy: false, busy: false, loading: false,
            error: '', success: '', menuOpen: false, loginPasswordVisible: false, registryFiltersOpen: false, user: null, userPhotoUrl: '', profilePhotoPreview: '', cameraTarget: '', captureName: '', personPhotoRemoved: false, personPhotoViewer: false,
            schools: [], schoolId: '', page: 'dashboard', q: '', pageNumber: 1, total: 0,
            rows: [], dashboard: {}, catalogs: {}, catalog: 'class-groups',
            recordOrientation: '', personRecord: null, recordTab: 'general', recordArchived: false, familyBusy: false,
            selectedStudent: null, studentTab: 'cadastro', contractEnrollmentId: '', contractReviewIssuedId: '', profileContext: {}, studentDocs: { items: [], checklist: [], issued: [] }, history: [],
            studentChoices: [], personChoices: [], studentSearchQuery: '', studentSearchBusy: false, studentSearchMessage: 'Digite ao menos 2 caracteres para pesquisar.', personSearchQuery: '', personSearchBusy: false, personSearchMessage: 'Digite ao menos 2 caracteres para pesquisar.', photoUrls: {}, companies: [], reportClass: '', reportRows: [],
            supportHub: blankSupport(),
            personTypeQuery: '', cadastresOpen: true, integrationsOpen: true, emailStatus: 'idle', registryFilter: { type_code: '', entity_kind: '', active: '' }, modalSection: 'identification', modalInitial: '', reuseTarget: '',
            modal: blankModal(), login: { email: '', password: '' }, setup: { token: '', admin_name: '', admin_email: '', admin_password: '', company_name: '', company_document: '', school_name: '', unit_name: 'Unidade principal', academic_year: new Date().getFullYear() },
            filters: { status: '', academic_year_id: '', class_group_id: '', document_type_id: '', document_status: '', overdue: false, source: '', category: '' },
            pendencySummary: { truncated: false, total_documents: 0, scanned_students: 0, total_students: 0 },
            studentProtocols: [], studentProtocolTotal: 0,
            canInstall: false, updateAvailable: false,
            legacyImport: { busy: false, backupName: '', mediaName: '', confirmation: '', error: '', preview: null, result: null, runs: [] },
        });
        let selectedFile = null;
        let legacyBackupFile = null;
        let legacyMediaFile = null;
        let identityFiles = {};
        let webmailPreferenceCache = null;
        let sogoFrameAttempt = 0;
        let sequence = 0;
        let confirmingEnrollment = false;
        let loadedSchoolId = '';
        let schoolSequence = 0;
        let personSearchSequence = 0, studentSearchSequence = 0;
        let personSearchTimer = 0, studentSearchTimer = 0;
        let installEvent = null;
        let waitingWorker = null;
        let updateRequested = false;
        const photoDownloadLimit = 4;
        const photoPending = new Map();
        const photoRetryAfter = new Map();
        const photoWaiters = [];
        let activePhotoDownloads = 0, photoEpoch = 0;
        // Pesquisa só as rotas que o menu desta escola já ofereceu ao operador, inclusive em grupos recolhidos.
        function searchMenu(event) {
            const field = event.currentTarget;
            state.menuQuery = field.value;
            const terms = searchText(field.value).split(/\s+/).filter(Boolean);
            const links = field.closest('.sidebar-scroll')?.querySelectorAll('nav:not(.menu-results) a[href^="#/"]');
            state.menuMatches = !terms.length ? [] : Array.from(links || []).flatMap(link => {
                const key = link.getAttribute('href').slice(2);
                const caption = link.textContent?.trim() || pageLabels[key];
                const group = link.closest('.nav-group')?.querySelector('.nav-group-toggle')?.getAttribute('aria-label') || '';
                const label = searchText([caption, group, menuTerms[key]].join(' '));
                return pageAllowed(key) && terms.every(t => label.includes(t)) ? [{ key, caption }] : [];
            });
        }
        function clearMenu() { state.menuQuery = ''; state.menuMatches = []; }
        function resetFilters() { state.listFiltersOpen = false; state.filters = { status: '', academic_year_id: '', class_group_id: '', document_type_id: '', document_status: '', overdue: false, source: '', category: '' }; }
        function filteredClasses() { return options('class-groups').filter(o => !state.filters.academic_year_id || state.catalogs['class-groups']?.find(c => c.id === o.value)?.academic_year_id === state.filters.academic_year_id); }
        function filterQuery() {
            const query = new URLSearchParams();
            const keys = state.page === 'protocols' ? ['status', 'overdue', 'source', 'category'] : state.page === 'documents' ? ['academic_year_id', 'class_group_id', 'document_type_id', 'document_status'] : ['status', 'academic_year_id', 'class_group_id'];
            for (const key of keys) {
                const value = state.filters[key];
                if (value)
                    query.set(key, text(value));
            }
            return query.toString();
        }
        async function clearFilters() { resetFilters(); state.q = ''; await search(); }
        async function yearChanged() { state.filters.class_group_id = ''; await search(); }
        function base() { return '/schools/' + state.schoolId; }
        function can(permission) { return Boolean(state.user?.permissions.includes(permission)); }
        function assistantAllowed() { return !isProfileRole() && (can('enrollments.read') || can('documents.read') || (can('banking.read') && can('banking.write'))); }
        function assistantVisible() { return Boolean(state.user && state.schoolId); }
        function updateAssistantStatus(value) {
            if (assistantStatus.school === state.schoolId && assistantStatus.user === state.user?.id)
                assistantStatus.value = value;
        }
        async function refreshAssistantStatus() {
            const token = ++assistantStatusRequest, sid = state.schoolId, user = state.user?.id ?? '';
            if (assistantStatus.school !== sid || assistantStatus.user !== user) {
                assistantStatus.school = sid;
                assistantStatus.user = user;
                assistantStatus.value = { enabled: false, can_configure: false, configured: false, version: null };
            }
            if (!sid || !user || !assistantAllowed())
                return;
            try {
                const value = await PigeAPI.request(base() + '/assistant/status');
                if (token === assistantStatusRequest && sid === state.schoolId && user === state.user?.id)
                    updateAssistantStatus(value);
            }
            catch {
                if (token === assistantStatusRequest && sid === state.schoolId && user === state.user?.id)
                    updateAssistantStatus({ enabled: false, can_configure: false, configured: false, version: null });
            }
        }
        function pageAllowed(page) {
            if (page === 'webmail')
                return Boolean(state.user);
            if (page === 'email')
                return Boolean(state.user && (state.user.role === 'admin' || state.emailAvailable));
            if (isProfileRole())
                return page === 'dashboard' || page === 'help' || page === 'community' || (page === 'diary' && can('diary.read'));
            if (page === 'community/site')
                return can('schools.manage');
            if (page === 'assistant')
                return adminTool('assistant');
            if (administrationPages.includes(page))
                return adminTool(page);
            if (page === 'dashboard')
                return can('dashboard.read');
            if (page === 'diary')
                return can('diary.read');
            if (workshopPages.some(key => key === page))
                return can('workshops.read') &&
                    (page !== 'workshopRecords' || can('workshops.enroll') || can('workshops.bill'));
            if (page === 'online')
                return can('admissions.read');
            if (page in PigeOperations.pages)
                return can(PigeOperations.permission(page));
            if (page === 'banking')
                return can('banking.read') || can('asaas.reports.read') || can('asaas.monitor.read');
            if (page === 'contracts' || page === 'pending-signatures')
                return can('documents.read');
            if (page === 'signature-review')
                return can('documents.validate');
            if (page === 'certificate' || page === 'settings')
                return can('schools.manage');
            if (page === 'users')
                return can('users.manage');
            if (page === 'documents')
                return can('documents.read');
            if (page === 'reports')
                return can('reports.read');
            if (page === 'academic')
                return can('academic.read');
            if (page === 'enrollments')
                return can('enrollments.read');
            if (page === 'protocols')
                return can('protocols.read');
            if (registryPages.includes(page))
                return can('people.read');
            if (page === 'connect')
                return can('connect.manage');
            if (page === 'educacenso')
                return can('educacenso.manage');
            if (page === 'integrations')
                return can('integrations.manage');
            return true;
        }
        function adminTool(page) {
            const flags = state.user?.admin_tools;
            if (page === 'legacy-import')
                return state.user?.role === 'admin' || flags?.portability === true;
            if (state.user?.role !== 'admin')
                return false;
            if (page === 'assistant')
                return can('integrations.manage');
            return page === 'diagnostics' ? flags?.diagnostics !== false : page === 'audit' && flags?.audit !== false;
        }
        function lifecycleResource() { return state.page === 'academic' ? state.catalog : ['students', 'teachers', 'employees'].includes(state.page) ? state.page : 'persons'; }
        function manageRecord(row) { state.lifecycleTarget = { resource: lifecycleResource(), id: row.id }; }
        async function lifecycleCompleted(result) { state.lifecycleTarget = null; state.selectedStudent = null; state.success = result.message; await safe(async () => { await loadCatalogs(); await loadPage(); }); }
        async function loadPersonalTools() {
            const sid = state.schoolId;
            state.emailAvailable = false;
            state.certificateAlerts = [];
            await Promise.all([
                PigeAPI.request(base() + '/email/account').then(value => { if (state.schoolId === sid)
                    state.emailAvailable = value.available === true || value.can_reconcile === true; }).catch(() => { }),
                can('schools.manage') ? PigeAPI.request(base() + '/signing-certificate/alerts').then(value => { if (state.schoolId === sid)
                    state.certificateAlerts = value.items || []; }).catch(() => { }) : Promise.resolve(),
            ]);
        }
        // Os registros arquivados vêm de outra consulta. Nunca misturar esses registros com opções de cadastro.
        let archiveRows = [];
        function applyAcademicFilters() {
            const rows = state.archiveFilter === 'active' ? (state.catalogs[state.catalog] || []) : archiveRows;
            state.rows = filterAcademic(rows);
            state.total = state.rows.length;
        }
        function clearAcademicFilters() {
            state.academicFilter = { year: '', unit: '', grade: '', shift: '' };
            state.q = '';
            applyAcademicFilters();
        }
        function missingCatalogs() {
            const sources = ['units', 'academic-years', 'grades', 'shifts'];
            return sources.filter(key => !state.catalogs[key]?.some(row => key === 'academic-years' ? row.status === 'active' : row.active));
        }
        function filterAcademic(rows) {
            const term = searchText(state.q), f = state.academicFilter;
            return rows.filter(row => (!term || searchText(row.name).includes(term)) && (state.catalog !== 'class-groups' || (!f.year || row.academic_year_id === f.year) && (!f.unit || row.unit_id === f.unit) && (!f.grade || row.grade_id === f.grade) && (!f.shift || row.shift_id === f.shift)));
        }
        function contractDirty() { return (state.page === 'contracts' && PigeContracts.hasUnsavedChanges()) || (state.page === 'online' && PigeExpansion.hasUnsavedChanges()); }
        function isProfileRole() { return ['teacher', 'student', 'guardian'].includes(text(state.user?.role)); }
        function school() { return state.schools.find(s => s.id === state.schoolId); }
        function enrollmentLabel(value) {
            const names = { active: 'Ativa', suspended: 'Suspensa', transferred: 'Transferida', cancelled: 'Cancelada', completed: 'Concluída' };
            return names[text(value)] || label(value);
        }
        function label(value) { const key = text(value); return statusLabels[key] || key || '—'; }
        function date(value) { const v = text(value); return v ? new Intl.DateTimeFormat('pt-BR', { timeZone: v.length === 10 ? 'UTC' : 'America/Bahia' }).format(new Date(v.length === 10 ? v + 'T12:00:00Z' : v)) : '—'; }
        function cpf(value) { const v = text(value); return v.length === 11 ? `***.${v.slice(3, 6)}.${v.slice(6, 9)}-**` : 'Não informado'; }
        function initials(value) { return text(value).split(' ').filter(Boolean).slice(0, 2).map(v => v[0]).join('').toUpperCase(); }
        function getName(list, id) { return text(state.catalogs[list]?.find(x => x.id === id)?.name) || '—'; }
        function options(list) { return (state.catalogs[list] || []).map(x => ({ value: x.id, label: text(x.name) + (list === 'class-groups' ? ' · ' + getName('academic-years', x.academic_year_id) + ' · ' + getName('shifts', x.shift_id) : '') })); }
        function field(key, caption, type = 'text', required = false, opts, wide = false) { return { key, label: caption, type, required, options: opts, wide }; }
        const studentFieldKeys = ['enrollment_details', 'previous_school', 'nis', 'sus_card', 'inep_code', 'health_plan', 'allergies', 'medications', 'health_notes', 'special_needs', 'authorized_transport', 'student_notes'];
        const personTypeLabels = {
            student: 'Aluno', teacher: 'Professor', collaborator: 'Colaborador', employee: 'Funcionário',
            parent: 'Pai / mãe', mother: 'Mãe', father: 'Pai', guardian: 'Responsável',
            financial_responsible: 'Responsável financeiro', legal_responsible: 'Responsável legal',
            staff: 'Equipe / administrativo', supplier: 'Fornecedor', service_provider: 'Prestador de serviços', customer: 'Cliente', partner: 'Sócio', other: 'Outro'
        };
        function personTypeLabel(value) { const code = text(value); return personTypeLabels[code] || code.replace(/_/g, ' ').replace(/^./, letter => letter.toUpperCase()); }
        function personTypeOptions(extra = []) {
            const codes = Array.from(new Set([...Object.keys(personTypeLabels), ...extra]));
            return codes.map(value => ({ value, label: personTypeLabel(value) }));
        }
        const canonicalTypes = { parent: 'guardian', mother: 'guardian', father: 'guardian', financial_responsible: 'guardian', legal_responsible: 'guardian', collaborator: 'employee', staff: 'employee' };
        const quickTypes = ['student', 'teacher', 'employee', 'guardian', 'supplier', 'service_provider', 'customer', 'partner', 'other'];
        function selectedPersonTypes() { return Array.from(new Set(personTypesFrom(state.modal.form).map(t => canonicalTypes[t] || t))); }
        function lockedPersonType(type) { const primary = state.modal.kind.split('-')[0]; if (['student', 'teacher', 'employee', 'guardian'].includes(primary) && type === primary)
            return true; if (type === 'guardian' && dossier.state.rows.some(r => r.direction === 'student' && r.active && !r.local))
            return true; return selectedPersonTypes().includes(type) && Boolean(dossier.state.profiles[type]); }
        function togglePersonType(type) { if (lockedPersonType(type) || state.busy || dossier.state.loading)
            return; const types = personTypesFrom(state.modal.form); state.modal.form.person_types = selectedPersonTypes().includes(type) ? types.filter(t => (canonicalTypes[t] || t) !== type) : [...types, type]; state.personTypeQuery = ''; }
        function availablePersonTypes() { const selected = selectedPersonTypes(); return quickTypes.filter(t => !selected.includes(t) && personTypeLabel(t).toLocaleLowerCase('pt-BR').includes(state.personTypeQuery.toLocaleLowerCase('pt-BR')) && (state.modal.form.entity_kind !== 'organization' || ['supplier', 'service_provider', 'customer', 'partner', 'other'].includes(t))); }
        function familyRelevant() { return dossier.eligible(state.modal.kind) && state.modal.form.entity_kind !== 'organization' && (selectedPersonTypes().some(t => ['student', 'guardian'].includes(t)) || dossier.state.rows.length > 0); }
        function personFields(extraTypes = []) {
            return [
                field('entity_kind', 'Natureza da pessoa', 'select', true, [{ value: 'individual', label: 'Pessoa física' }, { value: 'organization', label: 'Pessoa jurídica' }]),
                field('cnpj', 'CNPJ'), field('trade_name', 'Nome fantasia'), field('state_registration', 'Inscrição estadual'), field('municipal_registration', 'Inscrição municipal'),
                field('registration_status', 'Situação cadastral CNPJ'), field('opened_on', 'Data de abertura'), field('legal_nature', 'Natureza jurídica'), field('main_activity', 'Atividade principal'),
                field('person_types', 'Tipos de pessoa', 'multiselect', false, personTypeOptions(extraTypes), true),
                field('name', 'Nome completo', 'text', true), field('social_name', 'Nome social'), field('cpf', 'CPF'), field('birth_date', 'Data de nascimento', 'date'),
                field('birth_certificate', 'Certidão / registro de nascimento'), field('birth_city', 'Cidade de nascimento'), field('birth_state', 'UF de nascimento'),
                field('nationality', 'Nacionalidade'), field('sex', 'Sexo', 'select', false, [{ value: 'female', label: 'Feminino' }, { value: 'male', label: 'Masculino' }, { value: 'intersex', label: 'Intersexo' }, { value: 'not_informed', label: 'Não informado' }]),
                field('gender', 'Identidade de gênero'), field('race_color', 'Raça / cor', 'select', false, [{ value: 'branca', label: 'Branca' }, { value: 'preta', label: 'Preta' }, { value: 'parda', label: 'Parda' }, { value: 'amarela', label: 'Amarela' }, { value: 'indigena', label: 'Indígena' }, { value: 'not_declared', label: 'Não declarada' }, { value: 'not_informed', label: 'Não informado' }]),
                field('marital_status', 'Estado civil', 'select', false, [{ value: 'single', label: 'Solteiro(a)' }, { value: 'married', label: 'Casado(a)' }, { value: 'divorced', label: 'Divorciado(a)' }, { value: 'widowed', label: 'Viúvo(a)' }, { value: 'not_informed', label: 'Não informado' }]),
                field('rg', 'RG / documento de identidade'), field('rg_issuer', 'Órgão expedidor'), field('rg_state', 'UF do RG'), field('rg_issued_on', 'Data de expedição', 'date'),
                field('mother_name', 'Nome da mãe'), field('father_name', 'Nome do pai'), field('phone', 'Telefone / WhatsApp'), field('phone_secondary', 'Telefone secundário'), field('email', 'E-mail', 'email'),
                field('postal_code', 'CEP'), field('street', 'Logradouro'), field('address_number', 'Número'), field('address_complement', 'Complemento'), field('district', 'Bairro'), field('city', 'Cidade'), field('state', 'UF'), field('country', 'País'),
                field('address', 'Endereço livre / referência', 'text', false, undefined, true), field('occupation', 'Profissão'), field('employer', 'Empresa / empregador'), field('education', 'Escolaridade'),
                field('emergency_contact_name', 'Contato de emergência'), field('emergency_contact_phone', 'Telefone de emergência'), field('active', 'Cadastro ativo', 'checkbox'),
                field('photo', 'Foto da pessoa (PNG ou JPEG)', 'photo', false, undefined, true), field('notes', 'Observações administrativas', 'textarea', false, undefined, true)
            ];
        }
        function studentFields() {
            return [
                field('enrollment_details', 'Informações da ficha de matrícula', 'enrollment-details', false, undefined, true),
                field('previous_school', 'Escola anterior'), field('nis', 'NIS / PIS'), field('sus_card', 'Cartão SUS'), field('inep_code', 'Código INEP'),
                field('health_plan', 'Plano de saúde'), field('allergies', 'Alergias', 'textarea', false, undefined, true), field('medications', 'Medicamentos de uso contínuo', 'textarea', false, undefined, true),
                field('health_notes', 'Informações de saúde', 'textarea', false, undefined, true), field('special_needs', 'Necessidades específicas', 'textarea', false, undefined, true),
                field('authorized_transport', 'Transporte autorizado'), field('student_notes', 'Observações pedagógicas / administrativas', 'textarea', false, undefined, true)
            ];
        }
        const employmentTypes = [{ value: 'clt', label: 'CLT' }, { value: 'public', label: 'Serviço público' }, { value: 'temporary', label: 'Temporário' }, { value: 'substitute', label: 'Substituto' }, { value: 'intern', label: 'Estágio' }, { value: 'outsourced', label: 'Terceirizado' }, { value: 'other', label: 'Outro' }];
        const employmentStatuses = [{ value: 'active', label: 'Ativo' }, { value: 'leave', label: 'Afastado' }, { value: 'inactive', label: 'Inativo' }];
        const teacherProfileKeys = ['registration_number', 'professional_registration', 'employment_type', 'employment_status', 'admission_date', 'termination_date', 'inep_code', 'education_institution', 'degree_course', 'specialization', 'teaching_areas', 'workload_hours', 'profile_notes'];
        const employeeProfileKeys = ['employee_number', 'employment_type', 'employment_status', 'admission_date', 'termination_date', 'department', 'job_title', 'work_schedule', 'supervisor_name', 'profile_notes'];
        function teacherFields() {
            return [
                field('registration_number', 'Matrícula funcional'), field('professional_registration', 'Registro profissional / conselho'),
                field('employment_type', 'Vínculo de trabalho', 'select', true, employmentTypes), field('employment_status', 'Situação funcional', 'select', true, employmentStatuses),
                field('admission_date', 'Data de admissão', 'date'), field('termination_date', 'Data de desligamento', 'date'), field('inep_code', 'Código INEP do docente'),
                field('education_institution', 'Instituição de formação'), field('degree_course', 'Curso / licenciatura'), field('specialization', 'Especializações / pós-graduação', 'textarea', false, undefined, true),
                field('teaching_areas', 'Áreas, componentes e etapas de atuação', 'textarea', false, undefined, true), field('workload_hours', 'Carga horária semanal', 'number'),
                field('profile_notes', 'Observações funcionais', 'textarea', false, undefined, true)
            ];
        }
        function employeeFields() {
            return [
                field('employee_number', 'Matrícula funcional'), field('employment_type', 'Vínculo de trabalho', 'select', true, employmentTypes),
                field('employment_status', 'Situação funcional', 'select', true, employmentStatuses), field('admission_date', 'Data de admissão', 'date'), field('termination_date', 'Data de desligamento', 'date'),
                field('department', 'Setor / departamento'), field('job_title', 'Cargo / função'), field('work_schedule', 'Jornada / horário de trabalho'), field('supervisor_name', 'Gestor / responsável'),
                field('profile_notes', 'Observações funcionais', 'textarea', false, undefined, true)
            ];
        }
        function photoFileId(row) { return text(row?.photo_file_id); }
        function clearPhotos() {
            photoEpoch++;
            photoRetryAfter.clear();
            for (const url of Object.values(state.photoUrls))
                URL.revokeObjectURL(url);
            state.photoUrls = {};
        }
        async function acquirePhotoSlot() {
            if (activePhotoDownloads < photoDownloadLimit) {
                activePhotoDownloads++;
                return;
            }
            await new Promise(resolve => photoWaiters.push(resolve));
        }
        function releasePhotoSlot() {
            const next = photoWaiters.shift();
            if (next)
                next();
            else
                activePhotoDownloads--;
        }
        async function hydratePhoto(row) {
            const id = photoFileId(row);
            if (!id || state.photoUrls[id])
                return;
            const schoolId = state.schoolId, epoch = photoEpoch, key = epoch + ':' + id;
            if ((photoRetryAfter.get(key) || 0) > Date.now())
                return;
            const pending = photoPending.get(key);
            if (pending)
                return pending;
            const task = (async () => {
                await acquirePhotoSlot();
                try {
                    if (epoch !== photoEpoch || schoolId !== state.schoolId || state.photoUrls[id])
                        return;
                    const url = await PigeAPI.objectUrl('/schools/' + schoolId + '/files/' + id + '/download');
                    if (epoch === photoEpoch && schoolId === state.schoolId)
                        state.photoUrls[id] = url;
                    else
                        URL.revokeObjectURL(url);
                }
                catch {
                    if (epoch === photoEpoch)
                        photoRetryAfter.set(key, Date.now() + 30000);
                }
                finally {
                    releasePhotoSlot();
                }
            })();
            photoPending.set(key, task);
            try {
                await task;
            }
            finally {
                photoPending.delete(key);
            }
        }
        function photoSrc(row) { const id = photoFileId(row); if (id && !state.photoUrls[id])
            void hydratePhoto(row); return id ? state.photoUrls[id] || '' : ''; }
        async function hydratePhotos(rows) { await Promise.all(rows.map(row => hydratePhoto(row))); }
        function catalogFields(kind) {
            if (kind === 'academic-years')
                return [field('name', 'Nome do ano letivo', 'text', true), field('starts_on', 'Data inicial', 'date', true), field('ends_on', 'Data final', 'date', true), field('status', 'Situação', 'select', true, [{ value: 'active', label: 'Ativo' }, { value: 'closed', label: 'Fechado' }])];
            if (kind === 'class-groups')
                return [field('name', 'Nome da turma', 'text', true), field('unit_id', 'Unidade', 'select', true, options('units')), field('academic_year_id', 'Ano letivo', 'select', true, options('academic-years')), field('grade_id', 'Série / etapa', 'select', true, options('grades')), field('shift_id', 'Turno', 'select', true, options('shifts')), field('capacity', 'Capacidade', 'number', true), field('active', 'Turma ativa', 'checkbox')];
            if (kind === 'document-types')
                return [field('name', 'Nome do documento', 'text', true), field('grade_id', 'Aplicável à série (vazio = todas)', 'select', false, options('grades')), field('required', 'Obrigatório para matrícula', 'checkbox'), field('active', 'Ativo', 'checkbox')];
            if (kind === 'shifts')
                return [field('name', 'Nome do turno', 'text', true), field('entry_time', 'Entrada das aulas', 'time'), field('exit_time', 'Saída das aulas', 'time'), field('active', 'Ativo', 'checkbox')];
            if (kind === 'grades')
                return [field('name', 'Nome da série / etapa', 'text', true), field('level', 'Nível de ensino', 'text', true), field('active', 'Ativo', 'checkbox')];
            return [field('name', 'Nome', 'text', true), field('active', 'Ativo', 'checkbox')];
        }
        function notify(error) { if (error?.name === 'AbortError')
            return; state.error = error instanceof Error ? error.message : String(error); }
        async function safe(action) { const scope = schoolSequence; state.error = ''; try {
            await action();
        }
        catch (error) {
            if (scope === schoolSequence)
                notify(error);
        } }
        function canonicalPage(page) { return page === 'signatures' ? 'pending-signatures' : page; }
        function currentSupportArea() { return state.user?.role === 'teacher' ? 'teacher_portal' : state.user?.role === 'student' ? 'student_portal' : state.user?.role === 'guardian' ? 'guardian_portal' : 'internal'; }
        function refreshSupport() { if (state.user && state.schoolId)
            void PigeSupport.load(state.schoolId, currentSupportArea(), state.user.id);
        else
            void PigeSupport.load(undefined, 'login'); }
        function supportAreaLabels() { return supportAreas.filter(area => Array.isArray(state.supportHub.enabled_areas) && state.supportHub.enabled_areas.includes(area.value)).map(area => area.label).join(', ') || 'Nenhuma área selecionada'; }
        function landingPage() { if (state.user?.role === 'finance' && pageAllowed('banking'))
            return 'banking'; return ['dashboard', 'people', 'enrollments', 'diary', 'documents', 'reports', 'users', 'banking', 'help'].find(pageAllowed) || 'help'; }
        async function academicPrepared() {
            state.archiveFilter = 'active';
            await setCatalog('class-groups');
        }
        async function importedDataChanged() { await safe(async () => { await loadCatalogs(); state.success = 'Importação concluída. Cadastros atualizados para consulta.'; }); }
        async function refreshAccess() {
            const sid = state.schoolId;
            const user = await PigeAPI.request('/auth/me');
            if (sid !== state.schoolId || openProfilePortal(user.role))
                return;
            rail.close();
            state.user = user;
            await refreshAssistantStatus();
            if (shell && !primaryDesk.context.pageAllowed(taskState.home)) {
                resetDesks();
                primaryDesk.context.state.page = primaryDesk.context.landingPage();
                pinHome(primaryDesk.context.state.page);
                history.replaceState({}, '', '#/' + taskState.home);
                await primaryDesk.context.loadPage();
            }
            if (shell) {
                for (const page of [...desks.keys()]) {
                    if (pageAllowed(page))
                        continue;
                    if (desks.get(page) === currentDesk)
                        activateDesk(primaryDesk);
                    removeDesk(page);
                }
            }
            else if (!pageAllowed(state.page)) {
                state.page = landingPage();
                history.replaceState({}, '', '#/' + state.page);
                await loadPage();
            }
            void loadPersonalTools();
        }
        function openProfilePortal(role) {
            const path = ['teacher', 'instructor'].includes(role) ? '/professor' : role === 'student' || role === 'guardian' ? '/family' : '';
            if (!path)
                return false;
            window.location.replace(path);
            return true;
        }
        async function initialize() {
            await PigeInstitution.load();
            await safe(async () => {
                const info = typeof PigeInstitution.state.configured === 'boolean' ? { configured: PigeInstitution.state.configured } : await PigeAPI.request('/setup/status');
                state.configured = info.configured;
                if ('version' in info)
                    PigeInstitution.state.app_version = String(info.version);
                if (info.configured) {
                    try {
                        const session = await PigeAPI.refresh();
                        if (openProfilePortal(session.user.role))
                            return;
                        state.user = session.user;
                        state.ready = true;
                        await loadShell();
                        void loadMyPhoto();
                    }
                    catch {
                        state.user = null;
                    }
                }
            });
            state.ready = true;
            refreshSupport();
        }
        async function login() {
            state.loginBusy = true;
            state.error = '';
            state.loginPasswordVisible = false;
            try {
                const result = await PigeAPI.request('/auth/login', { method: 'POST', headers: { 'X-Pige-Login-Surface': 'management' }, body: JSON.stringify(state.login) });
                state.login.password = '';
                if (result.portal_path === '/professor' || result.portal_path === '/family') {
                    window.location.replace(result.portal_path);
                    return;
                }
                if (!await PigeMFA.accept(result))
                    await afterMFA(result);
            }
            catch (error) {
                notify(error);
            }
            finally {
                state.loginBusy = false;
            }
        }
        async function afterMFA(result) {
            const session = result;
            if (openProfilePortal(session.user.role))
                return;
            PigeAPI.useSession(session);
            const origin = currentDesk?.context.state ?? state;
            if (origin.modal.kind === 'mfa-manage' && state.user?.id === session.user.id && session.user.school_ids.includes(state.schoolId)) {
                // A sessão foi renovada no perfil. Confira as permissões da escola antes de retomar a guia.
                await refreshAccess();
                origin.modal = blankModal();
                return;
            }
            state.user = session.user;
            state.modal = blankModal();
            await loadShell();
            void loadMyPhoto();
        }
        async function manageMFA() { if (state.modal.kind && modalDirty()) {
            state.modal.error = 'Salve ou cancele a edição do perfil antes de alterar o 2FA.';
            return;
        } openModal('mfa-manage', 'Segurança da minha conta', []); await PigeMFA.manage(); }
        async function editMFAPolicy() { await safe(async () => { const cfg = await PigeAPI.request('/institution/mfa'); if (!cfg.own_enabled) {
            state.error = 'Ative primeiro seu 2FA em Meu perfil → Segurança. Depois defina a obrigatoriedade para a instituição.';
            return;
        } openModal('mfa-policy', 'Política de autenticação em duas etapas', [field('required', 'Exigir 2FA de todos os usuários e contas do portal', 'checkbox'), field('current_password', 'Sua senha atual', 'password', true), field('code', 'Código do seu autenticador ou de recuperação', 'text', true)], { required: Boolean(cfg.required) }, cfg); }); }
        async function configure() {
            state.loginBusy = true;
            state.error = '';
            try {
                const { token, ...data } = state.setup;
                const payload = { ...data, company_name: setupCompany.name, company_document: setupCompany.document, company_details: setupCompany };
                await PigeAPI.request('/setup', { method: 'POST', headers: { 'X-Setup-Token': token }, body: JSON.stringify(payload) });
                state.configured = true;
                await PigeInstitution.load();
                state.login.email = data.admin_email;
                state.setup.admin_password = '';
                state.setup.token = '';
                state.success = 'Instalação concluída. Entre com seu usuário.';
            }
            catch (error) {
                notify(error);
            }
            finally {
                state.loginBusy = false;
            }
        }
        async function loadShell() {
            state.institutionTab = 'general';
            loadedSchoolId = '';
            state.schoolLoading = true;
            PigeAPI.setActiveSchool('');
            try {
                state.schools = await PigeAPI.request('/schools');
            }
            catch (error) {
                state.schoolLoading = false;
                throw error;
            }
            let saved = null;
            try {
                saved = localStorage.getItem('pige-school');
            }
            catch { /* Navegador pode restringir armazenamento no iframe. */ }
            state.schoolId = state.schools.some(s => s.id === saved) ? saved : state.schools[0]?.id || '';
            const siteShortcut = location.hash === '#/community/site';
            const hash = siteShortcut && !can('schools.manage') ? 'community' : canonicalPage(location.hash.replace(/^#\/?/, ''));
            state.page = shell ? landingPage() : pageLabels[hash] && pageAllowed(hash) ? hash : landingPage();
            if (state.page !== hash)
                history.replaceState({}, '', '#/' + state.page);
            if (state.schoolId) {
                await changeSchool();
                if (shell) {
                    const target = pageLabels[hash] && pageAllowed(hash) ? hash : landingPage();
                    if (target === 'community/site')
                        await openSiteEditor();
                    else if (target !== state.page)
                        await openDesk(target);
                }
            }
            else {
                state.schoolLoading = false;
                state.error = 'Nenhuma escola está vinculada ao seu usuário. Solicite acesso ao administrador.';
            }
        }
        async function selectSchool(event) {
            const select = event.target;
            const requested = select.value, previous = state.schoolId;
            if (requested === previous)
                return;
            select.value = previous;
            select.focus({ preventScroll: true });
            if (!await confirmWorkspaceExit('Trocar de escola?', 'Trocar de escola') || previous !== state.schoolId || state.schoolLoading || !state.schools.some(item => item.id === requested))
                return;
            PigeDiary.clearPilotContext(state.schoolId);
            rememberMenu(currentDesk);
            const page = state.page;
            const home = primaryDesk.context;
            resetDesks();
            home.state.schoolId = requested;
            await home.changeSchool();
            if (!home.state.schoolLoading && home.state.schoolId === requested && page !== home.state.page && home.pageAllowed(page))
                await openDesk(page);
        }
        async function changeSchool() {
            if (!shell && loadedSchoolId && loadedSchoolId !== state.schoolId && PigeEmail.hasUnsavedWork()) {
                const requested = state.schoolId, scope = schoolSequence;
                state.schoolId = loadedSchoolId;
                if (!await PigeDialogs.confirm('A mensagem em edição será descartada ao trocar de escola.', { title: 'Trocar de escola?', confirmLabel: 'Descartar e trocar', cancelLabel: 'Continuar editando', destructive: true }) ||
                    scope !== schoolSequence || !state.user)
                    return;
                state.schoolId = requested;
            }
            if (shell) {
                resetDesks();
                state.page = pageAllowed('dashboard') ? 'dashboard' : landingPage();
                pinHome(state.page);
                history.replaceState({}, '', '#/' + state.page);
            }
            state.portalTarget = null;
            closePersonRecord();
            const epoch = ++schoolSequence, sid = state.schoolId;
            loadedSchoolId = sid;
            state.schoolLoading = true;
            ++sequence;
            ++personSearchSequence;
            ++studentSearchSequence;
            clearTimeout(personSearchTimer);
            clearTimeout(studentSearchTimer);
            rail.close();
            PigeSupport.dispose();
            PigeAPI.setActiveSchool(sid);
            state.cameraTarget = '';
            state.captureName = '';
            selectedFile = null;
            identityFiles = {};
            clearProfilePreview();
            state.dashboard = {};
            state.profileContext = {};
            state.history = [];
            state.companies = [];
            state.supportHub = blankSupport();
            state.total = 0;
            state.error = '';
            state.success = '';
            state.emailAvailable = false;
            state.certificateAlerts = [];
            state.institutionTab = 'general';
            state.modal = blankModal();
            state.assistSource = '';
            state.studentChoices = [];
            state.personChoices = [];
            state.studentSearchBusy = false;
            state.personSearchBusy = false;
            state.pendencySummary = { truncated: false, total_documents: 0, scanned_students: 0, total_students: 0 };
            clearMenu();
            archiveRows = [];
            state.academicFilter = { year: '', unit: '', grade: '', shift: '' };
            resetFilters();
            state.archiveFilter = 'active';
            state.lifecycleTarget = null;
            state.studentProtocols = [];
            state.studentProtocolTotal = 0;
            clearPhotos();
            try {
                localStorage.setItem('pige-school', state.schoolId);
            }
            catch { /* Contexto incorporado sem localStorage. */ }
            state.selectedStudent = null;
            state.contractEnrollmentId = '';
            state.contractReviewIssuedId = '';
            state.studentDocs = { items: [], checklist: [], issued: [] };
            state.rows = [];
            state.catalogs = {};
            state.reportRows = [];
            state.reportClass = '';
            state.q = '';
            state.pageNumber = 1;
            legacyBackupFile = null;
            legacyMediaFile = null;
            state.emailStatus = 'idle';
            state.legacyImport = { busy: false, backupName: '', mediaName: '', confirmation: '', error: '', preview: null, result: null, runs: [] };
            try {
                await refreshAccess();
                if (epoch !== schoolSequence)
                    return;
                if (!isProfileRole() && state.page !== 'academic')
                    await Promise.all([loadCatalogs(), loadPage()]);
                else
                    await loadPage();
            }
            catch (error) {
                if (epoch === schoolSequence)
                    notify(error);
            }
            finally {
                if (epoch === schoolSequence) {
                    state.schoolLoading = false;
                    if (shell)
                        await Vue.nextTick(() => restoreMenu(primaryDesk));
                    refreshSupport();
                    void loadPersonalTools();
                }
            }
        }
        async function loadCatalogs() {
            const sid = state.schoolId;
            const entries = await Promise.all(Object.keys(catalogLabels).filter(key => can(key === 'document-types' ? 'documents.read' : 'academic.read')).map(async (key) => [key, await PigeAPI.request(`/schools/${sid}/${key}`)]));
            if (state.schoolId === sid)
                state.catalogs = Object.fromEntries(entries);
        }
        async function loadSupportHub() {
            const sid = state.schoolId;
            const config = await PigeAPI.request('/schools/' + sid + '/support-hub');
            if (sid === state.schoolId)
                state.supportHub = config;
        }
        function portalRole() {
            if (state.selectedStudent && state.page === 'students')
                return 'student';
            if (state.personRecord && state.page === 'teachers')
                return 'teacher';
            if (state.personRecord && state.page === 'guardians')
                return 'guardian';
            return null;
        }
        async function openPortalAccess() {
            const role = portalRole(), person = state.selectedStudent?.person || state.personRecord?.person;
            if (!can('users.manage') || !role || !person || !state.schoolId || state.schoolLoading)
                return;
            const target = {
                request: ++portalRequestNumber, schoolId: state.schoolId, role, personId: person.id,
                name: text(person.name), email: text(person.email),
                creationHint: state.personRecord && (state.recordArchived || state.personRecord.person.archived) || state.selectedStudent?.status === 'archived'
                    ? 'Restaure a ficha antes de criar um acesso.'
                    : role === 'guardian' && state.personRecord?.family.total === 0
                        ? 'Vincule esta pessoa a um aluno na seção Responsáveis da ficha escolar para criar seu acesso.' : '',
            };
            if (shell) {
                await openDesk('users', target);
                return;
            }
            state.portalTarget = target;
            await navigate('users');
        }
        async function openWorkshopCampaigns() {
            if (!pageAllowed('workshopOffers'))
                return;
            await navigate('workshopOffers');
            if (currentDesk?.context.state.page === 'workshopOffers')
                currentDesk.context.state.workshopCampaignRequest++;
        }
        async function openSiteEditor() {
            if (!can('schools.manage'))
                return;
            await navigate('community/site');
            if (currentDesk?.context.state.page === 'community/site')
                currentDesk.context.state.websiteRequest++;
            else if (!shell && state.page === 'community/site')
                state.websiteRequest++;
        }
        async function navigate(page) {
            rail.close();
            clearMenu();
            page = canonicalPage(page);
            if (state.busy || state.schoolLoading || document.querySelector('dialog[open]') || (!taskState.paused && (state.modal.kind || document.querySelector('.modal-backdrop'))))
                return;
            if (!pageAllowed(page)) {
                state.error = page === 'legacy-import' ? 'A portabilidade não está habilitada ou seu acesso não foi delegado nesta escola.' : page === 'contracts' ? 'Seu perfil não possui acesso aos documentos da escola.' : integrationPages.includes(page) ? 'Seu perfil não possui acesso a esta integração.' : 'Seu perfil não possui acesso a esta página.';
                if (location.hash !== `#/${state.page}`)
                    history.replaceState({}, '', `#/${state.page}`);
                return;
            }
            if (page === 'help' && state.page !== 'help') {
                const source = ['students', 'teachers', 'guardians'].includes(state.page) ? 'users' : state.page;
                const topic = source === 'diary' && !can('diary.configure') ? 'teacher' : source;
                guideSelection.topic = state.guideChoices().find(item => item.id === topic)?.id || 'navigation';
            }
            if (shell) {
                await openDesk(page);
                return;
            }
            const scope = schoolSequence, origin = state.page;
            const draft = page !== 'webmail' && PigeEmail.hasUnsavedWork() ? 'A mensagem em edição será descartada.' :
                page !== origin && contractDirty() ? 'As alterações feitas no modelo serão descartadas.' : '';
            if (draft && !await PigeDialogs.confirm(draft, { title: 'Sair da edição?', confirmLabel: 'Descartar e sair', cancelLabel: 'Continuar editando', destructive: true }))
                return;
            if (scope !== schoolSequence || origin !== state.page || !pageAllowed(page))
                return;
            closePersonRecord();
            resetFilters();
            state.archiveFilter = 'active';
            state.lifecycleTarget = null;
            state.registryFilter = { type_code: '', entity_kind: '', active: '' };
            state.registryFiltersOpen = false;
            state.page = page;
            state.pageNumber = 1;
            state.q = '';
            state.selectedStudent = null;
            state.error = '';
            state.menuOpen = false;
            if (page !== 'contracts') {
                state.contractEnrollmentId = '';
                state.contractReviewIssuedId = '';
            }
            history.replaceState({}, '', `#/${page}`);
            await safe(loadPage);
        }
        async function loadPage() {
            if (!state.schoolId)
                return;
            const current = ++sequence, sid = state.schoolId;
            state.loading = true;
            state.rows = [];
            try {
                const query = `page=${state.pageNumber}&page_size=30&archived=${state.archiveFilter}&q=${encodeURIComponent(state.q)}&${filterQuery()}`;
                if (state.page === 'legacy-import') {
                    if (!adminTool('legacy-import')) {
                        state.page = 'dashboard';
                        return;
                    }
                    state.total = 0;
                }
                else if (state.page === 'email') {
                    state.total = 0;
                    state.emailStatus = 'idle';
                    await loadWebmailPreference();
                    if (state.user?.role === 'admin') {
                        try {
                            const summary = await PigeAPI.request('/diagnostics/summary');
                            if (current === sequence)
                                state.emailStatus = summary.configuration?.smtp_configured ? 'configured' : 'missing';
                        }
                        catch {
                            if (current === sequence)
                                state.emailStatus = 'unavailable';
                        }
                    }
                }
                else if (state.page === 'webmail') {
                    state.sogoError = '';
                    state.sogoFallback = false;
                    state.sogoStarting = false;
                    await loadWebmailPreference();
                    await Vue.nextTick();
                    if (current === sequence && sid === state.schoolId && !state.sogoFallback)
                        await openSogoWebmail();
                }
                else if (state.page in PigeOperations.pages) {
                    return;
                }
                else if ([...workshopPages, 'assistant', 'online', 'banking', 'integrations', 'connect', 'educacenso', 'diagnostics', 'diary', 'contracts', 'certificate', 'pending-signatures', 'signature-review', 'community', 'community/site', 'help', 'audit', 'users'].includes(state.page)) {
                    state.total = 0;
                }
                else if (state.page === 'dashboard') {
                    if (isProfileRole()) {
                        const data = await PigeAPI.request('/profile/context');
                        if (current === sequence)
                            state.profileContext = data;
                    }
                    else {
                        const data = await PigeAPI.request(base() + '/dashboard');
                        if (current === sequence)
                            state.dashboard = data;
                    }
                }
                else if (state.page === 'academic') {
                    archiveRows = [];
                    await loadCatalogs();
                    if (current !== sequence || sid !== state.schoolId)
                        return;
                    const rows = state.archiveFilter === 'active' ? [] : await PigeAPI.request(base() + '/' + state.catalog + '?archived=' + state.archiveFilter);
                    if (current === sequence && sid === state.schoolId) {
                        archiveRows = rows;
                        applyAcademicFilters();
                    }
                }
                else if (state.page === 'documents') {
                    const data = await PigeAPI.request(base() + '/document-pendencies?' + query);
                    if (current === sequence) {
                        state.rows = data.items;
                        state.total = data.total;
                        state.pendencySummary = data;
                    }
                }
                else if (state.page === 'settings') {
                    if (can('schools.manage')) {
                        const companies = await PigeAPI.request('/companies');
                        if (current !== sequence || sid !== state.schoolId)
                            return;
                        state.companies = companies.filter(company => company.id === school()?.company_id);
                        await loadSupportHub();
                    }
                }
                else if (state.page !== 'reports') {
                    const resource = ['guardians', 'people', ...Object.keys(businessTypes)].includes(state.page) ? 'persons' : state.page;
                    const rf = state.registryFilter, business = businessTypes[state.page];
                    const suffix = (state.page === 'guardians' ? '&guardians_only=true' : '')
                        + ((business?.code || rf.type_code) ? '&type_code=' + encodeURIComponent(business?.code || rf.type_code) : '')
                        + (rf.entity_kind ? '&entity_kind=' + rf.entity_kind : '') + (rf.active !== '' ? '&active=' + rf.active : '');
                    const data = await PigeAPI.request(base() + '/' + resource + '?' + query + suffix);
                    if (current === sequence && sid === state.schoolId) {
                        state.rows = data.items;
                        state.total = data.total;
                        const photoRows = ['students', 'teachers', 'employees'].includes(state.page) ? data.items.map(x => x.person) : data.items;
                        void hydratePhotos(photoRows);
                    }
                }
            }
            finally {
                if (current === sequence)
                    state.loading = false;
            }
        }
        const emailTab = Vue.reactive({ value: '' });
        const emailTabs = Vue.computed(() => [
            ...(can('integrations.manage') || state.user?.role === 'admin' ? [{ id: 'notifications', label: 'Envio de avisos' }] : []),
            ...(state.user?.role === 'admin' ? [{ id: 'mailboxes', label: 'Caixas institucionais' }] : []),
            ...(state.user?.role === 'admin' || state.emailAvailable ? [{ id: 'webmail', label: 'Webmail' }] : []),
        ]);
        const currentEmailTab = Vue.computed(() => emailTabs.value.some(tab => tab.id === emailTab.value) ? emailTab.value : (emailTabs.value[0]?.id || ''));
        function emailTabKeys(event) {
            const target = PigePortalTabs.keyTarget(event, emailTabs.value.map(tab => tab.id), currentEmailTab.value);
            if (target) {
                emailTab.value = target;
                document.getElementById('email-tab-' + target)?.focus();
            }
        }
        function applyWebmailPreference(choice) {
            state.webmailDefault = choice.default;
            state.webmailOverride = choice.override;
            state.sogoFallback = choice.effective === 'alternative';
        }
        async function loadWebmailPreference() {
            const sid = state.schoolId, key = sid + ':' + (state.user?.id || '');
            if (webmailPreferenceCache?.key === key && Date.now() - webmailPreferenceCache.loadedAt < 60000) {
                applyWebmailPreference(webmailPreferenceCache.choice);
                return;
            }
            try {
                const choice = await PigeAPI.request(base() + '/email/webmail-preference');
                if (sid !== state.schoolId || key !== sid + ':' + (state.user?.id || ''))
                    return;
                applyWebmailPreference(choice);
                webmailPreferenceCache = { key, loadedAt: Date.now(), choice };
            }
            catch (error) {
                if (sid === state.schoolId)
                    state.sogoError = error.message || 'Não foi possível carregar a preferência do webmail.';
            }
        }
        async function saveWebmailPreference(mode) {
            if (!['inherit', 'sogo', 'alternative'].includes(mode))
                return;
            await safe(async () => {
                const sid = state.schoolId, key = sid + ':' + (state.user?.id || '');
                const choice = await PigeAPI.request(base() + '/email/webmail-preference', { method: 'PUT', body: JSON.stringify({ mode }) });
                if (sid !== state.schoolId)
                    return;
                applyWebmailPreference(choice);
                webmailPreferenceCache = { key, loadedAt: Date.now(), choice };
                state.sogoError = '';
                state.success = 'Sua preferência de webmail foi atualizada.';
                if (state.page === 'webmail' && !state.sogoFallback) {
                    await Vue.nextTick();
                    await openSogoWebmail();
                }
            });
        }
        async function saveWebmailDefault() {
            await safe(async () => {
                const sid = state.schoolId, key = sid + ':' + (state.user?.id || '');
                await PigeAPI.request(base() + '/email/webmail-default', { method: 'PUT', body: JSON.stringify({ mode: state.webmailDefault }) });
                if (sid !== state.schoolId)
                    return;
                if (webmailPreferenceCache?.key === key) {
                    const choice = { ...webmailPreferenceCache.choice, default: state.webmailDefault };
                    choice.effective = choice.override === 'inherit' ? choice.default : choice.override;
                    webmailPreferenceCache = { key, loadedAt: Date.now(), choice };
                    state.sogoFallback = choice.effective === 'alternative';
                }
                state.success = 'Webmail padrão da instituição atualizado.';
            });
        }
        async function openSogoWebmail() {
            if (state.sogoStarting)
                return;
            const attempt = ++sogoFrameAttempt;
            state.sogoStarting = true;
            state.sogoError = '';
            try {
                const result = await PigeAPI.post('/schools/' + state.schoolId + '/email/webmail-ticket', {});
                const target = 'pige-sogo-frame';
                const frame = document.getElementById(target);
                if (!frame)
                    throw new Error('A tela do webmail ainda não está pronta. Tente novamente.');
                const form = document.createElement('form');
                form.method = 'post';
                form.action = result.action;
                form.target = target;
                form.hidden = true;
                form.acceptCharset = 'UTF-8';
                const input = document.createElement('input');
                input.type = 'hidden';
                input.name = 'ticket';
                input.value = result.ticket;
                form.append(input);
                document.body.append(form);
                form.submit();
                window.setTimeout(() => form.remove(), 3000);
                window.setTimeout(() => {
                    if (attempt === sogoFrameAttempt && state.sogoStarting) {
                        state.sogoStarting = false;
                        state.sogoError = 'O webmail demorou para responder. Verifique a conexão e tente novamente.';
                    }
                }, 30000);
            }
            catch (error) {
                if (attempt === sogoFrameAttempt) {
                    state.sogoStarting = false;
                    state.sogoError = error.message || 'Não foi possível abrir o webmail integrado.';
                }
            }
        }
        function webmailFrameLoaded() {
            const frame = document.getElementById('pige-sogo-frame');
            try {
                const doc = frame?.contentDocument;
                if (doc?.URL === 'about:blank')
                    return;
                state.sogoStarting = false;
                if (!doc || state.sogoFallback)
                    return;
                const contentType = (doc.contentType || '').toLowerCase();
                const message = (doc.body?.innerText || '').trim();
                if (contentType.includes('json')) {
                    let detail = message;
                    try {
                        const payload = JSON.parse(message);
                        detail = String(payload.detail || payload.message || message);
                    }
                    catch { /* keep response text */ }
                    state.sogoError = detail || 'O webmail retornou uma resposta inválida.';
                }
                else if (message && !/\bSOGo\b/i.test(doc.title || '') && doc.querySelector('pre')) {
                    state.sogoError = 'O serviço de webmail retornou um erro: ' + message.slice(0, 300);
                }
            }
            catch { /* Browser security may block access after an upstream redirect. */
                state.sogoStarting = false;
            }
        }
        async function setCatalog(kind) {
            if (!(kind in catalogLabels) || !can(kind === 'document-types' ? 'documents.read' : 'academic.read'))
                return;
            state.catalog = kind;
            state.q = '';
            state.academicFilter = { year: '', unit: '', grade: '', shift: '' };
            await safe(loadPage);
        }
        async function search() { state.pageNumber = 1; await safe(loadPage); }
        function legacyImportFileChange(event, kind) {
            const input = event.target;
            const file = input.files?.[0] || null;
            if (kind === 'backup') {
                legacyBackupFile = file;
                state.legacyImport.backupName = file?.name || '';
            }
            else {
                legacyMediaFile = file;
                state.legacyImport.mediaName = file?.name || '';
            }
            state.legacyImport.preview = null;
            state.legacyImport.result = null;
            state.legacyImport.confirmation = '';
            state.legacyImport.error = '';
        }
        function legacyImportForm() {
            const form = new FormData();
            if (legacyBackupFile)
                form.append('backup', legacyBackupFile);
            if (legacyMediaFile)
                form.append('container_media', legacyMediaFile);
            return form;
        }
        async function previewLegacyImport() {
            state.legacyImport.error = '';
            state.legacyImport.result = null;
            if (!legacyBackupFile) {
                state.legacyImport.error = 'Selecione o backup ZIP ou o banco SQLite antes de gerar a prévia.';
                return;
            }
            state.legacyImport.busy = true;
            try {
                state.legacyImport.preview = await PigeAPI.request(base() + '/legacy-import/preview', { method: 'POST', body: legacyImportForm() });
                state.legacyImport.confirmation = '';
            }
            catch (error) {
                state.legacyImport.error = error instanceof Error ? error.message : String(error);
            }
            finally {
                state.legacyImport.busy = false;
            }
        }
        async function applyLegacyImport() {
            const preview = state.legacyImport.preview;
            if (!preview || !legacyBackupFile) {
                state.legacyImport.error = 'Gere uma prévia atualizada antes de importar.';
                return;
            }
            if (state.legacyImport.confirmation.trim().toUpperCase() !== 'IMPORTAR') {
                state.legacyImport.error = 'Digite IMPORTAR para confirmar a gravação.';
                return;
            }
            state.legacyImport.busy = true;
            state.legacyImport.error = '';
            try {
                const form = legacyImportForm();
                form.append('fingerprint', preview.fingerprint);
                form.append('confirmation', state.legacyImport.confirmation);
                state.legacyImport.result = await PigeAPI.request(base() + '/legacy-import/apply', { method: 'POST', body: form });
                legacyBackupFile = null;
                legacyMediaFile = null;
                state.legacyImport.backupName = '';
                state.legacyImport.mediaName = '';
                state.legacyImport.confirmation = '';
                state.legacyImport.preview = null;
                await loadLegacyImportRuns();
            }
            catch (error) {
                state.legacyImport.error = error instanceof Error ? error.message : String(error);
            }
            finally {
                state.legacyImport.busy = false;
            }
        }
        async function loadLegacyImportRuns() { state.legacyImport.runs = await PigeAPI.request(base() + '/legacy-import/runs'); }
        function populatedImportTables() { return (state.legacyImport.preview?.tables || []).filter(table => table.rows > 0); }
        async function downloadLegacyArchive(run) { await safe(() => PigeAPI.download(base() + '/legacy-import/runs/' + run.id + '/archive', 'pige360-portabilidade-' + run.id.slice(0, 8) + '.jsonl')); }
        async function page(delta) { state.pageNumber += delta; await safe(loadPage); }
        async function viewStudent(id) {
            if (shell && state.page !== 'students' && pageAllowed('students')) {
                await openDesk('students');
                return desks.get('students')?.context.viewStudent(id);
            }
            const sid = state.schoolId;
            state.loading = true;
            state.error = '';
            try {
                const [student, docs, events, protocols] = await Promise.all([PigeAPI.request(base() + '/students/' + id), PigeAPI.request(base() + '/students/' + id + '/documents'), PigeAPI.request(base() + '/students/' + id + '/history'), PigeAPI.request(base() + '/protocols?student_id=' + id + '&page_size=100')]);
                if (sid !== state.schoolId)
                    return;
                state.selectedStudent = student;
                state.studentDocs = docs;
                state.history = events;
                state.studentProtocols = protocols.items;
                state.studentProtocolTotal = protocols.total;
                void hydratePhotos([student.person, ...(student.guardians || []).map(g => g.person)]);
                state.page = 'students';
                state.studentTab = 'cadastro';
            }
            catch (error) {
                notify(error);
            }
            finally {
                state.loading = false;
            }
        }
        let recordSequence = 0;
        function closePersonRecord() {
            ++recordSequence;
            state.personRecord = null;
            state.familyBusy = false;
        }
        function recordKind() {
            const kinds = { teachers: 'teacher', employees: 'employee', guardians: 'guardian' };
            return kinds[state.page] || businessTypes[state.page]?.code || '';
        }
        async function printStaff(kind) {
            await safe(async () => {
                if (!state.personRecord)
                    return;
                const direction = state.recordOrientation ? '?orientation=' + state.recordOrientation : '';
                await PigeAPI.download(base() + '/persons/' + state.personRecord.person.id + '/records/' + kind + '.pdf' + direction, 'ficha-' + kind + '.pdf');
            });
        }
        function recordTabs() {
            const record = state.personRecord;
            if (!record)
                return [];
            const kind = recordKind();
            const tabs = [{ value: 'general', label: 'Dados cadastrais' }];
            for (const profile of Object.keys(record.profiles)) {
                if (!kind || kind === profile)
                    tabs.push({ value: profile, label: personTypeLabel(profile) });
            }
            if (kind === 'guardian' || (!kind && (record.family.total || record.person.is_guardian)))
                tabs.push({ value: 'family', label: 'Vínculos familiares' });
            return tabs;
        }
        async function viewPersonRecord(row, tab = '') {
            const person = row.person || row, schoolId = state.schoolId, page = state.page;
            if (!can('people.read') || !registryPages.includes(page))
                return;
            const current = ++recordSequence;
            state.familyBusy = false;
            try {
                const result = await PigeAPI.request(base() + '/persons/' + person.id + '/dossier');
                if (current !== recordSequence || state.schoolId !== schoolId || state.page !== page)
                    return;
                state.recordArchived = Boolean(row.archived || result.person.archived);
                state.personRecord = result;
                const desired = tab || (recordKind() === 'guardian' ? 'family' : recordKind());
                state.recordTab = recordTabs().some(t => t.value === desired) ? desired : 'general';
            }
            catch (error) {
                if (current === recordSequence)
                    notify(error);
            }
        }
        async function moreRecordFamily() {
            const record = state.personRecord, current = recordSequence;
            if (!record || state.familyBusy || record.family.items.length >= record.family.total)
                return;
            state.familyBusy = true;
            try {
                const next = await PigeAPI.request(base() + '/persons/' + record.person.id + '/family?page=' + (record.family.page + 1));
                if (current === recordSequence)
                    record.family = { ...next, items: [...record.family.items, ...next.items] };
            }
            catch (error) {
                if (current === recordSequence)
                    notify(error);
            }
            finally {
                if (current === recordSequence)
                    state.familyBusy = false;
            }
        }
        function recordDetails() {
            const record = state.personRecord;
            if (!record)
                return [];
            const tab = state.recordTab, data = tab === 'general' ? record.person : record.profiles[tab];
            if (!data)
                return [];
            let fields;
            if (tab === 'general') {
                const keys = ['name', 'entity_kind', ...(data.entity_kind === 'organization' ? ['trade_name', 'cnpj', 'state_registration', 'municipal_registration', 'main_activity'] : ['social_name', 'cpf', 'birth_date']), 'phone', 'phone_secondary', 'email', 'street', 'address_number', 'address_complement', 'district', 'city', 'state', 'postal_code', 'address', 'notes'];
                fields = personFields().filter(f => keys.includes(f.key));
            }
            else if (tab === 'teacher')
                fields = teacherFields();
            else if (tab === 'employee')
                fields = employeeFields();
            else if (tab === 'student')
                fields = studentFields();
            else {
                const business = Object.values(businessTypes).find(t => t.code === tab);
                fields = [field('contact_name', 'Pessoa de contato'), field('category', business?.category || 'Categoria'), field('reference', 'Referência interna'), field('notes', 'Observações deste vínculo')];
            }
            return fields.map(f => {
                const raw = data[f.key], value = f.type === 'enrollment-details' ? PigeDossier.enrollmentDetailsSummary(raw) : f.key === 'cpf' ? cpf(raw) : f.type === 'date' ? date(raw) : f.options?.find(o => o.value === raw)?.label || text(raw);
                return { label: f.label, value: value || 'Não informado' };
            });
        }
        function editRecord() {
            const record = state.personRecord;
            if (!record || !can('people.write') || state.recordArchived || record.person.archived)
                return;
            const kind = recordKind(), profile = record.profiles[kind];
            if (kind === 'teacher' && profile)
                editTeacher({ ...profile, person: record.person });
            else if (kind === 'employee' && profile)
                editEmployee({ ...profile, person: record.person });
            else if (isBusiness())
                newBusiness(record.person);
            else
                editPerson(record.person);
        }
        async function studentList() { state.selectedStudent = null; await loadPage(); }
        async function studentSection(tab) {
            state.studentTab = tab;
            const student = state.selectedStudent, sid = state.schoolId;
            if (tab === 'protocolos' && student && can('protocols.read')) {
                await safe(async () => {
                    const records = await PigeAPI.request(base() + '/protocols?student_id=' + student.id + '&page_size=100');
                    if (state.schoolId === sid && state.selectedStudent === student) {
                        state.studentProtocols = records.items;
                        state.studentProtocolTotal = records.total;
                    }
                });
            }
        }
        function openModal(kind, title, fields, values = {}, target = null) {
            resetPeopleSearch();
            const form = {};
            for (const f of fields)
                form[f.key] = f.type === 'enrollment-details' ? PigeDossier.enrollmentDetails(values[f.key]) : values[f.key] ?? (f.key === 'entity_kind' ? 'individual' : f.type === 'checkbox' ? (f.key === 'active') : f.type === 'number' ? 30 : f.type === 'multiselect' ? [] : '');
            state.modal = { kind, title, fields, form, target, action: '', error: '' };
            state.personPhotoRemoved = false;
            state.personPhotoViewer = false;
            selectedFile = null;
            state.cameraTarget = '';
            state.captureName = '';
            clearProfilePreview();
            identityFiles = {};
            state.error = '';
            state.reuseTarget = '';
            state.personTypeQuery = '';
            state.assistSource = '';
            if (dossier.eligible(kind)) {
                const primary = kind.split('-')[0], additions = [];
                const profileGroups = [['student', studentFields()], ['teacher', teacherFields()], ['employee', employeeFields()]];
                for (const config of Object.values(businessTypes)) {
                    profileGroups.push([config.code, [
                            field('contact_name', 'Pessoa de contato'),
                            field('category', config.category),
                            field('reference', 'Referência interna'),
                            field('notes', 'Observações deste vínculo', 'textarea', false, undefined, true)
                        ]]);
                }
                for (const [profile, items] of profileGroups) {
                    if (primary === profile)
                        continue;
                    for (const item of items) {
                        const key = profile + '__' + item.key;
                        additions.push({ ...item, key, label: personTypeLabel(profile) + ' · ' + item.label });
                        form[key] = item.type === 'enrollment-details' ? PigeDossier.enrollmentDetails(null) : item.key === 'employment_type' ? 'other' : item.key === 'employment_status' ? 'active' : item.type === 'number' ? 0 : '';
                    }
                }
                state.modal.fields = [...fields, ...additions];
            }
            const currentModal = state.modal;
            const loading = dossier.start(base(), kind, form, target);
            state.modalInitial = JSON.stringify(form);
            state.modalSection = modalSections()[0]?.id || 'general';
            void loading.then(() => { if (state.modal === currentModal)
                state.modalInitial = JSON.stringify(state.modal.form); });
        }
        function toggleMenuGroup(key) {
            if (!sidebarRail())
                state[key] = !state[key];
        }
        function modalDirty() { return dossier.dirty() || JSON.stringify(state.modal.form) !== state.modalInitial || Boolean(selectedFile) || state.personPhotoRemoved || Boolean(identityFiles.logo) || Boolean(identityFiles.font); }
        async function closeModal(discard = false) {
            if (state.busy || PigeMFA.state.busy)
                return;
            if (state.modal.kind === 'mfa-manage' && PigeMFA.state.codes.length) {
                PigeMFA.state.error = 'Guarde os códigos e confirme para continuar.';
                return;
            }
            const modal = state.modal, scope = schoolSequence;
            if (discard !== true && modal.fields.length && modalDirty() && !await PigeDialogs.confirmDiscard())
                return;
            if (state.modal !== modal || scope !== schoolSequence || state.busy)
                return;
            if (modal.enrollmentReturn) {
                resumeEnrollment(modal.enrollmentReturn);
                return;
            }
            clearProfilePreview();
            state.cameraTarget = '';
            state.captureName = '';
            selectedFile = null;
            state.personPhotoRemoved = false;
            state.personPhotoViewer = false;
            state.modal = blankModal();
        }
        function valuesFrom(row, fields) { const map = {}; for (const f of fields)
            map[f.key] = f.type === 'enrollment-details' ? PigeDossier.enrollmentDetails(row[f.key]) : row[f.key] ?? (f.type === 'multiselect' ? [] : ''); return map; }
        function personTypesFrom(row) { const value = row?.person_types; return Array.isArray(value) ? value.map(text) : []; }
        function isBusiness() { return Boolean(businessTypes[state.page]); }
        function isPersonModal() { return ['person', 'guardian', 'student', 'student-edit', 'teacher', 'teacher-edit', 'employee', 'employee-edit', 'business'].includes(state.modal.kind); }
        const personalKeys = new Set(['social_name', 'cpf', 'birth_date', 'rg', 'rg_issuer', 'rg_state', 'rg_issued_on', 'birth_certificate', 'birth_city', 'birth_state', 'nationality', 'sex', 'gender', 'race_color', 'marital_status', 'mother_name', 'father_name', 'occupation', 'employer', 'education', 'emergency_contact_name', 'emergency_contact_phone']);
        function modalFieldRelevant(f) {
            const kind = state.modal.kind, legal = state.modal.form.entity_kind === 'organization';
            if (kind === 'user' && f.key === 'create_mailbox')
                return state.user?.role === 'admin';
            if (kind === 'user' && f.key.startsWith('mailbox_'))
                return state.user?.role === 'admin' && Boolean(state.modal.form.create_mailbox);
            if (!isPersonModal())
                return true;
            if (f.key === 'person_types')
                return false;
            if (f.key.includes('__'))
                return selectedPersonTypes().includes(f.key.split('__')[0]);
            if (f.key === 'entity_kind' && kind !== 'person' && kind !== 'business')
                return false;
            if (['cnpj', 'trade_name', 'state_registration', 'municipal_registration', 'registration_status', 'opened_on', 'legal_nature', 'main_activity'].includes(f.key))
                return legal;
            return !(legal && personalKeys.has(f.key));
        }
        const complementaryKeys = new Set(['social_name', 'birth_certificate', 'birth_city', 'birth_state', 'nationality', 'sex', 'gender', 'race_color', 'marital_status', 'rg', 'rg_issuer', 'rg_state', 'rg_issued_on', 'mother_name', 'father_name', 'notes', 'state_registration', 'municipal_registration']);
        function advancedPersonField(f) { return isPersonModal() && complementaryKeys.has(f.key); }
        function modalFieldLabel(f) { if (f.key === 'photo' && state.modal.form.entity_kind === 'organization')
            return 'Imagem / logotipo (PNG ou JPEG)'; return f.key === 'name' && state.modal.form.entity_kind === 'organization' ? 'Razão social' : f.label; }
        function fieldSection(f) {
            if (!isPersonModal() && !state.modal.kind.endsWith('-existing'))
                return 'details';
            const k = f.key;
            if (k.includes('__') || k.startsWith('business_') || studentFieldKeys.includes(k) || teacherProfileKeys.includes(k) || employeeProfileKeys.includes(k) || ['occupation', 'employer', 'education'].includes(k))
                return 'specific';
            if (['postal_code', 'street', 'address_number', 'address_complement', 'district', 'city', 'state', 'country', 'address', 'phone', 'phone_secondary', 'email', 'emergency_contact_name', 'emergency_contact_phone'].includes(k))
                return 'contact';
            return 'general';
        }
        const sectionLabels = {
            general: { title: 'Dados gerais', hint: 'Identificação e documentos da pessoa. Os tipos são selecionados no topo.' },
            contact: { title: 'Contatos e endereço', hint: 'Informações compartilhadas entre os cadastros desta pessoa.' },
            specific: { title: 'Dados específicos', hint: 'Informações dos tipos selecionados. Matrículas e turmas continuam em seus próprios cadastros.' },
            links: { title: 'Vínculos', hint: 'Alunos, familiares e responsabilidades.' },
            details: { title: 'Dados do lançamento', hint: 'Revise as informações antes de confirmar.' }
        };
        function modalSections() {
            if (isEnrollmentForm()) {
                const groups = [
                    { id: 'enrollment-student', title: 'Aluno e vínculo financeiro', hint: 'Selecione os cadastros que pertencem a esta matrícula.', keys: ['student_id', 'financial_person_id'] },
                    { id: 'enrollment-school', title: 'Turma e matrícula', hint: 'Confira o ano letivo, a turma e a data de entrada.', keys: ['class_group_id', 'enrolled_on', 'enrollment_type'] },
                    { id: 'enrollment-origin', title: 'Origem e observações', hint: 'Preencha as informações complementares quando forem necessárias.', keys: ['origin_school', 'origin_city', 'entry_reason', 'external_reference', 'notes', 'reason'] },
                ];
                return groups.map(g => ({ ...g, fields: state.modal.fields.filter(f => g.keys.includes(f.key)) })).filter(g => g.fields.length);
            }
            return Object.entries(sectionLabels).map(([id, value]) => ({ id, ...value, fields: state.modal.fields.filter(f => modalFieldRelevant(f) && fieldSection(f) === id) })).filter(s => s.fields.length > 0 || (s.id === 'links' && familyRelevant()));
        }
        function isEnrollmentForm() { return ['enrollment', 'draft-edit', 'reenroll'].includes(state.modal.kind); }
        function enrollmentStudent() { return state.studentChoices.find(row => row.id === state.modal.form.student_id) || state.selectedStudent || undefined; }
        function enrollmentClass() { return state.catalogs['class-groups']?.find(row => row.id === state.modal.form.class_group_id); }
        function modalTab(id) { state.modalSection = id; void Vue.nextTick(() => document.querySelector('.modal-form .modal-body')?.scrollTo({ top: 0 })); }
        function visibleSection(id) { if (isEnrollmentForm())
            return true; const all = modalSections(); return (all.some(s => s.id === state.modalSection) ? state.modalSection : all[0]?.id) === id; }
        async function validateModal() {
            const detailsField = state.modal.fields.find(field => field.type === 'enrollment-details' && modalFieldRelevant(field) && PigeDossier.enrollmentDetailsError(state.modal.form[field.key]));
            if (detailsField) {
                state.modal.error = PigeDossier.enrollmentDetailsError(state.modal.form[detailsField.key]);
                state.modalSection = fieldSection(detailsField);
                return false;
            }
            const form = document.querySelector('.modal-form');
            if (!form)
                return true;
            const invalid = Array.from(form.querySelectorAll('input,select,textarea')).find(el => el.willValidate && !el.validity.valid);
            if (!invalid)
                return true;
            const group = invalid.closest('[data-form-section]');
            if (group)
                state.modalSection = group.dataset.formSection || '';
            state.modal.error = '';
            const details = invalid.closest('details');
            if (details)
                details.open = true;
            await Vue.nextTick();
            invalid.focus();
            invalid.checkValidity();
            return false;
        }
        function businessFields() {
            const common = personFields().filter(f => !['person_types', 'birth_date', 'birth_certificate', 'birth_city', 'birth_state', 'nationality', 'sex', 'gender', 'race_color', 'marital_status', 'mother_name', 'father_name', 'occupation', 'employer', 'education', 'emergency_contact_name', 'emergency_contact_phone', 'rg', 'rg_issuer', 'rg_state', 'rg_issued_on'].includes(f.key));
            const config = businessTypes[state.page];
            return [...common, field('business_contact_name', 'Pessoa de contato'), field('business_category', config?.category || 'Categoria'), field('business_reference', 'Referência interna'), field('business_notes', 'Observações deste vínculo', 'textarea', false, undefined, true)];
        }
        function newBusiness(existing = null) {
            const config = businessTypes[state.page];
            if (!config)
                return;
            const profile = existing?.business_profiles?.[config.code] || {};
            const fields = existing && state.reuseTarget ? businessFields().filter(f => f.key.startsWith('business_')) : businessFields();
            const values = existing ? valuesFrom(existing, fields) : { active: true, entity_kind: 'individual' };
            for (const key of ['contact_name', 'category', 'reference', 'notes'])
                values['business_' + key] = profile[key] || '';
            openModal('business', (existing ? 'Editar ' : 'Cadastrar ') + config.singular, fields, values, existing);
            state.modal.action = config.code;
        }
        async function reusePerson() {
            await safe(async () => {
                const target = state.page;
                await searchPersons();
                openModal('reuse', 'Vincular pessoa existente', [field('person_id', 'Pessoa cadastrada', 'person', true)]);
                state.reuseTarget = target;
            });
        }
        async function useExisting() {
            const row = state.personChoices.find(p => p.id === state.modal.form.person_id);
            if (!row)
                throw new Error('Selecione a pessoa cadastrada.');
            const context = state.reuseTarget;
            if (context === 'students')
                newStudent(row);
            else if (context === 'teachers')
                newTeacher(row);
            else if (context === 'employees')
                newEmployee(row);
            else if (context === 'guardians') {
                await PigeAPI.post(base() + '/persons/' + row.id + '/responsible', { version: row.version, data: {} });
                state.modal = blankModal();
                await loadPage();
                state.success = 'Pessoa vinculada como responsável, sem duplicar seu cadastro.';
            }
            else if (businessTypes[context]) {
                const config = businessTypes[context];
                openModal('business-existing', 'Adicionar vínculo de ' + config.singular, businessFields().filter(f => f.key.startsWith('business_')), {}, row);
                state.modal.action = config.code;
            }
        }
        function personDocument(row) { return text(row.cnpj) || cpf(row.cpf); }
        function newPerson() { openModal('person', 'Cadastrar pessoa', personFields(), { active: true, person_types: [] }); }
        function newStudent(existing = null) {
            if (existing) {
                openModal('student-existing', 'Adicionar aluno à pessoa', studentFields(), {}, existing);
                return;
            }
            const fields = [...personFields(), ...studentFields()];
            const birth = fields.find(f => f.key === 'birth_date');
            if (birth)
                birth.required = true;
            openModal('student', 'Cadastrar aluno', fields, { active: true, person_types: ['student'] });
        }
        function editStudent(student = state.selectedStudent) {
            if (!student)
                return;
            const types = personTypesFrom(student.person), personFieldsList = personFields(types), fields = [...personFieldsList, ...studentFields()];
            openModal('student-edit', 'Editar cadastro completo do aluno', fields, { ...valuesFrom(student.person, personFieldsList), ...valuesFrom(student, studentFields()), is_guardian: student.person.is_guardian, person_types: types }, student);
        }
        function newGuardian() { openModal('guardian', 'Cadastrar responsável', personFields(), { active: true, person_types: ['guardian'] }); }
        function newTeacher(existing = null) {
            if (existing) {
                openModal('teacher-existing', 'Adicionar professor à pessoa', teacherFields(), { employment_type: 'other', employment_status: 'active', workload_hours: 0 }, existing);
                return;
            }
            openModal('teacher', 'Cadastrar professor', [...personFields(['teacher']), ...teacherFields()], { active: true, person_types: ['teacher'], employment_type: 'other', employment_status: 'active', workload_hours: 0 });
        }
        function editTeacher(row) {
            const person = row.person, personList = personFields(personTypesFrom(person)), profileFields = teacherFields();
            openModal('teacher-edit', 'Editar cadastro do professor', profileFields.concat(personList), { ...valuesFrom(person, personList), ...valuesFrom(row, profileFields), person_types: personTypesFrom(person), is_guardian: person.is_guardian }, row);
        }
        function newEmployee(existing = null) {
            if (existing) {
                openModal('employee-existing', 'Adicionar funcionário à pessoa', employeeFields(), { employment_type: 'other', employment_status: 'active' }, existing);
                return;
            }
            openModal('employee', 'Cadastrar funcionário', [...personFields(['employee']), ...employeeFields()], { active: true, person_types: ['employee'], employment_type: 'other', employment_status: 'active' });
        }
        function editEmployee(row) {
            const person = row.person, personList = personFields(personTypesFrom(person)), profileFields = employeeFields();
            openModal('employee-edit', 'Editar cadastro do funcionário', profileFields.concat(personList), { ...valuesFrom(person, personList), ...valuesFrom(row, profileFields), person_types: personTypesFrom(person), is_guardian: person.is_guardian }, row);
        }
        function editPerson(row) { const types = personTypesFrom(row); openModal(state.page === 'guardians' ? 'guardian' : 'person', state.page === 'guardians' ? 'Editar responsável' : 'Editar cadastro da pessoa', personFields(types), valuesFrom(row, personFields(types)), row); }
        function newCatalog(row = null) {
            if (!can(state.catalog === 'document-types' ? 'documents.write' : 'academic.write'))
                return;
            const fields = catalogFields(state.catalog);
            const defaults = { active: true, capacity: 30, status: 'active', level: 'Educação básica' };
            if (!row && state.catalog === 'class-groups') {
                const { year, unit, grade, shift } = state.academicFilter;
                for (const [key, source, id] of [['academic_year_id', 'academic-years', year], ['unit_id', 'units', unit], ['grade_id', 'grades', grade], ['shift_id', 'shifts', shift]]) {
                    if (id && state.catalogs[source]?.some(item => item.id === id && (source === 'academic-years' ? item.status === 'active' : item.active)))
                        defaults[key] = id;
                }
            }
            openModal('catalog', (row ? 'Editar ' : 'Cadastrar ') + catalogLabels[state.catalog], fields, row ? valuesFrom(row, fields) : defaults, row);
            state.modal.action = state.catalog;
        }
        function resetPeopleSearch() {
            studentSearchSequence++;
            personSearchSequence++;
            if (studentSearchTimer)
                window.clearTimeout(studentSearchTimer);
            if (personSearchTimer)
                window.clearTimeout(personSearchTimer);
            studentSearchTimer = 0;
            personSearchTimer = 0;
            state.studentChoices = [];
            state.personChoices = [];
            state.studentSearchQuery = '';
            state.personSearchQuery = '';
            state.studentSearchBusy = false;
            state.personSearchBusy = false;
            state.studentSearchMessage = 'Digite ao menos 2 caracteres para pesquisar.';
            state.personSearchMessage = 'Digite ao menos 2 caracteres para pesquisar.';
        }
        function searchStudents(value = '') {
            const query = text(value).trim(), request = ++studentSearchSequence;
            state.studentSearchQuery = query;
            if (studentSearchTimer)
                window.clearTimeout(studentSearchTimer);
            state.studentChoices = [];
            if (query.length < 2) {
                state.studentSearchBusy = false;
                state.studentSearchMessage = 'Digite ao menos 2 caracteres para pesquisar.';
                return;
            }
            state.studentSearchBusy = true;
            state.studentSearchMessage = 'Buscando alunos…';
            studentSearchTimer = window.setTimeout(() => {
                void (async () => {
                    try {
                        const data = await PigeAPI.request(base() + '/students?page_size=20&q=' + encodeURIComponent(query));
                        if (request !== studentSearchSequence)
                            return;
                        state.studentChoices = data.items;
                        state.studentSearchMessage = data.total === 0 ? 'Nenhum aluno encontrado.' : data.total > 20 ? 'Mais de 20 resultados; refine a busca.' : `${data.total} aluno(s) encontrado(s).`;
                    }
                    catch {
                        if (request === studentSearchSequence) {
                            state.studentChoices = [];
                            state.studentSearchMessage = 'Não foi possível pesquisar alunos. Tente novamente.';
                        }
                    }
                    finally {
                        if (request === studentSearchSequence) {
                            state.studentSearchBusy = false;
                            studentSearchTimer = 0;
                        }
                    }
                })();
            }, 250);
        }
        function searchPersons(value = '') {
            const query = text(value).trim(), request = ++personSearchSequence;
            state.personSearchQuery = query;
            if (personSearchTimer)
                window.clearTimeout(personSearchTimer);
            state.personChoices = [];
            if (query.length < 2) {
                state.personSearchBusy = false;
                state.personSearchMessage = 'Digite ao menos 2 caracteres para pesquisar.';
                return;
            }
            state.personSearchBusy = true;
            state.personSearchMessage = 'Buscando pessoas…';
            personSearchTimer = window.setTimeout(() => {
                void (async () => {
                    try {
                        const data = await PigeAPI.request(base() + '/persons?page_size=20&q=' + encodeURIComponent(query));
                        if (request !== personSearchSequence)
                            return;
                        state.personChoices = data.items;
                        state.personSearchMessage = data.total === 0 ? 'Nenhuma pessoa encontrada. Confira o nome ou CPF antes de criar uma nova identidade.' : data.total > 20 ? 'Mais de 20 resultados; refine a busca.' : `${data.total} pessoa(s) encontrada(s).`;
                    }
                    catch {
                        if (request === personSearchSequence) {
                            state.personChoices = [];
                            state.personSearchMessage = 'Não foi possível pesquisar pessoas. Tente novamente.';
                        }
                    }
                    finally {
                        if (request === personSearchSequence) {
                            state.personSearchBusy = false;
                            personSearchTimer = 0;
                        }
                    }
                })();
            }, 250);
        }
        async function newEnrollment() {
            await safe(async () => {
                await loadCatalogs();
                const selected = state.selectedStudent;
                const fields = [
                    field('student_id', 'Aluno', 'student', true), field('class_group_id', 'Turma de destino', 'select', true, options('class-groups')),
                    field('enrolled_on', 'Data da matrícula', 'date', true),
                    field('enrollment_type', 'Tipo de entrada', 'select', true, [{ value: 'new', label: 'Nova matrícula' }, { value: 'renewal', label: 'Rematrícula' }, { value: 'transfer_in', label: 'Transferência recebida' }, { value: 'returning', label: 'Retorno' }]),
                    field('financial_person_id', 'Responsável financeiro', 'person'), field('origin_school', 'Escola de origem'), field('origin_city', 'Cidade de origem'),
                    field('entry_reason', 'Motivo / observação de entrada', 'textarea', false, undefined, true), field('external_reference', 'Referência externa'), field('notes', 'Observações', 'textarea', false, undefined, true)
                ];
                openModal('enrollment', 'Nova matrícula', fields, { student_id: selected?.id || '', enrolled_on: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), enrollment_type: 'new' });
                if (selected)
                    state.studentChoices = [selected];
            });
        }
        async function viewEnrollment(id) { await safe(async () => { const school = state.schoolId; const modal = state.modal; const data = await PigeAPI.request(base() + '/enrollments/' + id); if (state.schoolId !== school || state.modal !== modal)
            return; openModal('enrollment-detail', 'Matrícula ' + text(data.number), [], {}, data); }); }
        async function contractsForEnrollment(id, issuedId = '') {
            state.modal = blankModal();
            if (shell) {
                if (!pageAllowed('contracts'))
                    return;
                await openDesk('contracts');
                const target = desks.get('contracts');
                if (target) {
                    target.context.state.contractEnrollmentId = id;
                    target.context.state.contractReviewIssuedId = issuedId;
                }
            }
            else {
                state.contractEnrollmentId = id;
                state.contractReviewIssuedId = issuedId;
                await navigate('contracts');
            }
        }
        function editDraft() {
            const target = state.modal.target;
            if (!target || target.status !== 'draft')
                return;
            const groups = options('class-groups').filter(o => state.catalogs['class-groups'].find(c => c.id === o.value)?.academic_year_id === target.academic_year_id);
            const fields = [field('class_group_id', 'Turma de destino', 'select', true, groups), field('enrolled_on', 'Data da matrícula', 'date', true), field('notes', 'Observações', 'textarea', false, undefined, true), field('reason', 'Motivo da alteração', 'textarea', true, undefined, true)];
            openModal('draft-edit', 'Editar pré-matrícula', fields, valuesFrom(target, fields), target);
        }
        function showProtocol(data) {
            openModal('protocol-detail', 'Protocolo ' + text(data.number), [], {}, data);
        }
        async function viewProtocol(id) {
            await safe(async () => {
                const school = state.schoolId, modal = state.modal;
                const data = await PigeAPI.request(base() + '/protocols/' + encodeURIComponent(id));
                if (state.schoolId === school && state.modal === modal)
                    showProtocol(data);
            });
        }
        function timestamp(value) {
            return value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' }).format(new Date(value)) : '';
        }
        function protocolNote() {
            const target = state.modal.target;
            if (!target)
                return;
            openModal('protocol-note', target.requester_user_id ? 'Adicionar nota interna' : 'Registrar atendimento', [field('message', 'Registro do atendimento', 'textarea', true, undefined, true)], {}, target);
        }
        function replyProtocol() {
            const target = state.modal.target;
            if (!target?.requester_user_id || !can('protocols.write') || ['completed', 'cancelled'].includes(text(target.status)))
                return;
            openModal('protocol-reply', 'Responder ao solicitante', [field('message', 'Mensagem para o solicitante', 'textarea', true, undefined, true), field('attachment', 'Anexo (opcional)', 'file', false, undefined, true)], {}, target);
            state.modal.action = crypto.randomUUID();
        }
        function startPortalProtocol() {
            if (!can('protocols.write'))
                return;
            openModal('protocol-contact', 'Iniciar atendimento no portal', [field('kind', 'Assunto', 'text', true), field('description', 'Mensagem para o solicitante', 'textarea', true, undefined, true)]);
            state.modal.lookup = { query: '', requesters: [], students: [], role: '', page: 1, total: 0, pageSize: 20, busy: false, studentsBusy: false, searched: false, searchEpoch: 0, studentEpoch: 0, error: '' };
            Object.assign(state.modal.form, { requester_user_id: '', student_id: '', category: 'secretaria' });
            state.modalInitial = JSON.stringify(state.modal.form);
            state.modal.action = crypto.randomUUID();
        }
        function eligibleProtocolStudents() {
            const { form, lookup } = state.modal;
            return (lookup?.students || []).filter(s => form.category === 'financeiro' ? s.financial_authorized : form.category === 'pedagogico' ? s.academic_authorized : s.academic_authorized || s.financial_authorized);
        }
        function syncProtocolStudent() {
            const form = state.modal.form, allowed = eligibleProtocolStudents();
            if (!allowed.some(s => s.id === form.student_id))
                form.student_id = allowed.length === 1 ? allowed[0].id : '';
        }
        function clearProtocolRequester() {
            const { lookup, form } = state.modal;
            if (!lookup)
                return;
            lookup.role = '';
            lookup.students = [];
            lookup.studentsBusy = false;
            lookup.studentEpoch++;
            form.requester_user_id = '';
            form.student_id = '';
        }
        function protocolQueryChanged() {
            const { lookup } = state.modal;
            if (!lookup)
                return;
            clearProtocolRequester();
            lookup.searchEpoch++;
            lookup.requesters = [];
            lookup.busy = false;
            lookup.searched = false;
            lookup.error = '';
        }
        async function searchProtocolRequesters(page = 1) {
            const modal = state.modal, lookup = modal.lookup;
            if (!lookup)
                return;
            clearProtocolRequester();
            const epoch = ++lookup.searchEpoch;
            lookup.busy = true;
            lookup.error = '';
            lookup.requesters = [];
            lookup.searched = false;
            try {
                const query = new URLSearchParams({ q: lookup.query.trim(), page: String(page) });
                const result = await PigeAPI.request(base() + '/protocol-requesters?' + query);
                if (state.modal !== modal || epoch !== lookup.searchEpoch)
                    return;
                lookup.page = result.page;
                lookup.pageSize = result.page_size;
                lookup.total = result.total;
                lookup.requesters = result.items;
                lookup.searched = true;
            }
            catch (error) {
                if (state.modal === modal && epoch === lookup.searchEpoch)
                    lookup.error = text(error.message);
            }
            finally {
                if (state.modal === modal && epoch === lookup.searchEpoch)
                    lookup.busy = false;
            }
        }
        async function chooseProtocolRequester(id) {
            const modal = state.modal, lookup = modal.lookup;
            if (!lookup)
                return;
            clearProtocolRequester();
            lookup.error = '';
            const recipient = lookup.requesters.find(item => item.id === id);
            if (!recipient)
                return;
            modal.form.requester_user_id = id;
            lookup.role = recipient.role;
            if (recipient.role !== 'guardian' && modal.form.category === 'financeiro')
                modal.form.category = 'secretaria';
            if (recipient.role === 'teacher')
                return;
            const epoch = lookup.studentEpoch;
            lookup.studentsBusy = true;
            try {
                const result = await PigeAPI.request(base() + '/protocol-requesters/' + encodeURIComponent(id) + '/students');
                if (state.modal !== modal || lookup.studentEpoch !== epoch)
                    return;
                lookup.students = result.items;
                syncProtocolStudent();
            }
            catch (error) {
                if (state.modal === modal && lookup.studentEpoch === epoch)
                    lookup.error = text(error.message);
            }
            finally {
                if (state.modal === modal && lookup.studentEpoch === epoch)
                    lookup.studentsBusy = false;
            }
        }
        function protocolNoticeLabel(notice) {
            const channel = notice.channel === 'email' ? 'e-mail' : 'WhatsApp';
            if (notice.status === 'completed')
                return 'Aceito pelo serviço de ' + channel;
            const status = { pending: 'Na fila de envio', retry: 'Aguardando nova tentativa', processing: 'Envio em andamento', failed: 'Falha no envio', uncertain: 'Envio sem confirmação do serviço' };
            return 'Aviso por ' + channel + ' · ' + status[notice.status];
        }
        function protocolEvents(visibility) {
            const events = state.modal.target?.history;
            return (events || []).filter(event => visibility === 'public' ? event.visibility === 'public' : event.visibility !== 'public');
        }
        async function protocolAttachment(protocolId, attachment) {
            await safe(() => PigeAPI.download(base() + '/protocols/' + encodeURIComponent(protocolId) + '/attachments/' + encodeURIComponent(attachment.id), attachment.name));
        }
        async function protocolReceipt(id) { await safe(() => PigeAPI.download(base() + '/protocols/' + id + '/pdf', 'comprovante-protocolo.pdf')); }
        async function exportPendencies(format) { await safe(() => PigeAPI.download(base() + '/reports/document-pendencies.' + format + '?q=' + encodeURIComponent(state.q) + '&' + filterQuery(), 'pendencias-documentais.' + format)); }
        function startMovement(action) {
            const target = state.modal.target;
            if (!target)
                return;
            const titles = { activate: 'Ativar matrícula', change_class: 'Mudar de turma / turno', suspend: 'Suspender matrícula', reactivate: 'Reativar matrícula', transfer: 'Registrar transferência externa', cancel: 'Cancelar matrícula', complete: 'Concluir matrícula' };
            const fields = [field('reason', 'Motivo / justificativa', 'textarea', true, undefined, true)];
            if (action === 'change_class')
                fields.unshift(field('class_group_id', 'Turma de destino', 'select', true, options('class-groups')));
            openModal('movement', titles[action], fields, {}, target);
            state.modal.action = action;
        }
        function reenroll() {
            const target = state.modal.target;
            if (!target)
                return;
            openModal('reenroll', 'Rematricular em outro ano', [field('class_group_id', 'Turma do novo período', 'select', true, options('class-groups')), field('enrolled_on', 'Data da rematrícula', 'date', true), field('notes', 'Observações', 'textarea', false, undefined, true)], { enrolled_on: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()) }, target);
        }
        function enrollmentLinkStudentId() {
            const modal = state.modal;
            if (modal.kind === 'enrollment')
                return text(modal.form.student_id);
            if (modal.kind === 'movement' && ['activate', 'reactivate'].includes(modal.action))
                return text(modal.target?.student_id);
            return '';
        }
        async function linkFromEnrollment() {
            const modal = state.modal, id = enrollmentLinkStudentId(), scope = schoolSequence;
            if (!id || state.busy)
                return;
            state.busy = true;
            try {
                const student = await PigeAPI.request(base() + '/students/' + id);
                if (state.modal !== modal || schoolSequence !== scope || enrollmentLinkStudentId() !== id)
                    return;
                const resume = { modal, initial: state.modalInitial, student, students: state.studentChoices, people: state.personChoices, studentQuery: state.studentSearchQuery, personQuery: state.personSearchQuery };
                newLink();
                state.modal.enrollmentReturn = resume;
            }
            catch (error) {
                if (state.modal === modal)
                    modal.error = error instanceof Error ? error.message : String(error);
            }
            finally {
                if (schoolSequence === scope)
                    state.busy = false;
            }
        }
        function resumeEnrollment(resume) {
            resetPeopleSearch();
            state.modal = resume.modal;
            state.modalInitial = resume.initial;
            state.studentChoices = resume.students;
            state.personChoices = resume.people;
            state.studentSearchQuery = resume.studentQuery;
            state.personSearchQuery = resume.personQuery;
            if (resume.students.length)
                state.studentSearchMessage = 'Confira o aluno selecionado.';
            if (resume.people.length)
                state.personSearchMessage = 'Confira a pessoa selecionada.';
        }
        function newLink() {
            openModal('link', 'Vincular responsável', [field('person_id', 'Pessoa cadastrada', 'person', true), field('relationship', 'Parentesco / vínculo', 'text', true), field('legal', 'Responsável legal', 'checkbox'), field('financial', 'Responsável financeiro', 'checkbox'), field('pickup', 'Autorizado para retirada', 'checkbox'), field('primary_contact', 'Contato principal', 'checkbox')], { relationship: 'Responsável', legal: true });
        }
        function editLink(link) {
            const resume = state.modal.enrollmentReturn;
            const fields = [field('relationship', 'Parentesco / vínculo', 'text', true), field('legal', 'Responsável legal', 'checkbox'), field('financial', 'Responsável financeiro', 'checkbox'), field('pickup', 'Autorizado para retirada', 'checkbox'), field('primary_contact', 'Contato principal', 'checkbox'), field('active', 'Vínculo ativo', 'checkbox')];
            openModal('link-edit', 'Editar vínculo familiar', fields, valuesFrom(link, fields), link);
            if (resume)
                state.modal.enrollmentReturn = resume;
        }
        function uploadDocument() { openModal('upload', 'Receber documento', [field('document_type_id', 'Tipo de documento', 'select', true, options('document-types')), field('expires_on', 'Validade (opcional)', 'date'), field('file', 'Arquivo PDF, PNG ou JPEG', 'file', true, undefined, true), field('notes', 'Observações', 'textarea', false, undefined, true)]); }
        function fileChange(event) { selectedFile = event.target.files?.[0] || null; state.captureName = selectedFile?.name || ''; }
        function hasSidebarPhoto() {
            return isPersonModal() && state.modal.fields.some(f => f.type === 'photo') && modalSections().length > 1;
        }
        function storedPersonPhoto() {
            const target = state.modal.target?.person || state.modal.target;
            return hasSidebarPhoto() && dossier.state.personId === String(target?.id || '') && dossier.state.photoFileId !== undefined
                ? { photo_file_id: dossier.state.photoFileId } : target;
        }
        function canEditSidebarPhoto() { return can('people.write') && !state.busy && !dossier.state.loading && !dossier.state.error; }
        function personPhotoChange(event) {
            const input = event.target;
            fileChange(event);
            clearProfilePreview();
            if (selectedFile) {
                state.profilePhotoPreview = URL.createObjectURL(selectedFile);
                state.personPhotoRemoved = false;
            }
            if (hasSidebarPhoto())
                input.value = '';
        }
        function editorPhoto() {
            return state.personPhotoRemoved ? '' : state.profilePhotoPreview || photoSrc(storedPersonPhoto());
        }
        function personPhotoExists() { return !state.personPhotoRemoved && (Boolean(state.profilePhotoPreview) || Boolean(photoFileId(storedPersonPhoto()))); }
        async function removeSidebarPhoto(event) {
            if (!hasSidebarPhoto() || !canEditSidebarPhoto() || !personPhotoExists())
                return;
            const modal = state.modal, scope = schoolSequence;
            const fallback = event.currentTarget.closest('.dossier-photo-editor')?.querySelector('[data-photo-upload]');
            const storedPhoto = Boolean(photoFileId(storedPersonPhoto()));
            if (!await PigeDialogs.confirm(storedPhoto ? 'O cadastro ficará sem foto somente quando você salvar.' : 'A foto selecionada será descartada.', { title: 'Excluir foto?', confirmLabel: storedPhoto ? 'Marcar para excluir' : 'Descartar foto', cancelLabel: 'Voltar', destructive: true }))
                return;
            if (state.modal !== modal || schoolSequence !== scope || !canEditSidebarPhoto())
                return;
            state.personPhotoRemoved = storedPhoto;
            selectedFile = null;
            state.captureName = '';
            clearProfilePreview();
            await Vue.nextTick();
            fallback?.focus({ preventScroll: true });
        }
        function openPhotoViewer() { if (editorPhoto())
            state.personPhotoViewer = true; }
        function closePhotoViewer(event) {
            const photoButton = event.currentTarget.closest('[data-photo-viewer]')?.parentElement?.querySelector('[data-photo-enlarge]');
            state.personPhotoViewer = false;
            requestAnimationFrame(() => { if (photoButton?.isConnected)
                photoButton.focus({ preventScroll: true }); });
        }
        function openCamera(target) { if (!state.busy)
            state.cameraTarget = target; }
        function photoCaptured(file) { const target = state.cameraTarget; if (!target)
            return; selectedFile = file; state.captureName = file.name; if (target !== 'file') {
            clearProfilePreview();
            state.profilePhotoPreview = URL.createObjectURL(file);
            if (target === 'user-photo')
                state.modal.form.remove_photo = false;
            if (target === 'photo')
                state.personPhotoRemoved = false;
        } state.cameraTarget = ''; }
        function reviewDocument(doc, status) { openModal('review', status === 'validated' ? 'Validar documento' : status === 'archived' ? 'Arquivar documento' : 'Rejeitar documento', [field('notes', 'Justificativa da análise', 'textarea', true, undefined, true)], {}, doc); state.modal.action = status; }
        function waiveDocument() { openModal('waiver', 'Dispensar documento obrigatório', [field('document_type_id', 'Tipo de documento', 'select', true, options('document-types')), field('reason', 'Motivo da dispensa', 'textarea', true, undefined, true)]); }
        function issueDocument(kind = 'student_record', enrollment = null) {
            const selected = state.selectedStudent;
            if (!selected && !enrollment)
                return;
            const enrollmentChoices = (selected?.enrollments || []).map(e => ({ value: e.id, label: text(e.number) + ' · ' + getName('academic-years', e.academic_year_id) }));
            const fields = [field('kind', 'Documento', 'select', true, [{ value: 'student_record', label: 'Ficha do aluno' }, { value: 'enrollment_receipt', label: 'Comprovante de matrícula' }, { value: 'enrollment_declaration', label: 'Declaração de matrícula' }, { value: 'enrollment_form', label: 'Ficha de matrícula (inclusive rascunho)' }]), field('enrollment_id', 'Matrícula (comprovantes e declarações exigem situação ativa)', 'select', false, enrollment ? [{ value: enrollment.id, label: text(enrollment.number) }] : enrollmentChoices)];
            fields.push(field('orientation', 'Orientação da ficha do aluno', 'select', false, [{ value: 'portrait', label: 'Retrato' }, { value: 'landscape', label: 'Paisagem' }]));
            openModal('issue', 'Emitir documento em PDF', fields, { kind, enrollment_id: enrollment?.id || '' }, enrollment);
        }
        async function newProtocol(row = null) {
            await safe(async () => {
                if (row?.requester_user_id) {
                    const fields = [field('due_on', 'Prazo', 'date'), field('status', 'Situação', 'select', true, ['open', 'in_progress', 'waiting', 'completed', 'cancelled'].map(v => ({ value: v, label: label(v) })))];
                    openModal('protocol', 'Atualizar protocolo', fields, valuesFrom(row, fields), row);
                    return;
                }
                await searchStudents();
                const studentId = text(row?.student_id) || state.selectedStudent?.id;
                if (studentId && !state.studentChoices.some(s => s.id === studentId))
                    state.studentChoices.unshift(await PigeAPI.request(base() + '/students/' + studentId));
                const fields = [field('kind', 'Tipo de solicitação', 'text', true), field('student_id', 'Aluno (opcional)', 'student'), field('description', 'Descrição / observações', 'textarea', false, undefined, true), field('due_on', 'Prazo', 'date'), field('status', 'Situação', 'select', true, ['open', 'in_progress', 'waiting', 'completed', 'cancelled'].map(v => ({ value: v, label: label(v) })))];
                openModal('protocol', row ? 'Atualizar protocolo' : 'Abrir protocolo', fields, row ? valuesFrom(row, fields) : { status: 'open', student_id: studentId || '' }, row);
            });
        }
        async function editIdentity() {
            await safe(async () => {
                await PigeInstitution.load();
                const fields = [field('display_name', 'Nome de apresentação da escola', 'text', true), field('short_name', 'Nome curto no aplicativo', 'text', true), field('primary_color', 'Cor principal', 'color', true), field('secondary_color', 'Cor dos títulos', 'color', true), field('font_family', 'Tipografia', 'select', true, [{ value: 'system', label: 'Padrão do dispositivo' }, { value: 'arial', label: 'Arial' }, { value: 'verdana', label: 'Verdana' }, { value: 'georgia', label: 'Georgia' }, { value: 'times', label: 'Times New Roman' }, { value: 'custom', label: 'Fonte própria da escola (tela e PDF)' }]), field('logo', 'Logotipo da escola (PNG, JPEG ou WebP)', 'identity-logo', false, undefined, true), field('font', 'Fonte da escola para tela e PDF (TTF ou WOFF2)', 'identity-font', false, undefined, true), field('font_license_confirmed', 'Confirmo a licença de uso web e incorporação em PDF da fonte enviada', 'checkbox'), field('remove_logo', 'Remover o logotipo atual', 'checkbox'), field('remove_font', 'Remover a fonte enviada anteriormente', 'checkbox'), field('show_login_portal_links', 'Exibir atalhos dos portais do professor e da família no login do gestor', 'checkbox', false, undefined, true)];
                const links = await PigeAPI.request('/institution/access-links');
                const identity = PigeInstitution.state;
                openModal('identity', 'Identidade visual da escola', fields, { display_name: identity.display_name, short_name: identity.short_name, primary_color: identity.primary_color, secondary_color: identity.secondary_color, font_family: identity.font_family, show_login_portal_links: identity.show_login_portal_links }, { id: '1', version: identity.version, ...links });
            });
        }
        async function editEmbedding() {
            await safe(async () => {
                state.embeddingProbe = { busy: false, message: '', frame_policy: '', x_frame_options: '' };
                const row = await PigeAPI.request('/institution/embedding');
                const fields = [field('enabled', 'Permitir abertura dentro dos sites autorizados', 'checkbox'), field('allowed_origins', 'Origens autorizadas — uma por linha', 'textarea', false, undefined, true), field('current_password', 'Sua senha atual para confirmar a alteração', 'password', true)];
                openModal('embedding-security', 'Incorporação no HUB', fields, { enabled: Boolean(row.enabled), allowed_origins: row.allowed_origins.join('\n'), current_password: '' }, row);
            });
        }
        async function probeEmbedding() {
            const probe = state.embeddingProbe;
            probe.busy = true;
            probe.message = '';
            probe.frame_policy = '';
            probe.x_frame_options = '';
            try {
                let method = 'HEAD';
                let response = await fetch('/', { method, cache: 'no-store', credentials: 'omit' });
                if (response.status === 405) {
                    method = 'GET';
                    response = await fetch('/', { method, cache: 'no-store', credentials: 'omit' });
                }
                const policies = response.headers.get('Content-Security-Policy') || '';
                probe.frame_policy = policies.split(/[,;]/).map(s => s.trim()).filter(s => s.startsWith('frame-ancestors')).join(' | ');
                probe.x_frame_options = response.headers.get('X-Frame-Options') || '';
                const blocked = probe.frame_policy.includes("'none'") || probe.x_frame_options.toUpperCase() === 'DENY';
                probe.message = method + ' ' + response.status + ' · versão ' + (response.headers.get('X-App-Version') || 'não informada') + '. ' + (blocked ? 'A resposta pública ainda bloqueia incorporação. Salve as origens e confira se o proxy acrescenta restrições.' : 'Confira abaixo se a origem exata do HUB está autorizada em todas as políticas. O teste final é a abertura pelo navegador no HUB.');
                if (method === 'GET')
                    probe.message += ' O HEAD respondeu 405: a imagem/rota pública ainda precisa ser atualizada.';
            }
            catch (error) {
                probe.message = 'Não foi possível verificar a resposta pública: ' + (error instanceof Error ? error.message : String(error));
            }
            finally {
                probe.busy = false;
            }
        }
        function identityFileChange(event, key) { if (key === 'logo' || key === 'font')
            identityFiles[key] = event.target.files?.[0]; }
        async function manageUnits() { await navigate('academic'); if (shell)
            await desks.get('academic')?.context.setCatalog('units');
        else
            await setCatalog('units'); }
        function editMaintainer() {
            const row = state.companies.find(c => c.id === school()?.company_id);
            if (!row)
                return;
            const fields = companyFields();
            openModal('company-edit', 'Dados da mantenedora', fields, valuesFrom(row, fields), row);
        }
        function newCompany() { openModal('company', 'Cadastrar empresa / mantenedora', companyFields()); }
        const familyAssistFields = ['name', 'cpf', 'birth_date', 'phone', 'email', 'rg', 'rg_issuer', 'birth_certificate', 'mother_name', 'father_name', 'postal_code', 'street', 'address_number', 'address_complement', 'district', 'city', 'state', 'country', 'address'];
        const companyExtra = [['trade_name', 'Nome fantasia'], ['address', 'Endereço completo'], ['postal_code', 'CEP'], ['street', 'Logradouro'], ['address_number', 'Número'], ['address_complement', 'Complemento'], ['district', 'Bairro'], ['city', 'Cidade'], ['state', 'UF'], ['country', 'País'], ['phone', 'Telefone'], ['email', 'E-mail'], ['registration_status', 'Situação cadastral'], ['opened_on', 'Abertura'], ['legal_nature', 'Natureza jurídica'], ['main_activity', 'Atividade principal']];
        const setupCompany = Vue.reactive(Object.fromEntries([['name', ''], ['document', ''], ...companyExtra.map(([key]) => [key, ''])]));
        const setupCompanyFields = ['name', 'document', ...companyExtra.map(([key]) => key)];
        function companyFields() { return [field('name', 'Razão social', 'text', true), field('document', 'CPF / CNPJ'), ...companyExtra.map(([key, caption]) => field(key, caption, key === 'email' ? 'email' : 'text'))]; }
        const assistRequest = PigeAPI.request;
        function assistEligible() { return isPersonModal() || ['company', 'company-edit', 'school'].includes(state.modal.kind); }
        function assistFields() { return state.modal.fields.filter(f => f.type !== 'enrollment-details' && modalFieldRelevant(f)).map(f => f.key); }
        function assistCompany() { return ['company', 'company-edit'].includes(state.modal.kind); }
        async function setupLookup(path, options = {}) { return PigeAPI.request(path, { ...options, headers: { 'X-Setup-Token': state.setup.token } }); }
        async function readResponsibleDocument(id) { await safe(async () => { await searchPersons(); openModal('ocr-target', 'Escolher pessoa responsável para a leitura', [field('person_id', 'Pessoa responsável cadastrada', 'person', true)]); state.assistSource = base() + '/files/' + id + '/ocr'; }); }
        function readStudentDocument(id) { editStudent(); state.assistSource = base() + '/files/' + id + '/ocr'; }
        async function editIntake() { await safe(async () => { const cfg = await PigeAPI.request('/institution/intake'); openModal('intake-settings', 'Leitura de documentos e consultas cadastrais', [field('ocr_enabled', 'Ler dados de documentos', 'checkbox'), field('lookups_enabled', 'Permitir consulta online de CNPJ e CEP', 'checkbox')], { ocr_enabled: Boolean(cfg.ocr_enabled), lookups_enabled: Boolean(cfg.lookups_enabled) }, cfg); }); }
        function newSchool(row = null) {
            const fields = [field('company_id', 'Empresa / mantenedora', 'select', true, state.companies.map(c => ({ value: c.id, label: text(c.name) }))), field('name', 'Nome da escola', 'text', true), field('address', 'Endereço', 'text', false, undefined, true), field('phone', 'Telefone'), field('email', 'E-mail', 'email'), field('document_policy', 'Pendências na ativação da matrícula', 'select', true, [{ value: 'warn', label: 'Avisar sem bloquear' }, { value: 'block', label: 'Exigir validação dos documentos obrigatórios' }]), field('active', 'Escola ativa', 'checkbox')];
            if (typeof row?.diary_catalog === 'boolean')
                fields.push(field('diary_catalog', 'Habilitar catálogo curricular do Diário', 'checkbox'));
            openModal('school', row ? 'Editar escola' : 'Cadastrar escola', fields, row ? valuesFrom(row, fields) : { document_policy: 'warn', active: true }, row);
        }
        function editSupportHub() {
            if (!state.schoolId)
                return;
            const fields = [field('enabled', 'Ativar atendimento', 'checkbox'),
                field('base_url', 'Endereço do serviço', 'url', false, undefined, true),
                field('token', 'Chave do canal de atendimento', 'password', false, undefined, true),
                field('position', 'Posição do botão', 'select', true, [{ value: 'left', label: 'Esquerda' }, { value: 'right', label: 'Direita' }]),
                field('widget_type', 'Tipo do botão', 'select', true, [{ value: 'expanded_bubble', label: 'Com texto' }, { value: 'standard', label: 'Compacto' }]),
                field('launcher_title', 'Texto do botão', 'text', true), field('launcher_tooltip', 'Título do botão ao passar o mouse')];
            openModal('support-hub', 'Atendimento da escola', fields, { ...state.supportHub, token: '', enabled_areas: [...(state.supportHub.enabled_areas || [])] }, { ...state.supportHub, school_id: state.schoolId });
            state.modal.form.enabled_areas = [...(state.supportHub.enabled_areas || [])];
            state.modalInitial = JSON.stringify(state.modal.form);
        }
        async function loadMyPhoto() {
            const id = state.user?.id;
            if (state.userPhotoUrl)
                URL.revokeObjectURL(state.userPhotoUrl);
            state.userPhotoUrl = '';
            if (!id || !state.user?.has_photo)
                return;
            try {
                const url = await PigeAPI.objectUrl('/auth/profile/photo');
                if (state.user?.id === id)
                    state.userPhotoUrl = url;
                else
                    URL.revokeObjectURL(url);
            }
            catch { /* Foto não bloqueia a sessão. */ }
        }
        function clearProfilePreview() { if (state.profilePhotoPreview)
            URL.revokeObjectURL(state.profilePhotoPreview); state.profilePhotoPreview = ''; }
        function myPhotoChange(event) {
            clearProfilePreview();
            selectedFile = event.target.files?.[0] || null;
            if (selectedFile && selectedFile.size > 2 * 1024 * 1024) {
                state.modal.error = 'A foto deve ter no máximo 2 MB.';
                selectedFile = null;
                return;
            }
            if (selectedFile) {
                state.profilePhotoPreview = URL.createObjectURL(selectedFile);
                state.modal.form.remove_photo = false;
            }
        }
        async function editMyProfile() {
            await safe(async () => {
                const row = await PigeAPI.request('/auth/profile');
                const fields = [field('name', 'Nome de exibição', 'text', true), field('email', 'E-mail de acesso', 'email', true), field('phone', 'Telefone / WhatsApp', 'tel'), field('job_title', 'Cargo / função'), field('department', 'Setor / departamento'), field('photo', 'Foto do usuário (PNG, JPEG ou WebP, até 2 MB)', 'user-photo', false, undefined, true), field('remove_photo', 'Remover minha foto', 'checkbox'), field('bio', 'Sobre mim', 'textarea', false, undefined, true), field('current_password', 'Senha atual (somente para trocar o e-mail)', 'password')];
                clearProfilePreview();
                openModal('my-profile', 'Meu perfil', fields, { ...valuesFrom(row, fields), remove_photo: false }, row);
            });
        }
        function profilePassword() { if (modalDirty()) {
            state.modal.error = 'Salve ou cancele as alterações antes de trocar a senha.';
            return;
        } password(); }
        function password() { openModal('password', 'Alterar minha senha', [field('current_password', 'Senha atual', 'password', true), field('new_password', 'Nova senha (mínimo 12 caracteres)', 'password', true)]); }
        function archiveStudent() { if (state.selectedStudent)
            openModal('archive', 'Arquivar cadastro do aluno', [field('reason', 'Justificativa', 'textarea', true, undefined, true)], {}, state.selectedStudent); }
        async function downloadFile(id, name = 'documento.pdf') { await safe(() => PigeAPI.download(base() + '/files/' + id + '/download', name)); }
        async function saveModal(activateEnrollment = false) {
            const modal = state.modal, scope = schoolSequence;
            if (!modal.kind || state.busy || confirmingEnrollment || dossier.state.loading || !await validateModal() || state.busy || confirmingEnrollment)
                return;
            const activate = modal.kind === 'enrollment' && activateEnrollment === true;
            if (activate) {
                confirmingEnrollment = true;
                try {
                    if (!await PigeDialogs.confirm('A matrícula será efetivada na turma selecionada e ocupará a vaga agora.', { title: 'Efetivar matrícula?', confirmLabel: 'Efetivar matrícula', cancelLabel: 'Voltar' }))
                        return;
                }
                finally {
                    confirmingEnrollment = false;
                }
            }
            if (scope !== schoolSequence || state.modal !== modal || state.busy)
                return;
            state.busy = true;
            modal.error = '';
            const form = { ...modal.form }, target = modal.target, studentId = modal.enrollmentReturn?.student.id || state.selectedStudent?.id;
            let createdStudent = null;
            let savedPersonId = '';
            try {
                const photo = selectedFile;
                delete form.photo;
                if (modal.kind === 'ocr-target') {
                    const source = state.assistSource;
                    const data = await PigeAPI.request(base() + '/persons/' + form.person_id + '/dossier');
                    editPerson(data.person);
                    state.assistSource = source;
                    return;
                }
                if (modal.kind === 'reuse') {
                    await useExisting();
                    return;
                }
                if (dossier.eligible(modal.kind)) {
                    const saved = await dossier.save(modal.kind, form, photo, state.personPhotoRemoved);
                    savedPersonId = saved.person.id;
                    if (modal.kind === 'student' && saved.profiles.student)
                        createdStudent = { ...saved.profiles.student, person: saved.person };
                }
                else if (modal.kind === 'business' || modal.kind === 'business-existing') {
                    const details = {};
                    for (const key of ['contact_name', 'category', 'reference', 'notes']) {
                        details[key] = form['business_' + key] || '';
                        delete form['business_' + key];
                    }
                    const endpoint = base() + '/business-persons/' + modal.action;
                    if (modal.kind === 'business-existing') {
                        await PigeAPI.post(endpoint, { person_id: target.id, version: target.version, details });
                        savedPersonId = target.id;
                    }
                    else if (target) {
                        await PigeAPI.patch(endpoint + '/' + target.id, { version: target.version, person: form, details, ...(state.personPhotoRemoved ? { remove_photo: true } : {}) });
                        savedPersonId = target.id;
                    }
                    else {
                        const created = await PigeAPI.post(endpoint, { person: form, details });
                        savedPersonId = created.id;
                    }
                }
                else if (modal.kind === 'student-existing') {
                    const studentData = {};
                    for (const key of studentFieldKeys) {
                        studentData[key] = form[key] ?? '';
                    }
                    createdStudent = await PigeAPI.post(base() + '/students', { person_id: target.id, ...studentData });
                    savedPersonId = target.id;
                }
                else if (modal.kind === 'student') {
                    const studentData = {};
                    for (const key of studentFieldKeys) {
                        studentData[key] = form[key] ?? '';
                        delete form[key];
                    }
                    const types = Array.isArray(form.person_types) ? form.person_types.map(text) : [];
                    const person = { ...form, person_types: Array.from(new Set([...types, 'student'])), cpf: form.cpf || null, birth_date: form.birth_date || null, rg_issued_on: form.rg_issued_on || null, is_guardian: false };
                    const previous = text(studentData.previous_school);
                    createdStudent = await PigeAPI.post(base() + '/students', { person, previous_school: previous, ...studentData });
                    savedPersonId = createdStudent.person.id;
                }
                else if (modal.kind === 'student-edit') {
                    const studentData = {};
                    for (const key of studentFieldKeys) {
                        studentData[key] = form[key] ?? '';
                        delete form[key];
                    }
                    const personTarget = target.person;
                    const types = Array.isArray(form.person_types) ? form.person_types.map(text) : [];
                    await PigeAPI.patch(base() + '/persons/' + personTarget.id, { version: personTarget.version, data: { ...form, person_types: Array.from(new Set([...types, 'student'])), cpf: form.cpf || null, birth_date: form.birth_date || null, rg_issued_on: form.rg_issued_on || null, is_guardian: Boolean(personTarget.is_guardian) } });
                    await PigeAPI.patch(base() + '/students/' + target.id, { version: target.version, data: studentData });
                    savedPersonId = personTarget.id;
                }
                else if (['teacher', 'teacher-existing', 'teacher-edit', 'employee', 'employee-existing', 'employee-edit'].includes(modal.kind)) {
                    const isTeacher = modal.kind.startsWith('teacher'), profileKeys = isTeacher ? teacherProfileKeys : employeeProfileKeys;
                    const profileData = {};
                    for (const key of profileKeys) {
                        profileData[key] = form[key] ?? (key === 'workload_hours' ? 0 : '');
                        delete form[key];
                    }
                    if (modal.kind.endsWith('-existing')) {
                        await PigeAPI.post(base() + '/' + (isTeacher ? 'teachers' : 'employees'), { person_id: target.id, ...profileData });
                        savedPersonId = target.id;
                    }
                    else if (modal.kind.endsWith('-edit')) {
                        const personTarget = target.person;
                        const types = Array.isArray(form.person_types) ? form.person_types.map(text) : [];
                        await PigeAPI.patch(base() + '/persons/' + personTarget.id, { version: personTarget.version, data: { ...form, person_types: Array.from(new Set([...types, isTeacher ? 'teacher' : 'employee'])), cpf: form.cpf || null, birth_date: form.birth_date || null, rg_issued_on: form.rg_issued_on || null, is_guardian: Boolean(personTarget.is_guardian) } });
                        await PigeAPI.patch(base() + '/' + (isTeacher ? 'teachers' : 'employees') + '/' + target.id, { version: target.version, data: profileData });
                        savedPersonId = personTarget.id;
                    }
                    else {
                        const types = Array.isArray(form.person_types) ? form.person_types.map(text) : [];
                        const person = { ...form, person_types: Array.from(new Set([...types, isTeacher ? 'teacher' : 'employee'])), cpf: form.cpf || null, birth_date: form.birth_date || null, rg_issued_on: form.rg_issued_on || null, is_guardian: false };
                        const created = await PigeAPI.post(base() + '/' + (isTeacher ? 'teachers' : 'employees'), { person, ...profileData });
                        savedPersonId = text(created.person?.id);
                    }
                }
                else if (modal.kind === 'guardian' || modal.kind === 'person') {
                    const types = Array.isArray(form.person_types) ? form.person_types.map(text) : [];
                    if (modal.kind === 'guardian')
                        types.push('guardian');
                    const data = { ...form, person_types: Array.from(new Set(types)), cpf: form.cpf || null, birth_date: form.birth_date || null, rg_issued_on: form.rg_issued_on || null, is_guardian: modal.kind === 'guardian' ? true : Boolean(target?.is_guardian) };
                    if (target) {
                        await PigeAPI.patch(base() + '/persons/' + target.id, { version: target.version, data });
                        savedPersonId = target.id;
                    }
                    else {
                        const created = await PigeAPI.post(base() + '/persons', data);
                        savedPersonId = created.id;
                    }
                }
                if (photo && savedPersonId && !dossier.eligible(modal.kind)) {
                    const photoData = new FormData();
                    photoData.append('file', photo);
                    await PigeAPI.request(base() + '/persons/' + savedPersonId + '/photo', { method: 'POST', body: photoData });
                }
                if (modal.kind === 'catalog') {
                    if (modal.action === 'document-types')
                        form.grade_id = form.grade_id || null;
                    if (modal.action === 'class-groups')
                        form.capacity = Number(form.capacity);
                    if (target)
                        await PigeAPI.patch(base() + '/' + modal.action + '/' + target.id, { version: target.version, data: form });
                    else
                        await PigeAPI.post(base() + '/' + modal.action, form);
                }
                else if (modal.kind === 'link' || modal.kind === 'link-edit') {
                    if (target)
                        await PigeAPI.patch(base() + '/students/' + studentId + '/guardians/' + target.id, { version: target.version, data: { ...form, person_id: target.person_id } });
                    else
                        await PigeAPI.post(base() + '/students/' + studentId + '/guardians', { ...form, active: true });
                    if (modal.enrollmentReturn) {
                        if (state.modal !== modal)
                            return;
                        resumeEnrollment(modal.enrollmentReturn);
                        state.modal.error = '';
                        state.success = 'Vínculo salvo. Confira a turma e efetive a matrícula.';
                        return;
                    }
                }
                else if (modal.kind === 'enrollment') {
                    form.financial_person_id = form.financial_person_id || null;
                    await PigeAPI.post(base() + '/enrollments' + (activate ? '?activate=true' : ''), form);
                }
                else if (modal.kind === 'draft-edit')
                    await PigeAPI.patch(base() + '/enrollments/' + target.id, { ...form, version: target.version });
                else if (modal.kind === 'protocol-contact' || modal.kind === 'protocol-reply') {
                    let data;
                    if (modal.kind === 'protocol-contact') {
                        if (!modal.lookup?.role || !form.requester_user_id)
                            throw new Error('Selecione o solicitante que receberá o atendimento.');
                        const teacher = modal.lookup.role === 'teacher';
                        if (!teacher && !eligibleProtocolStudents().some(student => student.id === form.student_id))
                            throw new Error('Selecione um aluno com vínculo autorizado para esta categoria.');
                        data = await PigeAPI.post(base() + '/protocols', { kind: text(form.kind).trim(), description: text(form.description).trim(),
                            requester_user_id: form.requester_user_id, category: form.category, student_id: teacher ? null : form.student_id, client_key: modal.action });
                    }
                    else {
                        const payload = new FormData();
                        payload.set('message', text(form.message).trim());
                        payload.set('client_key', modal.action);
                        if (photo)
                            payload.set('file', photo);
                        data = await PigeAPI.request(base() + '/protocols/' + encodeURIComponent(target.id) + '/messages', { method: 'POST', body: payload });
                    }
                    if (state.modal !== modal)
                        return;
                    const schoolId = state.schoolId;
                    state.modal = blankModal();
                    const cleared = state.modal;
                    state.success = modal.kind === 'protocol-contact' ? 'Atendimento iniciado no portal.' : 'Resposta publicada no portal.';
                    await safe(loadPage);
                    if (state.schoolId !== schoolId || state.modal !== cleared)
                        return;
                    if (modal.kind === 'protocol-reply')
                        showProtocol(data);
                    else
                        await viewProtocol(data.id);
                    return;
                }
                else if (modal.kind === 'protocol-note')
                    await PigeAPI.post(base() + '/protocols/' + target.id + '/notes', { ...form, version: target.version });
                else if (modal.kind === 'movement')
                    await PigeAPI.post(base() + '/enrollments/' + target.id + '/movements', { ...form, version: target.version, action: modal.action });
                else if (modal.kind === 'reenroll')
                    await PigeAPI.post(base() + '/enrollments/' + target.id + '/reenroll', form);
                else if (modal.kind === 'upload') {
                    if (!selectedFile)
                        throw new Error('Selecione o documento.');
                    const data = new FormData();
                    data.append('file', selectedFile);
                    for (const key of ['document_type_id', 'expires_on', 'notes'])
                        if (form[key])
                            data.append(key, text(form[key]));
                    await PigeAPI.request(base() + '/students/' + studentId + '/documents', { method: 'POST', body: data });
                }
                else if (modal.kind === 'review')
                    await PigeAPI.patch(base() + '/student-documents/' + target.id, { version: target.version, status: modal.action, notes: form.notes });
                else if (modal.kind === 'waiver')
                    await PigeAPI.post(base() + '/students/' + studentId + '/document-waivers', form);
                else if (modal.kind === 'issue') {
                    const id = studentId || text(target?.student_id);
                    const result = await PigeAPI.post(base() + '/students/' + id + '/issued-documents', { kind: form.kind, enrollment_id: form.enrollment_id || null, orientation: form.kind === 'student_record' ? (form.orientation || null) : null });
                    try {
                        await PigeAPI.download(base() + '/files/' + text(result.file_id) + '/download', text(form.kind) + '.pdf');
                    }
                    catch {
                        state.modal = blankModal();
                        throw new Error('Documento emitido. Abra Documentos na ficha do aluno para baixar a via salva.');
                    }
                }
                else if (modal.kind === 'protocol') {
                    if (target?.requester_user_id)
                        Object.assign(form, { kind: target.kind, description: target.description, student_id: target.student_id });
                    form.student_id = form.student_id || null;
                    form.due_on = form.due_on || null;
                    if (target)
                        await PigeAPI.patch(base() + '/protocols/' + target.id, { version: target.version, data: form });
                    else
                        await PigeAPI.post(base() + '/protocols', form);
                }
                else if (modal.kind === 'support-hub') {
                    const schoolId = text(target?.school_id);
                    if (!schoolId || schoolId !== state.schoolId)
                        throw new Error('Selecione a escola para configurar o atendimento.');
                    const saved = await PigeAPI.request('/schools/' + schoolId + '/support-hub', { method: 'PUT', body: JSON.stringify({
                            version: target?.version,
                            enabled: Boolean(form.enabled),
                            enabled_areas: form.enabled_areas,
                            base_url: text(form.base_url),
                            token: text(form.token),
                            position: text(form.position) || 'left',
                            widget_type: text(form.widget_type) || 'expanded_bubble',
                            launcher_title: text(form.launcher_title) || 'Suporte', launcher_tooltip: text(form.launcher_tooltip) || 'Abrir Conversa',
                        }) });
                    state.supportHub = saved;
                    refreshSupport();
                    void loadPersonalTools();
                }
                else if (modal.kind === 'identity') {
                    const body = new FormData();
                    for (const key of ['logo', 'font'])
                        delete form[key];
                    body.set('payload', JSON.stringify({ ...form, version: target.version }));
                    if (identityFiles.logo)
                        body.set('logo', identityFiles.logo);
                    if (identityFiles.font)
                        body.set('font', identityFiles.font);
                    const identity = await PigeAPI.request('/institution/identity', { method: 'PUT', body });
                    PigeInstitution.apply(identity);
                }
                else if (modal.kind === 'mfa-policy') {
                    const updated = await PigeAPI.request('/institution/mfa', { method: 'PUT', body: JSON.stringify({ ...form, version: target.version }) });
                    state.modal = blankModal();
                    if (updated.requires_login) {
                        await logout();
                        state.success = 'Política de 2FA atualizada. Todos devem entrar novamente.';
                    }
                    return;
                }
                else if (modal.kind === 'embedding-security') {
                    const updated = await PigeAPI.request('/institution/embedding', { method: 'PUT', body: JSON.stringify({ version: target.version, enabled: Boolean(form.enabled), allowed_origins: text(form.allowed_origins).split(/\r?\n/).map(v => v.trim()).filter(Boolean), current_password: form.current_password }) });
                    state.modal = blankModal();
                    if (updated.requires_login) {
                        await logout();
                        state.success = 'Origens atualizadas. Entre novamente; os demais acessos também precisarão se autenticar.';
                        return;
                    }
                    state.success = 'Segurança de incorporação atualizada.';
                    return;
                }
                else if (modal.kind === 'intake-settings')
                    await PigeAPI.request('/institution/intake', { method: 'PUT', body: JSON.stringify({ ...form, version: target.version }) });
                else if (modal.kind === 'company-edit')
                    await PigeAPI.patch('/companies/' + target.id, { version: target.version, data: form });
                else if (modal.kind === 'company')
                    await PigeAPI.post('/companies', form);
                else if (modal.kind === 'school') {
                    if (target)
                        await PigeAPI.patch('/schools/' + target.id, { version: target.version, data: form });
                    else
                        await PigeAPI.post('/schools', form);
                    state.schools = await PigeAPI.request('/schools');
                }
                else if (modal.kind === 'my-profile') {
                    const body = new FormData();
                    const { photo, ...payload } = form;
                    body.set('payload', JSON.stringify({ ...payload, version: target.version }));
                    if (selectedFile)
                        body.set('photo', selectedFile);
                    const updated = await PigeAPI.request('/auth/profile', { method: 'PUT', body });
                    state.modal = blankModal();
                    clearProfilePreview();
                    if (updated.requires_login) {
                        await logout();
                        state.login.email = updated.email;
                        state.success = 'E-mail atualizado. Entre novamente.';
                        return;
                    }
                    state.user = updated;
                    await loadMyPhoto();
                    state.success = 'Perfil atualizado.';
                    return;
                }
                else if (modal.kind === 'password') {
                    await PigeAPI.post('/auth/change-password', form);
                    state.modal = blankModal();
                    await logout();
                    state.success = 'Senha alterada. Entre novamente.';
                    return;
                }
                else if (modal.kind === 'archive')
                    await PigeAPI.post(base() + '/students/' + studentId + '/archive', { version: target.version, data: { reason: form.reason } });
                if (photo || state.personPhotoRemoved) {
                    selectedFile = null;
                    state.captureName = '';
                    clearProfilePreview();
                }
                state.personPhotoRemoved = false;
                state.modal = blankModal();
                state.success = modal.kind === 'enrollment' ? (activate ? 'Matrícula efetivada. A vaga está ocupada.' : 'Rascunho salvo. A vaga continua disponível.') : 'Operação concluída com sucesso.';
                if (!['protocol', 'protocol-note'].includes(modal.kind))
                    await loadCatalogs();
                if (createdStudent && state.page === 'enrollments') {
                    await loadPage();
                    state.success = 'Aluno cadastrado. Pesquise o nome no assistente para continuar.';
                }
                else if (createdStudent)
                    await viewStudent(createdStudent.id);
                else if (studentId) {
                    const tab = state.studentTab;
                    await viewStudent(studentId);
                    state.studentTab = tab;
                }
                else {
                    if (state.personRecord && savedPersonId === state.personRecord.person.id)
                        await viewPersonRecord(state.personRecord.person, state.recordTab);
                    await loadPage();
                }
                if (modal.kind === 'protocol-note')
                    await viewProtocol(target.id);
                if (modal.kind === 'draft-edit')
                    await viewEnrollment(target.id);
            }
            catch (error) {
                state.busy = false;
                modal.error = error instanceof Error ? error.message : String(error);
                const errors = error?.fields || [];
                const key = errors[0]?.field.split('.').at(-1);
                const field = modal.fields.find(f => f.key === key || f.key === 'business_' + key);
                if (field) {
                    state.modalSection = fieldSection(field);
                    await Vue.nextTick();
                    const input = document.getElementById('modal-field-' + field.key);
                    const details = input?.closest('details');
                    if (details)
                        details.open = true;
                    await Vue.nextTick();
                    input?.focus();
                }
                if (state.modal !== modal)
                    notify(error);
            }
            finally {
                state.busy = false;
            }
        }
        async function loadReport() { await safe(async () => { if (!state.reportClass) {
            state.reportRows = [];
            return;
        } const result = await PigeAPI.request(base() + '/reports/class/' + state.reportClass); state.reportRows = result.items; }); }
        async function exportStudents() { await safe(() => PigeAPI.download(base() + '/reports/students.csv', 'alunos.csv')); }
        async function exportClass() { if (state.reportClass)
            await safe(() => PigeAPI.download(base() + '/reports/class/' + state.reportClass + '/pdf', 'alunos-da-turma.pdf')); }
        async function requestLogout() {
            if (await confirmWorkspaceExit('Sair da aplicação?', 'Descartar e sair'))
                await logout();
        }
        async function logout() {
            if (shell) {
                if (state !== primaryDesk.context.state)
                    return primaryDesk.context.logout();
                resetDesks();
            }
            ++assistantStatusRequest;
            assistantStatus.school = '';
            assistantStatus.user = '';
            assistantStatus.value = { enabled: false, can_configure: false, configured: false, version: null };
            ++schoolSequence;
            ++sequence;
            rail.close();
            PigeSupport.dispose();
            state.cameraTarget = '';
            state.captureName = '';
            state.schoolLoading = false;
            try {
                await PigeAPI.post('/auth/logout', {});
            }
            catch { /* Limpar a interface mesmo sem rede. */ }
            if (state.userPhotoUrl)
                URL.revokeObjectURL(state.userPhotoUrl);
            state.userPhotoUrl = '';
            clearProfilePreview();
            closePersonRecord();
            PigeAPI.clear();
            state.schoolId = '';
            loadedSchoolId = '';
            state.profileContext = {};
            state.emailAvailable = false;
            state.certificateAlerts = [];
            state.user = null;
            state.page = 'dashboard';
            history.replaceState(null, '', '#/dashboard');
            state.selectedStudent = null;
            state.contractEnrollmentId = '';
            state.rows = [];
            state.dashboard = {};
            state.studentDocs = { items: [], checklist: [], issued: [] };
            state.history = [];
            state.studentProtocols = [];
            state.studentProtocolTotal = 0;
            resetFilters();
            state.personChoices = [];
            state.studentChoices = [];
            clearPhotos();
            state.catalogs = {};
            state.reportRows = [];
            state.companies = [];
            state.schools = [];
            state.supportHub = blankSupport();
            state.modal = blankModal();
            state.error = '';
            state.login.password = '';
            state.loginPasswordVisible = false;
            refreshSupport();
        }
        async function install() { if (shell && state !== primaryDesk.context.state)
            return primaryDesk.context.install(); if (installEvent) {
            await installEvent.prompt();
            installEvent = null;
            state.canInstall = false;
        } }
        async function updateApp() {
            if (shell && state !== primaryDesk.context.state)
                return primaryDesk.context.updateApp();
            if (!state.updateAvailable || updateRequested)
                return;
            if (waitingWorker) {
                updateRequested = true;
                waitingWorker.postMessage({ type: 'SKIP_WAITING' });
                return;
            }
            if (await confirmWorkspaceExit('Atualizar a aplicação?', 'Atualizar aplicação'))
                location.reload();
        }
        function setupPWA() {
            window.addEventListener('online', () => { state.online = true; });
            window.addEventListener('offline', () => { state.online = false; });
            window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); installEvent = event; state.canInstall = true; });
            window.addEventListener('pige:email-account-changed', event => { if (event.detail?.schoolId === state.schoolId)
                void loadPersonalTools(); });
            window.addEventListener('pige-session-expired', () => { void logout(); state.error = 'Sua sessão expirou. Entre novamente.'; });
            window.addEventListener('popstate', () => {
                // Voltar/avançar dispensa primeiro a decisão aberta. A guia continua no seu endereço.
                if (document.querySelector('dialog[open]'))
                    history.replaceState({}, '', '#/' + currentDesk.context.state.page);
            });
            window.addEventListener('hashchange', () => {
                const target = canonicalPage(location.hash.replace(/^#\/?/, ''));
                const ctx = currentDesk.context;
                if (target === ctx.state.page)
                    return;
                // O navegador já mudou o endereço. A rota visível permanece até a autorização da troca.
                history.replaceState({}, '', '#/' + ctx.state.page);
                if (target === 'community/site')
                    void ctx.openSiteEditor();
                else if (pageLabels[target])
                    void ctx.navigate(target);
            });
            if ('serviceWorker' in navigator && window.isSecureContext) {
                void navigator.serviceWorker.register('/sw.js').then(reg => {
                    if (reg.waiting) {
                        waitingWorker = reg.waiting;
                        state.updateAvailable = true;
                    }
                    reg.addEventListener('updatefound', () => { const worker = reg.installing; worker?.addEventListener('statechange', () => { if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                        waitingWorker = worker;
                        state.updateAvailable = true;
                    } }); });
                }).catch(() => { });
                navigator.serviceWorker.addEventListener('controllerchange', () => {
                    waitingWorker = null;
                    if (updateRequested) {
                        updateRequested = false;
                        void updateApp();
                    }
                });
            }
        }
        function dispose() {
            closePersonRecord();
            ++sequence;
            ++schoolSequence;
            ++personSearchSequence;
            ++studentSearchSequence;
            clearTimeout(personSearchTimer);
            clearTimeout(studentSearchTimer);
            clearPhotos();
            clearProfilePreview();
        }
        function assistantScope() {
            const academic = state.page === 'academic', group = (state.catalogs['class-groups'] || []).find(row => row.id === state.filters.class_group_id);
            const period = text(academic ? state.academicFilter.year : state.filters.academic_year_id || group?.academic_year_id) || 'all';
            const unit = text(academic ? state.academicFilter.unit : group?.unit_id) || 'all';
            return { period, unit, periodLabel: period === 'all' ? 'Todos os anos letivos' : getName('academic-years', period),
                unitLabel: unit === 'all' ? 'Todas as unidades' : getName('units', unit), label: 'Gestor · ' + (school()?.name || 'Instituição ativa') };
        }
        return { pageGroup, materialPages, stockPages, searchMenu, clearMenu, clearAcademicFilters, applyAcademicFilters, missingCatalogs, enrollmentDetailsError: PigeDossier.enrollmentDetailsError, enrollmentDetailsSummary: PigeDossier.enrollmentDetailsSummary, disabilityChoices: PigeDossier.disabilityChoices, learningDisorderChoices: PigeDossier.learningDisorderChoices, operator, tabIcon, rail, assistantScope, assistantTransport: PigeAPI.request, assistantDownload: PigeAPI.download, assistantStatus, assistantVisible, updateAssistantStatus, portalRole, openPortalAccess, printStaff, editorPhoto, personPhotoChange, hasSidebarPhoto, canEditSidebarPhoto, personPhotoExists, removeSidebarPhoto, openPhotoViewer, closePhotoViewer, viewPersonRecord, recordKind, recordTabs, recordDetails, editRecord, closePersonRecord, moreRecordFamily, openWorkshopCampaigns, openSiteEditor, studentList, studentSection, selectSchool, taskState, openDesk, closeDesk, closeOtherDesks, selectWorkspaceTab, toggleMenuGroup, toggleSidebar, sidebarRail, resumeForm, keyTabs, scrollTabs, pageAllowed, loadShell, landingPage, safe, initialize, setupPWA, dispose, afterMFA, dialogHost, academicPrepared, importedDataChanged, openCamera, photoCaptured, workshopPages, workshopViews: PigeWorkshops.managerViews, documentPages, configurationPages, supportAreas, supportAreaLabels, refreshAccess, isEnrollmentForm, enrollmentStudent, enrollmentClass, administrationPages, institutionTabs, catalogDescriptions, adminTool, manageRecord, lifecycleCompleted, request: PigeAPI.request, download: PigeAPI.download, state, base, familyAssistFields, assistRequest, assistFields, assistEligible, assistCompany, setupCompany, setupCompanyFields, companyExtra, setupLookup, readStudentDocument, readResponsibleDocument, editIntake, mfa: PigeMFA, dossier, selectedPersonTypes, availablePersonTypes, togglePersonType, lockedPersonType, familyRelevant, manageMFA, editMFAPolicy, editEmbedding, probeEmbedding, editMyProfile, myPhotoChange, profilePassword, registryPages, integrationPages, businessTypes, isBusiness, newBusiness, reusePerson, personDocument, modalSections, modalTab, visibleSection, modalFieldLabel, modalFieldRelevant, advancedPersonField, isPersonModal, personTypeOptions, personTypeLabel, modalDirty, contractDirty, identity: PigeInstitution.state, supportStatus: PigeSupport.status, editIdentity, identityFileChange, manageUnits, editMaintainer, text, can, isProfileRole, school, label, enrollmentLabel, date, cpf, initials, photoSrc, getName, options, pageLabels, financeNav, financePages, catalogLabels, configure, login, logout, requestLogout, navigate, changeSchool, setCatalog, search, page, loadPage, openSogoWebmail, webmailFrameLoaded, saveWebmailPreference, saveWebmailDefault, emailTab, emailTabs, currentEmailTab, emailTabKeys, legacyImportFileChange, previewLegacyImport, applyLegacyImport, populatedImportTables, downloadLegacyArchive, viewStudent, newPerson, newStudent, editStudent, newGuardian, newTeacher, editTeacher, newEmployee, editEmployee, editPerson, newCatalog, newEnrollment, viewEnrollment, contractsForEnrollment, startMovement, reenroll, newLink, enrollmentLinkStudentId, linkFromEnrollment, editLink, uploadDocument, fileChange, reviewDocument, waiveDocument, issueDocument, downloadFile, newProtocol, newCompany, newSchool, editSupportHub, password, archiveStudent, closeModal, saveModal, loadReport, exportStudents, exportClass, searchStudents, searchPersons, filteredClasses, clearFilters, yearChanged, editDraft, viewProtocol, protocolNote, timestamp, protocolReceipt, replyProtocol, startPortalProtocol, protocolLabels, protocolQueryChanged, searchProtocolRequesters, chooseProtocolRequester, eligibleProtocolStudents, syncProtocolStudent, protocolNoticeLabel, protocolEvents, protocolAttachment, exportPendencies, install, updateApp };
    }
    const components = { 'assistant-operator': PigeOperator.component, 'assistant-core-panel': PigeAssistant.component, 'workshop-panel': PigeWorkshops.component, 'operations-panel': PigeOperations.component, 'educacenso-panel': PigeEducacenso.component, 'contract-value-field': PigeContractFields.component, 'enrollment-workflow': PigeEnrollmentWorkflow.component, 'academic-preparation': PigeAcademicPreparation.component, 'notification-email': PigeNotificationEmail.component, 'camera-capture': PigeCamera.component, 'users-panel': PigeUsers.component, 'institutional-email': PigeEmail.component, 'audit-panel': PigeAudit.component, 'lifecycle-panel': PigeLifecycle.component, 'mailcow-panel': PigeMailcow.component, 'school-community': PigeCommunity.component, 'learning-panel': PigeLearning.component, 'reports-panel': PigeReports.component, 'legacy-import-panel': PigeLegacyImport.component, 'diagnostics-panel': PigeDiagnostics.component, 'expansion-panel': PigeExpansion.component, 'diary-panel': PigeDiary.component, 'contracts-panel': PigeContracts.component, 'signing-panel': PigeSigning.component, 'assist-panel': PigeAssist.component };
    function mountDesk(page, shared, portalTarget) {
        const node = document.createElement('div');
        const layer = shell ? document.createElement('div') : null;
        const context = createDesk(layer);
        if (portalTarget)
            context.state.portalTarget = portalTarget;
        if (shared) {
            for (const key of ['user', 'schoolId', 'schools', 'catalogs', 'configured', 'online', 'userPhotoUrl', 'canInstall', 'updateAvailable', 'emailAvailable', 'certificateAlerts', 'webmailDefault', 'webmailOverride', 'cadastresOpen', 'documentsOpen', 'workshopsOpen', 'configurationOpen', 'financeOpen', 'materialsOpen', 'stockOpen', 'publicityOpen', 'adminMenuOpen', 'integrationsOpen']) {
                Object.defineProperty(context.state, key, { configurable: true, get: () => shared.state[key], set: value => Reflect.set(shared.state, key, value) });
            }
            context.state.ready = true;
            context.state.page = page;
        }
        const app = Vue.createApp({ components, render: PigeRenders.app, setup() {
                if (layer)
                    Vue.provide('school-dialog-host', layer);
                Vue.watch(() => [context.state.user?.id, context.state.schoolId, context.state.filters.academic_year_id].join('|'), () => { context.operator.open = false; });
                if (!shared) {
                    // The persistent shell owns one avatar; its actions follow the active desk.
                    const active = () => { void taskState.active; return currentDesk?.context || context; };
                    PigeOperator.useLauncher({ identity: () => active().state.user ? 'pige-manager:' + active().state.user.id : '', disabled: () => active().state.busy || active().state.loading || active().state.schoolLoading, expanded: () => active().operator.open, toggle: () => { const target = active(); if (!target.state.schoolId) {
                            target.state.error = 'Selecione uma instituição para abrir a conversa.';
                            return;
                        } target.operator.open = !target.operator.open; } });
                }
                if (!shared) {
                    Vue.onUnmounted(rail.dispose);
                    Vue.onMounted(rail.mount);
                }
                if (!shared)
                    Vue.onMounted(() => { PigeMFA.init(PigeAPI.request, context.afterMFA, context.logout); PigeDialogs.install(); context.setupPWA(); void context.initialize(); });
                return context;
            } });
        app.component?.('document-editor', PigeDocumentEditor.component);
        const desk = { context, node, app, scroll: 0, changed: new Set(), initial: new WeakMap() };
        if (shell && layer) {
            node.className = 'school-task';
            const mount = document.createElement('div');
            node.append(mount, layer);
            (shared ? parking : shell).appendChild(node);
            node.addEventListener('focusin', e => {
                const field = e.target;
                if (field instanceof HTMLElement && field.matches('input,textarea,select,[contenteditable="true"]') && !desk.changed.has(field))
                    desk.initial.set(field, fieldValue(field));
            });
            for (const event of ['input', 'change'])
                node.addEventListener(event, e => {
                    const field = e.target;
                    if (!(field instanceof HTMLElement) || field.closest('.filter-bar,[data-workspace-filter]'))
                        return;
                    if (field.closest('form,[role="dialog"],textarea,[contenteditable="true"]'))
                        desk.changed.add(field);
                });
            app.mount(mount);
        }
        else
            app.mount('#app');
        return desk;
    }
    if (shell) {
        shell.replaceChildren();
        const holder = document.createElement('div');
        holder.hidden = true;
        document.body.append(holder);
        parking = document.createElement('div');
        holder.attachShadow({ mode: 'closed' }).append(parking);
        document.addEventListener('pige-pause-form', () => { taskState.paused = true; });
    }
    primaryDesk = mountDesk('dashboard');
    currentDesk = primaryDesk;
})(PigeUI || (PigeUI = {}));

"use strict";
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
/** Página pública da escola. Sem sessão administrativa nem dados internos. */
var PigeNews;
(function (PigeNews) {
    const state = Vue.reactive({ ready: false, error: '', schoolId: '', schools: [] });
    async function start() {
        state.error = '';
        try {
            await PigeInstitution.load();
            document.title = PigeInstitution.state.display_name + ' · Notícias e agenda';
            const context = await PigeCommunity.request('/portal/context');
            state.schools = context.schools;
            const requested = new URLSearchParams(location.search).get('school') || '';
            state.schoolId = state.schools.some(school => school.id === requested) ? requested : context.default_school_id;
        }
        catch (error) {
            state.error = error instanceof Error ? error.message : String(error);
        }
        finally {
            state.ready = true;
            void PigeSupport.load(state.schoolId, 'news');
        }
    }
    function selectSchool() { PigeSupport.dispose(); void PigeSupport.load(state.schoolId, 'news'); const url = new URL(location.href); if (state.schoolId)
        url.searchParams.set('school', state.schoolId);
    else
        url.searchParams.delete('school'); history.replaceState(null, '', url); }
    Vue.createApp({ render: PigeRenders.news, components: { 'school-community': PigeCommunity.component }, setup() { Vue.onMounted(() => { PigeDialogs.install(); void start(); }); return { state, identity: PigeInstitution.state, start, selectSchool }; } }).mount('#school-news');
})(PigeNews || (PigeNews = {}));

"use strict";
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
var PigeCommunity;
(function (PigeCommunity) {
    /** Identify a placement, never an asset URL. Several cells may share the same photo. */
    function previewImage(design, slug, path) {
        const page = slug ? design.pages.find(p => p.slug === slug) : null;
        if (slug && !page)
            return;
        if (path === 'image')
            return page?.image;
        if (!page && path === 'hero_image')
            return design.hero_image;
        const gallery = /^hero_gallery\.(\d+)$/.exec(path);
        if (!page && gallery)
            return design.hero_gallery?.[Number(gallery[1])];
        const section = /^sections\.(\d+)(?:\.items\.(\d+))?\.image$/.exec(path);
        if (!section)
            return;
        const block = (page || design).sections[Number(section[1])];
        return section[2] === undefined ? block?.image : block?.items?.[Number(section[2])]?.image;
    }
    PigeCommunity.previewImage = previewImage;
    // A private preview of an inactive tab or carousel item must reveal that image.
    function revealPreviewPhoto(doc, design, slug, target) {
        const images = Array.from(doc.querySelectorAll('img[data-photo-slot]'));
        const img = images.find(i => !i.closest('label') && previewImage(design, slug, i.dataset.photoSlot) === target);
        if (!img)
            return;
        const radio = Array.from(doc.querySelectorAll('input[type=radio]')).find(input => {
            const id = input.getAttribute('aria-controls');
            return id ? doc.getElementById(id)?.contains(img) : input.nextElementSibling?.contains(img);
        });
        if (radio)
            radio.checked = true;
    }
    PigeCommunity.revealPreviewPhoto = revealPreviewPhoto;
    // Only the authenticated editor can add controls to the private same-origin preview.
    // Keep the iframe sandboxed and prevent the controls from changing the printed layout.
    function bindPhotoPreview(frame, doc, choose) {
        const toggle = frame.closest?.('.website-preview')?.querySelector('[data-photo-edit-mode]');
        if (!toggle)
            return;
        const images = Array.from(doc.querySelectorAll('img[data-photo-slot]'));
        toggle.hidden = !images.length;
        toggle.textContent = 'Editar imagens na prévia';
        toggle.setAttribute('aria-pressed', 'false');
        toggle.onclick = null;
        if (!images.length)
            return;
        let scheduled = false;
        let enabled = false;
        const controls = images.map(img => {
            const slot = img.dataset.photoSlot;
            const btn = doc.createElement('button');
            btn.type = 'button';
            btn.textContent = 'Editar foto';
            btn.dataset.editPhoto = slot;
            btn.setAttribute('aria-label', 'Editar foto' + (img.alt ? ' · ' + img.alt : ''));
            btn.style.cssText = 'position:fixed;display:none;z-index:10000;background:#123448;color:white;border:2px solid #fff;border-radius:22px;padding:8px 12px;font:600 13px/18px system-ui;box-shadow:0 2px 8px #0004;cursor:pointer;transform:translate(-50%,-50%)';
            btn.onclick = event => { event.preventDefault(); event.stopPropagation(); choose(event, slot); };
            return { img, btn };
        });
        function layout() {
            scheduled = false;
            if (!enabled)
                return;
            const width = doc.documentElement.clientWidth;
            const height = doc.documentElement.clientHeight;
            for (const { img, btn } of controls) {
                const rect = img.getBoundingClientRect();
                const x = rect.left + rect.width * (rect.width > width * .8 ? .72 : .5);
                const y = rect.top + rect.height * .5;
                const visible = rect.width > 92 && rect.height > 44 && x >= 48 && x <= width - 48 && y >= 20 && y <= height - 20 &&
                    (!img.checkVisibility || img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
                btn.style.display = visible ? 'block' : 'none';
                if (visible) {
                    btn.style.left = x + 'px';
                    btn.style.top = y + 'px';
                }
            }
        }
        function schedule() {
            if (enabled && !scheduled) {
                scheduled = true;
                requestAnimationFrame(layout);
            }
        }
        toggle.onclick = () => {
            enabled = !enabled;
            toggle.setAttribute('aria-pressed', String(enabled));
            toggle.textContent = enabled ? 'Encerrar edição na prévia' : 'Editar imagens na prévia';
            for (const { btn } of controls)
                enabled ? doc.body.append(btn) : btn.remove();
            schedule();
        };
        doc.addEventListener('scroll', schedule, true);
        doc.addEventListener('load', schedule, true);
        doc.addEventListener('change', schedule);
        doc.addEventListener('transitionend', schedule);
        doc.defaultView?.addEventListener('resize', schedule);
    }
    PigeCommunity.bindPhotoPreview = bindPhotoPreview;
})(PigeCommunity || (PigeCommunity = {}));
/** Each occurrence owns its own description and crop, even when two URLs match. */
var PigeCommunity;
(function (PigeCommunity) {
    function photoPositions(design) {
        if (!design)
            return [];
        const home = { page: 'Página inicial', slug: '', group: 'Capa', anchor: '' };
        const positions = [{ ...home, key: 'hero', image: design.hero_image, owner: design,
                title: 'Imagem da capa', write: (d, v) => { d.hero_image = v; } }];
        design.hero_gallery?.forEach((image, index) => positions.push({
            ...home, key: 'gallery-' + index, title: 'Foto complementar ' + (index + 1), image, owner: image,
            write: (d, v) => { if (v)
                d.hero_gallery[index] = v;
            else
                d.hero_gallery.splice(index, 1); }
        }));
        function blocks(sections, pageIndex) {
            const page = design?.pages[pageIndex];
            const where = { page: page?.title || home.page, slug: page?.slug || '' };
            sections.forEach((section, index) => {
                const at = (d) => (page ? d.pages[pageIndex].sections : d.sections)[index];
                const group = [section.eyebrow, section.title].filter(Boolean).join(' · ') || 'Seção ' + (index + 1);
                const base = { ...where, group, anchor: section.id };
                const key = pageIndex + '-' + index;
                positions.push({ ...base, key, title: 'Imagem da seção', image: section.image, owner: section,
                    write: (d, v) => { at(d).image = v; } });
                section.items?.forEach((item, n) => positions.push({
                    ...base, key: key + '-' + n, title: [item.eyebrow, item.title].filter(Boolean).join(' · ') || 'Item ' + (n + 1),
                    image: item.image, owner: item,
                    write: (d, v) => { at(d).items[n].image = v; }
                }));
            });
        }
        blocks(design.sections || [], -1);
        design.pages?.forEach((page, index) => {
            positions.push({ page: page.title, slug: page.slug, anchor: '', key: 'page-' + index, group: 'Página interna',
                title: 'Capa da página', owner: page, image: page.image, write: (d, v) => { d.pages[index].image = v; } });
            blocks(page.sections || [], index);
        });
        return positions;
    }
    PigeCommunity.photoPositions = photoPositions;
    function photoPosition(image) {
        return (image.focal_x ?? 50) + '% ' + (image.focal_y ?? 50) + '%';
    }
    PigeCommunity.photoPosition = photoPosition;
    // Approximate crop at 1440 and 390 px. The private preview uses the actual layout.
    const coverRatio = {
        asas: [2.02, 1.01], patio: [.84, .94], farol: [2.06, 1.5], travessia: [1.74, .51],
        almanaque: [1.04, 1.35], mosaico: [1.71, 1.65]
    };
    function photoFrame(position, image, direction, mobile) {
        const cover = position.key === 'hero';
        const ratio = cover ? coverRatio[direction] : position.anchor === 'vida' ? [1.45, 1.6] : [1.5, 1.5];
        const special = cover && direction === 'asas' && mobile && image.url === '/api/v1/public/website-model-assets/aviao.jpg' && image.focal_x === 69 && image.focal_y === 45;
        return { aspectRatio: String((ratio || [1.8, 1.2])[Number(mobile)]),
            objectPosition: special ? '76% 50%' : photoPosition(image) };
    }
    PigeCommunity.photoFrame = photoFrame;
})(PigeCommunity || (PigeCommunity = {}));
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
/** Somente identificadores públicos. A ativação de scripts pertence ao site publicado. */
var PigeWebsiteMarketing;
(function (PigeWebsiteMarketing) {
    PigeWebsiteMarketing.blank = () => ({
        google_analytics_id: '', google_ads_id: '', google_ads_conversion_label: '',
        google_tag_manager_id: '', meta_pixel_id: '', privacy_url: '',
        google_site_verification: '', meta_domain_verification: ''
    });
    const token = /^[A-Za-z0-9_-]{1,128}$/;
    PigeWebsiteMarketing.sections = [
        { title: 'Métricas e campanhas', description: 'As tags só funcionam no domínio público separado do Gestor e dos portais, após o aceite do visitante. A prévia não registra acessos.',
            fields: [
                { key: 'google_analytics_id', label: 'Google Analytics 4', sample: 'G-ABC1234567', format: /^G-[A-Z0-9]{4,20}$/,
                    help: 'Copie o ID de medição do fluxo de dados da Web.' },
                { key: 'google_ads_id', label: 'Google Ads', sample: 'AW-123456789', format: /^AW-[0-9]{5,20}$/,
                    help: 'Use o ID de conversão da tag da escola, incluindo AW-.' },
                { key: 'google_ads_conversion_label', label: 'Rótulo da conversão de visita', sample: 'Abc_123-Xyz', format: token,
                    help: 'Em Google Ads, copie o rótulo para contar pedidos de visita enviados com sucesso.' },
                { key: 'google_tag_manager_id', label: 'Google Tag Manager', sample: 'GTM-ABC1234', format: /^GTM-[A-Z0-9]{4,20}$/,
                    help: 'Use o ID de um contêiner Web da escola. Evite repetir tags configuradas aqui.' },
                { key: 'meta_pixel_id', label: 'Pixel da Meta', sample: '123456789012345', format: /^[0-9]{5,20}$/, input: 'numeric',
                    help: 'Copie apenas o número do pixel no Gerenciador de Eventos.' },
                { key: 'privacy_url', label: 'Política de privacidade', sample: 'https://escola.com.br/privacidade', input: 'url',
                    help: 'Link público em HTTPS para consultar a política no aviso de consentimento.' }
            ] },
        { title: 'Verificação do domínio', description: 'Estes códigos confirmam a propriedade do site sem ativar rastreamento.',
            fields: [
                { key: 'google_site_verification', label: 'Google Search Console', sample: 'Código de verificação do Google', format: token,
                    help: 'Em Tag HTML, copie só o valor de content da meta google-site-verification.' },
                { key: 'meta_domain_verification', label: 'Domínio da Meta', sample: 'Código de verificação da Meta', format: token,
                    help: 'Em Domínios, copie só o valor de content da meta facebook-domain-verification.' }
            ] }
    ];
    function issue(field, data) {
        const value = data[field.key];
        if (!value)
            return '';
        if (field.key === 'google_ads_conversion_label' && !data.google_ads_id)
            return 'Informe também o ID do Google Ads.';
        if (field.format && !field.format.test(value)) {
            if (field.format === token)
                return 'Use até 128 letras, números, hífens ou sublinhados. Cole apenas o código.';
            if (field.input === 'numeric')
                return 'Use de 5 a 20 dígitos.';
            return 'Confira o formato, por exemplo ' + field.sample + '.';
        }
        if (field.key === 'privacy_url') {
            const error = 'Use uma URL HTTPS sem espaços, usuário ou senha, com até 500 caracteres.';
            if (value.length > 500 || !/^https:\/\/[^/]/i.test(value) || /[\s<>"\\]/.test(value))
                return error;
            try {
                const url = new URL(value);
                if (!url.hostname || url.username || url.password || url.port === '0' || value.split('/')[2].includes('@'))
                    return error;
                let decoded = value;
                for (let i = 0; i < 3; i++) {
                    decoded = decodeURIComponent(decoded.replace(/%(?![a-f\d]{2})/gi, '%25'));
                    if (/[<>"\\\p{Cc}]/u.test(decoded))
                        return error;
                }
            }
            catch {
                return error;
            }
        }
        return '';
    }
    PigeWebsiteMarketing.issue = issue;
    function firstInvalid(data) {
        return PigeWebsiteMarketing.sections.flatMap(group => group.fields).find(field => issue(field, data));
    }
    PigeWebsiteMarketing.firstInvalid = firstInvalid;
    function usesTags(data) {
        return Boolean(data.google_tag_manager_id || data.google_analytics_id || data.meta_pixel_id || data.google_ads_id);
    }
    PigeWebsiteMarketing.usesTags = usesTags;
    function combined(data) {
        return Boolean(data.google_tag_manager_id && (data.google_analytics_id || data.meta_pixel_id || data.google_ads_id));
    }
    PigeWebsiteMarketing.combined = combined;
    function filled(data) { return Object.values(data).some(Boolean); }
    PigeWebsiteMarketing.filled = filled;
})(PigeWebsiteMarketing || (PigeWebsiteMarketing = {}));
/// <reference path="./websitePreviewPhotos.ts" />
/// <reference path="./websitePhotos.ts" />
/// <reference path="./websiteVisits.ts" />
/// <reference path="./websiteMarketing.ts" />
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
    const newDesign = () => ({ marketing: PigeWebsiteMarketing.blank(), pages: [], configured: false, header_sticky: false, mobile_actions: false, show_cnpj: false, eyebrow: '', hero_image: null, hero_gallery: [], primary_action: null, secondary_action: null, menu: [], footer_text: '', sections: [] });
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
            const s = Vue.reactive({ siteGuide: 'models', publishedModel: '', models: [], modelChoice: '', resolvedModel: null, modelPreviewInput: '', modelPreviewPage: '', modelPreviewActive: false, hasModelCheckpoint: false, sitePageIndex: -1, assets: [], admissionReadiness: null, websiteInitial: '', sectionKind: 'cards', previewHtml: '', previewWidth: '100%', publishedVersion: 0, publishedUrl: '', published: false, hasDraft: false, website: { design: { ...newDesign(), direction: 'asas' }, enabled: false, theme: 'horizon', headline: '', introduction: '', about: '', public_url: '', portal_url: '', notice: '', admission_url: '', brand: { display_name: '', primary_color: '', secondary_color: '', font_family: '' } }, websiteOpen: false, busy: false, error: '', notice: '', items: [], page: 1, total: 0, q: '', kind: '', status: '', upcoming: false, selected: null, editing: false, savedPostStatus: '', editorStep: 'content', initial: '', form: empty() });
            const manage = () => !props.publicMode && !props.portalMode && Boolean(props.permissions?.includes('schools.manage'));
            const endpoint = () => props.portalMode ? '/portal/community-feed' : props.publicMode ? '/public/schools/' + props.schoolId + '/community-feed' : '/schools/' + props.schoolId + (manage() ? '/community-posts' : '/community-feed');
            const transport = (path, options) => (props.request || request)(path, options);
            function reportError(message) { s.notice = ''; s.error = message; }
            async function run(action) { if (s.busy)
                return; s.busy = true; s.error = ''; s.notice = ''; try {
                await action();
            }
            catch (error) {
                reportError(error instanceof Error ? error.message : String(error));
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
                        reportError(error instanceof Error ? error.message : String(error));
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
                photo.publicView = false;
                photo.published = null;
                photo.page = '*';
                if (!c)
                    return;
                if (c.enabled && c.design) {
                    // Only the visible part of the published snapshot belongs in this read-only gallery.
                    const live = JSON.parse(JSON.stringify(c.design));
                    live.sections = (live.sections || []).filter(section => section.visible !== false);
                    live.pages = (live.pages || []).filter(page => page.published);
                    for (const page of live.pages)
                        page.sections = (page.sections || []).filter(section => section.visible !== false);
                    photo.published = live;
                }
                s.published = c.enabled;
                s.publishedModel = c.enabled ? currentModelId(c) : '';
                s.publishedVersion = c.published_version || 0;
                s.publishedUrl = c.public_url;
                s.hasDraft = Boolean(c.draft);
                s.website = { ...s.website, ...c, design: c.design || newDesign(), ...(c.draft || {}), version: c.version };
                s.website.brand = { display_name: '', primary_color: '', secondary_color: '', font_family: '', ...s.website.brand };
                s.website.design = { ...newDesign(), ...s.website.design,
                    marketing: { ...PigeWebsiteMarketing.blank(), ...s.website.design?.marketing } };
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
                    photo.active = null;
                    photo.publicView = false;
                    photo.published = null;
                    photo.full = null;
                    photo.assetsLoaded = false;
                    photo.source = '';
                    photo.expanded = '';
                    photo.page = '*';
                    s.assets = [];
                    if (s.siteGuide === 'visits')
                        s.siteGuide = 'models';
                }
            });
            function hasUnsavedChanges() {
                return Boolean(photo.active && JSON.stringify(photo.value) !== JSON.stringify({ ...newImage(), ...photo.active.image })) || (s.editing && JSON.stringify(s.form) !== s.initial) ||
                    Boolean(s.websiteInitial && JSON.stringify(websitePayload()) !== s.websiteInitial);
            }
            async function confirmWebsite(message, confirmLabel, destructive = false) {
                if (disposed || s.busy || !manage())
                    return false;
                const current = () => JSON.stringify([props.schoolId, websitePayload(), s.sitePageIndex, s.modelChoice,
                    s.websiteOpen, s.modelPreviewInput, s.hasModelCheckpoint]);
                const expected = current();
                const accepted = await PigeDialogs.confirm(message, { title: 'Site institucional', confirmLabel, cancelLabel: 'Voltar', destructive });
                return accepted && !disposed && !s.busy && manage() && current() === expected;
            }
            const photo = Vue.reactive({ active: null, value: newImage(), page: '*', previous: 'photos',
                expanded: '', source: '', error: '', assetsLoaded: false, publicView: false, published: null,
                full: null, fullTitle: '', fullPublic: false });
            const allPhotos = Vue.computed(() => PigeCommunity.photoPositions(s.website.design));
            const livePhotos = Vue.computed(() => PigeCommunity.photoPositions(photo.published || undefined));
            function visiblePhotos() {
                const positions = photo.publicView ? livePhotos.value : allPhotos.value;
                return positions.filter(p => (photo.publicView ? p.image?.url : p.key === 'hero' || p.image) && (photo.page === '*' || p.slug === photo.page));
            }
            async function showFullPhoto(event, image, title, published = false) {
                const panel = event.currentTarget.closest('.community-site-panel');
                if (!manage() || !image?.url || !panel)
                    return;
                photo.full = image;
                photo.fullTitle = title;
                photo.fullPublic = published;
                await Vue.nextTick();
                panel.querySelector('.site-photo-full')?.showModal();
            }
            function coverLines() {
                const headline = (s.website.headline || '').trim();
                if (s.website.design?.direction !== 'asas')
                    return [headline];
                if (headline.replace(/\s+/g, ' ') === 'Aprender é ganhar asas.')
                    return ['Aprender é', 'ganhar asas.'];
                const [title, ...lines] = headline.split('\n');
                return [title, lines.join(' ').trim()];
            }
            function menuPhotos(destination) {
                const match = /^\/?([a-z][a-z0-9-]{0,59})?(?:#([a-zA-Z0-9_-]+))?$/.exec(destination);
                if (!destination || !match || (!destination.startsWith('/') && !destination.startsWith('#')))
                    return [];
                const [, slug = '', anchor = ''] = match;
                return allPhotos.value.filter(p => p.image?.url && p.slug === slug && (!anchor || p.anchor === anchor)).slice(0, 4);
            }
            const libraryChoices = Vue.computed(() => {
                const images = new Map();
                const add = (image) => { if (image?.url && !images.has(image.url))
                    images.set(image.url, image); };
                allPhotos.value.forEach(p => add(p.image));
                for (const asset of s.assets)
                    add({ ...newImage(), url: asset.url });
                for (const model of s.models)
                    PigeCommunity.photoPositions(model.website?.design).forEach(p => add(p.image));
                return Array.from(images.values());
            });
            function photoChoices() { return libraryChoices.value; }
            function photoSource(image, published = false) {
                const url = image?.url || '';
                if (!url)
                    return '';
                if (published && url.startsWith('/api/v1/public/schools/' + props.schoolId + '/website-assets/'))
                    return url;
                if (photo.source === url && photo.expanded)
                    return photo.expanded;
                if (url.startsWith('/api/v1/public/schools/' + props.schoolId + '/website-assets/'))
                    return s.assets.find(a => a.url === url)?.thumbnail || '';
                if (/^\/api\/v1\/public\/website-model-assets\/[a-z]+\.jpg$/.test(url))
                    return url;
                if (/^https:\/\//i.test(url)) {
                    try {
                        const target = new URL(url);
                        if (!target.username && !target.password)
                            return target.href;
                    }
                    catch { }
                }
                return '';
            }
            async function loadSiteAssets() {
                const school = props.schoolId;
                await run(async () => {
                    const data = await transport('/schools/' + school + '/website/assets');
                    if (disposed || school !== props.schoolId || !manage())
                        return;
                    s.assets = data.items;
                    photo.assetsLoaded = true;
                });
            }
            async function loadPhotoDetail(cover = false) {
                const url = cover ? s.website.design?.hero_image?.url : photo.value.url;
                const asset = s.assets.find(item => item.url === url);
                if ((!photo.active && !cover) || !asset)
                    return;
                const target = photo.active, school = props.schoolId;
                try {
                    const result = await transport('/schools/' + school + '/website/assets/' + asset.id + '/preview');
                    if (disposed || school !== props.schoolId || !manage() || photo.active !== target)
                        return;
                    if ((cover ? s.website.design?.hero_image?.url : photo.value.url) !== asset.url)
                        return;
                    photo.source = asset.url;
                    photo.expanded = result.preview;
                }
                catch { /* Keep the private thumbnail while a larger preview is unavailable. */ }
            }
            function replacePhoto(image) {
                photo.value = { ...newImage(), ...image };
                photo.expanded = '';
                photo.source = '';
                photo.error = '';
                closePreview();
                void loadPhotoDetail();
            }
            async function uploadPhoto(event) {
                const target = photo.active;
                if (!target)
                    return;
                const image = newImage();
                await uploadSiteImage(event, image);
                if (!image.url || target !== photo.active)
                    return;
                await loadSiteAssets();
                if (target === photo.active)
                    replacePhoto(image);
            }
            function focusPhoto(editor) {
                void Vue.nextTick(() => {
                    const panel = editor?.querySelector(photo.active ? '.site-photo-editor' : '.site-photo-gallery');
                    panel?.focus({ preventScroll: true });
                    panel?.scrollIntoView({ block: 'start' });
                });
            }
            async function openPhoto(event, target, origin) {
                if (!manage() || s.busy || photo.active || !s.websiteOpen)
                    return;
                const editor = (origin || event.currentTarget)?.closest('.community-page');
                const slot = allPhotos.value.find(row => row.owner === target || row.image === target);
                if (!slot) {
                    reportError('Atualize a prévia para selecionar a imagem novamente.');
                    return;
                }
                if (!validateMarketing())
                    return;
                closePreview();
                photo.publicView = false;
                photo.previous = s.siteGuide;
                photo.active = slot;
                photo.value = { ...newImage(), ...slot.image };
                photo.error = '';
                s.error = '';
                s.notice = '';
                s.siteGuide = 'photos';
                focusPhoto(editor);
                if (!photo.assetsLoaded)
                    await loadSiteAssets();
                await loadPhotoDetail();
            }
            function finishPhoto(event, apply) {
                const slot = photo.active, design = s.website.design;
                if (!slot || !design || s.busy || !manage())
                    return;
                if (apply) {
                    if (!photoSource(photo.value)) {
                        photo.error = 'Selecione uma imagem da biblioteca, envie um arquivo ou confira o endereço HTTPS.';
                        return;
                    }
                    const current = allPhotos.value.find(item => item.key === slot.key);
                    if (!current || current.owner !== slot.owner || current.image !== slot.image) {
                        photo.error = 'A posição mudou. Cancele e selecione a imagem novamente.';
                        return;
                    }
                    slot.write(design, { ...photo.value });
                }
                const editor = event.currentTarget.closest('.community-page');
                closePreview();
                photo.active = null;
                photo.value = newImage();
                photo.source = '';
                photo.expanded = '';
                photo.error = '';
                s.error = '';
                s.notice = apply ? 'Imagem aplicada nesta posição. Salve o rascunho para manter a alteração.' : '';
                s.siteGuide = photo.previous;
                if (s.siteGuide === 'photos')
                    focusPhoto(editor);
            }
            function photoPreviewPayload() {
                const website = websitePayload();
                if (!photo.active)
                    return website;
                const copy = JSON.parse(JSON.stringify(website));
                if (copy.design)
                    photo.active.write(copy.design, { ...photo.value });
                return copy;
            }
            async function previewPhoto(event) {
                const editor = event.currentTarget.closest('.community-page');
                if (!photo.active)
                    return;
                previewAnchor = photo.active.anchor;
                await previewPage(photo.active.slug, false);
                if (s.error || !s.previewHtml)
                    return;
                await Vue.nextTick();
                editor?.querySelector('.website-preview')?.focus();
            }
            function backToPhoto(event) {
                closePreview();
                focusPhoto(event.currentTarget.closest('.community-page'));
            }
            async function loadAdmissionReadiness() { if (!manage() || !props.permissions?.includes('admissions.read'))
                return; await run(async () => { s.admissionReadiness = await transport('/schools/' + props.schoolId + '/admission-readiness'); s.notice = 'Situação da matrícula atualizada. O CTA continua apontando para o endereço configurado, sem criar outro processo.'; }); }
            async function removeSiteAsset(asset) { if (!await confirmWebsite('Excluir esta fotografia da biblioteca? Somente fotos sem uso em rascunhos, sites ou publicações podem ser excluídas.', 'Excluir fotografia', true))
                return; if (!s.assets.some(item => item.id === asset.id))
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/assets/' + asset.id, { method: 'DELETE' }); s.assets = s.assets.filter(x => x.id !== asset.id); s.notice = 'Fotografia sem uso excluída.'; }); }
            async function uploadSiteImage(event, target) { const input = event.target; const file = input.files?.[0]; if (!file)
                return; await run(async () => { if (file.size > 3 * 1024 * 1024)
                throw new Error('Escolha uma imagem de até 3 MB.'); if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
                throw new Error('Use uma fotografia JPEG, PNG ou WebP.'); const body = new FormData(); body.append('image', file); const asset = await transport('/schools/' + props.schoolId + '/website/assets', { method: 'POST', body }); target.url = asset.url; s.previewHtml = ''; s.notice = 'Fotografia enviada. Ela só ficará pública quando estiver em um site ou uma publicação pública.'; }); input.value = ''; }
            const siteGuides = [{ id: 'models', label: 'Modelos' }, { id: 'identity', label: 'Identidade e textos' }, { id: 'navigation', label: 'Menu e capa' }, { id: 'pages', label: 'Páginas e seções' }, { id: 'photos', label: 'Fotografias' }, { id: 'visits', label: 'Visitas' }, { id: 'marketing', label: 'Marketing e métricas' }];
            function validateMarketing() {
                const data = s.website.design?.marketing;
                const invalid = data && PigeWebsiteMarketing.firstInvalid(data);
                if (!invalid || !data)
                    return true;
                s.siteGuide = 'marketing';
                s.notice = '';
                void Vue.nextTick(() => document.getElementById('marketing-' + props.schoolId + '-' + invalid.key)?.focus());
                return false;
            }
            async function clearMarketing() {
                if (!s.website.design || !await confirmWebsite('Limpar os identificadores, os códigos de verificação e o link de privacidade? O site atual só muda quando você publicar.', 'Limpar configuração', true))
                    return;
                s.website.design.marketing = PigeWebsiteMarketing.blank();
                clearModelPreview();
                s.error = '';
                s.notice = 'Configuração limpa. Publique o rascunho para remover os dados do site.';
            }
            async function chooseSiteGuide(id) {
                if (!s.websiteOpen || !manage() || s.busy || visits.state.busy || photo.active)
                    return;
                if (s.siteGuide === 'visits' && id !== 'visits')
                    visits.reset();
                s.siteGuide = id;
                if (id === 'photos') {
                    closePreview();
                    photo.publicView = false;
                    photo.page = '*';
                    if (!photo.assetsLoaded)
                        await loadSiteAssets();
                }
                if ((id === 'identity' || id === 'pages' || id === 'navigation') && !photo.assetsLoaded && allPhotos.value.some(slot => slot.image?.url?.includes('/website-assets/')))
                    await loadSiteAssets();
                if (id === 'identity' && s.website.design?.hero_image?.url)
                    void loadPhotoDetail(true);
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
            async function editCover(event) {
                if (s.busy || visits.state.busy || !s.websiteOpen || !manage())
                    return;
                const editor = event.currentTarget.closest('.community-page');
                await chooseSiteGuide('identity');
                if (s.siteGuide !== 'identity')
                    return;
                closePreview();
                await Vue.nextTick();
                const field = editor?.querySelector('[data-cover-title]');
                field?.focus({ preventScroll: true });
                field?.scrollIntoView({ block: 'center' });
            }
            async function previewCover(event) {
                const editor = event.currentTarget.closest('.community-page');
                previewAnchor = '';
                await previewPage('', false);
                if (!s.previewHtml || s.error || s.modelPreviewActive)
                    return;
                await Vue.nextTick();
                editor?.querySelector('.website-preview')?.focus();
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
            async function previewModel() { if (!validateMarketing())
                return; if (!selectedModel()) {
                reportError('Carregue e escolha um modelo completo.');
                return;
            } await runPreview(async (signal, current) => { clearModelPreview(); const input = modelInput(); const result = await transport('/schools/' + props.schoolId + '/website/preview-model', { method: 'POST', signal, body: input }); if (!current())
                return; s.resolvedModel = result.website; s.modelPreviewInput = input; s.modelPreviewActive = true; s.previewHtml = result.html; s.notice = 'Confira a capa, as páginas e o menu. Seu rascunho permanece inalterado.'; }); }
            async function previewPage(slug, model) {
                if (!validateMarketing())
                    return;
                if (model && !modelReady()) {
                    reportError('Gere novamente a prévia do modelo após editar o rascunho.');
                    return;
                }
                await runPreview(async (signal, current) => {
                    editorialCheck();
                    const website = model ? s.resolvedModel : photoPreviewPayload();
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
                const frame = event.currentTarget;
                const page = s.modelPreviewPage;
                if (!photo.active && !s.modelPreviewActive)
                    PigeCommunity.bindPhotoPreview(frame, frameDoc, (click, slot) => {
                        const design = s.website.design;
                        if (s.busy || !design || s.modelPreviewActive || photo.active || page !== s.modelPreviewPage)
                            return;
                        const image = PigeCommunity.previewImage(design, page, slot);
                        if (image)
                            void openPhoto(click, image, frame);
                        else
                            reportError('A imagem mudou de posição. Abra a prévia novamente.');
                    });
                if (photo.active && page === photo.active.slug && s.website.design) {
                    const original = photo.active.image;
                    if (original)
                        PigeCommunity.revealPreviewPhoto(frameDoc, s.website.design, page, original);
                }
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
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/apply-model', { method: 'POST', body: modelInput() }); await loadWebsite(); s.sitePageIndex = -1; clearModelPreview(); s.notice = 'Página inicial, novas páginas e menu salvos somente em rascunho. Páginas anteriores preservadas; cópia original durável disponível. Nada foi publicado.'; }); }
            async function restoreModelCheckpoint() { if (!s.hasModelCheckpoint || !await confirmWebsite('Restaurar a cópia original antes de testar modelos no rascunho? O site publicado não muda.', 'Restaurar rascunho', true))
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/restore-model', { method: 'POST', body: JSON.stringify({ version: s.website.version }) }); await loadWebsite(); clearModelPreview(); s.sitePageIndex = -1; s.notice = 'Cópia original restaurada e salva no rascunho.'; }); }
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
                reportError('Marque a página para publicação antes de adicioná-la ao menu.');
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
                throw new Error('Use um título no slogan da capa. Informe a URL no endereço do botão.'); }
            function admissionReasonLabel(reason) { return { not_published: 'não publicado', not_started: 'abertura futura', closed: 'prazo encerrado', no_active_groups: 'sem turma ativa', inactive_school: 'unidade inativa' }[reason] || reason; }
            async function saveWebsite() { if (photo.active || (s.siteGuide === 'photos' && photo.publicView) || !validateMarketing())
                return; await run(async () => { await transport('/schools/' + props.schoolId + '/website/draft', { method: 'PUT', body: JSON.stringify(websitePayload()) }); await loadWebsite(); s.notice = 'Rascunho salvo. A versão pública permanece a mesma até você publicar.'; }); }
            async function publishWebsite() {
                if (photo.active || (s.siteGuide === 'photos' && photo.publicView) || !validateMarketing())
                    return;
                if (!await confirmWebsite('Publicar este conteúdo no site da escola? Confira os textos, as datas e os links antes de confirmar.', 'Publicar site'))
                    return;
                const schoolId = props.schoolId, path = '/schools/' + schoolId + '/website';
                await run(async () => {
                    editorialCheck();
                    const saved = await transport(path + '/draft', { method: 'PUT', body: JSON.stringify(websitePayload()) });
                    if (disposed || props.schoolId !== schoolId || !manage())
                        return;
                    await transport(path + '/publish', { method: 'POST', body: JSON.stringify({ version: saved.version }) });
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
            return { coverLines, menuPhotos, photo, showFullPhoto, photoSource, photoPosition: PigeCommunity.photoPosition, photoFrame: PigeCommunity.photoFrame, photoChoices, visiblePhotos, openPhoto, replacePhoto, uploadPhoto, finishPhoto, previewPhoto, backToPhoto, marketing: PigeWebsiteMarketing, clearMarketing, coverPhotoLimit, footer, visits, visitUrl, configureVisitLink, chooseSiteGuide, selectModel, missingThumbnails, currentModelId, modelName, hasUnsavedChanges, dialogTarget: Vue.inject('school-dialog-host', 'body') || 'body', siteGuides, editorSteps, openModelPreview, revealInvalidSiteField, s, props, manage, run, load, toggleWebsite, loadSiteAssets, loadAdmissionReadiness, removeSiteAsset, uploadSiteImage, move, removeSiteItem, addSection, loadSiteModels, selectedModel, modelReady, clearModelPreview, modelNewPages, modelRenames, previewModel, previewDraftPage, previewModelPage, previewPage, bindPreviewLinks, closePreview, applyModel, restoreModelCheckpoint, editCover, previewCover, editingPage, contentSections, selectSitePage, addSitePage, moveSitePage, removeSitePage, addPageToMenu, inheritBrand, newImage, newLink, newItem, sectionLabels, saveWebsite, publishWebsite, previewWebsite, unpublishWebsite, search, clearFilters, page, open, edit, closeEditor, save, remove, date, audienceLabels, statusLabels, scheduled, expired, paragraphs, prepareUnpublish, canDeleteDraft, postSaveLabel, revealInvalidPostField, admissionReasonLabel, editorStepSummary, setEditorStep, nextEditorStep, previousEditorStep };
        } };
})(PigeCommunity || (PigeCommunity = {}));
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
var PigePortal;
(function (PigePortal) {
    const state = Vue.reactive({ fee: null, feeError: '', schools: [], schoolId: new URLSearchParams(location.search).get('school') || '', catalogFailed: false, assistSource: '', profileReadSource: '', profileOpen: false, ready: false, busy: false, section: 'admissions', step: 0, diaryError: '', error: '', notice: '', online: navigator.onLine, diaryConsent: { version: '', text: '' }, diaryConsentAccepted: false, diaryAccess: { consent_version: '', consent_required: false, eligible_student_count: 0, eligible_students: [], students: [] }, diaryCommunications: [], registrationTerms: { version: '', text: '' }, account: null, campaign: null, campaigns: [], slug: new URLSearchParams(location.search).get('campaign') || '', mode: 'login', registerPurpose: 'admission', rows: [], total: 0, page: 1, selected: null, editing: false, charges: [], code: '', verifyChannel: 'email', verification: { email: false, whatsapp: false, whatsapp_message: '' }, message: '', documentType: '', acceptTerms: false, legal: false, register: { name: '', email: '', password: '', cpf: '', phone: '', address: '', accept_privacy: false, whatsapp_opt_in: false }, login: { email: '', password: '' }, reset: { email: '', code: '', password: '' }, form: { student: PigeOnline.person(), student_profile: PigeOnline.studentProfile(), class_group_id: '', previous_school: '', relationship: 'Responsável legal', notes: '', client_key: PigeOnline.newId() } });
    const wizard = Vue.reactive({ discard: false, issue: null });
    let originalForm = '';
    function hasChanges() { return state.editing && originalForm !== JSON.stringify(state.form); }
    function focusPortal(selector) {
        void Vue.nextTick(() => {
            const target = document.querySelector(selector);
            if (!target)
                return;
            const details = target.closest('details');
            if (details)
                details.open = true;
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: 'nearest' });
        });
    }
    function startEditing() {
        originalForm = JSON.stringify(state.form);
        wizard.discard = false;
        wizard.issue = null;
        state.editing = true;
        state.error = '';
        state.notice = '';
        focusPortal('#admission-step-title');
    }
    function finishEditing() {
        state.editing = false;
        originalForm = '';
        wizard.issue = null;
        wizard.discard = false;
    }
    window.addEventListener('beforeunload', event => {
        if (hasChanges()) {
            event.preventDefault();
            event.returnValue = true;
        }
    });
    let supportContext = '';
    function syncSupport() {
        const area = state.account && state.section !== 'admissions' ? 'guardian_portal' : 'online_enrollment';
        const key = [state.schoolId, area, state.account?.id || 'public'].join('|');
        if (!state.ready || key === supportContext)
            return;
        supportContext = key;
        void PigeSupport.load(state.schoolId, area, state.account?.id || 'public');
    }
    let selectedFile = null;
    let signedContractFile = null;
    const signing = Vue.reactive({ method: '', password: '', fileName: '', consent: false, pending: false, sessionId: '', admissionId: '', integrated: false });
    let personalCertificate = null, signingPopup = null, signingTimer;
    function resetSigning() { personalCertificate = null; signing.password = ''; signing.fileName = ''; signing.consent = false; }
    function personalCertificateChange(event) { personalCertificate = event.target.files?.[0] || null; signing.fileName = personalCertificate?.name || ''; }
    async function loadSigningMethods() { if (!state.selected?.contract?.issued_document_id)
        return; const result = await request('/signing/methods'); signing.integrated = result.govbr_integrated; }
    async function signPersonalA1() {
        await run(async () => {
            const a = state.selected, file = personalCertificate, password = signing.password;
            try {
                if (!a?.contract?.issued_document_id || !file || !signing.consent)
                    throw new Error('Selecione seu certificado e autorize a assinatura do contrato.');
                if (!/\.(pfx|p12)$/i.test(file.name) || file.size > 1024 * 1024 || !password)
                    throw new Error('Informe um certificado A1 PFX/P12 de até 1 MB e sua senha.');
                const data = new FormData();
                data.set('file', file);
                data.set('password', password);
                data.set('consent', 'true');
                await request('/admissions/' + a.id + '/issued/' + a.contract.issued_document_id + '/sign-a1', { method: 'POST', body: data });
                await openRecord(a.id);
                state.notice = 'Contrato assinado e enviado para conferência da escola.';
            }
            finally {
                resetSigning();
                const input = document.getElementById('personal-a1');
                if (input)
                    input.value = '';
            }
        });
    }
    async function checkSigning() {
        if (!signing.sessionId || !signing.pending)
            return;
        try {
            const result = await request('/signing/sessions/' + signing.sessionId);
            if (['completed', 'failed', 'expired'].includes(result.status)) {
                signing.pending = false;
                if (signingTimer)
                    window.clearInterval(signingTimer);
                signingTimer = undefined;
                const id = signing.admissionId;
                if (result.status === 'completed') {
                    if (id)
                        await openRecord(id);
                    state.notice = result.message;
                    signingPopup?.close();
                }
                else {
                    state.error = result.message || 'A solicitação expirou. Inicie a assinatura novamente.';
                }
            }
        }
        catch (error) {
            signing.pending = false;
            if (signingTimer)
                window.clearInterval(signingTimer);
            signingTimer = undefined;
            state.error = error instanceof Error ? error.message : String(error);
        }
    }
    async function signGovbr() {
        if (!signing.consent) {
            state.error = 'Confirme a leitura e a assinatura do contrato.';
            return;
        }
        const popup = window.open(signing.integrated ? 'about:blank' : 'https://assinador.iti.br/', 'pige-signature-govbr', 'popup,width=560,height=760');
        if (!popup) {
            state.error = 'Permita a abertura da janela de assinatura no navegador e tente novamente.';
            return;
        }
        signingPopup = popup;
        if (!signing.integrated) {
            popup.opener = null;
            state.notice = 'Após assinar no GOV.BR, envie o PDF assinado neste formulário.';
            return;
        }
        await run(async () => {
            try {
                const a = state.selected;
                if (!a?.contract?.issued_document_id)
                    throw new Error('Contrato indisponível.');
                const data = new FormData();
                data.set('consent', 'true');
                const result = await request('/admissions/' + a.id + '/issued/' + a.contract.issued_document_id + '/sign-govbr', { method: 'POST', body: data });
                const authorization = new URL(result.authorization_url);
                if (authorization.protocol !== 'https:' || !['sso.acesso.gov.br', 'sso.staging.acesso.gov.br'].includes(authorization.hostname))
                    throw new Error('Endereço de autorização inválido.');
                signing.sessionId = result.session_id;
                signing.admissionId = a.id;
                signing.pending = true;
                popup.location.replace(result.authorization_url);
                if (signingTimer)
                    window.clearInterval(signingTimer);
                signingTimer = window.setInterval(() => { void checkSigning(); }, 3000);
            }
            catch (error) {
                popup.close();
                throw error;
            }
        });
    }
    window.addEventListener('message', (event) => { if (event.origin === location.origin && event.source === signingPopup && event.data?.type === 'pige-signature-return')
        void checkSigning(); });
    window.addEventListener('pagehide', () => { resetSigning(); if (signingTimer)
        window.clearInterval(signingTimer); });
    async function request(path, options = {}) {
        if (!navigator.onLine)
            throw new Error('Sem conexão. Nenhuma matrícula é confirmada offline.');
        const headers = new Headers(options.headers);
        headers.set('X-CSRF-Protection', '1');
        if (options.body && !(options.body instanceof FormData))
            headers.set('Content-Type', 'application/json');
        const response = await fetch('/api/v1/portal' + path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' });
        if (!response.ok) {
            let value = {};
            try {
                value = await response.json();
            }
            catch { }
            const ref = value.request_id || response.headers.get('X-Request-ID') || '';
            const error = new Error((value.errors?.map(x => friendlyField(x.field) + ': ' + x.message.replace(/^Value error, /, '')).join('\n') || (typeof value.detail === 'string' ? value.detail : '') || 'Não foi possível concluir. Tente novamente.') + (ref ? ' · Referência: ' + ref : ''));
            Object.assign(error, { status: response.status });
            throw error;
        }
        return await response.json();
    }
    const post = (path, value) => request(path, { method: 'POST', body: JSON.stringify(value) });
    async function run(action) { if (state.busy)
        return; state.busy = true; state.error = ''; state.notice = ''; try {
        await action();
    }
    catch (e) {
        state.error = e instanceof Error ? e.message : String(e);
    }
    finally {
        state.busy = false;
        syncSupport();
        if (state.error)
            focusError();
    } }
    async function loadList() { const data = await request('/admissions?page=' + state.page); state.rows = data.items; state.total = data.total; }
    async function loadRegistrationTerms() { if (!state.schoolId)
        return; state.registrationTerms = await request('/registration-terms?school_id=' + encodeURIComponent(state.schoolId)); }
    async function openRegistration() { state.mode = 'register'; state.registerPurpose = state.campaign?.accepting ? 'admission' : 'portal'; state.register.accept_privacy = false; state.error = ''; if (state.registerPurpose === 'portal')
        await run(loadRegistrationTerms); }
    async function chooseRegistrationPurpose(purpose) { state.registerPurpose = purpose; state.register.accept_privacy = false; if (purpose === 'portal')
        await run(loadRegistrationTerms); }
    async function loadDiaryPortal() {
        state.diaryError = '';
        try {
            const [consent, access] = await Promise.all([request('/diary/access-consent'), request('/diary/access')]);
            if (consent.version !== state.diaryConsent.version || consent.text !== state.diaryConsent.text || JSON.stringify(access.eligible_students) !== JSON.stringify(state.diaryAccess.eligible_students))
                state.diaryConsentAccepted = false;
            state.diaryConsent = consent;
            state.diaryAccess = access;
            state.diaryCommunications = access.students.length ? await request('/diary/communications') : [];
        }
        catch (e) {
            state.diaryError = e instanceof Error ? e.message : 'Não foi possível carregar o Diário. Tente novamente.';
        }
    }
    async function activateDiaryAccess() { await run(async () => { if (!state.diaryConsentAccepted)
        throw new Error('Leia e confirme a autorização para ativar o acesso.'); state.diaryAccess = await post('/diary/access', { accepted: true, consent_version: state.diaryConsent.version, student_ids: state.diaryAccess.eligible_students.map(student => student.student_id) }); state.diaryConsentAccepted = false; await loadDiaryPortal(); state.notice = 'Acesso ao Diário atualizado.'; }); }
    async function revokeDiaryAccess(studentId) { await run(async () => { await post('/diary/access/' + encodeURIComponent(studentId) + '/revoke', {}); state.diaryConsentAccepted = false; await loadDiaryPortal(); state.notice = 'Acesso ao Diário revogado.'; }); }
    async function markDiaryCommunicationRead(id) { await run(async () => { await post('/diary/communications/' + encodeURIComponent(id) + '/read', {}); await loadDiaryPortal(); }); }
    const visibleCampaigns = () => state.campaigns.filter(c => !state.schoolId || c.school_id === state.schoolId);
    const authContext = () => ({ school_id: state.schoolId, campaign_slug: '' });
    async function loadCampaign() {
        state.campaign = null;
        if (state.slug) {
            state.campaign = await request('/campaigns/' + encodeURIComponent(state.slug));
            state.schoolId = state.campaign.school_id;
            history.replaceState({}, '', '/online?campaign=' + encodeURIComponent(state.slug));
        }
    }
    async function start() {
        await run(async () => {
            state.catalogFailed = false;
            try {
                const context = await request('/context');
                state.schools = context.schools;
                if (!state.schools.some(s => s.id === state.schoolId))
                    state.schoolId = context.default_school_id;
                state.campaigns = await request('/campaigns');
                if (state.slug) {
                    try {
                        await loadCampaign();
                    }
                    catch (e) {
                        if (e.status !== 404)
                            throw e;
                        state.slug = '';
                        state.notice = 'O link deste processo não está disponível. Acesse sua conta ou consulte a Secretaria.';
                    }
                }
                if (state.schoolId)
                    await loadRegistrationTerms();
            }
            catch (e) {
                state.catalogFailed = true;
                state.error = e instanceof Error ? e.message : 'Não foi possível carregar o portal.';
            }
            try {
                state.account = await request('/me');
                state.schoolId = state.account.school_id;
                await loadList();
                await loadDiaryPortal();
                await loadVerification();
            }
            catch (e) {
                if (e.status === 401)
                    state.account = null;
                else if (!state.error)
                    state.error = e instanceof Error ? e.message : 'Não foi possível recuperar a sessão.';
            }
            if (state.campaign && state.schoolId !== state.campaign.school_id) {
                state.campaign = null;
                state.slug = '';
            }
            if (!state.campaign && !state.catalogFailed) {
                const rows = visibleCampaigns();
                if (rows.length === 1) {
                    state.slug = rows[0].slug;
                    await loadCampaign();
                }
            }
        });
        state.ready = true;
        syncSupport();
    }
    async function selectSchool() { PigeSupport.dispose(); supportContext = ''; await run(async () => { state.slug = ''; state.campaign = null; state.register.accept_privacy = false; const rows = visibleCampaigns(); if (rows.length === 1) {
        state.slug = rows[0].slug;
        await loadCampaign();
    }
    else
        history.replaceState({}, '', '/online?school=' + encodeURIComponent(state.schoolId)); await loadRegistrationTerms(); }); }
    async function selectCampaign() { await run(async () => { state.selected = null; state.editing = false; state.register.accept_privacy = false; await loadCampaign(); }); }
    async function afterMFA(result) { state.account = result; state.schoolId = state.account.school_id; state.page = 1; state.section = 'admissions'; if (state.campaign?.school_id !== state.schoolId) {
        state.campaign = null;
        state.slug = '';
        const rows = visibleCampaigns();
        if (rows.length === 1) {
            state.slug = rows[0].slug;
            await loadCampaign();
        }
    } await loadList(); await loadDiaryPortal(); await loadVerification(); }
    async function mfaRequest(path, options = {}) { const headers = new Headers(options.headers); headers.set('X-CSRF-Protection', '1'); if (options.body)
        headers.set('Content-Type', 'application/json'); const r = await fetch('/api/v1' + path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' }); const data = await r.json(); if (!r.ok)
        throw new Error(data.detail || 'Não foi possível confirmar a autenticação.'); return data; }
    async function login() { await run(async () => { if (!state.schoolId)
        throw new Error('Selecione a unidade para acessar sua conta.'); const result = await post('/login', { ...state.login, ...authContext() }); state.login.password = ''; if (await PigeMFA.accept(result))
        return; await afterMFA(result); }); }
    async function register() {
        await run(async () => {
            let result;
            validateContact(state.register);
            if (state.registerPurpose === 'admission') {
                const campaign = state.campaign;
                if (!campaign?.accepting)
                    throw new Error('Selecione um processo de matrícula aberto.');
                result = await post('/register', { ...state.register, cpf: state.register.cpf || null, campaign_slug: state.slug, terms_version: campaign.terms_version });
            }
            else {
                if (!state.registrationTerms.version)
                    throw new Error('Atualize o aviso de privacidade antes de criar a conta.');
                result = await post('/account/register', { ...state.register, school_id: state.schoolId, terms_version: state.registrationTerms.version });
            }
            state.register.password = '';
            if (await PigeMFA.accept(result))
                return;
            await afterMFA(result);
            state.notice = 'Conta criada. Confirme um contato para validar o vínculo com o cadastro escolar.';
        });
    }
    async function logout() { PigeSupport.dispose(); supportContext = ''; state.assistSource = ''; state.profileReadSource = ''; state.profileOpen = false; await run(async () => { await post('/logout', {}); state.account = null; state.rows = []; state.diaryAccess = { consent_version: '', consent_required: false, eligible_student_count: 0, eligible_students: [], students: [] }; state.diaryCommunications = []; state.diaryConsentAccepted = false; state.selected = null; state.charges = []; state.fee = null; state.feeError = ''; finishEditing(); state.message = ''; state.register = { name: '', email: '', password: '', cpf: '', phone: '', address: '', accept_privacy: false, whatsapp_opt_in: false }; state.login.password = ''; state.form.student = PigeOnline.person(); state.form.student_profile = PigeOnline.studentProfile(); resetSigning(); if (signingTimer)
        window.clearInterval(signingTimer); }); if (!state.account && signing.sessionId)
        location.assign('/api/v1/portal/signing/govbr/logout'); }
    async function loadVerification() { state.verification = await request('/verification/channels'); }
    async function verifyRequest(channel) { await run(async () => { state.verifyChannel = channel; await post('/verification/request', { channel }); state.notice = 'Código solicitado por ' + (channel === 'whatsapp' ? 'WhatsApp' : 'e-mail') + '. O código vale por 10 minutos.'; }); }
    async function verifyConfirm() { await run(async () => { state.account = await post('/verification/confirm', { code: state.code }); state.code = ''; await loadDiaryPortal(); state.notice = 'Contato confirmado.'; }); }
    async function resetRequest() { await run(async () => { await post('/password/request', { email: state.reset.email, ...authContext() }); state.notice = 'Caso exista uma conta elegível, o código será enviado ao e-mail informado.'; }); }
    async function resetConfirm() { await run(async () => { await post('/password/confirm', { ...state.reset, ...authContext() }); state.reset.password = ''; state.reset.code = ''; state.mode = 'login'; state.notice = 'Senha redefinida. Entre novamente.'; }); }
    function newAdmission() { state.assistSource = ''; state.error = ''; state.notice = ''; state.step = 0; state.section = 'admissions'; syncSupport(); selectedFile = null; if (!state.campaign || !state.campaign.accepting) {
        state.error = 'Selecione um processo aberto.';
        return;
    } if (state.account?.school_id !== state.campaign.school_id) {
        state.error = 'Esta conta pertence a outra escola. Entre com a conta da unidade escolhida.';
        return;
    } state.selected = null; state.form = { student: PigeOnline.person(), student_profile: PigeOnline.studentProfile(), class_group_id: '', previous_school: '', relationship: 'Responsável legal', notes: '', client_key: PigeOnline.newId() }; startEditing(); }
    function edit() { state.assistSource = ''; state.step = 0; state.section = 'admissions'; syncSupport(); selectedFile = null; const a = state.selected; if (!a)
        return; const { previous_school, student_profile, ...student } = a.student_data; state.form = { student: { ...student }, student_profile: PigeOnline.studentProfile(student_profile), class_group_id: a.class_group_id, previous_school: previous_school || '', relationship: a.relationship, notes: a.notes, client_key: PigeOnline.newId() }; startEditing(); }
    async function openRecord(id) {
        const admission = await request('/admissions/' + id);
        const [campaign, charges] = await Promise.all([
            request('/admissions/' + id + '/campaign'),
            request('/admissions/' + id + '/charges')
        ]);
        if (state.selected?.id !== id)
            state.message = '';
        state.fee = null;
        state.feeError = '';
        state.assistSource = '';
        selectedFile = null;
        signedContractFile = null;
        state.selected = admission;
        finishEditing();
        state.acceptTerms = false;
        state.legal = false;
        state.charges = charges;
        state.campaign = campaign;
        state.slug = campaign.slug;
        state.schoolId = state.account?.school_id || campaign.school_id;
        state.documentType = nextDocument()?.id || '';
        resetSigning();
        await loadSigningMethods();
        if (campaign.fee_enabled && !['draft', 'withdrawn', 'rejected'].includes(admission.status))
            await readFee(id);
    }
    async function readFee(id) {
        try {
            const fee = await request('/admissions/' + encodeURIComponent(id) + '/fee');
            if (state.selected?.id === id) {
                state.fee = fee;
                state.feeError = '';
            }
        }
        catch (e) {
            if (state.selected?.id === id)
                state.feeError = e instanceof Error ? e.message : String(e);
        }
    }
    async function issueFee() {
        await run(async () => {
            const id = state.selected?.id;
            if (!id || !state.fee?.can_issue || !state.fee.quote || state.fee.charge)
                return;
            const fee = await post('/admissions/' + encodeURIComponent(id) + '/fee', { quote: state.fee.quote });
            if (state.selected?.id !== id)
                return;
            state.fee = fee;
            state.feeError = '';
            state.notice = fee.message;
            state.charges = await request('/admissions/' + id + '/charges');
        });
    }
    async function view(id) {
        await run(() => openRecord(id));
        if (!state.error && state.selected?.id === id)
            focusPortal('#admission-record-title');
    }
    async function backToAdmissions(discard = false) {
        if (discard !== true && hasChanges()) {
            wizard.discard = true;
            focusPortal('#admission-keep');
            return;
        }
        await run(async () => {
            state.selected = null;
            finishEditing();
            selectedFile = null;
            signedContractFile = null;
            state.assistSource = '';
            state.message = '';
            if (!state.campaign?.accepting) {
                state.campaign = null;
                state.slug = '';
                const campaigns = visibleCampaigns();
                if (campaigns.length === 1) {
                    state.slug = campaigns[0].slug;
                    await loadCampaign();
                }
            }
        });
        if (!state.error)
            focusPortal('#admission-list-title');
    }
    async function save() {
        if (!checkStep(true))
            return;
        await run(async () => {
            if (!state.campaign)
                throw new Error('Selecione um processo.');
            const a = state.selected;
            const { client_key, ...data } = state.form;
            const body = { ...data, student: { ...data.student, cpf: data.student.cpf || null } };
            const result = a
                ? await request('/admissions/' + a.id, { method: 'PATCH', body: JSON.stringify({ ...body, version: a.version }) })
                : await post('/admissions', { ...body, campaign_id: state.campaign.id, client_key });
            await openRecord(result.id);
            await loadList();
            state.notice = 'Dados salvos. Confira os documentos e conclua o envio para a escola.';
        });
        if (!state.error)
            focusPortal('#admission-record-title');
    }
    function fileChange(e) { selectedFile = e.target.files?.[0] || null; }
    function signedContractChange(e) { signedContractFile = e.target.files?.[0] || null; }
    async function uploadSignedContract() {
        await run(async () => {
            const a = state.selected;
            const contract = a?.contract;
            if (!a || !contract?.issued_document_id || !signedContractFile)
                throw new Error('Selecione o contrato em PDF assinado pelo responsável.');
            if (signedContractFile.type !== 'application/pdf' || !signedContractFile.name.toLowerCase().endsWith('.pdf'))
                throw new Error('Envie o PDF assinado, sem imprimir nem converter em imagem.');
            const form = new FormData();
            form.set('file', signedContractFile);
            await request('/admissions/' + a.id + '/issued/' + contract.issued_document_id + '/external-signature', { method: 'POST', body: form });
            await openRecord(a.id);
            await loadList();
            state.notice = 'Contrato recebido. A Secretaria verificará as assinaturas antes de efetivar a matrícula.';
        });
    }
    async function upload() { await run(async () => { const a = state.selected; if (!a || !selectedFile)
        throw new Error('Selecione o tipo e um arquivo PDF, PNG ou JPEG.'); if (!/\.(pdf|png|jpe?g)$/i.test(selectedFile.name))
        throw new Error('Escolha um arquivo PDF, PNG ou JPEG.'); if (!selectedFile.size)
        throw new Error('O arquivo está vazio. Selecione outro documento.'); const data = new FormData(); data.set('version', String(a.version)); data.set('document_type_id', state.documentType); data.set('file', selectedFile); await request('/admissions/' + a.id + '/attachments', { method: 'POST', body: data }); selectedFile = null; await openRecord(a.id); state.notice = 'Documento enviado para conferência.'; }); }
    async function submit() {
        await run(async () => {
            const a = state.selected;
            if (!a || !state.campaign || !editable())
                return;
            const issues = submissionIssues();
            if (issues.length)
                throw new Error(issues.join('\n'));
            if (!state.acceptTerms || !state.legal)
                throw new Error('Leia o aviso de privacidade e confirme as duas declarações para enviar.');
            await post('/admissions/' + a.id + '/submit', {
                version: a.version, accept_terms: state.acceptTerms, legal_responsibility: state.legal, terms_version: state.campaign.terms_version
            });
            await openRecord(a.id);
            await loadList();
            state.notice = 'Inscrição enviada. Acompanhe a análise nesta página.';
        });
        if (!state.error)
            focusPortal('#portal-notice');
    }
    async function sendMessage() { await run(async () => { if (!state.selected)
        return; await post('/admissions/' + state.selected.id + '/messages', { text: state.message }); state.message = ''; await openRecord(state.selected.id); }); }
    async function withdraw() {
        const admission = state.selected;
        if (!admission || state.busy || ['approved', 'enrolled', 'rejected', 'withdrawn'].includes(admission.status))
            return;
        const reason = await PigeDialogs.prompt('A desistência encerra a inscrição ' + admission.number + ' de ' + admission.student_data.name + '. Para retomá-la, procure a Secretaria.', { title: 'Desistir da inscrição?', inputLabel: 'Motivo da desistência', minLength: 3, maxLength: 1000, confirmLabel: 'Confirmar desistência', cancelLabel: 'Manter inscrição', destructive: true });
        if (!reason || admission !== state.selected)
            return;
        await run(async () => {
            await post('/admissions/' + admission.id + '/withdraw', { version: admission.version, reason: reason.trim() });
            state.message = '';
            await openRecord(admission.id);
            await loadList();
            state.notice = 'Desistência registrada.';
        });
        if (!state.error)
            focusPortal('#portal-notice');
    }
    async function download(path, name) { await run(async () => { const r = await fetch('/api/v1/portal' + path, { credentials: 'same-origin', cache: 'no-store' }); if (!r.ok)
        throw new Error('Não foi possível baixar o documento. Recarregue a página e confira seu acesso.'); const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); }); }
    async function paginate(delta) { await run(async () => { const previous = state.page; state.page = Math.max(1, state.page + delta); try {
        await loadList();
    }
    catch (e) {
        state.page = previous;
        throw e;
    } }); }
    async function refresh() { await run(async () => { state.account = await request('/me'); await loadList(); await loadDiaryPortal(); await loadVerification(); if (state.selected && !state.editing)
        await openRecord(state.selected.id); }); }
    async function copy(value) { await run(async () => { await navigator.clipboard.writeText(value); state.notice = 'Código copiado. Confira o beneficiário antes de pagar.'; }); }
    async function saveProfile() { await run(async () => { if (!state.account)
        return; const a = state.account; validateContact(a); state.account = await request('/me', { method: 'PATCH', body: JSON.stringify({ version: a.version, name: a.name, cpf: a.cpf || null, phone: a.phone, address: a.address, whatsapp_opt_in: a.whatsapp_opt_in, ...Object.fromEntries(guardianDetailFields.map(([key]) => [key, a[key] || (key === 'birth_date' ? null : '')])) }) }); await loadDiaryPortal(); await loadVerification(); state.notice = 'Seus dados de contato foram atualizados.'; }); }
    const detailFields = [["birth_date", "Nascimento"], ["rg", "RG"], ["rg_issuer", "Órgão emissor"], ["birth_certificate", "Certidão"], ["mother_name", "Nome da mãe"], ["father_name", "Nome do pai"], ["postal_code", "CEP"], ["street", "Logradouro"], ["address_number", "Número"], ["address_complement", "Complemento"], ["district", "Bairro"], ["city", "Cidade"], ["state", "UF"], ["country", "País"]];
    const guardianDetailFields = [...detailFields, ['marital_status', 'Estado civil'], ['occupation', 'Ocupação']];
    const studentDetailFields = [...detailFields.filter(([key]) => key !== 'birth_date'), ['rg_state', 'UF do RG'], ['birth_city', 'Cidade de nascimento'], ['birth_state', 'UF de nascimento']];
    const personAssistFields = ['name', 'cpf', 'birth_date', 'phone', 'email', 'address', ...detailFields.map(([key]) => key)];
    async function learningDownload(path, name) { await download(path.replace(/^\/portal/, ''), name); }
    async function assistRequest(path, options = {}) { return request(path.replace(/^\/portal/, ''), options); }
    function readAttachment(id, who) {
        if (!state.selected)
            return;
        const source = '/portal/admissions/' + state.selected.id + '/attachments/' + id + '/ocr';
        if (who === 'student') {
            edit();
            state.assistSource = source;
        }
        else {
            state.section = 'account';
            syncSupport();
            state.profileOpen = true;
            state.profileReadSource = source;
            void Vue.nextTick(() => document.getElementById('portal-profile')?.scrollIntoView({ block: 'start' }));
        }
    }
    const formSteps = ['Aluno', 'Turma e endereço', 'Revisão'];
    function friendlyField(field) {
        const names = { name: 'Nome', email: 'E-mail', password: 'Senha', cpf: 'CPF', phone: 'Telefone', birth_date: 'Nascimento', class_group_id: 'Turma', relationship: 'Vínculo com o aluno', accept_privacy: 'Aviso de privacidade', accept_terms: 'Confirmação dos dados', legal_responsibility: 'Responsabilidade legal', terms_version: 'Aviso de privacidade', student: 'Dados do aluno', body: 'Dados informados', code: 'Código', address: 'Endereço' };
        const parts = field.split('.');
        return names[parts[parts.length - 1]] || 'Dados informados';
    }
    function focusError() { void Vue.nextTick(() => { const alert = document.querySelector('#portal-error'); alert?.focus(); alert?.scrollIntoView({ block: 'nearest' }); }); }
    const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    function cpfValid(value) {
        const digits = (value || '').replace(/\D/g, '');
        if (!digits)
            return true;
        if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits))
            return false;
        for (const size of [9, 10]) {
            let sum = 0;
            for (let i = 0; i < size; i++)
                sum += Number(digits[i]) * (size + 1 - i);
            const digit = (sum * 10) % 11;
            if (Number(digits[size]) !== (digit === 10 ? 0 : digit))
                return false;
        }
        return true;
    }
    function formatCPF(value) {
        const v = (value || '').replace(/\D/g, '').slice(0, 11);
        return v.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, '$1.$2.$3-$4');
    }
    function formatPhone(value) {
        let v = value.replace(/\D/g, '');
        if (v.startsWith('55') && (v.length === 12 || v.length === 13))
            v = v.slice(2);
        if (v.length !== 10 && v.length !== 11)
            return value.trim();
        return '(' + v.slice(0, 2) + ') ' + v.slice(2, -4) + '-' + v.slice(-4);
    }
    function validateContact(person) {
        if (!cpfValid(person.cpf))
            throw new Error('Confira o CPF do responsável. Informe os 11 dígitos válidos.');
        let digits = person.phone.replace(/\D/g, '');
        if (digits.length === 10 || digits.length === 11)
            digits = '55' + digits;
        if (digits && !/^\d{12,15}$/.test(digits))
            throw new Error('Confira o telefone. Informe o DDD e o número completo.');
        if (person.whatsapp_opt_in && !digits)
            throw new Error('Informe seu telefone para receber avisos por WhatsApp.');
    }
    function studentIssue(all = false) {
        const student = state.form.student;
        if (student.name.trim().length < 2)
            return { step: 0, field: 'name', message: 'Informe o nome completo do aluno.' };
        const birth = student.birth_date;
        if (!birth || birth > today() || !/^\d{4}-\d{2}-\d{2}$/.test(birth) || !Number.isFinite(Date.parse(birth)) || new Date(birth).toISOString().slice(0, 10) !== birth)
            return { step: 0, field: 'birth', message: 'Informe uma data de nascimento válida, até hoje.' };
        if (!cpfValid(student.cpf))
            return { step: 0, field: 'cpf', message: 'Confira o CPF do aluno. Se ele não possui CPF, deixe o campo em branco.' };
        if (all || state.step >= 1) {
            if (!selectedGroup())
                return { step: 1, field: 'group', message: 'Selecione uma turma oferecida neste processo.' };
            if (state.form.relationship.trim().length < 2)
                return { step: 1, field: 'relationship', message: 'Informe seu vínculo com o aluno.' };
            const details = state.form.student_profile.enrollment_details;
            if (details.has_disability === false && details.disabilities.length)
                return { step: 1, field: 'disability', message: 'Desmarque os tipos de deficiência, TEA ou altas habilidades ou altere a resposta.' };
            if (details.has_learning_disorder === false && details.learning_disorders.length)
                return { step: 1, field: 'learning', message: 'Desmarque os transtornos de aprendizagem ou altere a resposta.' };
        }
        return null;
    }
    function fieldFeedback(field) {
        const invalid = wizard.issue?.field === field;
        return { id: 'admission-' + field, 'aria-invalid': invalid ? 'true' : undefined, 'aria-describedby': invalid ? 'admission-error-' + field : undefined };
    }
    function checkStep(all = false) {
        state.error = '';
        wizard.discard = false;
        const issue = studentIssue(all);
        wizard.issue = issue;
        if (!issue)
            return true;
        state.step = issue.step;
        focusPortal('#admission-' + issue.field);
        return false;
    }
    function returnToStep(index) {
        if (index < 0 || index > state.step)
            return;
        state.step = index;
        wizard.issue = null;
        wizard.discard = false;
        state.error = '';
        focusPortal('#admission-step-title');
    }
    async function nextStep() {
        if (state.step === 2) {
            await save();
            return;
        }
        if (!checkStep())
            return;
        state.step++;
        focusPortal('#admission-step-title');
    }
    function selectSection(section) { state.section = section; state.error = ''; state.notice = ''; if (section === 'diary')
        void loadDiaryPortal(); syncSupport(); }
    function useGuardianAddress() {
        const account = state.account;
        if (!account)
            return;
        state.form.student.address = account.address;
        for (const key of ['postal_code', 'street', 'address_number', 'address_complement', 'district', 'city', 'state', 'country'])
            state.form.student[key] = account[key] || '';
    }
    const selectedGroup = () => state.campaign?.groups.find(g => g.id === state.form.class_group_id);
    function currentFile(id) {
        const files = state.selected?.attachments.filter(file => file.document_type_id === id);
        return files?.find(file => file.review_status !== 'rejected') || files?.[0];
    }
    function documentStatus(id) {
        const file = currentFile(id);
        return !file ? 'Pendente' : file.review_status === 'rejected' ? 'Reenviar documento' : file.review_status === 'validated' ? 'Conferido' : 'Enviado para conferência';
    }
    function pendingDocuments(requiredOnly) {
        return (state.selected?.document_types || []).filter(type => {
            if (requiredOnly && !type.required)
                return false;
            const file = currentFile(type.id);
            return !file || file.review_status === 'rejected';
        });
    }
    function nextDocument() {
        const pending = pendingDocuments(false);
        return pending.find(type => type.required) || pending[0];
    }
    function chooseDocument(id) {
        state.documentType = id;
        focusPortal('#admission-file');
    }
    function submissionIssues() {
        const issues = [];
        const campaign = state.campaign;
        const admission = state.selected;
        if (!campaign || !admission)
            return issues;
        if (campaign.active === false)
            issues.push('O processo está indisponível. Consulte a Secretaria.');
        else if (!campaign.accepting && admission.status !== 'changes_requested')
            issues.push('Fora do período de inscrições. Consulte a Secretaria.');
        else if (admission.class_group_id && !campaign.groups.some(group => group.id === admission.class_group_id))
            issues.push('A turma escolhida não está disponível. Edite os dados para selecionar outra turma ou consulte a Secretaria.');
        if (campaign.require_verified_contact && !state.account?.email_verified && !state.account?.phone_verified)
            issues.push('Confirme seu e-mail ou telefone em Minha conta.');
        if (campaign.require_documents) {
            const missing = pendingDocuments(true);
            if (missing.length)
                issues.push('Envie os documentos obrigatórios: ' + missing.map(d => d.name).join(', ') + '.');
        }
        return issues;
    }
    function progressStep() { const status = state.selected?.status; return status === 'enrolled' ? 4 : status === 'approved' ? 3 : status && ['submitted', 'under_review', 'waitlisted', 'rejected'].includes(status) ? 2 : 1; }
    const editable = () => !state.selected || ['draft', 'changes_requested'].includes(state.selected.status);
    Vue.createApp({ components: { 'assist-panel': PigeAssist.component, 'learning-portal': PigeLearning.component, 'school-community': PigeCommunity.component }, render: PigeRenders.portal, setup() { Vue.onMounted(() => { PigeMFA.init(mfaRequest, afterMFA, logout, true); window.addEventListener('online', () => { state.online = true; }); window.addEventListener('offline', () => { state.online = false; }); if ('serviceWorker' in navigator && window.isSecureContext)
            void navigator.serviceWorker.register('/sw.js').catch(() => { }); void PigeInstitution.load(); void start(); }); return { state, wizard, returnToStep, fieldFeedback, focusPortal, chooseDocument, currentFile, pendingDocuments, profileRows: PigeOnline.profileRows, answer: PigeOnline.answer, disabilities: PigeOnline.disabilities, learningDisorders: PigeOnline.learningDisorders, residenceLabels: PigeOnline.residenceLabels, guardianDetailFields, studentDetailFields, issueFee, learningDownload, formSteps, today, formatCPF, formatPhone, nextStep, selectSection, useGuardianAddress, selectedGroup, documentStatus, submissionIssues, progressStep, start, visibleCampaigns, selectSchool, assistRequest, personAssistFields, detailFields, readAttachment, mfa: PigeMFA, identity: PigeInstitution.state, run, selectCampaign, login, register, logout, verifyRequest, verifyConfirm, resetRequest, resetConfirm, newAdmission, edit, view, backToAdmissions, save, fileChange, signing, personalCertificateChange, signPersonalA1, signGovbr, signedContractChange, uploadSignedContract, upload, submit, sendMessage, withdraw, download, paginate, refresh, copy, saveProfile, loadRegistrationTerms, openRegistration, chooseRegistrationPurpose, loadDiaryPortal, activateDiaryAccess, revokeDiaryAccess, markDiaryCommunicationRead, editable, label: PigeOnline.label, date: PigeOnline.date, dateTime: PigeOnline.dateTime, money: PigeOnline.money, safeLink: PigeOnline.safeLink }; } }).mount('#portal');
})(PigePortal || (PigePortal = {}));

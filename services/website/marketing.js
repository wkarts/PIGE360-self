// Executado somente no domínio publicado. Não há código ou HTML fornecido pelo editor.
(() => {
  'use strict';
  const boot = document.currentScript;
  const config = JSON.parse(boot.dataset.config);
  const lead = boot.dataset.event === 'lead';
  const storageKey = 'site:consent:v1:' + boot.dataset.site;
  const {google_analytics_id: analytics, google_ads_id: ads, google_tag_manager_id: manager,
    google_ads_conversion_label: label, meta_pixel_id: pixel} = config;
  const settings = document.querySelector('[data-cookie-settings]');
  const panel = document.querySelector('.site-cookies');
  // Os provedores têm a sua própria lista de origens na CSP. Não propagar o nonce.
  boot.remove();
  if (self !== top || document.forms.length) return;
  let started = false;

  function choice() {
    try { return localStorage.getItem(storageKey); }
    catch { return null; }
  }

  function cleanAddress() {
    const url = new URL(location.href);
    const clean = new URL(location.pathname, location.origin);
    for (const [key, value] of url.searchParams) {
      if (url.searchParams.getAll(key).length !== 1) continue;
      // Somente códigos de campanha, sem espaços, e-mail, telefone ou texto livre.
      if (/^utm_(source|medium|campaign|content|term|id)$/.test(key) &&
          /^[a-z0-9_-]{1,80}$/i.test(value) && /[a-z]/i.test(value) && value.replace(/\D/g, '').length < 7) {
        clean.searchParams.set(key, value);
      }
      const click = (ads || manager) && ['gclid', 'gbraid', 'wbraid'].includes(key);
      if ((click || (pixel && key === 'fbclid')) && /^[a-z0-9_-]{12,250}$/i.test(value) && /[a-z]/i.test(value)) {
        clean.searchParams.set(key, value);
      }
    }
    if (/^#[a-z][a-z0-9-]{0,59}$/.test(url.hash) && document.getElementById(url.hash.slice(1))) {
      clean.hash = url.hash;
    }
    if (location.href !== clean.href) history.replaceState(null, '', clean.href);
    return clean.href;
  }

  function load(src) {
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = src;
    document.head.append(script);
  }

  function activate() {
    if (started) return;
    // Uma origem de navegação com parâmetros privados também pode ser lida por scripts.
    if (/[?#@]/.test(document.referrer)) return;
    const address = cleanAddress();
    started = true;
    if (analytics || ads || manager) {
      window.dataLayer = [];
      function gtag() { window.dataLayer.push(arguments); }
      window.gtag = gtag;
      gtag('consent', 'default', {
        analytics_storage: analytics || manager ? 'granted' : 'denied',
        ad_storage: ads || manager ? 'granted' : 'denied',
        ad_user_data: ads || manager ? 'granted' : 'denied',
        ad_personalization: 'denied',
      });
      gtag('set', {page_location: address, page_referrer: '', allow_google_signals: false,
        allow_ad_personalization_signals: false, user_data: null});
      if (manager) {
        window.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});
        load('https://www.googletagmanager.com/gtm.js?id=' + manager);
      }
      if (analytics || ads) {
        gtag('js', new Date());
        for (const id of [analytics, ads].filter(Boolean)) {
          gtag('config', id, {send_page_view: false, cookie_domain: location.hostname});
        }
        load('https://www.googletagmanager.com/gtag/js?id=' + (analytics || ads));
      }
      const event = lead ? 'generate_lead' : 'page_view';
      const destinations = [analytics, !lead && ads].filter(Boolean);
      if (destinations.length) gtag('event', event, {send_to: destinations});
      else if (manager) window.dataLayer.push({event});
      if (lead && ads && label) gtag('event', 'conversion', {send_to: ads + '/' + label});
    }
    if (pixel) {
      function fbq() {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      }
      Object.assign(fbq, {push: fbq, loaded: true, version: '2.0', queue: []});
      window.fbq = window._fbq = fbq;
      fbq('set', 'autoConfig', false, pixel);
      fbq('init', pixel);
      fbq('track', lead ? 'Lead' : 'PageView');
      load('https://connect.facebook.net/en_US/fbevents.js');
    }
  }

  function revoke() {
    if (!started) return;
    if (analytics) window['ga-disable-' + analytics] = true;
    if (pixel && window.fbq) window.fbq('consent', 'revoke');
    // Descarrega todos os SDKs, inclusive o contêiner. Nunca repetir o POST de uma visita.
    if (lead) location.replace('/');
    else location.reload();
  }

  // O comprovante só registra a conversão de um aceite anterior. Não pede consentimento retroativo.
  window.addEventListener('storage', e => {
    if ((e.key === storageKey || e.key === null) && choice() !== 'yes') revoke();
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted && choice() !== 'yes') revoke();
  });
  const saved = choice();
  if (!lead && panel && settings) {
    const reject = panel.querySelector('[data-reject]');
    const accept = panel.querySelector('[data-accept]');
    let reopened = false;
    function decide(allow) {
      try { localStorage.setItem(storageKey, allow ? 'yes' : 'no'); }
      catch { /* Se o navegador bloquear o armazenamento, a decisão vale só nesta página. */ }
      panel.hidden = true;
      if (reopened) settings.focus({preventScroll: true});
      if (allow) activate();
      else revoke();
    }
    settings.hidden = false;
    settings.addEventListener('click', () => {
      reopened = true;
      panel.hidden = false;
      reject.focus({preventScroll: true});
    });
    reject.addEventListener('click', () => decide(false));
    accept.addEventListener('click', () => decide(true));
    panel.hidden = saved === 'yes' || saved === 'no';
  }
  if (saved === 'yes') activate();
})();

(() => {
  document.documentElement.classList.add('js');

  const header = document.querySelector('.site-header');
  let headerScrolled = null;
  const applyHeaderScroll = () => {
    const scrolled = window.scrollY > 8;
    if (header && scrolled !== headerScrolled) {
      headerScrolled = scrolled;
      header.classList.toggle('is-scrolled', scrolled);
    }
  };
  let scrollFrame = 0;
  window.addEventListener('scroll', () => {
    if (scrollFrame) return;
    scrollFrame = window.requestAnimationFrame(() => {
      scrollFrame = 0;
      applyHeaderScroll();
    });
  }, { passive: true });
  window.requestAnimationFrame(applyHeaderScroll);

  const toggle = document.querySelector('.nav-toggle');
  const links = document.getElementById('nav-links');

  if (toggle && links) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
      links.classList.toggle('is-open', open);
    };

    toggle.addEventListener('click', () => {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true');
    });

    links.addEventListener('click', (event) => {
      if (event.target.closest('a')) setOpen(false);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') setOpen(false);
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 780) setOpen(false);
    });
  }

  // Close the language menu when clicking elsewhere or pressing Escape.
  const langMenu = document.querySelector('.lang-menu');
  if (langMenu) {
    document.addEventListener('click', (event) => {
      if (!langMenu.contains(event.target)) langMenu.removeAttribute('open');
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') langMenu.removeAttribute('open');
    });
  }

  const lang = document.body.getAttribute('data-lang') || 'en';

  // Platform hint on download buttons. Content stays usable without JS.
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const note = document.querySelector('[data-platform-note]');
  const platform = isIOS ? 'ios' : isAndroid ? 'android' : null;
  if (platform) {
    const buttons = document.querySelectorAll(`.store-btn[data-platform="${platform}"]`);
    buttons.forEach((button) => button.classList.add('is-recommended'));
    if (note) {
      const notes = {
        en: 'Recommended for your device', tr: 'Cihazın için önerilir', es: 'Recomendado para tu dispositivo',
        ar: 'مُوصى به لجهازك', fil: 'Inirerekomenda para sa device mo', pt: 'Recomendado para o seu dispositivo',
        fr: 'Recommandé pour votre appareil', de: 'Für dein Gerät empfohlen', ru: 'Рекомендовано для вашего устройства',
        hi: 'आपके डिवाइस के लिए अनुशंसित', id: 'Direkomendasikan untuk perangkat Anda',
        th: 'แนะนำสำหรับอุปกรณ์ของคุณ', ja: 'お使いの端末におすすめ', ko: '사용 중인 기기에 권장',
        zh: '推荐用于你的设备', ms: 'Disyorkan untuk peranti anda', fa: 'پیشنهادشده برای دستگاه شما',
      };
      note.textContent = notes[lang] || notes.en;
      note.hidden = false;
    }
  }

  // Analytics: nothing loads until the visitor accepts, and only when the
  // site is configured with real GA4 / GTM IDs.
  const banner = document.getElementById('consent');
  const CONSENT_KEY = 'sigo-consent';
  let analyticsLoaded = false;
  let metricaId = '';

  let lastConsentHeight = -1;
  const applyConsentHeight = (value) => {
    const height = Math.max(0, Math.round(value || 0));
    if (height === lastConsentHeight) return;
    lastConsentHeight = height;
    const card = document.querySelector('[data-app-card]');
    if (card) card.style.setProperty('--consent-offset', `${height}px`);
  };
  const syncConsentOffset = (entries) => {
    try {
      if (!banner) return;
      if (banner.hidden) {
        applyConsentHeight(0);
        return;
      }
      const entry = entries && entries[0];
      if (entry) {
        const box = entry.borderBoxSize && entry.borderBoxSize[0];
        applyConsentHeight(box ? box.blockSize : entry.contentRect.height);
        return;
      }
      applyConsentHeight(banner.getBoundingClientRect().height);
    } catch {
      /* layout unavailable */
    }
  };
  const consentResizeObserver =
    banner && typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => syncConsentOffset(entries)) : null;
  if (consentResizeObserver) consentResizeObserver.observe(banner);
  else window.addEventListener('resize', () => syncConsentOffset());
  const scheduleConsentSync = () => {
    if (consentResizeObserver) return;
    window.requestAnimationFrame(() => syncConsentOffset());
  };

  const readChoice = () => {
    try {
      return JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null');
    } catch {
      return null;
    }
  };

  const saveChoice = (value) => {
    try {
      const payload = { value, version: banner?.dataset.version || '1', at: Date.now() };
      localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
    } catch {
      /* storage unavailable — choice lasts for this page view only */
    }
  };

  const loadAnalytics = () => {
    if (analyticsLoaded || !banner) return;
    const ga4 = banner.dataset.ga4;
    const gtm = banner.dataset.gtm;
    metricaId = banner.dataset.metrica || '';
    if (!ga4 && !gtm && !metricaId) return;
    analyticsLoaded = true;
    window.dataLayer = window.dataLayer || [];

    if (gtm) {
      window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`;
      document.head.appendChild(script);
    }

    if (ga4) {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`;
      document.head.appendChild(script);
      window.dataLayer.push({ 'gtag.start': Date.now() });
      function gtag() {
        window.dataLayer.push(arguments);
      }
      window.gtag = window.gtag || gtag;
      window.gtag('js', new Date());
      window.gtag('config', ga4, { anonymize_ip: true });
    }

    if (metricaId) {
      window.ym =
        window.ym ||
        function ym() {
          (window.ym.a = window.ym.a || []).push(arguments);
        };
      window.ym.l = Date.now();
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://mc.yandex.ru/metrika/tag.js';
      document.head.appendChild(script);
      window.ym(metricaId, 'init', {
        clickmap: true,
        trackLinks: true,
        accurateTrackBounce: true,
      });
    }
  };

  const track = (name, params) => {
    if (!analyticsLoaded) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: name, ...params });
    if (typeof window.gtag === 'function') window.gtag('event', name, params);
    if (metricaId && typeof window.ym === 'function') window.ym(metricaId, 'reachGoal', name, params);
  };

  const hideBanner = () => {
    if (banner) banner.hidden = true;
    syncConsentOffset();
  };

  if (banner) {
    const stored = readChoice();
    if (!stored || stored.version !== banner.dataset.version) {
      banner.hidden = false;
    } else if (stored.value === 'accept') {
      loadAnalytics();
    }
    scheduleConsentSync();

    banner.addEventListener('click', (event) => {
      const button = event.target.closest('[data-consent]');
      if (!button) return;
      const choice = button.getAttribute('data-consent');
      saveChoice(choice);
      hideBanner();
      if (choice === 'accept') {
        loadAnalytics();
        track('consent_accept', { page_language: lang });
      }
    });

    const settingsLabel = banner.dataset.labelSettings;
    const footerBottom = document.querySelector('.footer-bottom');
    if (settingsLabel && footerBottom) {
      const settings = document.createElement('button');
      settings.type = 'button';
      settings.className = 'consent-settings';
      settings.textContent = settingsLabel;
      settings.addEventListener('click', () => {
        banner.hidden = false;
        scheduleConsentSync();
      });
      footerBottom.appendChild(settings);
    }
  }

  // Dismissible "Download the app" card. Shown once per browser unless closed;
  // closing it stores a persistent flag so it never returns on later pages.
  const APP_CARD_KEY = 'sigo-app-card-dismissed';
  const appCard = document.querySelector('[data-app-card]');
  if (appCard) {
    let cardDismissed = false;
    try {
      const stored = localStorage.getItem(APP_CARD_KEY);
      cardDismissed = stored === '1' || stored === 'true';
    } catch {
      cardDismissed = false;
    }
    const closeCard = () => {
      appCard.hidden = true;
      appCard.classList.remove('is-visible');
      try {
        localStorage.setItem(APP_CARD_KEY, '1');
      } catch {
        /* storage unavailable — hide for this page view only */
      }
    };
    if (!cardDismissed) {
      window.setTimeout(() => {
        appCard.hidden = false;
        window.requestAnimationFrame(() => appCard.classList.add('is-visible'));
      }, 1400);
      const closeButton = appCard.querySelector('[data-app-card-close]');
      if (closeButton) closeButton.addEventListener('click', closeCard);
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !appCard.hidden && appCard.contains(document.activeElement)) {
          closeCard();
        }
      });
    }
  }

  // Download and outbound click measurement (post-consent only).
  document.addEventListener('click', (event) => {
    const store = event.target.closest('[data-track-store]');
    if (store) {
      track('download_click', {
        store: store.getAttribute('data-track-store'),
        page_language: lang,
        page_location: window.location.pathname,
      });
      return;
    }
    const language = event.target.closest('.lang-list a');
    if (language) {
      track('language_switch', {
        to_language: language.getAttribute('hreflang') || '',
        from_language: lang,
        page_location: window.location.pathname,
      });
      return;
    }
    const webApp = event.target.closest('a[href="/app/"]');
    if (webApp) {
      track('web_app_open', { page_language: lang, page_location: window.location.pathname });
    }
  });
})();

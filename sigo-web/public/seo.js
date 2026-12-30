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

  // Apply form submission
  const applyForm = document.getElementById('apply-form');
  if (applyForm) {
    const formMsg = (key, fallback) => applyForm.dataset[key] || fallback;
    // Ajans formundaki fotoğraf girişleri: kind değeri sunucudaki
    // partner_application_photos_ok() sınıflandırmasıyla birebir aynı olmalı.
    const PHOTO_FIELDS = [
      { name: 'photo_selfie', kind: 'selfie', required: true },
      { name: 'photo_full_body', kind: 'full_body', required: true },
      { name: 'photo_extra', kind: 'other', required: false },
    ];
    const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
    const photoInputs = () =>
      PHOTO_FIELDS
        .map((field) => ({ field, input: applyForm.querySelector(`input[name="${field.name}"]`) }))
        .filter((entry) => entry.input);

    const showStatus = (text, color) => {
      const statusEl = document.getElementById('form-status');
      if (!statusEl) return;
      statusEl.hidden = false;
      statusEl.textContent = text;
      statusEl.style.color = color;
    };

    // Seçilen fotoğrafı kutunun içinde önizle; kullanıcı yüzünü görmeden göndermesin.
    photoInputs().forEach(({ input }) => {
      const tile = input.closest('.photo-tile');
      if (!tile) return;
      const preview = tile.querySelector('.photo-preview');
      input.addEventListener('change', () => {
        input.style.borderColor = '';
        tile.classList.remove('is-error');
        if (!preview) return;
        const file = input.files && input.files[0];
        preview.classList.remove('is-error');
        if (preview.dataset.objectUrl) {
          URL.revokeObjectURL(preview.dataset.objectUrl);
          delete preview.dataset.objectUrl;
        }
        preview.textContent = '';
        if (!file) {
          const plus = document.createElement('span');
          plus.className = 'photo-plus';
          plus.textContent = '+';
          preview.appendChild(plus);
          tile.classList.remove('has-photo');
          return;
        }
        const bad = !PHOTO_TYPES.includes(file.type) || file.size > PHOTO_MAX_BYTES;
        if (bad) {
          preview.classList.add('is-error');
          preview.textContent = formMsg('msgFileType', 'JPG, PNG or WEBP, max 5 MB.').replace('{name}', file.name);
          tile.classList.remove('has-photo');
          return;
        }
        const url = URL.createObjectURL(file);
        preview.dataset.objectUrl = url;
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        preview.appendChild(img);
        tile.classList.add('has-photo');
      });
    });

    // Kısa sorulardan biri seçilince uyarı çerçevesi kalksın.
    applyForm.addEventListener('change', (event) => {
      const input = event.target;
      if (!input || input.type !== 'radio') return;
      const group = input.closest('.qa-options');
      if (group) group.classList.remove('is-error');
    });

    applyForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const submitBtn = applyForm.querySelector('button[type="submit"]');

      // Basic validation. Radio groups mark only the first input as required and
      // a file input reports a fake path, so both types get their own checks.
      const required = applyForm.querySelectorAll('[required]');
      let valid = true;
      let photoProblem = false;
      let otherProblem = false;
      required.forEach((input) => {
        const mark = (bad) => {
          input.style.borderColor = bad ? '#e53e3e' : '';
          if (bad) valid = false;
        };
        if (input.type === 'radio') {
          const checked = applyForm.querySelector(`input[name="${input.name}"]:checked`);
          // Kırmızı çerçeve tek radyoya çizilince grup boş görünür; ebeveanı boya.
          const group = input.closest('.qa-options');
          if (group) group.classList.toggle('is-error', !checked);
          const first = applyForm.querySelector(`input[name="${input.name}"]`);
          if (first !== input) input.style.borderColor = '';
          valid = valid && Boolean(checked);
          return;
        }
        if (input.type === 'file') {
          const file = input.files && input.files[0];
          const tile = input.closest('.photo-tile');
          if (tile) tile.classList.toggle('is-error', !file);
          if (!file) {
            photoProblem = true;
            input.style.borderColor = '';
            valid = false;
            return;
          }
          if (!PHOTO_TYPES.includes(file.type) || file.size > PHOTO_MAX_BYTES) {
            const preview = tile && tile.querySelector('.photo-preview');
            if (preview) {
              preview.classList.add('is-error');
              preview.textContent = formMsg('msgFileType', 'JPG, PNG or WEBP, max 5 MB.').replace('{name}', file.name);
            }
            input.style.borderColor = '';
            valid = false;
            return;
          }
          input.style.borderColor = '';
          return;
        }
        if (input.type === 'checkbox') {
          if (!input.checked) otherProblem = true;
          return mark(!input.checked);
        }
        if (!String(input.value || '').trim()) otherProblem = true;
        return mark(!String(input.value || '').trim());
      });

      if (!valid) {
        // Fotoğraflar tek eksikse doğrudan onları söyle; başka bir alan da
        // boşsa genel "zorunlu alanlar" uyarısı daha doğru yönlendirir.
        showStatus(
          photoProblem && !otherProblem
            ? formMsg('msgPhotos', 'Please add a selfie and a full body photo.')
            : formMsg('msgRequired', 'Please fill in all required fields.'),
          '#e53e3e',
        );
        const problem = applyForm.querySelector('.is-error, [aria-invalid="true"]');
        if (problem && problem.scrollIntoView) problem.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      submitBtn.disabled = true;
      const setBtnLabel = (text) => {
        submitBtn.textContent = text;
      };
      setBtnLabel(formMsg('msgSubmitting', 'Submitting…'));

      const formData = new FormData(applyForm);
      // Only keys the intake RPC actually stores are forwarded. social_* inputs
      // are gathered into the social_links object, and the honeypot + UTM
      // values now reach the server (previously they were dropped).
      const ALLOWED = [
        'program', 'full_name', 'first_name', 'last_name', 'agency_title', 'email', 'phone',
        'whatsapp', 'telegram', 'preferred_language', 'country_code', 'city',
        'address_line', 'company_name', 'legal_name', 'business_type', 'registration_number',
        'tax_id', 'website_url', 'agency_model', 'experience', 'creator_count', 'audience_size',
        'motivation', 'payout_method', 'payout_country', 'bank_name',
        'qa_adult_chat', 'qa_hours_per_day', 'qa_previous_video_chat',
      ];
      const SOCIAL = [
        'instagram', 'facebook', 'tiktok', 'youtube', 'linkedin', 'x', 'other',
      ];
      const payload = {};
      for (const key of ALLOWED) {
        const value = formData.get(key);
        if (value !== null && String(value).trim() !== '') payload[key] = String(value).trim();
      }
      const socialLinks = {};
      for (const key of SOCIAL) {
        const value = formData.get(`social_${key}`);
        if (value !== null && String(value).trim() !== '') socialLinks[key] = String(value).trim();
      }
      if (Object.keys(socialLinks).length) payload.social_links = socialLinks;
      payload.website = String(formData.get('website') || '');
      payload.consent_terms = formData.get('consent_terms') === 'on';
      payload.consent_privacy = formData.get('consent_privacy') === 'on';
      payload.consent_marketing = formData.get('consent_marketing') === 'on';
      payload.source_page = window.location.pathname;
      const params = new URLSearchParams(window.location.search);
      const utm = {};
      for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'irclickid']) {
        const value = params.get(key);
        if (value) utm[key.replace(/^utm_/, '')] = value.slice(0, 120);
      }
      if (Object.keys(utm).length) payload.utm = utm;

      try {
        // Fotoğraflar önce storage'a tek tek yüklenir; başvuruya yalnızca path
        // ve tür bilgisi yazılır. Böylece sunucu tarafında da görüntü doğrulanır.
        const documents = [];
        const uploads = photoInputs().filter((entry) => entry.input.files && entry.input.files[0]);
        if (uploads.length) setBtnLabel(formMsg('msgUploading', 'Uploading photos…'));
        for (const { field, input } of uploads) {
          const file = input.files[0];
          const body = new FormData();
          body.append('file', file, file.name);
          const upRes = await fetch('/apply/upload', { method: 'POST', body });
          const upJson = await upRes.json().catch(() => ({}));
          if (!upRes.ok || !upJson.path) {
            throw new Error(
              upJson.error || formMsg('msgUploadFailed', 'Photo upload failed.').replace('{name}', file.name),
            );
          }
          documents.push({
            path: upJson.path,
            name: upJson.name || file.name,
            mime_type: upJson.mime_type || file.type,
            size_bytes: upJson.size_bytes || file.size,
            kind: field.kind,
          });
        }
        if (documents.length) payload.documents = documents;

        setBtnLabel(formMsg('msgSubmitting', 'Submitting…'));
        const res = await fetch('/apply/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const result = await res.json().catch(() => ({}));

        if (res.ok && result.reference) {
          showStatus(formMsg(
            'msgSuccess',
            'Application submitted! Your reference: {ref}. We will contact you within 2-3 business days.',
          ).replace('{ref}', result.reference), '#38a169');
          applyForm.reset();
          photoInputs().forEach(({ input }) => {
            const tile = input.closest('.photo-tile');
            if (!tile) return;
            tile.classList.remove('is-error', 'has-photo');
            const preview = tile.querySelector('.photo-preview');
            if (!preview) return;
            if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
            preview.classList.remove('is-error');
            preview.innerHTML = '<span class="photo-plus">+</span>';
          });
        } else {
          throw new Error(result.error || 'Submission failed');
        }
      } catch (err) {
        showStatus(formMsg(
          'msgError',
          'Error: {error}. Please try again or contact support@litxtech.com.',
        ).replace('{error}', err.message || 'unknown'), '#e53e3e');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = formMsg('msgSubmit', 'Submit Application');
      }
    });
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
    const dock = document.querySelector('[data-cta-dock]');
    if (dock) dock.style.setProperty('--consent-offset', `${height}px`);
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

  // CTA pilotu: 5 sayfadaki sabit indirme çubuğu. Yalnızca kullanıcı içeriğe
  // inmeye başlayınca çıkar, bir kez kapatılınca tüm sitede susar.
  const DOCK_KEY = 'sigo-cta-dock-dismissed';
  const dock = document.querySelector('[data-cta-dock]');
  if (dock) {
    let dockDismissed = false;
    try {
      dockDismissed = localStorage.getItem(DOCK_KEY) === '1';
    } catch {
      dockDismissed = false;
    }
    if (!dockDismissed) {
      if (platform) dock.classList.add(platform === 'ios' ? 'is-ios' : 'is-android');
      let dockShown = false;
      const showDock = () => {
        if (dockShown) return;
        dockShown = true;
        dock.hidden = false;
        window.requestAnimationFrame(() => dock.classList.add('is-visible'));
        document.body.classList.add('cta-dock-open');
      };
      const hideDock = () => {
        dock.classList.remove('is-visible');
        dock.hidden = true;
        document.body.classList.remove('cta-dock-open');
        try {
          localStorage.setItem(DOCK_KEY, '1');
        } catch {
          /* storage yoksa bu sayfa görüntülemesi için gizlenir */
        }
        track('cta_dock_dismiss', { page_language: lang, page_location: window.location.pathname });
      };
      const onScroll = () => {
        if (window.scrollY > Math.min(420, window.innerHeight * 0.55)) showDock();
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      const dockClose = dock.querySelector('[data-cta-dock-close]');
      if (dockClose) dockClose.addEventListener('click', hideDock);
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !dock.hidden) hideDock();
      });
    }
  }

  // Download and outbound click measurement (post-consent only).
  document.addEventListener('click', (event) => {
    const store = event.target.closest('[data-track-store]');
    if (store) {
      const slot = store.getAttribute('data-cta-slot') || 'body';
      const tagged = store.closest('[data-utm-content]');
      track('download_click', {
        store: store.getAttribute('data-track-store'),
        cta_slot: slot,
        utm_content: tagged ? tagged.getAttribute('data-utm-content') : '',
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
    const share = event.target.closest('[data-share]');
    if (share) {
      track(`share_${share.getAttribute('data-share') || 'link'}`, {
        page_language: lang,
        page_location: window.location.pathname,
      });
      return;
    }
    const webApp = event.target.closest('a[href="/app/"]');
    if (webApp) {
      track('web_app_open', { page_language: lang, page_location: window.location.pathname });
    }
  });

  // Paid-call simulator on earning landings. Outputs are derived only from
  // the inputs and the published terms stored in data attributes.
  document.querySelectorAll('[data-earn-calc]').forEach((calc) => {
    const minutesInput = calc.querySelector('[data-calc-minutes]');
    const daysInput = calc.querySelector('[data-calc-days]');
    const priceInput = calc.querySelector('[data-calc-price]');
    const grossOut = calc.querySelector('[data-calc-gross]');
    const creatorOut = calc.querySelector('[data-calc-creator]');
    if (!minutesInput || !daysInput || !priceInput || !grossOut || !creatorOut) return;
    const coinUsd = Number(calc.dataset.coinUsd) || 0.01;
    const share = Number.isFinite(Number(calc.dataset.creatorShare)) ? Number(calc.dataset.creatorShare) : 0.6;
    const minutesOut = calc.querySelector('[data-calc-minutes-out]');
    const daysOut = calc.querySelector('[data-calc-days-out]');
    const priceOut = calc.querySelector('[data-calc-price-out]');
    const usd = (value) => `$${(Math.round((value + Number.EPSILON) * 100) / 100).toFixed(2)}`;
    const update = () => {
      const minutes = Number(minutesInput.value) || 0;
      const days = Number(daysInput.value) || 0;
      const price = Number(priceInput.value) || 0;
      const gross = minutes * days * 4.33 * price * coinUsd;
      if (minutesOut) minutesOut.textContent = `${minutes} min`;
      if (daysOut) daysOut.textContent = `${days} ${days === 1 ? 'día' : 'días'}`;
      if (priceOut) priceOut.textContent = `${price} coins`;
      grossOut.textContent = usd(gross);
      creatorOut.textContent = usd(gross * share);
    };
    minutesInput.addEventListener('input', update);
    daysInput.addEventListener('input', update);
    priceInput.addEventListener('input', update);
    update();
  });
})();

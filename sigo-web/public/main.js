(() => {
  document.documentElement.classList.add('js');

  const header = document.querySelector('.site-header');
  const onScroll = () => {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const toggle = document.querySelector('.nav-toggle');
  const links = document.getElementById('nav-links');

  if (toggle && links) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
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

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  const reveals = document.querySelectorAll('.reveal');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!('IntersectionObserver' in window) || reduceMotion) {
    reveals.forEach((el) => el.classList.add('is-visible'));
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' }
    );
    reveals.forEach((el) => observer.observe(el));
  }
  // Mobile-app download card for coin purchase attempts.
  const downloadModal = document.getElementById('app-download-modal');
  if (downloadModal) {
    const openers = document.querySelectorAll('[data-open-app-download]');
    const closers = downloadModal.querySelectorAll('[data-close-app-download]');
    const closeBtn = downloadModal.querySelector('.download-modal__close');
    let lastFocus = null;

    const openDownload = () => {
      lastFocus = document.activeElement;
      downloadModal.hidden = false;
      document.body.classList.add('has-modal');
      if (closeBtn) closeBtn.focus();
    };
    const closeDownload = () => {
      downloadModal.hidden = true;
      document.body.classList.remove('has-modal');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    };

    openers.forEach((button) => button.addEventListener('click', openDownload));
    closers.forEach((button) => button.addEventListener('click', closeDownload));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !downloadModal.hidden) closeDownload();
    });
  }
})();

(function () {
  var FUNCTION_URL = 'https://jcgrzizdcnelaitenczl.supabase.co/functions/v1/email-unsubscribe';
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var params = new URLSearchParams(window.location.search);
  var token = (params.get('token') || '').trim();
  var rawLang = (params.get('lang') || navigator.language || 'en').toLowerCase();
  var lang = rawLang.indexOf('tr') === 0 ? 'tr' : 'en';

  var COPY = {
    tr: {
      docTitle: 'Sigo — E-posta tercihleri',
      badge: 'E-POSTA TERCİHLERİ',
      confirmTitle: 'Bu e-postaları sessize almak istiyor musunuz?',
      confirmIntro: [
        'Sigo yönetiminden gelen otomatik tanıtım ve bilgilendirme e-postalarını artık almak istemiyorsanız aşağıdaki butonla sessize alabilirsiniz.',
        'Hesabınızla ilgili güvenlik ve doğrulama e-postaları bu tercihten etkilenmez.',
      ],
      button: 'Sessize al',
      working: 'Sessize alınıyor...',
      noteConfirm: 'Bu işlem bu e-posta adresi için Sigo tanıtım ve bilgilendirme e-postalarını sessize alır.',
      successTitle: 'E-postalar sessize alındı',
      alreadyTitle: 'E-postalar zaten sessize alınmış',
      successText: function (masked, already) {
        var suffix = masked ? ' (' + masked + ')' : '';
        return already
          ? 'Bu e-posta adresi' + suffix + ' daha önce Sigo e-postaları için sessize alınmıştı.'
          : 'Bu e-posta adresi' + suffix + ' Sigo tanıtım ve bilgilendirme e-postaları için sessize alındı.';
      },
      successSecond: 'Bundan sonra bu otomatik e-postaları almayacaksınız. Hesabınızla ilgili güvenlik ve doğrulama e-postaları gelmeye devam eder.',
      back: "sigochat.com'a dön",
      invalidTitle: 'Bağlantı geçersiz',
      invalidText: 'E-posta sessize alma bağlantısı eksik veya geçersiz görünüyor. E-postadaki butonu yeniden deneyebilir veya bizimle iletişime geçebilirsiniz.',
      usedTitle: 'Bağlantı geçersiz',
      usedText: 'Bu e-posta sessize alma bağlantısı artık geçerli değil. E-postadaki bağlantıyı yeniden açmayı deneyebilirsiniz.',
      errorTitle: 'Bir sorun oluştu',
      errorText: 'E-posta tercihinizi şu anda kaydedemedik. Lütfen birkaç dakika sonra tekrar deneyin.',
      noteDone: 'Hesabınızla ilgili güvenlik ve doğrulama e-postaları gelmeye devam eder.',
      footerNote: 'Bu sayfa Sigo e-posta tercihlerinizi yönetmek için hazırlanmıştır.',
      supportLabel: 'Yardıma mı ihtiyacınız var?',
      supportLink: 'Sigo Destek',
      outside: "Bu sayfa <a href=\"https://sigochat.com\">sigochat.com</a> üzerinde sunulur.",
    },
    en: {
      docTitle: 'Sigo — Email preferences',
      badge: 'EMAIL PREFERENCES',
      confirmTitle: 'Want to mute these emails?',
      confirmIntro: [
        'If you no longer want to receive automatic promotional and informational emails from Sigo, you can mute them using the button below.',
        'Security and verification emails related to your account are not affected by this preference.',
      ],
      button: 'Mute emails',
      working: 'Muting...',
      noteConfirm: 'This action mutes Sigo promotional and informational emails for this email address.',
      successTitle: 'These emails are muted',
      alreadyTitle: 'Emails are already muted',
      successText: function (masked, already) {
        var suffix = masked ? ' (' + masked + ')' : '';
        return already
          ? 'The email address' + suffix + ' was already muted for Sigo emails.'
          : 'The email address' + suffix + ' has been muted for Sigo promotional and informational emails.';
      },
      successSecond: 'You will no longer receive these automatic emails. Security and verification emails related to your account will continue to be sent.',
      back: 'Back to sigochat.com',
      invalidTitle: 'Invalid link',
      invalidText: 'The email mute link appears to be missing or invalid. You can try the button in the email again or contact us.',
      usedTitle: 'Invalid link',
      usedText: 'This email mute link is no longer valid. You can try reopening the link from the email.',
      errorTitle: 'Something went wrong',
      errorText: 'We could not save your email preference right now. Please try again in a few minutes.',
      noteDone: 'Security and verification emails related to your account will continue to be sent.',
      footerNote: 'This page is provided to manage your Sigo email preferences.',
      supportLabel: 'Need help?',
      supportLink: 'Sigo Support',
      outside: 'This page is hosted on <a href="https://sigochat.com">sigochat.com</a>.',
    },
  };

  var t = COPY[lang];
  var els = {
    badge: document.getElementById('badge'),
    title: document.getElementById('title'),
    intro: document.getElementById('intro'),
    actions: document.getElementById('actions'),
    note: document.getElementById('note'),
    footerNote: document.getElementById('footer-note'),
    supportLabel: document.getElementById('support-label'),
    supportLink: document.querySelector('.foot a'),
    outside: document.querySelector('.outside'),
  };

  document.documentElement.lang = lang;
  document.title = t.docTitle;
  els.badge.textContent = t.badge;
  els.footerNote.textContent = t.footerNote;
  els.supportLabel.textContent = t.supportLabel;
  els.supportLink.textContent = t.supportLink;
  els.outside.innerHTML = t.outside;

  function setIntro(lines) {
    els.intro.innerHTML = '';
    lines.forEach(function (line) {
      var p = document.createElement('p');
      p.textContent = line;
      els.intro.appendChild(p);
    });
  }

  function setNote(text) {
    if (!text) {
      els.note.style.display = 'none';
      return;
    }
    els.note.style.display = '';
    els.note.textContent = text;
  }

  function renderMessage(title, lines, note, withBack) {
    els.title.textContent = title;
    setIntro(lines);
    setNote(note);
    els.actions.innerHTML = '';
    if (withBack) {
      var a = document.createElement('a');
      a.className = 'btn';
      a.href = 'https://sigochat.com';
      a.textContent = t.back;
      els.actions.appendChild(a);
    }
  }

  function renderConfirm() {
    els.title.textContent = t.confirmTitle;
    setIntro(t.confirmIntro);
    setNote(t.noteConfirm);
    els.actions.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = t.button;
    btn.addEventListener('click', submit);
    els.actions.appendChild(btn);
  }

  function setWorking(btn) {
    btn.disabled = true;
    btn.innerHTML = '';
    var spinner = document.createElement('span');
    spinner.className = 'spinner';
    btn.appendChild(spinner);
    btn.appendChild(document.createTextNode(t.working));
  }

  function submit() {
    var btn = document.getElementById('unsubscribe-btn') || els.actions.querySelector('button');
    if (btn) setWorking(btn);
    fetch(FUNCTION_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ token: token }),
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return { ok: false, reason: 'error' };
          })
          .then(function (payload) {
            return { status: res.status, payload: payload };
          });
      })
      .then(function (result) {
        var payload = result.payload || {};
        if (payload.ok) {
          var masked = payload.masked_email || '';
          var already = Boolean(payload.already);
          renderMessage(
            already ? t.alreadyTitle : t.successTitle,
            [t.successText(masked, already), t.successSecond],
            t.noteDone,
            true
          );
          return;
        }
        if (payload.reason === 'not_found') {
          renderMessage(t.usedTitle, [t.usedText], '', true);
          return;
        }
        if (payload.reason === 'invalid_token') {
          renderMessage(t.invalidTitle, [t.invalidText], '', false);
          return;
        }
        renderMessage(t.errorTitle, [t.errorText], '', false);
      })
      .catch(function () {
        renderMessage(t.errorTitle, [t.errorText], '', false);
      });
  }

  if (!UUID_RE.test(token)) {
    renderMessage(t.invalidTitle, [t.invalidText], '', false);
    return;
  }

  renderConfirm();
})();

(function () {
  var SUPABASE_URL = 'https://jcgrzizdcnelaitenczl.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpjZ3J6aXpkY25lbGFpdGVuY3psIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MTQxMDAsImV4cCI6MjExMjQ5MDEwMH0.cV2TfHHKG_1J4SXhsi5lZdwpQtBoHY-PWml727R2qfo';
  var form = document.getElementById('takedown-form');
  var result = document.getElementById('takedown-result');
  var button = document.getElementById('takedown-submit');
  if (!form || !result || !button) return;

  function show(message, ok) {
    result.textContent = message;
    result.className = ok ? 'callout' : 'callout callout--danger';
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var data = new FormData(form);
    var payload = {
      requester_name: String(data.get('requester_name') || '').trim(),
      requester_email: String(data.get('requester_email') || '').trim(),
      relationship: String(data.get('relationship') || ''),
      content_type: String(data.get('content_type') || ''),
      content_url: String(data.get('content_url') || '').trim() || null,
      reported_username: String(data.get('reported_username') || '').trim().replace(/^@+/, '').toLowerCase() || null,
      reason_category: String(data.get('reason_category') || ''),
      details: String(data.get('details') || '').trim(),
      evidence_url: String(data.get('evidence_url') || '').trim() || null
    };
    if (payload.details.length < 10) {
      show('Please describe what happened in at least 10 characters.', false);
      return;
    }
    button.disabled = true;
    button.textContent = 'Sending…';
    fetch(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/submit_takedown_request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + SUPABASE_ANON_KEY
      },
      body: JSON.stringify({ p_payload: payload })
    })
      .then(function (res) {
        return res.json().then(function (body) {
          if (!res.ok) throw new Error(body && (body.message || body.hint) ? (body.message || body.hint) : 'Request failed.');
          return body;
        });
      })
      .then(function (body) {
        if (body && body.duplicate) {
          show('A request for this content was already received in the last 24 hours. Reference: ' + (body.id || '—') + '. Our team will review it.', true);
        } else {
          show('Thank you. Your request was received. Reference: ' + ((body && body.id) || '—') + '. Target response time: ' + (body && body.priority === 'critical' ? '4 hours (urgent category)' : '24 hours') + '.', true);
        }
        form.reset();
      })
      .catch(function (err) {
        show('Could not send your request: ' + (err && err.message ? err.message : 'please try again or email support@litxtech.com.') + ' You can also email support@litxtech.com.', false);
      })
      .then(function () {
        button.disabled = false;
        button.textContent = 'Send takedown request';
      });
  });
})();

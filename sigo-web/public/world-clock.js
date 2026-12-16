(() => {
  const formatters = new Map();
  const locale = document.documentElement.lang || 'en-US';

  const zoneNodes = document.querySelectorAll('[data-clock-zone]');
  const dateNodes = document.querySelectorAll('[data-clock-date-zone]');
  const offsetNodes = document.querySelectorAll('[data-clock-offset]');
  const localClockNodes = document.querySelectorAll('[data-local-clock]');
  const localDateNodes = document.querySelectorAll('[data-local-date]');
  const localZoneNodes = document.querySelectorAll('[data-local-zone]');

  const hasWork =
    zoneNodes.length ||
    dateNodes.length ||
    offsetNodes.length ||
    localClockNodes.length ||
    localDateNodes.length ||
    localZoneNodes.length;
  if (!hasWork) return;

  const getFormatter = (kind, timeZone) => {
    const key = `${kind}|${timeZone || 'local'}`;
    if (formatters.has(key)) return formatters.get(key);
    let formatter = null;
    try {
      const base =
        kind === 'clock'
          ? { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }
          : kind === 'date'
            ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
            : { timeZoneName: 'shortOffset' };
      const options = timeZone ? { ...base, timeZone } : base;
      formatter = new Intl.DateTimeFormat(locale, options);
    } catch {
      formatter = null;
    }
    formatters.set(key, formatter);
    return formatter;
  };

  const format = (kind, timeZone, date) => {
    const formatter = getFormatter(kind, timeZone);
    if (!formatter) return '';
    try {
      if (kind !== 'offset') return formatter.format(date);
      const part = formatter.formatToParts(date).find((item) => item.type === 'timeZoneName');
      return part ? part.value : '';
    } catch {
      return '';
    }
  };

  let localTimeZone = '';
  try {
    localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    localTimeZone = '';
  }

  let lastMinuteKey = '';

  const tick = () => {
    if (document.hidden) return;
    const now = new Date();
    zoneNodes.forEach((node) => {
      const tz = node.getAttribute('data-clock-zone');
      if (!tz) return;
      const value = format('clock', tz, now);
      if (value && node.textContent !== value) node.textContent = value;
    });
    localClockNodes.forEach((node) => {
      const value = format('clock', '', now);
      if (value && node.textContent !== value) node.textContent = value;
    });

    // Dates, local dates and UTC offsets only change at minute boundaries.
    const minuteKey = String(Math.floor(now.getTime() / 60000));
    if (minuteKey === lastMinuteKey) return;
    lastMinuteKey = minuteKey;

    dateNodes.forEach((node) => {
      const tz = node.getAttribute('data-clock-date-zone');
      if (!tz) return;
      const value = format('date', tz, now);
      if (value && node.textContent !== value) node.textContent = value;
    });
    offsetNodes.forEach((node) => {
      const tz = node.getAttribute('data-clock-offset');
      if (!tz) return;
      const value = format('offset', tz, now);
      if (value && node.textContent !== value) node.textContent = value;
    });
    localDateNodes.forEach((node) => {
      const value = format('date', '', now);
      if (value && node.textContent !== value) node.textContent = value;
    });
    if (localZoneNodes.length) {
      const offset = format('offset', '', now);
      const label = [localTimeZone, offset].filter(Boolean).join(' · ');
      if (label) {
        localZoneNodes.forEach((node) => {
          if (node.textContent !== label) node.textContent = label;
        });
      }
    }
  };

  tick();
  window.setInterval(tick, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });
})();

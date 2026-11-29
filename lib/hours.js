// Opening-hours helpers. Hours are stored per day as a list of "HH:MM-HH:MM"
// strings, an empty list for "closed", or null for "not stated".
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// Returns [{start, end}] in minutes from midnight. An interval that runs past
// midnight has end > 1440.
function intervals(list) {
  return (list || []).map((s) => {
    const [a, b] = s.split('-');
    const start = toMinutes(a);
    let end = toMinutes(b);
    if (end <= start) end += 1440;
    return { start, end };
  });
}

// day: 0 = Monday ... 6 = Sunday. minutes: minutes from midnight.
// Returns { state: 'open' | 'closed' | 'unknown', closesIn, closesAt }.
function statusAt(hours, day, minutes) {
  const today = hours[DAYS[day]];
  const yesterday = hours[DAYS[(day + 6) % 7]];
  // A late sitting that started yesterday and runs past midnight.
  for (const iv of intervals(yesterday)) {
    if (iv.end > 1440 && minutes < iv.end - 1440) {
      return { state: 'open', closesIn: iv.end - 1440 - minutes, closesAt: iv.end - 1440 };
    }
  }
  if (today === null || today === undefined) return { state: 'unknown' };
  for (const iv of intervals(today)) {
    if (minutes >= iv.start && minutes < iv.end) {
      return { state: 'open', closesIn: iv.end - minutes, closesAt: iv.end % 1440 };
    }
  }
  return { state: 'closed' };
}

function clock(minutes) {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  const suffix = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mm} ${suffix}`;
}

module.exports = { DAYS, statusAt, clock };

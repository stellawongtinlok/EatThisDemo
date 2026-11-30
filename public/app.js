// Eat This front end: three screens, no framework.
(function () {
  const $ = (id) => document.getElementById(id);
  const AREAS = [
    { name: 'Near me' },
    { name: 'MIT Sloan', lat: 42.3609, lon: -71.0842 },
    { name: 'Kendall Square', lat: 42.3625, lon: -71.0862 },
    { name: 'Central Square', lat: 42.3655, lon: -71.1038 },
    { name: 'Harvard Square', lat: 42.3736, lon: -71.119 },
    { name: 'Back Bay', lat: 42.3496, lon: -71.0776 },
    { name: 'North End', lat: 42.3647, lon: -71.0542 },
    { name: 'Seaport', lat: 42.3519, lon: -71.0446 },
    { name: 'Type a place…', typed: true },
  ];
  const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  let last = null; // the most recent request and its results

  // A random code per browser, so picks can be counted per person without knowing who anyone is.
  function visitorId() {
    try {
      let v = localStorage.getItem('eatthis_visitor');
      if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('eatthis_visitor', v); }
      return v;
    } catch (e) { return null; }
  }
  const VISITOR = visitorId();

  // Restaurant hours are Boston time, so "now" is read in that time zone.
  function bostonNow() {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'long', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    return { day: DAY_NAMES.indexOf(get('weekday')), minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
  }
  function clock(m) {
    const h24 = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0');
    return `${h24 % 12 === 0 ? 12 : h24 % 12}:${mm} ${h24 >= 12 ? 'pm' : 'am'}`;
  }
  function option(value, text) { const o = document.createElement('option'); o.value = value; o.textContent = text; return o; }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function fillControls() {
    const now = bostonNow();
    for (let i = 0; i < 7; i += 1) {
      const d = (now.day + i) % 7;
      $('day').appendChild(option(String(i), i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY_NAMES[d]));
    }
    $('day').appendChild(option('date', 'Pick a date…'));
    $('dateInput').min = new Date().toISOString().slice(0, 10);
    $('time').appendChild(option('now', 'Now'));
    for (let m = 7 * 60; m <= 23 * 60 + 30; m += 30) $('time').appendChild(option(String(m), clock(m)));
    $('time').value = now.minutes < 18 * 60 + 30 ? String(19 * 60) : 'now';
    AREAS.forEach((a, i) => $('where').appendChild(option(String(i), a.name)));
    for (let n = 1; n <= 8; n += 1) $('party').appendChild(option(String(n), n === 1 ? 'Just me' : `${n} people`));
    $('party').value = '2';
  }

  function show(view) {
    ['viewAsk', 'viewResults', 'viewChosen'].forEach((v) => { $(v).hidden = v !== view; });
    $('navBack').hidden = view === 'viewAsk';
    window.scrollTo(0, 0);
  }
  function fail(text) { $('askError').textContent = text; $('askError').hidden = false; }

  function whenChosen() {
    const now = bostonNow();
    const t = $('time').value;
    if ($('day').value === 'date') {
      const picked = $('dateInput').value; // yyyy-mm-dd
      if (!picked) throw new Error('Pick a date under When.');
      const d = new Date(`${picked}T12:00:00Z`);
      const day = (d.getUTCDay() + 6) % 7;
      const minutes = t === 'now' ? 19 * 60 : Number(t);
      const label = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
      return { day, minutes, text: `${label}, ${clock(minutes)}`, later: true };
    }
    const offset = Number($('day').value);
    const minutes = t === 'now' ? now.minutes : Number(t);
    const day = (now.day + offset) % 7;
    const dayText = offset === 0 ? (t === 'now' ? 'Now' : minutes >= 17 * 60 ? 'Tonight' : 'Today') : offset === 1 ? 'Tomorrow' : DAY_NAMES[day];
    return { day, minutes, text: t === 'now' && offset === 0 ? 'Now' : `${dayText}, ${clock(minutes)}` };
  }

  function locate() {
    const a = AREAS[Number($('where').value)];
    if (a.typed) {
      const text = $('placeText').value.trim();
      if (!text) return Promise.reject(new Error('Type a neighbourhood or landmark under Where.'));
      return Promise.resolve({ place_text: text, area: text, label: `near ${text}`, from: text });
    }
    if (a.lat != null) return Promise.resolve({ lat: a.lat, lon: a.lon, area: a.name, label: `near ${a.name}`, from: a.name });
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('This browser cannot share a location. Pick an area instead.'));
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, area: 'Near me', label: 'near you', from: 'you' }),
        () => reject(new Error('Location is off. Pick an area under Where instead.')),
        { timeout: 8000, maximumAge: 300000 },
      );
    });
  }

  function photo(container, url, name) {
    if (!url) { container.textContent = 'No photo'; return; }
    const img = new Image();
    img.alt = `Photo of ${name}`;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => { container.textContent = 'No photo'; };
    img.src = url;
    container.appendChild(img);
  }

  function card(r) {
    const a = el('article', 'card');
    a.dataset.id = r.id;
    const top = el('div', 'option-top');
    const ph = el('div', 'photo'); photo(ph, r.photo, r.name);
    const info = el('div', 'info');
    const h = el('h2', 'name');
    if (r.website || r.maps_url) { const link = el('a', null, r.name); link.href = r.website || r.maps_url; link.target = '_blank'; link.rel = 'noopener'; h.appendChild(link); } else h.textContent = r.name;
    const where = `${r.distance_text || `About a ${r.walk_min} min walk`} from ${last.place.from || 'there'}`;
    info.append(h, el('div', 'cuisine', r.cuisine), el('div', 'meta', where), el('div', 'meta', [r.price_text, r.rating_text].filter(Boolean).join(' · ')), el('div', 'open', r.open_text), el('p', 'desc', r.reason || r.description));
    const maps = el('a', 'maps', 'See it on Google Maps'); maps.href = r.maps_url; maps.target = '_blank'; maps.rel = 'noopener'; info.appendChild(maps);
    if (!r.reason && r.why.length) info.appendChild(el('p', 'why', r.why.join(' · ')));
    top.append(ph, info);
    const foot = el('div', 'option-foot');
    const n = r.picked_by;
    foot.appendChild(el('span', 'picked', n > 0 ? `Picked by ${n} ${n === 1 ? 'person' : 'people'} with a similar ask` : 'No picks yet for an ask like yours'));
    const b = el('button', 'pick', 'Pick this'); b.type = 'button'; b.setAttribute('aria-label', `Pick ${r.name}`);
    b.addEventListener('click', () => choose(r));
    foot.appendChild(b);
    a.append(top, foot);
    return a;
  }

  // The cards are already on screen. Fetch the one-line reasons and swap each in when it arrives.
  function fillReasons(data) {
    if (!data.reasons_for) return;
    const id = data.request_id;
    fetch('/api/reasons', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data.reasons_for) })
      .then((r) => r.json())
      .then((out) => {
        if (!last || last.data.request_id !== id) return; // a newer search has replaced this one
        (out.reasons || []).forEach((x) => {
          if (!x.reason) return;
          const hit = data.results.find((r) => r.id === x.id);
          if (hit) hit.reason = x.reason;
          document.querySelectorAll('#cards .card').forEach((c) => {
            if (c.dataset.id !== x.id) return;
            const d = c.querySelector('.desc'); if (d) d.textContent = x.reason;
            const w = c.querySelector('.why'); if (w) w.remove();
          });
        });
      })
      .catch(() => {});
  }

  function renderResults(data) {
    $('quote').textContent = `"${last.ask}"`;
    $('navSub').textContent = `${last.when.text} · ${last.place.label} · ${last.party === 1 ? 'just you' : `${last.party} people`}${data.travel === 'drive' ? ' · driving' : ''}`;
    const n = data.results.length;
    $('optionsLabel').textContent = n === 3 ? '3 options · enough to choose, not enough to agonise' : n === 0 ? 'No matches this time' : `${n} option${n === 1 ? '' : 's'} · fewer, but they fit`;
    const notice = [data.message, last.when.later ? 'These are the usual weekly hours. Holidays and special closures are not covered, so confirm nearer the date.' : null].filter(Boolean).join(' ');
    $('notice').hidden = !notice; $('notice').textContent = notice;
    $('cards').replaceChildren(...data.results.map(card));
    fillReasons(data);
    const reader = data.interpreted.method === 'model' ? 'Your ask was read by a language model.' : 'Your ask was read by keyword matching.';
    let note;
    if (data.source === 'google') {
      const credits = [...new Set(data.results.map((r) => r.photo_credit).filter(Boolean))];
      note = 'Restaurant details and photos from Google Maps. Check before you go.' + (credits.length ? ` Photos: ${credits.join(', ')}.` : '');
    } else {
      note = 'Showing our sample of 35 restaurants, details read from their own websites on 28 Nov 2026. Confirm hours before you go.';
    }
    // Add ?debug=1 to the address to see how the request was read and filtered.
    const debug = /[?&]debug=1/.test(location.search) ? ` [search: ${data.counts.search_text} | cuisines: ${data.interpreted.cuisines.join(', ') || 'none'} | reach ${data.interpreted.reach_km} km | ${JSON.stringify(data.counts)} | ${JSON.stringify(data.model)} | ${data.ms} ms]` : '';
    $('sourceNote').textContent = `${note} ${reader}${debug}`;
    show('viewResults');
  }

  function record(choice) {
    return fetch('/api/choose', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ request_id: last.data.request_id, visitor: VISITOR, choice, shown: last.data.shown, ask: last.ask, tags: last.data.interpreted.tags, cuisines: last.data.interpreted.cuisines, area: last.place.area, party: last.party, day: last.when.day, minutes: last.when.minutes, source: last.data.source, memory_on: last.data.memory_on, memory_changed: last.data.memory_changed, memory_hits: last.data.memory_hits }),
    }).then((r) => r.json()).catch(() => ({ saved: false }));
  }

  // The one optional question: asked once per browser, after the first pick.
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } } };
  let fbAnswer = null;
  function maybeAskFeedback() {
    const picks = Number(store.get('eatthis_picks') || 0) + 1;
    store.set('eatthis_picks', String(picks));
    const due = picks >= 1 && !store.get('eatthis_feedback');
    $('feedbackCard').hidden = !due;
  }
  function closeFeedback(text) {
    store.set('eatthis_feedback', 'done');
    $('feedbackCard').hidden = true;
    if (text) $('savedNote').textContent = text;
  }

  function choose(r) {
    $('savedNote').textContent = 'Saving your pick…';
    record(r.id).then((out) => {
      $('savedNote').textContent = out && out.saved ? 'Your pick helps the next person with a similar ask.' : 'Your pick was not saved this time. Enjoy the meal anyway.';
    });
    $('strip').textContent = /^(Tonight|Now)/.test(last.when.text) ? "Tonight's sorted" : "That's sorted";
    const c = $('chosenCard'); c.replaceChildren();
    const hero = el('div', 'hero'); photo(hero, r.photo, r.name);
    const body = el('div', 'chosen-body');
    body.append(el('h1', 'chosen-name', `${r.name}. Good call.`), el('div', 'cuisine', r.cuisine));
    const row = (k, v) => { const d = el('div', 'row'); d.append(el('span', null, k), el('span', null, v)); return d; };
    body.append(row('Where', r.address), row('When', r.open_text), row('How far', `${r.distance_text || `About a ${r.walk_min} min walk`} from ${last.place.from || 'there'}`));
    const maps = el('a', 'primary', 'Open in Google Maps'); maps.href = r.maps_url; maps.target = '_blank'; maps.rel = 'noopener';
    body.appendChild(maps);
    c.append(hero, body);
    maybeAskFeedback();
    show('viewChosen');
  }

  async function submit(e) {
    e.preventDefault();
    $('askError').hidden = true;
    // Leaving the box empty is fine: it means "just find me somewhere".
    const ask = $('ask').value.trim() || 'Somewhere to eat';
    $('go').disabled = true; $('go').textContent = 'Finding three places…';
    try {
      const place = await locate();
      const when = whenChosen();
      const party = Number($('party').value);
      const resp = await fetch('/api/recommend', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ask, day: when.day, minutes: when.minutes, lat: place.lat, lon: place.lon, place_text: place.place_text, area: place.area, party, travel: $('travel').value, visitor: VISITOR }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Something went wrong. Try again.');
      if (data.place_name) { place.label = `near ${data.place_name}`; place.area = data.place_name; place.from = data.place_name; }
      last = { ask, when, place, party, data };
      renderResults(data);
    } catch (err) {
      fail(err.message || 'Something went wrong. Try again.');
    } finally {
      $('go').disabled = false; $('go').textContent = 'Find three places';
    }
  }

  function reset(retry) { $('navSub').textContent = 'Where to eat, sorted'; $('retryNote').hidden = !retry; show('viewAsk'); if (retry) $('ask').focus(); }

  fillControls();
  if (VISITOR) {
    $('visitorCode').textContent = VISITOR;
    $('privacyMail').href = `mailto:stellaw@mit.edu?subject=${encodeURIComponent('Eat This: please delete my records')}&body=${encodeURIComponent(`My browser code is ${VISITOR}`)}`;
  }
  $('askForm').addEventListener('submit', submit);
  $('where').addEventListener('change', () => { const typed = Boolean(AREAS[Number($('where').value)].typed); $('placeText').hidden = !typed; if (typed) $('placeText').focus(); });
  document.querySelectorAll('.chips .chip').forEach((c) => c.addEventListener('click', () => {
    const typed = $('ask').value.trim();
    const extra = c.dataset.ask;
    if (!typed) $('ask').value = extra.charAt(0).toUpperCase() + extra.slice(1);
    else if (!typed.toLowerCase().includes(extra)) $('ask').value = `${typed.replace(/[,.\s]+$/, '')}, ${extra}`;
    $('ask').focus();
  }));
  $('day').addEventListener('change', () => { const pick = $('day').value === 'date'; $('dateInput').hidden = !pick; if (pick) $('dateInput').focus(); });
  $('navBack').addEventListener('click', () => reset(false));
  document.querySelectorAll('.chip.fb').forEach((b) => b.addEventListener('click', () => {
    fbAnswer = b.dataset.answer;
    document.querySelectorAll('.chip.fb').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    $('fbSend').disabled = false;
  }));
  $('feedbackCard').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!fbAnswer) return;
    fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visitor: VISITOR, answer: fbAnswer, comment: $('fbWhy').value }) }).catch(() => {});
    closeFeedback('Thanks. That helps.');
  });
  $('fbSkip').addEventListener('click', () => closeFeedback(null));
  $('again').addEventListener('click', () => { $('ask').value = ''; reset(false); });
  $('none').addEventListener('click', () => { if (last) record('none'); reset(true); });
  $('editOnly').addEventListener('click', () => { reset(false); $('ask').focus(); });
})();

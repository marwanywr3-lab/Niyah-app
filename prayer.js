// نيّة — أوقات الصلاة والقبلة. الحساب كله على الجهاز بمكتبة adhan (MIT)
(() => {
  const N = window.Nia;
  const A = window.adhan;
  const { $, ar } = N;
  const KEY = 'nia.prayer';
  const NAMES = [['fajr', 'الفجر'], ['sunrise', 'الشروق'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
  const CITIES = [
    ['الرياض', 24.7136, 46.6753], ['مكة المكرمة', 21.4225, 39.8262], ['المدينة المنورة', 24.4686, 39.6142], ['جدة', 21.4858, 39.1925],
    ['الدمام', 26.4207, 50.0888], ['الطائف', 21.2703, 40.4158], ['بريدة', 26.326, 43.975], ['تبوك', 28.3835, 36.5662], ['أبها', 18.2164, 42.5053], ['حائل', 27.5114, 41.7208],
  ];
  const METHODS = [['UmmAlQura', 'أم القرى'], ['MuslimWorldLeague', 'رابطة العالم الإسلامي'], ['Egyptian', 'الهيئة المصرية'], ['Karachi', 'كراتشي'],
    ['Dubai', 'دبي'], ['Kuwait', 'الكويت'], ['Qatar', 'قطر'], ['Turkey', 'تركيا'], ['NorthAmerica', 'أمريكا الشمالية']];

  const prefs = () => {
    let p;
    try { p = JSON.parse(localStorage.getItem(KEY)); } catch (e) { p = null; }
    return { place: null, method: 'UmmAlQura', alert: false, ...p };
  };
  const save = (patch) => { localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...patch })); render(); };

  const isRamadan = (date) => new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric' }).format(date).startsWith('9');
  function times(date, { place, method }) {
    const params = A.CalculationMethod[METHODS.some(([m]) => m === method) ? method : 'UmmAlQura']();
    // أم القرى: العشاء بعد المغرب بساعتين في رمضان
    if (method === 'UmmAlQura' && isRamadan(date)) params.ishaInterval = 120;
    return new A.PrayerTimes(new A.Coordinates(place.lat, place.lng), date, params);
  }
  const clock = (d) => d.toLocaleTimeString('ar-SA-u-nu-arab', { hour: 'numeric', minute: '2-digit' });

  function nextPrayer(now, p) {
    for (const offset of [0, 1]) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
      const t = times(day, p);
      for (const [k, label] of NAMES) if (k !== 'sunrise' && t[k] > now) return { label, at: t[k] };
    }
    return null;
  }

  // ---------- القبلة ----------
  let heading = null;
  const qibla = (place) => A.Qibla(new A.Coordinates(place.lat, place.lng));
  function turn() {
    const p = prefs();
    const needle = $('#qibla-needle');
    if (!needle || !p.place) return;
    const bearing = qibla(p.place);
    needle.style.transform = `rotate(${bearing - (heading || 0)}deg)`;
    if (heading === null) return;
    const diff = Math.abs(((bearing - heading + 540) % 360) - 180);
    $('#qibla-hint').textContent = diff < 6 ? 'أنت باتجاه القبلة ✓' : 'لف الجوال لين يصير السهم للأعلى';
    $('#qibla-dial').classList.toggle('on', diff < 6);
  }
  function onOrient(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
    if (h === null) return;
    heading = (h + (screen.orientation?.angle || 0)) % 360;
    turn();
  }
  async function startCompass() {
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function' && await DeviceOrientationEvent.requestPermission() !== 'granted') throw new Error('denied');
    } catch (e) { $('#qibla-hint').textContent = 'ما قدرت أشغّل البوصلة.'; return; }
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    $('#qibla-hint').textContent = 'حط الجوال مسطّح وبعيد عن المعادن. إذا ما تحرك السهم فجهازك ما فيه بوصلة.';
  }
  function stopCompass() {
    window.removeEventListener('deviceorientationabsolute', onOrient);
    window.removeEventListener('deviceorientation', onOrient);
    heading = null;
  }

  // ---------- الشاشة ----------
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const option = (value, textContent, cur) => el('option', { value, textContent, selected: value === cur });
  let locating = '';

  function locate() {
    if (!navigator.geolocation) { locating = 'جهازك ما يعطي الموقع. اختر مدينة.'; render(); return; }
    locating = 'أحدد موقعك…';
    render();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { locating = ''; save({ place: { name: 'موقعي', lat: +coords.latitude.toFixed(4), lng: +coords.longitude.toFixed(4) } }); },
      () => { locating = 'ما قدرت أحدد موقعك. اسمح بالموقع أو اختر مدينة.'; render(); },
      { timeout: 15000, maximumAge: 600000 },
    );
  }

  function render() {
    if ($('#sheet-prayer').hidden) return;
    const p = prefs();
    const city = el('select', { id: 'pr-city', ariaLabel: 'المدينة' },
      option('', 'اختر مدينة', p.place ? null : ''),
      p.place?.name === 'موقعي' && option('موقعي', 'موقعي', 'موقعي'),
      ...CITIES.map(([n]) => option(n, n, p.place?.name)));
    city.onchange = () => { const c = CITIES.find(([n]) => n === city.value); if (c) save({ place: { name: c[0], lat: c[1], lng: c[2] } }); };
    const where = el('div', { className: 'two-btns' }, el('button', { type: 'button', id: 'pr-locate', className: 'secondary', textContent: 'حدد موقعي', onclick: locate }), city);
    if (!p.place) {
      $('#prayer-body').replaceChildren(where, el('p', { className: 'muted', textContent: locating || 'حدد موقعك أو اختر مدينتك لعرض الأوقات والقبلة. الموقع يبقى في جهازك.' }));
      return;
    }
    const now = new Date();
    const today = times(now, p);
    const next = nextPrayer(now, p);
    const left = next && Math.max(1, Math.ceil((next.at - now) / 60000));
    const method = el('select', { id: 'pr-method', ariaLabel: 'طريقة الحساب' }, ...METHODS.map(([m, t]) => option(m, t, p.method)));
    method.onchange = () => save({ method: method.value });
    const alertBox = el('input', { type: 'checkbox', checked: p.alert });
    alertBox.onchange = () => {
      if (alertBox.checked) window.Notification?.requestPermission?.();
      save({ alert: alertBox.checked });
    };
    const bearing = Math.round(qibla(p.place));
    $('#prayer-body').replaceChildren(...[
      where,
      locating && el('p', { className: 'muted', textContent: locating }),
      next && el('p', { className: 'pr-next', textContent: `${next.label} بعد ${left >= 60 ? `${ar(Math.floor(left / 60))} س ` : ''}${ar(left % 60)} د` }),
      el('div', { className: 'pr-list' }, ...NAMES.map(([k, label]) => el('div', { className: `pr-row${next && +today[k] === +next.at ? ' on' : ''}` },
        el('span', { textContent: label }), el('b', { textContent: clock(today[k]) })))),
      el('label', { className: 'pr-alert' }, alertBox, el('span', { textContent: 'نبهني وقت الصلاة (والتطبيق مفتوح)' })),
      el('label', { className: 'ai-field' }, el('span', { textContent: 'طريقة الحساب' }), method),
      el('h3', { textContent: 'القبلة' }),
      el('div', { id: 'qibla-dial' }, el('div', { id: 'qibla-needle' }, el('i'), el('span', { textContent: '🕋' }))),
      el('p', { className: 'muted', textContent: `${ar(bearing)}° من الشمال (باتجاه عقارب الساعة)` }),
      el('button', { type: 'button', id: 'qibla-start', className: 'primary', textContent: 'شغّل البوصلة', onclick: startCompass }),
      el('p', { id: 'qibla-hint', className: 'muted', textContent: 'البوصلة تقريبية.' }),
    ].filter(Boolean));
    turn();
  }

  // ---------- التنبيه ----------
  let waiting = null; // الصلاة القادمة المنتظرة
  function tick() {
    const p = prefs();
    if (!p.alert || !p.place) { waiting = null; return; }
    const now = new Date();
    // لا ننبّه بعد مرور أكثر من ٥ دقائق (التطبيق كان بالخلفية)
    if (waiting && now >= waiting.at && now - waiting.at < 300000) {
      const text = `حان وقت صلاة ${waiting.label}`;
      $('#pr-toast span').textContent = text;
      $('#pr-toast').hidden = false;
      navigator.vibrate?.([200, 100, 200]);
      if (window.Notification?.permission === 'granted') {
        try { new Notification('نيّة', { body: text, icon: 'icons/icon-192.png' }); } catch (e) { /* بعض الجوالات تمنعه: يكفي الشريط */ }
      }
    }
    if (!waiting || now >= waiting.at) waiting = nextPrayer(now, p);
  }

  document.addEventListener('nia:sheet', (e) => {
    stopCompass();
    if (e.detail === 'sheet-prayer') { locating = ''; render(); }
  });
  document.addEventListener('nia:ready', () => {
    ['#btn-home-prayer', '#menu-prayer'].forEach((id) => $(id).addEventListener('click', () => N.openSheet('sheet-prayer')));
    $('#pr-toast button').addEventListener('click', () => { $('#pr-toast').hidden = true; });
    tick();
    setInterval(() => { tick(); if (!$('#sheet-prayer').hidden && heading === null && document.activeElement?.tagName !== 'SELECT') render(); }, 30000);
  });
})();

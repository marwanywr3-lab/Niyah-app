// نيّة — مصحف المدينة (QCF4 · رواية حفص عن عاصم)
(() => {
  const TOTAL = 604;
  const KEY = { last: 'nia.lastPage', marks: 'nia.bookmarks', theme: 'nia.theme' };
  const $ = (s) => document.querySelector(s);
  const ar = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

  const state = {
    page: 1,
    chapters: [],
    cache: new Map(),
    loadedFonts: new Set(),
  };

  // ---------- data ----------
  const pageUrl = (n) => `data/pages/${String(n).padStart(3, '0')}.json`;
  const fontUrl = (name) => (name === 'QCF4_QBSML' ? 'fonts/QCF4_QBSML.woff2' : `fonts/${name}_W.woff2`);

  async function getPage(n) {
    if (state.cache.has(n)) return state.cache.get(n);
    const res = await fetch(pageUrl(n));
    if (!res.ok) throw new Error('page ' + n);
    const data = await res.json();
    state.cache.set(n, data);
    if (state.cache.size > 24) state.cache.delete(state.cache.keys().next().value);
    return data;
  }

  async function ensureFont(name) {
    if (!name || state.loadedFonts.has(name)) return;
    state.loadedFonts.add(name);
    try {
      const face = new FontFace(name, `url(${fontUrl(name)})`);
      await face.load();
      document.fonts.add(face);
    } catch (e) {
      state.loadedFonts.delete(name);
    }
  }

  // ---------- rendering ----------
  const juzOf = (page) => Math.min(30, Math.floor((page - 1) / 20) + 1); // تقريب للعرض

  function buildPage(data) {
    const el = document.createElement('article');
    el.className = 'mushaf-page';
    el.dir = 'rtl';
    el.dataset.page = data.page;

    const lines = document.createElement('div');
    lines.className = 'lines';
    for (const line of data.lines) {
      const row = document.createElement('div');
      row.className = 'line';
      for (const w of line.words) {
        const g = document.createElement('span');
        g.className = 'g ' + (w.type || '');
        g.style.fontFamily = `"${w.font}", serif`;
        g.textContent = w.char || String.fromCodePoint(w.code);
        if (w.verse_key) { g.dataset.vk = w.verse_key; g.dataset.pos = w.position; }
        row.appendChild(g);
      }
      lines.appendChild(row);
    }
    el.appendChild(lines);
    const no = document.createElement('div');
    no.className = 'page-no';
    no.textContent = ar(data.page);
    el.appendChild(no);
    return el;
  }

  // ضبط حجم الخط لكل صفحة: أصغر نسبة يحتاجها أي سطر ليدخل عرضاً وارتفاعاً،
  // فتبقى كل حروف الصفحة كاملة وبحجم واحد موحد.
  function fitLines(root) {
    root.querySelectorAll('.mushaf-page').forEach((page) => {
      page.style.removeProperty('--fs');
      const box = page.querySelector('.lines');
      const rows = [...page.querySelectorAll('.line')];
      if (!box || !rows.length) return;
      const availW = box.clientWidth;
      const base = parseFloat(getComputedStyle(rows[0]).fontSize);
      let scale = 1;
      for (const row of rows) {
        const rowH = row.clientHeight;
        const glyphs = [...row.querySelectorAll('.g')].map((g) => g.getBoundingClientRect());
        if (!glyphs.length || !availW || !rowH) continue;
        const l = Math.min(...glyphs.map((r) => r.left));
        const r = Math.max(...glyphs.map((g) => g.right));
        const t = Math.min(...glyphs.map((g) => g.top));
        const b = Math.max(...glyphs.map((g) => g.bottom));
        const w = r - l;
        const h = b - t;
        if (w > availW) scale = Math.min(scale, availW / w);
        if (h > rowH) scale = Math.min(scale, rowH / h);
      }
      if (scale < 1) page.style.setProperty('--fs', base * scale * 0.97 + 'px');
    });
  }

  // صفحتان على الشاشات العريضة (الكتاب المفتوح)، وإلا صفحة واحدة
  const wide = () => window.matchMedia('(min-width: 760px) and (min-height: 480px)').matches;

  function spreadPages(p) {
    if (!wide()) return [p];
    const right = p % 2 === 1 ? p : p - 1; // الصفحات الفردية على اليمين
    return right + 1 <= TOTAL ? [right, right + 1] : [right];
  }

  // dir: 1 للتالية، -1 للسابقة، 0 للقفز المباشر (بدون حركة قلب)
  async function show(p, { save = true, dir = 0 } = {}) {
    p = Math.max(1, Math.min(TOTAL, Math.round(p) || 1));
    state.page = p;
    const pages = spreadPages(p);
    const host = $('#spread');
    host.classList.toggle('two', pages.length === 2);
    $('#status').hidden = true;
    // علامة التحميل تظهر فقط عند فتح القارئ لأول مرة (والصفحة فارغة)، ولا تظهر عند التنقل
    const firstLoad = host.childElementCount === 0;
    const loaderTimer = setTimeout(() => {
      if (firstLoad) $('#loader').hidden = false;
    }, 150);

    try {
      const datas = await Promise.all(pages.map(getPage));
      await Promise.all(datas.flatMap((d) => [...new Set(d.lines.flatMap((l) => l.words.map((w) => w.font)))].map(ensureFont)));
      host.replaceChildren(...datas.map(buildPage));
      fitLines(host);
      document.dispatchEvent(new Event('nia:rendered'));
      // حركة قلب الصفحة: تُعاد تشغيلها في كل تنقل
      host.classList.remove('turn-next', 'turn-prev');
      void host.offsetWidth;
      if (dir > 0) host.classList.add('turn-next');
      else if (dir < 0) host.classList.add('turn-prev');
    } catch (e) {
      host.replaceChildren();
      const s = $('#status');
      s.hidden = false;
      s.textContent = 'تعذّر تحميل الصفحة. تأكد من ملفات التطبيق.';
    } finally {
      clearTimeout(loaderTimer);
      $('#loader').hidden = true;
    }

    $('#page-input').value = p;
    $('#meta').textContent = metaFor(p);
    $('#btn-prev').disabled = p <= 1;
    $('#btn-next').disabled = p >= TOTAL;
    updateBookmarkButton();
    if (save) localStorage.setItem(KEY.last, String(p));
    $('#stage').scrollTop = 0;
    const next = pages[pages.length - 1] + 1;
    if (next <= TOTAL) getPage(next).catch(() => {});
  }

  // سطر صغير في الأعلى: اسم السورة والجزء
  function metaFor(p) {
    const ch = state.chapters.filter((c) => c.pages[0] <= p).pop();
    const name = ch ? ch.name_arabic : '';
    return `${name}  ·  الجزء ${ar(juzOf(p))}`.trim();
  }

  const stepSize = () => (wide() ? 2 : 1);
  const next = () => show(state.page + stepSize(), { dir: 1 });
  const prev = () => show(state.page - stepSize(), { dir: -1 });

  // تأخير متتابع لظهور عناصر القائمة
  function stagger(root) {
    if (!root) return;
    root.querySelectorAll('li').forEach((li, i) => li.style.setProperty('--i', i));
  }

  // ---------- الشاشات ----------
  function showHome() {
    $('#reader').hidden = true;
    $('#home').hidden = false;
    closeSheets();
    stagger($('#home .menu'));
    const last = +localStorage.getItem(KEY.last) || 0;
    $('#home-last').textContent = last ? `آخر موضع: صفحة ${ar(last)}` : 'ابدأ أول قراءة لك';
    $('#btn-continue .row-main').textContent = last ? 'متابعة القراءة' : 'ابدأ القراءة';
  }

  async function showReader(p) {
    $('#home').hidden = true;
    $('#reader').hidden = false;
    await show(p);
  }

  // ---------- المحفوظات ----------
  const marks = () => JSON.parse(localStorage.getItem(KEY.marks) || '[]');
  function saveMarks(list) { localStorage.setItem(KEY.marks, JSON.stringify(list)); }
  function updateBookmarkButton() {
    const on = marks().includes(state.page);
    const b = $('#btn-bookmark');
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'الصفحة محفوظة' : 'حفظ الصفحة';
  }
  function toggleMark() {
    const list = marks();
    const i = list.indexOf(state.page);
    if (i >= 0) list.splice(i, 1); else list.push(state.page);
    list.sort((a, b) => a - b);
    saveMarks(list);
    updateBookmarkButton();
  }

  function renderMarks() {
    const items = marks();
    $('#no-marks').hidden = items.length > 0;
    $('#marks').replaceChildren(...items.map((p) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span>صفحة ${ar(p)}</span><span class="num">حذف ✕</span>`;
      b.addEventListener('click', (e) => {
        if (e.target.closest('.num')) {
          saveMarks(marks().filter((x) => x !== p));
          renderMarks();
          updateBookmarkButton();
          return;
        }
        closeSheets();
        showReader(p);
      });
      li.appendChild(b);
      return li;
    }));
  }

  // ---------- الفهرس ----------
  function renderChapters(filter = '') {
    const q = filter.trim();
    const items = state.chapters.filter((c) => !q || c.name_arabic.includes(q) || String(c.id) === q);
    $('#chapters').replaceChildren(...items.map((c) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `<span>${ar(c.id)}. ${c.name_arabic}</span><span class="num">ص ${ar(c.pages[0])} · ${ar(c.verses_count)} آية</span>`;
      b.addEventListener('click', () => { closeSheets(); showReader(c.pages[0]); });
      li.appendChild(b);
      return li;
    }));
  }

  function openSheet(id) {
    closeSheets();
    const sheet = $('#' + id);
    sheet.hidden = false;
    $('#scrim').hidden = false;
    if (id === 'sheet-marks') renderMarks();
    stagger(sheet);
    if (id === 'sheet-index') $('#search').focus();
    document.dispatchEvent(new CustomEvent('nia:sheet', { detail: id }));
  }
  function closeSheets() {
    document.querySelectorAll('.sheet').forEach((s) => (s.hidden = true));
    $('#scrim').hidden = true;
    document.querySelectorAll('.burger input').forEach((i) => (i.checked = false));
  }

  // زر القائمة (burger): يفتح القائمة الجانبية أو يغلقها
  function bindBurger(id) {
    $(id).addEventListener('change', (e) => {
      if (e.target.checked) {
        openSheet('sheet-menu');
        e.target.checked = true; // openSheet يلغي العلامات أولاً
      } else {
        closeSheets();
      }
    });
  }

  function syncThemeLabel() {
    $('#theme-label').textContent = document.documentElement.dataset.theme === 'dark' ? 'داكن' : 'فاتح';
  }

  // ---------- الوضع ----------
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#000000' : '#f5f5f5';
    if ($('#theme-label')) syncThemeLabel();
  }
  function toggleTheme() {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(KEY.theme, t);
    applyTheme(t);
  }

  // ---------- إخفاء الأدوات عند القراءة ----------
  function toggleImmersive() {
    if ($('#reader').hidden || !$('#sheet-index').hidden || !$('#sheet-marks').hidden) return;
    document.body.classList.toggle('immersive');
  }

  // ---------- البدء ----------
  async function init() {
    const saved = localStorage.getItem(KEY.theme);
    applyTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

    try {
      const idx = await fetch('data/index.json').then((r) => r.json());
      state.chapters = idx.chapters;
    } catch (e) { /* الفهرس اختياري للقراءة */ }
    renderChapters();

    $('#btn-next').addEventListener('click', next);
    $('#btn-prev').addEventListener('click', prev);
    $('#btn-home-index').addEventListener('click', () => openSheet('sheet-index'));
    $('#btn-home-marks').addEventListener('click', () => openSheet('sheet-marks'));
    $('#btn-home-review').addEventListener('click', () => openSheet('sheet-review'));
    $('#btn-home-adhkar').addEventListener('click', () => openSheet('sheet-adhkar'));
    $('#menu-review').addEventListener('click', () => openSheet('sheet-review'));
    $('#menu-adhkar').addEventListener('click', () => openSheet('sheet-adhkar'));
    $('#btn-marks').addEventListener('click', () => openSheet('sheet-marks'));
    $('#btn-bookmark').addEventListener('click', toggleMark);
    bindBurger('#burger-home');
    bindBurger('#burger-reader');
    $('#menu-home').addEventListener('click', () => { closeSheets(); showHome(); });
    $('#menu-index').addEventListener('click', () => openSheet('sheet-index'));
    $('#menu-marks').addEventListener('click', () => openSheet('sheet-marks'));
    $('#menu-theme').addEventListener('click', () => { toggleTheme(); syncThemeLabel(); });
    $('#btn-continue').addEventListener('click', () => showReader(+localStorage.getItem(KEY.last) || 1));
    $('#search').addEventListener('input', (e) => renderChapters(e.target.value));
    $('#scrim').addEventListener('click', closeSheets);
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));
    $('#page-input').addEventListener('change', (e) => show(+e.target.value));
    $('#spread').addEventListener('click', toggleImmersive);

    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input')) return;
      if (e.key === 'ArrowRight') next();   // مثل السحب: من اليسار لليمين = التالية
      if (e.key === 'ArrowLeft') prev();
      if (e.key === 'Escape') closeSheets();
    });

    // السحب: من اليسار لليمين = التالية، ومن اليمين لليسار = السابقة
    let sx = null;
    const stage = $('#stage');
    stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', (e) => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx;
      sx = null;
      if (Math.abs(dx) > 60) (dx > 0 ? next : prev)();
    });

    let rt;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(() => {
        const shownTwo = $('#spread').classList.contains('two');
        const wantTwo = wide() && spreadPages(state.page).length === 2;
        if (!$('#reader').hidden && shownTwo !== wantTwo) show(state.page, { save: false });
        else fitLines($('#spread'));
      }, 150);
    });

    const hash = +location.hash.slice(1);
    if (hash) await showReader(hash); else showHome();
    document.dispatchEvent(new Event('nia:ready'));

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  window.Nia = { $, ar, state, getPage, ensureFont, showReader, openSheet, closeSheets };
  // بعد تحميل كل السكربتات
  document.addEventListener('DOMContentLoaded', init);
})();

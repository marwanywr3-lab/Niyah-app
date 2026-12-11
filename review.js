// نيّة — واجهة المراجعة
(() => {
  const C = window.ReviewCore;
  const N = window.Nia;
  const { $, ar } = N;
  const KEY = 'nia.review';
  const COLOR = { red: 'صعبة', orange: 'متوسطة', green: 'علامة' };
  const FIX_EVERY = [[3, 'كل ٣ أيام'], [7, 'كل أسبوع'], [14, 'كل أسبوعين'], [30, 'كل شهر']];

  const today = () => C.dayOf(new Date());
  let seenDay = today();

  function load() {
    try {
      const db = JSON.parse(localStorage.getItem(KEY));
      if (C.validDb(db)) return db;
    } catch (e) { /* بيانات تالفة: نبدأ من جديد */ }
    return C.empty();
  }
  function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); paint(); }

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.filter(Boolean));
    return n;
  };
  const btn = (text, cls, onClick) => el('button', { type: 'button', className: cls, textContent: text, onclick: onClick });

  const chapter = (s) => N.state.chapters.find((c) => c.id === s);
  const name = (s) => chapter(s)?.name_arabic || `سورة ${ar(s)}`;
  function label(it) {
    const [s1, a1] = it.from.split(':').map(Number);
    const [s2, a2] = it.to.split(':').map(Number);
    let t;
    if (s1 !== s2) t = `${name(s1)} ${ar(a1)} – ${name(s2)} ${ar(a2)}`;
    else if (a1 !== a2) t = `${name(s1)} ${ar(a1)}–${ar(a2)}`;
    else t = `${name(s1)} ${ar(a1)}`;
    return it.wholePage ? `وجه ${ar(it.page)} · ${t}` : t;
  }

  // ---------- التظليل ----------
  function paint() {
    const items = load().items;
    document.querySelectorAll('#spread .g[data-vk]').forEach((g) => {
      const hit = items.filter((it) => C.covers(it, g.dataset.vk))
        .sort((a, b) => C.RULES[a.color].rank - C.RULES[b.color].rank)[0];
      g.classList.remove('hl-red', 'hl-orange', 'hl-green');
      if (hit) g.classList.add('hl-' + hit.color);
    });
  }

  // ---------- الضغطة المطولة ----------
  function wordAt(x, y) {
    return document.elementsFromPoint(x, y).find((n) => n.matches?.('#spread .g[data-vk]')) || null;
  }
  function bindLongPress() {
    const stage = $('#stage');
    let timer = null, start = null, fired = false;
    const cancel = () => { clearTimeout(timer); timer = null; };
    stage.addEventListener('pointerdown', (e) => {
      cancel();
      if (!e.isPrimary || e.button > 0) return;
      const g = wordAt(e.clientX, e.clientY);
      if (!g || N.reciting?.() || N.playing?.()) return;
      start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        fired = true;
        navigator.vibrate?.(20);
        touchAyah(g);
      }, 500);
    });
    stage.addEventListener('pointermove', (e) => {
      if (timer && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => stage.addEventListener(t, cancel));
    // بعد الضغطة المطولة: لا تقليب ولا إخفاء للأدوات
    document.addEventListener('pointerdown', () => { fired = false; }, true);
    document.addEventListener('touchend', (e) => {
      if (fired) { e.stopPropagation(); e.preventDefault(); }
    }, { capture: true, passive: false });
    document.addEventListener('click', (e) => {
      if (fired && e.target.closest('#stage, #scrim')) { e.stopPropagation(); e.preventDefault(); }
      fired = false;
    }, true);
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
    // أثناء التحديد: اللمسة على آية تحددها، ولا تقلب الصفحة ولا تخفي الأدوات
    document.addEventListener('click', (e) => {
      if (!sel || e.defaultPrevented || !e.target.closest('#stage')) return;
      const g = wordAt(e.clientX, e.clientY);
      if (g) touchAyah(g);
      if (g || e.target.closest('#spread')) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    $('#sel-go').addEventListener('click', openPicker);
    $('#sel-page').addEventListener('click', pickPage);
    $('#sel-cancel').addEventListener('click', endSelect);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') endSelect(); });
  }

  // ---------- التحديد على المصحف ----------
  // lo و hi: أول وآخر آية محددة، مع صفحة كل واحدة
  let sel = null;
  const ayahCount = (from, to) => {
    const [s1, a1] = from.split(':').map(Number);
    const [s2, a2] = to.split(':').map(Number);
    let n = a2 - a1 + 1;
    for (let s = s1; s < s2; s++) n += chapter(s)?.verses_count || 0;
    return n;
  };
  function paintSel() {
    document.querySelectorAll('#spread .g[data-vk]').forEach((g) =>
      g.classList.toggle('sel', !!sel && C.covers({ from: sel.lo.vk, to: sel.hi.vk }, g.dataset.vk)));
    $('#selbar').hidden = !sel;
    document.body.classList.toggle('selecting', !!sel);
    if (!sel) return;
    const n = ayahCount(sel.lo.vk, sel.hi.vk);
    $('#sel-count').textContent = n === 1 ? 'المس آية ثانية لتحديد أكثر' : n === 2 ? 'آيتان' : `${ar(n)} ${n <= 10 ? 'آيات' : 'آية'}`;
  }
  function endSelect() { sel = null; paintSel(); }
  // خارج التحديد: يتمدد إليها. داخله: ينتهي عندها
  function touchAyah(g) {
    const hit = { vk: g.dataset.vk, page: +g.closest('.mushaf-page').dataset.page };
    if (!sel) { sel = { lo: hit, hi: hit }; document.body.classList.remove('immersive'); }
    else if (sel.lo.vk === sel.hi.vk && hit.vk === sel.lo.vk) sel = null;
    else if (C.ord(hit.vk) < C.ord(sel.lo.vk)) sel.lo = hit;
    else sel.hi = hit;
    paintSel();
  }

  // ---------- نافذة الخيارات ----------
  let pick = null;
  function openPicker() {
    pick = { from: sel.lo.vk, to: sel.hi.vk, page: sel.lo.page };
    renderPicker();
    N.openSheet('sheet-pick');
  }
  async function pickPage() {
    const page = sel.lo.page;
    const data = await N.getPage(page);
    const keys = data.lines.flatMap((l) => l.words.map((w) => w.verse_key)).filter(Boolean);
    pick = { from: keys[0], to: keys[keys.length - 1], page, wholePage: true };
    renderPicker();
    N.openSheet('sheet-pick');
  }

  // صفحة بداية المقطع
  async function pageOf(vk) {
    const ch = chapter(+vk.split(':')[0]);
    for (let p = ch.pages[0]; p <= ch.pages[1]; p++) {
      const d = await N.getPage(p);
      if (d.lines.some((l) => l.words.some((w) => w.verse_key === vk))) return p;
    }
    return ch.pages[0];
  }

  function apply(color, every) {
    const db = load();
    const it = C.mark(db, { ...pick }, color, today());
    if (every) C.fix(db, it.id, every, today());
    save(db);
    endSelect();
    N.closeSheets();
  }

  function shareChosen() {
    const chosen = { ...pick };
    endSelect();
    N.share(chosen);
  }

  N.pageOf = pageOf;
  N.choose = (range) => { pick = range; renderPicker(); N.openSheet('sheet-pick'); };

  function renderPicker() {
    $('#pick-title').textContent = label(pick);
    const hits = load().items.filter((it) => C.ord(it.from) <= C.ord(pick.to) && C.ord(it.to) >= C.ord(pick.from));
    const color = (c, sub) => el('button', { type: 'button', className: `pick-color c-${c}`, onclick: () => apply(c) },
      el('i', { className: 'dot' }), el('span', { textContent: COLOR[c] }), el('small', { textContent: sub }));
    $('#pick-body').replaceChildren(
      // From Uiverse.io by vinodjangid07 (quiet-turkey-100), MIT — الألوان من هوية نيّة
      el('button', { type: 'button', className: 'share-btn', onclick: shareChosen },
        el('span', { className: 'share-ico', innerHTML: $('#share-ico').innerHTML }), el('span', { textContent: pick.wholePage ? 'مشاركة الوجه' : pick.from === pick.to ? 'مشاركة الآية' : 'مشاركة الآيات' })),
      el('div', { className: 'pick-acts' },
        el('button', { type: 'button', id: 'pick-listen', className: 'secondary', textContent: 'استماع', onclick: () => { endSelect(); N.listen({ ...pick }); } }),
        el('button', { type: 'button', id: 'pick-tafsir', className: 'secondary', textContent: 'تفسير', onclick: () => { endSelect(); N.tafsir({ ...pick }); } }),
        el('button', { type: 'button', className: 'primary', textContent: 'تسميع', onclick: () => { endSelect(); N.recite({ ...pick }); } })),
      color('red', 'يومياً · ٢٠ مراجعة'),
      color('orange', 'يوم بعد يوم · ١٠ مراجعات'),
      color('green', 'علامة فقط'),
      el('div', { className: 'pick-fix' }, el('span', { textContent: 'متقن؟ أضف مراجعة تثبيت' }),
        el('div', { className: 'chips' }, ...FIX_EVERY.map(([d, t]) => btn(t, 'chip', () => apply('green', d))))),
      ...hits.map((it) => btn(`إزالة: ${label(it)} (${COLOR[it.color]})`, 'secondary', () => {
        const db = load(); C.remove(db, it.id); save(db); N.closeSheets();
      })),
    );
  }

  // ---------- شاشة المراجعة ----------
  const open = (it) => { N.closeSheets(); N.showReader(it.page); };
  const head = (it, sub) => el('button', { type: 'button', className: 'rv-open', onclick: () => open(it) },
    el('i', { className: `dot c-${it.color}` }),
    el('span', { className: 'rv-name', textContent: label(it) }),
    el('small', { textContent: sub }));
  const progress = (it) => (it.fixed ? `تثبيت · ${ar(it.count)} مراجعة` : `${ar(it.count)} / ${ar(it.target)}`);

  function render() {
    const db = load();
    const t = today();
    const { list, deferred, asks } = C.plan(db, t);
    const done = C.reviewedToday(db, t).length;
    const act = (fn) => () => { const d = load(); fn(d); save(d); render(); };

    const askCards = asks.map((it) => el('div', { className: 'card ask' }, head(it, progress(it)),
      el('p', { textContent: 'هل اكتملت المراجعة وحفظت الجزء؟' }),
      el('div', { className: 'two-btns' },
        btn('نعم', 'primary', act((d) => C.answer(d, it.id, true, today()))),
        btn(`لا، زد ${ar(C.RULES[it.color].extend)}`, 'secondary', act((d) => C.answer(d, it.id, false, today()))))));

    const todayCards = list.map((it) => el('div', { className: 'card due' }, head(it, progress(it)),
      btn('راجعته', 'chip solid', act((d) => C.review(d, it.id, today())))));

    const all = [...db.items].sort((a, b) => C.ord(a.from) - C.ord(b.from)).map((it) => {
      const sub = it.every ? `${progress(it)} · القادمة ${it.due <= t ? 'اليوم' : ar(it.due.split('-').reverse().join('/'))}` : COLOR[it.color];
      let fixSel = null;
      if (it.color === 'green') {
        fixSel = el('select', { ariaLabel: 'مراجعة التثبيت' },
          ...[[0, 'بدون تثبيت'], ...FIX_EVERY].map(([d, txt]) => el('option', { value: d, textContent: txt, selected: d === it.every })));
        fixSel.onchange = () => act((d) => C.fix(d, it.id, +fixSel.value, today()))();
      }
      return el('div', { className: 'card' }, head(it, sub), fixSel,
        btn('حذف', 'chip', () => { if (confirm(`حذف «${label(it)}» من المراجعة؟`)) act((d) => C.remove(d, it.id))(); }));
    });

    const limit = (n) => act((d) => { d.limit = Math.max(1, Math.min(100, n)); });

    $('#review-body').replaceChildren(...[
      asks.length && el('h3', { textContent: 'اكتملت الدورة' }), ...askCards,
      el('h3', { textContent: `مراجعة اليوم${done ? ` · تمّت ${ar(done)}` : ''}` }), ...todayCards,
      !list.length && el('p', { className: 'muted', textContent: done ? 'انتهت مراجعة اليوم.' : 'لا يوجد شيء للمراجعة اليوم.' }),
      deferred && el('p', { className: 'muted', textContent: `مؤجّل بسبب الحد اليومي: ${ar(deferred)}` }),
      el('div', { className: 'limit' }, el('span', { textContent: 'الحد اليومي' }),
        btn('−', 'chip', limit(db.limit - 1)), el('b', { id: 'limit-val', textContent: ar(db.limit) }), btn('+', 'chip', limit(db.limit + 1))),
      el('h3', { textContent: 'كل المقاطع' }), ...all,
      !all.length && el('p', { className: 'muted', textContent: 'اضغط مطولاً على أي آية في المصحف لتحديدها.' }),
      el('h3', { textContent: 'النسخة الاحتياطية' }),
      el('div', { className: 'two-btns' }, btn('تصدير', 'secondary', exportFile), btn('استيراد', 'secondary', () => $('#import-file').click())),
    ].filter(Boolean));
  }

  // ---------- النسخ الاحتياطي ----------
  const readJson = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  function backup() {
    return { app: 'niyya', v: 1, exported: today(), review: load(),
      bookmarks: readJson('nia.bookmarks', []), lastPage: +localStorage.getItem('nia.lastPage') || 0 };
  }
  async function exportFile() {
    const name = `niyya-backup-${today()}.json`;
    const text = JSON.stringify(backup(), null, 1);
    const file = new File([text], name, { type: 'application/json' });
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = el('a', { href: URL.createObjectURL(file), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function importFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
    if (!data || data.app !== 'niyya' || !C.validDb(data.review)) { alert('هذا الملف ليس نسخة احتياطية صالحة.'); return; }
    if (!confirm('سيُستبدل تقدمك الحالي بالنسخة المستوردة. متابعة؟')) return;
    const pages = (Array.isArray(data.bookmarks) ? data.bookmarks : []).filter((p) => Number.isInteger(p) && p >= 1 && p <= 604);
    localStorage.setItem('nia.bookmarks', JSON.stringify(pages));
    if (Number.isInteger(data.lastPage) && data.lastPage >= 1 && data.lastPage <= 604) localStorage.setItem('nia.lastPage', String(data.lastPage));
    save(data.review);
    render();
  }

  // التذكير يظهر تلقائياً عند الفتح إذا فيه شيء اليوم
  function remind() {
    const { list, asks } = C.plan(load(), today());
    if (list.length || asks.length) N.openSheet('sheet-review');
  }

  document.addEventListener('nia:rendered', () => { paint(); paintSel(); });
  document.addEventListener('nia:sheet', (e) => {
    if (e.detail !== 'sheet-pick') endSelect();
    if (e.detail === 'sheet-review') render();
  });
  document.addEventListener('nia:ready', () => {
    bindLongPress();
    $('#import-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (f) importFile(f);
    });
    remind();
  });
  // التطبيق بقي مفتوحاً ودخل يوم جديد
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    // لا نقاطع المستخدم وهو داخل الأذكار أو أي نافذة ثانية
    if (!$('#sheet-review').hidden) render();
    else if (today() !== seenDay && !document.querySelector('.sheet:not([hidden])')) remind();
    else return;
    seenDay = today();
  });
})();

// نيّة — التسميع: تُخفى الكلمات وتظهر مع قراءتك (التعرف على الصوت من الجهاز نفسه)
(() => {
  const C = window.ReciteCore;
  const R = window.ReviewCore;
  const N = window.Nia;
  const { $, ar } = N;
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ANDROID = /Android/i.test(navigator.userAgent);
  const note = () => {
    const ai = N.ai.active();
    return `تجريبي: للكلمات فقط، لا التشكيل ولا التجويد. ${ai ? `صوتك يروح إلى ${ai.name} بمفتاحك، وتظهر الكلمات بعد كل وقفة.` : 'صوتك تعالجه خدمة التعرف في متصفحك، ويحتاج إنترنت.'}`;
  };

  let job = null; // { range, words, state, shown, rec, ear, busy, on, msg }
  let lock = null;

  async function loadWords({ from, to, page }) {
    const first = from === to ? page : await N.pageOf(from);
    const last = from === to ? page : await N.pageOf(to);
    const pages = await Promise.all(Array.from({ length: last - first + 1 }, (_, i) => N.getPage(first + i)));
    return pages.flatMap((d) => d.lines.flatMap((l) => l.words)
      .filter((w) => w.type === 'word' && R.covers({ from, to }, w.verse_key))
      .map((w) => ({ vk: w.verse_key, position: w.position, text: w.text, page: d.page })));
  }

  async function open(range) {
    close();
    N.closeSheets();
    let words;
    try { words = await loadWords(range); } catch (e) { words = []; }
    if (!words.length) { alert('تعذّر تحميل الآيات.'); return; }
    job = { range, words, state: C.start(words), shown: null, rec: null, ear: null, busy: 0, on: false, msg: '' };
    document.body.classList.add('reciting');
    document.body.classList.remove('immersive');
    $('#recbar').hidden = false;
    await N.showReader(words[0].page);
    update();
  }

  function close() {
    if (!job) return;
    job.ear?.cancel();
    stop();
    job = null;
    document.body.classList.remove('reciting');
    $('#recbar').hidden = true;
    paint();
    window.dispatchEvent(new Event('resize')); // نرجّع حجم الصفحة
  }

  function paint() {
    const index = job && new Map(job.words.map((w, i) => [`${w.vk}:${w.position}`, i]));
    document.querySelectorAll('#spread .g.word[data-vk]').forEach((g) => {
      const i = index ? index.get(`${g.dataset.vk}:${g.dataset.pos}`) : undefined;
      const view = job?.shown || job?.state;
      const s = i === undefined ? null : view.status[i];
      g.classList.toggle('rc-hide', s === '');
      g.classList.toggle('rc-bad', s === 'bad');
      g.classList.toggle('rc-hint', s === 'hint');
    });
  }

  function update() {
    if (!job) return;
    const view = job.shown || job.state;
    const s = C.summary(view);
    const done = s.done >= s.total;
    if (done && (job.on || job.ear)) { job.ear?.cancel(); job.ear = null; job.busy = 0; stop(); }
    paint();
    const marks = [s.bad && `أخطاء: ${ar(s.bad)}`, s.hints && `تلميحات: ${ar(s.hints)}`].filter(Boolean).join('، ');
    $('#rec-status').textContent = done ? `أتممت التسميع، ${marks || 'بدون أخطاء'}` : `${ar(s.done)} من ${ar(s.total)}${marks ? `، ${marks}` : ''}`;
    $('#rec-note').textContent = job.msg || (job.busy && !done ? 'أحلّل قراءتك…' : job.on ? 'أسمعك…' : done ? '' : note());
    $('#rec-engine').hidden = job.on;
    $('#rec-mic').textContent = done ? 'من جديد' : job.on ? 'إيقاف' : 'ابدأ القراءة';
    $('#rec-hint').hidden = done;
    $('#rec-save').hidden = !done;
    // نقلب مع القارئ إذا انتقل لوجه ثاني
    const next = job.words[Math.min(view.p, job.words.length - 1)];
    if (next.page !== job.page) {
      job.page = next.page;
      if (!document.querySelector(`#spread .mushaf-page[data-page="${next.page}"]`)) N.showReader(next.page);
    }
  }

  function stop() {
    if (!job) return;
    if (job.on) job.ear?.stop();
    job.on = false;
    if (job.shown) { job.state = job.shown; job.shown = null; }
    const rec = job.rec;
    job.rec = null;
    if (rec) { rec.onresult = rec.onend = rec.onerror = null; try { rec.abort(); } catch (e) { /* متوقف أصلاً */ } }
    lock?.release().catch(() => {});
    lock = null;
  }

  const ERRORS = {
    'not-allowed': 'اسمح للموقع باستخدام المايك من إعدادات المتصفح.',
    'service-not-allowed': 'التعرف على الصوت غير متاح هنا. افتح الموقع في Safari أو Chrome وفعّل الإملاء.',
    'audio-capture': 'ما لقيت المايك.',
    network: 'التعرف على الصوت يحتاج إنترنت.',
    'language-not-supported': 'جهازك ما يدعم التعرف على العربي.',
  };

  function listen(my) {
    const rec = new Speech();
    my.rec = rec;
    rec.lang = 'ar-SA';
    rec.continuous = true;
    rec.interimResults = true;
    let used = 0;
    let before = '';
    rec.onresult = (e) => {
      if (my !== job) return;
      let interim = '';
      for (let i = used; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0].transcript.trim();
        if (r.isFinal && i === used) {
          // كروم أندرويد يكرر النص السابق مع كل نتيجة
          let fresh = text;
          if (ANDROID && before && (text === before || text.startsWith(before + ' '))) fresh = text.slice(before.length);
          before = text;
          job.state = C.feed(job.state, fresh, true);
          used++;
        } else interim += ' ' + text;
      }
      job.shown = interim ? C.feed(job.state, interim, false) : null;
      job.msg = '';
      update();
    };
    rec.onerror = (e) => {
      if (my !== job || !ERRORS[e.error]) return;
      stop();
      job.msg = ERRORS[e.error];
      update();
    };
    rec.onend = () => {
      if (my !== job || !job.on) return;
      if (job.shown) { job.state = job.shown; job.shown = null; }
      // المتصفح يوقف الاستماع بعد السكوت: نعيد تشغيله
      setTimeout(() => { if (my === job && job.on) listen(my); }, 250);
    };
    try { rec.start(); } catch (e) { stop(); job.msg = 'تعذّر تشغيل المايك.'; update(); }
  }

  // محرك بمفتاح المستخدم
  function hear(my, ai) {
    // الإيقاف ثم المتابعة لا يرمي نتائج لم تصل بعد؛ «من جديد» يرميها
    const gen = my.gen || 0;
    const live = () => my === job && (my.gen || 0) === gen;
    const ear = N.ai.listen(ai, {
      onText: (text) => { if (live()) { my.state = C.feed(my.state, text, true); update(); } },
      onBusy: (n) => { if (live()) { my.busy = n; update(); } },
      onError: (msg) => { if (live()) { my.ear = null; my.busy = 0; my.on = false; stop(); my.msg = msg; update(); } },
    });
    my.ear = ear;
  }

  function toggle() {
    if (!job) return;
    if (C.summary(job.state).done >= job.words.length) { job.gen = (job.gen || 0) + 1; job.ear?.cancel(); job.ear = null; job.busy = 0; job.state = C.start(job.words); job.shown = null; job.page = 0; update(); return; }
    if (job.on) { stop(); update(); return; }
    const ai = N.ai.active();
    if (!ai && !Speech) { job.msg = 'متصفحك ما يدعم التعرف على الصوت. جرّب Chrome أو Safari، أو اختر «المحرك» وحط مفتاحك.'; update(); return; }
    job.on = true;
    job.msg = '';
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    if (ai) hear(job, ai); else listen(job);
    update();
  }

  N.recite = open;
  N.reciting = () => !!job;

  document.addEventListener('nia:rendered', paint);
  document.addEventListener('nia:sheet', close);
  document.addEventListener('nia:ready', () => {
    $('#rec-mic').addEventListener('click', toggle);
    $('#rec-hint').addEventListener('click', () => {
      if (!job) return;
      job.state = C.hint(job.shown || job.state);
      job.shown = null;
      update();
    });
    $('#rec-close').addEventListener('click', close);
    $('#rec-engine').addEventListener('click', () => { if (job) N.ai.open({ ...job.range }); });
    $('#rec-save').addEventListener('click', () => { if (job) N.choose({ ...job.range }); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' && job?.on) { stop(); update(); }
  });
})();

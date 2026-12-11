// نيّة — الاستماع للآيات (everyayah.com) والتفسير الميسر
(() => {
  const N = window.Nia;
  const R = window.ReviewCore;
  const { $, ar } = N;
  const KEY = 'nia.audio';
  const RECITERS = [
    ['Alafasy_128kbps', 'مشاري العفاسي'],
    ['Husary_128kbps', 'محمود خليل الحصري'],
    ['Minshawy_Murattal_128kbps', 'محمد صديق المنشاوي'],
    ['Abdul_Basit_Murattal_192kbps', 'عبد الباسط عبد الصمد'],
  ];
  const REPEATS = [1, 2, 3, 5, 10];

  const prefs = () => {
    let p;
    try { p = JSON.parse(localStorage.getItem(KEY)); } catch (e) { p = null; }
    return {
      reciter: RECITERS.some(([id]) => id === p?.reciter) ? p.reciter : RECITERS[0][0],
      repeat: REPEATS.includes(p?.repeat) ? p.repeat : 1,
    };
  };
  const chapter = (s) => N.state.chapters.find((c) => c.id === s);
  const name = (vk) => { const [s, a] = vk.split(':').map(Number); return `${chapter(s)?.name_arabic || s} ${ar(a)}`; };

  // كل آيات المدى بالترتيب
  function keys({ from, to }) {
    const [s1, a1] = from.split(':').map(Number);
    const [s2, a2] = to.split(':').map(Number);
    const out = [];
    for (let s = s1; s <= s2; s++) {
      const end = s === s2 ? a2 : chapter(s).verses_count;
      for (let a = s === s1 ? a1 : 1; a <= end; a++) out.push(`${s}:${a}`);
    }
    return out;
  }

  // ---------- المشغّل ----------
  const audio = new Audio();
  let job = null; // { list, i, round, page, error }

  const url = (vk) => {
    const [s, a] = vk.split(':').map((n) => String(n).padStart(3, '0'));
    return `https://everyayah.com/data/${prefs().reciter}/${s}${a}.mp3`;
  };

  function paint() {
    const vk = job?.list[job.i];
    document.querySelectorAll('#spread .g[data-vk]').forEach((g) => g.classList.toggle('playing', g.dataset.vk === vk));
  }

  function status() {
    if (!job) return;
    const p = prefs();
    $('#pl-title').textContent = job.error || `${name(job.list[job.i])}${p.repeat > 1 ? ` — التكرار ${ar(job.round)} من ${ar(p.repeat)}` : ''}`;
    $('#pl-toggle').textContent = audio.paused ? 'تشغيل' : 'إيقاف';
    paint();
  }

  async function follow() {
    const my = job;
    const vk = my.list[my.i];
    try {
      const page = await N.pageOf(vk);
      if (job === my && my.list[my.i] === vk && !document.querySelector(`#spread .mushaf-page[data-page="${page}"]`)) await N.showReader(page);
    } catch (e) { /* الصفحة غير محفوظة: الصوت يكمل */ }
  }

  function play() {
    if (!job) return;
    job.error = '';
    const src = url(job.list[job.i]);
    if (audio.getAttribute('src') !== src) audio.src = src;
    audio.play().catch((e) => { if (job && e.name !== 'AbortError') { job.error = 'تعذّر التشغيل. التلاوة تحتاج إنترنت.'; status(); } });
    follow();
    status();
  }

  function step(d) {
    if (!job) return;
    job.i = Math.max(0, Math.min(job.list.length - 1, job.i + d));
    job.round = 1;
    play();
  }

  audio.addEventListener('ended', () => {
    if (!job) return;
    if (job.round < prefs().repeat) { job.round++; audio.currentTime = 0; play(); return; }
    if (job.i < job.list.length - 1) step(1);
    else { job.i = 0; job.round = 1; audio.removeAttribute('src'); status(); }
  });
  audio.addEventListener('error', () => {
    if (!job || !audio.getAttribute('src')) return;
    job.error = 'تعذّر تحميل التلاوة. تأكد من الإنترنت.';
    audio.removeAttribute('src');
    status();
  });
  ['play', 'pause'].forEach((t) => audio.addEventListener(t, status));

  function close() {
    if (!job) return;
    job = null;
    audio.pause();
    audio.removeAttribute('src');
    document.body.classList.remove('playing-mode');
    $('#player').hidden = true;
    paint();
    window.dispatchEvent(new Event('resize'));
  }

  async function listen(range) {
    close();
    N.closeSheets();
    job = { list: keys(range), i: 0, round: 1, error: '' };
    document.body.classList.add('playing-mode');
    document.body.classList.remove('immersive');
    $('#player').hidden = false;
    play(); // مع ضغطة الزر نفسها عشان يسمح المتصفح بالصوت
    await N.showReader(range.page);
    status();
  }

  // ---------- التفسير ----------
  async function tafsir(range) {
    N.openSheet('sheet-tafsir');
    const body = $('#tafsir-body');
    body.textContent = 'جاري التحميل…';
    const list = keys(range);
    const shown = list.slice(0, 50);
    const suras = [...new Set(shown.map((k) => +k.split(':')[0]))];
    let data;
    try {
      data = Object.fromEntries(await Promise.all(suras.map(async (s) => {
        const res = await fetch(`data/tafsir/${s}.json`);
        if (!res.ok) throw new Error(res.status);
        return [s, await res.json()];
      })));
    } catch (e) { body.textContent = 'تعذّر تحميل التفسير.'; return; }
    const el = (tag, className, textContent) => Object.assign(document.createElement(tag), { className, textContent });
    body.replaceChildren(
      ...shown.flatMap((vk) => {
        const [s, a] = vk.split(':').map(Number);
        return [el('h3', '', name(vk)), el('p', 'tafsir-text', data[s][a - 1])];
      }),
      ...(list.length > shown.length ? [el('p', 'muted', `يُعرض أول ${ar(shown.length)} آية. حدد مدى أصغر لقراءة الباقي.`)] : []),
      el('p', 'muted', 'التفسير الميسر، مجمع الملك فهد لطباعة المصحف الشريف (من مكتبة QUL).'),
    );
    body.scrollTop = 0;
  }

  N.listen = listen;
  N.tafsir = tafsir;
  N.playing = () => !!job;

  document.addEventListener('nia:rendered', paint);
  document.addEventListener('nia:sheet', close);
  document.addEventListener('nia:ready', () => {
    const p = prefs();
    const fill = (sel, options, cur, onChange) => {
      sel.replaceChildren(...options.map(([value, textContent]) => Object.assign(document.createElement('option'), { value, textContent, selected: value === cur })));
      sel.onchange = () => onChange(sel.value);
    };
    const save = (patch) => localStorage.setItem(KEY, JSON.stringify({ ...prefs(), ...patch }));
    fill($('#pl-reciter'), RECITERS, p.reciter, (v) => { save({ reciter: v }); if (job) play(); });
    fill($('#pl-repeat'), REPEATS.map((n) => [n, n === 1 ? 'بدون تكرار' : `كرر ${ar(n)}`]), p.repeat, (v) => { save({ repeat: +v }); if (job) { job.round = 1; status(); } });
    $('#pl-toggle').addEventListener('click', () => { if (!audio.paused) audio.pause(); else play(); });
    $('#pl-next').addEventListener('click', () => step(1));
    $('#pl-prev').addEventListener('click', () => step(-1));
    $('#pl-close').addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  });
  // الرجوع للرئيسية يوقف التلاوة
  new MutationObserver(() => { if ($('#reader').hidden) close(); }).observe($('#reader'), { attributes: true, attributeFilter: ['hidden'] });
})();

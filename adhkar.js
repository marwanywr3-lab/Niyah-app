// نيّة — الأذكار. النصوص كلها من data/adhkar.json (ولا تُكتب في الكود)
(() => {
  const N = window.Nia;
  const { $, ar } = N;
  const KEY = 'nia.adhkar';
  const TABS = [['morning', 'الصباح'], ['evening', 'المساء'], ['sleep', 'النوم'], ['prayer', 'بعد الصلاة']];
  let data = null;
  let tab = new Date().getHours() < 12 ? 'morning' : 'evening';

  const today = () => window.ReviewCore.dayOf(new Date());
  // العدادات تخص يوماً واحداً: يوم جديد = صفر
  function counts() {
    try {
      const c = JSON.parse(localStorage.getItem(KEY));
      if (c && c.day === today() && c.n) return c;
    } catch (e) { /* نبدأ من جديد */ }
    return { day: today(), n: {} };
  }
  const save = (c) => localStorage.setItem(KEY, JSON.stringify(c));

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.filter(Boolean));
    return n;
  };

  function card(item, section) {
    const id = `${section}:${item.id}`;
    const button = el('button', { type: 'button', className: 'dhikr-count' });
    const box = el('div', { className: 'card dhikr' },
      el('p', { className: 'dhikr-text', textContent: item.text }),
      item.takhrij && el('p', { className: 'dhikr-src', textContent: item.takhrij }),
      button);
    const draw = () => {
      const n = counts().n[id] || 0;
      button.textContent = n >= item.repeat ? 'تمّ ✓' : `${ar(n)} / ${ar(item.repeat)}`;
      box.classList.toggle('done', n >= item.repeat);
    };
    button.onclick = () => {
      const c = counts();
      if ((c.n[id] || 0) >= item.repeat) return;
      c.n[id] = (c.n[id] || 0) + 1;
      save(c);
      navigator.vibrate?.(c.n[id] >= item.repeat ? 40 : 10);
      draw();
    };
    draw();
    return box;
  }

  async function render() {
    if (!data) {
      try { data = await fetch('data/adhkar.json').then((r) => r.json()); } catch (e) { data = null; }
    }
    $('#adhkar-tabs').replaceChildren(...TABS.map(([id, t]) => {
      const b = el('button', { type: 'button', textContent: t, onclick: () => { tab = id; render(); $('#adhkar-body').scrollTop = 0; } });
      b.setAttribute('aria-pressed', String(tab === id));
      return b;
    }));
    const items = data?.sections?.[tab] || [];
    $('#adhkar-body').replaceChildren(...(items.length
      ? [...items.map((i) => card(i, tab)), el('p', { className: 'dhikr-src', textContent: `المصدر: ${data.source}` })]
      : [el('p', { className: 'muted', textContent: 'لم تُضف نصوص هذا القسم بعد. تُنقل من حصن المسلم مع التخريج.' })]));
  }

  document.addEventListener('nia:sheet', (e) => { if (e.detail === 'sheet-adhkar') render(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !$('#sheet-adhkar').hidden) render();
  });
})();

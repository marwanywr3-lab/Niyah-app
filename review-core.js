// نيّة — منطق المراجعة (بدون واجهة، قابل للاختبار)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ReviewCore = factory();
})(this, function () {
  const RULES = {
    red: { every: 1, cycle: 20, extend: 10, rank: 0 },
    orange: { every: 2, cycle: 10, extend: 5, rank: 1 },
    green: { rank: 3 },
  };
  const DEFAULT_LIMIT = 5;

  // التواريخ نصوص محلية YYYY-MM-DD
  const pad = (n) => String(n).padStart(2, '0');
  const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function addDays(day, n) {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  }

  const ord = (vk) => { const [s, a] = vk.split(':').map(Number); return s * 1000 + a; };
  const covers = (item, vk) => ord(vk) >= ord(item.from) && ord(vk) <= ord(item.to);

  const empty = () => ({ v: 1, limit: DEFAULT_LIMIT, seq: 0, items: [], log: { day: '', ids: [] } });

  // item.every موجود فقط في المقاطع التي لها مراجعة (دورة أو تثبيت)
  const isScheduled = (it) => it.every > 0;

  function fresh(item, color, today) {
    const r = RULES[color];
    Object.assign(item, { color, fixed: false, ask: false, count: 0 });
    if (color === 'green') Object.assign(item, { every: 0, target: 0, due: '' });
    else Object.assign(item, { every: r.every, target: r.cycle, due: today });
    return item;
  }

  // تحديد مقطع. نفس المقطع بالضبط يتغير لونه بدل ما يتكرر
  function mark(db, { from, to, page, wholePage }, color, today) {
    if (ord(from) > ord(to)) [from, to] = [to, from];
    let it = db.items.find((x) => x.from === from && x.to === to);
    if (it) {
      it.page = page; it.wholePage = !!wholePage;
      if (it.color !== color) fresh(it, color, today);
      return it;
    }
    it = fresh({ id: ++db.seq, from, to, page, wholePage: !!wholePage }, color, today);
    db.items.push(it);
    return it;
  }

  // مراجعة تثبيت: يضيفها المستخدم يدوياً لمقطع متقن، بلا نهاية
  function fix(db, id, every, today) {
    const it = db.items.find((x) => x.id === id);
    if (!it || it.color !== 'green') return;
    Object.assign(it, { fixed: every > 0, every, target: 0, count: 0, ask: false, due: every > 0 ? addDays(today, every) : '' });
  }

  function remove(db, id) { db.items = db.items.filter((x) => x.id !== id); }

  const reviewedToday = (db, today) => (db.log.day === today ? db.log.ids : []);

  function plan(db, today) {
    const due = db.items.filter((it) => isScheduled(it) && !it.ask && it.due <= today);
    const rank = (it) => (it.fixed ? 2 : RULES[it.color].rank);
    // الاختيار ضمن الحد: الأقدم تأخراً، ثم الأحمر
    due.sort((a, b) => a.due.localeCompare(b.due) || rank(a) - rank(b) || a.id - b.id);
    const room = Math.max(0, db.limit - reviewedToday(db, today).length);
    const list = due.slice(0, room).sort((a, b) => rank(a) - rank(b) || a.due.localeCompare(b.due) || a.id - b.id);
    return { list, deferred: due.length - list.length, asks: db.items.filter((it) => it.ask) };
  }

  // "راجعته": يحسب مراجعة فعلية واحدة، والموعد التالي من يوم المراجعة
  function review(db, id, today) {
    const it = db.items.find((x) => x.id === id);
    if (!it || !isScheduled(it) || it.ask || it.due > today) return false;
    it.count += 1;
    it.due = addDays(today, it.every);
    if (db.log.day !== today) db.log = { day: today, ids: [] };
    db.log.ids.push(id);
    if (!it.fixed && it.count >= it.target) it.ask = true;
    return true;
  }

  function answer(db, id, mastered, today) {
    const it = db.items.find((x) => x.id === id);
    if (!it || !it.ask) return;
    if (mastered) { fresh(it, 'green', today); return; }
    it.ask = false;
    it.target += RULES[it.color].extend;
    // السؤال تأجل أياماً؟ المقطع يكون مستحقاً من اليوم
    if (it.due < today) it.due = today;
  }

  // التحقق من ملف النسخة الاحتياطية
  function validDb(db) {
    const vk = (s) => typeof s === 'string' && /^\d{1,3}:\d{1,3}$/.test(s);
    const day = (s) => s === '' || (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s));
    const int = (n) => Number.isInteger(n) && n >= 0;
    return !!db && db.v === 1 && int(db.limit) && db.limit >= 1 && int(db.seq) && Array.isArray(db.items)
      && !!db.log && Array.isArray(db.log.ids) && db.log.ids.every(int) && day(db.log.day)
      && db.items.every((it) => it && int(it.id) && vk(it.from) && vk(it.to) && int(it.page) && it.page >= 1 && it.page <= 604
        && Object.hasOwn(RULES, it.color) && int(it.every) && int(it.count) && int(it.target) && day(it.due)
        && (it.every === 0 || it.due !== ''));
  }

  return { RULES, DEFAULT_LIMIT, dayOf, addDays, ord, covers, empty, mark, fix, remove, plan, review, answer, reviewedToday, validDb };
});

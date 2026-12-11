const test = require('node:test');
const assert = require('node:assert');
const C = require('../review-core.js');

const D0 = '2026-12-11';
const sel = (a, b = a) => ({ from: a, to: b, page: 2 });
const setup = (color = 'red') => { const db = C.empty(); return [db, C.mark(db, sel('2:1', '2:5'), color, D0)]; };

test('التواريخ: حدود الشهر والسنة والكبيسة', () => {
  assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(C.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(C.addDays('2027-02-28', 2), '2027-03-02');
  assert.equal(C.dayOf(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(C.dayOf(new Date(2026, 0, 6, 0, 1)), '2026-01-06');
});

for (const [color, cycle, ext, every] of [['red', 20, 10, 1], ['orange', 10, 5, 2]]) {
  test(`${color}: دورة ${cycle}، تمديد ${ext}، كل ${every}`, () => {
    const [db, it] = setup(color);
    let day = D0;
    for (let i = 1; i <= cycle; i++) {
      assert.equal(C.plan(db, day).list.length, 1);
      assert.ok(C.review(db, it.id, day));
      assert.equal(C.review(db, it.id, day), false, 'لا تحسب مرتين في اليوم');
      assert.equal(it.count, i);
      assert.equal(it.ask, i === cycle);
      if (every === 2 && i < cycle) assert.equal(C.plan(db, C.addDays(day, 1)).list.length, 0);
      day = C.addDays(day, every);
    }
    assert.equal(C.plan(db, day).asks.length, 1);
    assert.equal(C.review(db, it.id, day), false, 'ينتظر الإجابة');
    C.answer(db, it.id, false, day);
    assert.equal(it.target, cycle + ext);
    for (let i = 0; i < ext; i++) { assert.ok(C.review(db, it.id, day)); day = C.addDays(day, every); }
    assert.ok(it.ask, 'يتكرر السؤال بعد التمديد');
    C.answer(db, it.id, false, day);
    assert.equal(it.target, cycle + 2 * ext);
    it.ask = true;
    C.answer(db, it.id, true, day);
    assert.equal(it.color, 'green');
    assert.equal(C.plan(db, C.addDays(day, 400)).list.length, 0);
  });
}

test('الغياب لا ينقص ولا يصفّر، والموعد من يوم المراجعة', () => {
  const [db, it] = setup('orange');
  C.review(db, it.id, D0);
  assert.equal(C.plan(db, '2027-03-01').list.length, 1);
  assert.equal(it.count, 1);
  C.review(db, it.id, '2027-03-01');
  assert.equal(it.count, 2);
  assert.equal(it.due, '2027-03-03');
});

test('الأخضر علامة فقط', () => {
  const [db] = setup('green');
  assert.equal(C.plan(db, C.addDays(D0, 100)).list.length, 0);
});

test('الحد اليومي: الأقدم أولاً، والعرض الأحمر أولاً، والزائد يترحّل', () => {
  const db = C.empty();
  const old = C.mark(db, sel('3:1'), 'orange', '2026-12-01');
  for (let a = 1; a <= 6; a++) C.mark(db, sel(`2:${a}`), 'red', D0);
  let p = C.plan(db, D0);
  assert.equal(p.list.length, 5);
  assert.equal(p.deferred, 2);
  assert.ok(p.list.slice(0, 4).every((x) => x.color === 'red'));
  assert.equal(p.list[4].id, old.id, 'الأقدم تأخراً دخل ضمن الحد');
  p.list.forEach((x) => C.review(db, x.id, D0));
  p = C.plan(db, D0);
  assert.equal(p.list.length, 0, 'لا يعبأ الحد من جديد');
  assert.equal(p.deferred, 2);
  const next = C.plan(db, C.addDays(D0, 1));
  assert.equal(next.list.length, 5);
  const left = db.items.filter((x) => x.count === 0).map((x) => x.id);
  assert.ok(left.every((id) => next.list.some((x) => x.id === id)), 'المرحّل له أولوية');
  db.limit = 10;
  assert.equal(C.plan(db, C.addDays(D0, 1)).deferred, 0);
});

test('مراجعة التثبيت يدوية، للمتقن فقط، بلا نهاية', () => {
  const [db, red] = setup('red');
  C.fix(db, red.id, 7, D0);
  assert.equal(red.every, 1);
  const g = C.mark(db, sel('3:1'), 'green', D0);
  C.fix(db, g.id, 7, D0);
  assert.equal(g.due, '2026-12-18');
  for (let i = 0, day = g.due; i < 30; i++, day = C.addDays(day, 7)) assert.ok(C.review(db, g.id, day));
  assert.equal(g.ask, false);
  C.fix(db, g.id, 0, D0);
  assert.equal(g.every, 0);
});

test('التحديد: ترتيب المدى، عدم التكرار، تغيير اللون', () => {
  const db = C.empty();
  const a = C.mark(db, sel('2:10', '2:3'), 'red', D0);
  assert.equal(a.from, '2:3');
  C.review(db, a.id, D0);
  assert.equal(C.mark(db, sel('2:3', '2:10'), 'red', D0).count, 1);
  assert.equal(C.mark(db, sel('2:3', '2:10'), 'orange', D0).count, 0);
  assert.equal(db.items.length, 1);
  assert.ok(C.covers(a, '2:10'));
  assert.ok(!C.covers(a, '2:11'));
});

test('التحقق من النسخة الاحتياطية', () => {
  const [db] = setup();
  assert.ok(C.validDb(JSON.parse(JSON.stringify(db))));
  for (const bad of [null, {}, { ...db, v: 2 }, { ...db, limit: 0 }, { ...db, items: [{ ...db.items[0], color: 'x' }] }, { ...db, items: [{ ...db.items[0], due: '' }] }])
    assert.equal(C.validDb(bad), false);
});

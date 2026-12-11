const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../recite-core.js');

// الكلمات من بيانات المصحف نفسها
const words = (page, keys) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'pages', String(page).padStart(3, '0') + '.json'), 'utf8'))
  .lines.flatMap((l) => l.words).filter((w) => w.type === 'word' && keys.includes(w.verse_key))
  .map((w) => ({ vk: w.verse_key, position: w.position, text: w.text }));
const spoken = (ws) => ws.map((w) => C.norm(w.text)).join(' ');
const fatiha = words(1, ['1:2', '1:3', '1:4', '1:5']);
const list = spoken(fatiha).split(' ');
const run = (...parts) => parts.reduce((s, t) => C.feed(s, t), C.start(fatiha));

test('قراءة صحيحة كاملة', () => {
  const s = C.summary(run(spoken(fatiha)));
  assert.deepStrictEqual([s.done, s.bad], [s.total, 0]);
});
test('التشكيل والهمزات لا تؤثر', () => {
  const s = C.summary(run(fatiha.map((w) => w.text).join(' ')));
  assert.deepStrictEqual([s.done, s.bad], [s.total, 0]);
});
test('الاستعاذة والبسملة قبل البداية لا تُحسب', () => {
  const s = C.summary(run('أعوذ بالله من الشيطان الرجيم بسم الله الرحمن الرحيم', spoken(fatiha)));
  assert.deepStrictEqual([s.done, s.bad], [s.total, 0]);
});
test('كلمة غلط تُعلَّم ولا يتقدم', () => {
  const s = run(list.slice(0, 2).join(' '), 'كتاب');
  assert.deepStrictEqual([s.p, s.status[2]], [2, 'bad']);
});
test('نتيجة مؤقتة لا تسجل خطأ', () => {
  const s = C.feed(run(list[0]), 'كتا', false);
  assert.deepStrictEqual([s.p, s.status[1]], [1, '']);
});
test('تخطي كلمة', () => {
  const s = run([list[0], list[1], list[3], list[4]].join(' '));
  assert.deepStrictEqual([s.status[2], s.status[3], s.p], ['bad', 'ok', 5]);
});
test('إعادة كلمات سابقة', () => {
  const s = run(list.slice(0, 4).join(' '), list.slice(2, 6).join(' '));
  assert.deepStrictEqual([s.p, C.summary(s).bad], [6, 0]);
});
test('التلميح يكشف الكلمة التالية', () => {
  const s = C.hint(run(list[0]));
  assert.deepStrictEqual([s.p, s.status[1], C.summary(s).hints], [2, 'hint', 1]);
});
test('الحروف المقطعة: مكتوبة أو بأسماء الحروف', () => {
  const w = words(2, ['2:1', '2:2']);
  const rest = spoken(w.slice(1));
  for (const first of ['الم', 'ألف لام ميم']) {
    const s = C.summary(C.feed(C.start(w), `${first} ${rest}`));
    assert.deepStrictEqual([s.done, s.bad], [s.total, 0], first);
  }
  // مقسومة على نتيجتين
  const s = C.summary(C.feed(C.feed(C.start(w), 'ألف لام'), `ميم ${rest}`));
  assert.deepStrictEqual([s.done, s.bad], [s.total, 0]);
});

// نيّة — مطابقة التسميع (بدون واجهة، قابل للاختبار)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ReciteCore = factory();
})(this, function () {
  const norm = (s) => String(s)
    .replace(/&#\d+;/g, '')
    .replace(/[ً-ٰٟۖ-ۭـ​-‏]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
    .replace(/[^ء-ي]/g, '')
    .replace(/وو/g, 'و');

  // الحروف المقطعة تُقرأ بأسماء الحروف
  const MUQATTAAT = new Set(['2:1', '3:1', '7:1', '10:1', '11:1', '12:1', '13:1', '14:1', '15:1', '19:1', '20:1', '26:1', '27:1',
    '28:1', '29:1', '30:1', '31:1', '32:1', '36:1', '38:1', '40:1', '41:1', '42:1', '42:2', '43:1', '44:1', '45:1', '46:1', '50:1', '68:1']);
  const LETTER = { ا: 'الف', ل: 'لام', م: 'ميم', ص: 'صاد', ر: 'را', ك: 'كاف', ه: 'ها', ي: 'يا', ع: 'عين', س: 'سين', ط: 'طا', ح: 'حا', ق: 'قاف', ن: 'نون' };
  function forms(w) {
    const plain = norm(w.text);
    if (w.position !== 1 || !MUQATTAAT.has(w.vk)) return [plain];
    const spelled = [...plain].map((c) => LETTER[c] || c).join('');
    return [plain, spelled];
  }

  // بداية التلاوة: الاستعاذة والبسملة لا تُحسب خطأ
  const PREAMBLE = new Set(['اعوذ', 'بالله', 'من', 'الشيطان', 'الرجيم', 'بسم', 'الله', 'الرحمن', 'الرحيم'].map(norm));

  const start = (words) => ({ exp: words.map(forms), status: words.map(() => ''), p: 0, pending: [] });
  const tokens = (text) => String(text).split(/\s+/).map(norm).filter(Boolean);

  // يرجّع حالة جديدة. final=false (نتيجة مؤقتة): يكشف الصحيح فقط ولا يسجل أخطاء
  function feed(state, text, final = true) {
    const exp = state.exp;
    const st = { exp, status: state.status.slice(), p: state.p, pending: [] };
    const list = [...state.pending, ...tokens(text)];
    const is = (j, t) => j < exp.length && exp[j].includes(t);
    const ok = (j) => { if (!st.status[j]) st.status[j] = 'ok'; };
    let i = 0;
    outer: while (i < list.length && st.p < exp.length) {
      const p = st.p;
      const t = list[i];
      // كلمة المصحف قد تُسمع كلمتين أو أكثر
      for (let n = 1; n <= 5 && i + n <= list.length; n++) {
        if (is(p, list.slice(i, i + n).join(''))) { ok(p); st.p++; i += n; continue outer; }
      }
      // أو كلمتان تُسمعان كلمة واحدة
      if (p + 1 < exp.length && exp[p][0] + exp[p + 1][0] === t) { ok(p); ok(p + 1); st.p += 2; i++; continue; }
      // بداية حروف مقطعة لم تكتمل
      const rest = list.slice(i).join('');
      if (exp[p].some((f) => f.length > 4 && f !== rest && f.startsWith(rest))) { st.pending = list.slice(i); break; }
      // إعادة كلمات سبقت
      for (let j = Math.max(0, p - 10); j < p; j++) if (is(j, t)) { i++; continue outer; }
      if (p === 0 && PREAMBLE.has(t)) { i++; continue; }
      // تخطّي: لا نعتمده إلا إذا تطابقت كلمتان متتاليتان بعده
      for (let j = p + 1; j <= p + 4 && j < exp.length; j++) {
        if (is(j, t) && (j === exp.length - 1 || (i + 1 < list.length && is(j + 1, list[i + 1])))) {
          for (let k = p; k < j; k++) st.status[k] = 'bad';
          ok(j); st.p = j + 1; i++;
          continue outer;
        }
      }
      if (final) st.status[p] = 'bad';
      i++;
    }
    return st;
  }

  function hint(state) {
    if (state.p >= state.exp.length) return state;
    const status = state.status.slice();
    status[state.p] = 'hint';
    return { exp: state.exp, status, p: state.p + 1, pending: [] };
  }

  const summary = (state) => ({
    total: state.exp.length, done: state.p,
    bad: state.status.filter((s) => s === 'bad').length,
    hints: state.status.filter((s) => s === 'hint').length,
  });

  return { norm, start, feed, hint, summary };
});

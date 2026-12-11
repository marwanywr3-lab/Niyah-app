// نيّة — مشاركة الآيات أو الوجه كصورة، ومشاركة التطبيق
(() => {
  const N = window.Nia;
  const { $ } = N;
  const URL_SITE = 'niyah.marwanbarbood.com';
  const TEXT = `ادخل نيّة واقرأ القرآن بأبسط طريقة\n${URL_SITE}`;
  const DROP = 'M256 62C212 128 128 236 128 318a128 128 0 0 0 256 0C384 236 300 128 256 62Z';
  let file = null;
  let job = 0;

  const MAX_PAGES = 3;
  const glyph = (w) => ({ char: w.char || String.fromCodePoint(w.code), font: w.font, end: w.type === 'end' });

  // أسطر الصورة برموز المصحف نفسها وبترتيبها، بدون أي تعديل
  async function gather({ from, to, page, wholePage }) {
    const C = window.ReviewCore;
    let lines;
    if (wholePage) {
      // الوجه كامل: نفس أسطر المصحف
      lines = (await N.getPage(page)).lines.map((l) => l.words);
    } else {
      const first = from === to ? page : await N.pageOf(from);
      const last = from === to ? page : await N.pageOf(to);
      if (last - first + 1 > MAX_PAGES) throw new RangeError('long');
      const pages = await Promise.all(Array.from({ length: last - first + 1 }, (_, i) => N.getPage(first + i)));
      const all = pages.flatMap((d) => d.lines.flatMap((l) => l.words));
      const start = all.findIndex((w) => w.verse_key === from);
      const end = all.map((w) => w.verse_key).lastIndexOf(to);
      if (start < 0 || end < 0) throw new Error('ayah');
      // إذا دخل المدى سورة جديدة: عنوانها وبسملتها يبقون في مكانهم
      lines = [[]];
      for (const w of all.slice(start, end + 1)) {
        if (w.verse_key) {
          if (!C.covers({ from, to }, w.verse_key)) continue;
          lines[lines.length - 1].push(w);
        } else lines.push([w], []);
      }
      lines = lines.filter((l) => l.length);
    }
    const fonts = [...new Set(lines.flat().map((w) => w.font))];
    await Promise.all(fonts.map(N.ensureFont));
    if (!fonts.every((f) => N.state.loadedFonts.has(f))) throw new Error('font');
    return lines.map((l) => l.map(glyph));
  }

  async function draw(source, wholePage) {
    await document.fonts.load('700 40px "Amiri UI"', 'نيّة');
    const W = 1080, PAD = 80;
    let size = 76, lineH = 150;
    const dark = document.documentElement.dataset.theme === 'dark';
    const ink = dark ? '#ececec' : '#1c1c1e', muted = '#8e8e93';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const measure = (w) => { ctx.font = `${size}px "${w.font}"`; return ctx.measureText(w.char).width; };
    const total = (line) => line.reduce((s, w) => s + measure(w), 0);

    let lines = [];
    if (source && wholePage) {
      // نصغّر الخط لو احتاج أعرض سطر، بدون إعادة توزيع الكلمات
      size = Math.floor(size * Math.min(1, (W - PAD * 2) / Math.max(...source.map(total))));
      lineH = Math.round(size * 1.8);
      lines = source;
    } else if (source) {
      for (const block of source) {
        let line = [], used = 0;
        // رقم الآية ما ينفصل عن كلمتها الأخيرة
        const units = [];
        for (const w of block) {
          if (w.end && units.length) units[units.length - 1].push(w);
          else units.push([w]);
        }
        for (const unit of units) {
          const width = total(unit);
          if (used + width > W - PAD * 2 && line.length) { lines.push(line); line = []; used = 0; }
          line.push(...unit);
          used += width;
        }
        lines.push(line);
      }
    }
    const body = source ? lines.length * lineH : 200;
    canvas.width = W;
    canvas.height = Math.max(W, body + 440);
    const H = canvas.height;

    ctx.fillStyle = dark ? '#000000' : '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = dark ? '#242424' : '#e2e2e2';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    const text = (s, y, px, color) => {
      ctx.font = `700 ${px}px "Amiri UI"`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.direction = 'rtl';
      ctx.fillText(s, W / 2, y);
    };

    if (source) {
      ctx.fillStyle = ink;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      let y = 80 + (H - 350 - body) / 2 + lineH / 2;
      for (const line of lines) {
        let x = (W + total(line)) / 2;
        for (const w of line) {
          const width = measure(w);
          ctx.fillText(w.char, x, y);
          x -= width;
        }
        y += lineH;
      }
      ctx.textBaseline = 'alphabetic';
    } else {
      text('اقرأ القرآن بأبسط طريقة', H / 2, 60, ink);
    }

    // الشعار فقط: القطرة و«نيّة». الرابط في الرسالة لا في الصورة
    ctx.save();
    ctx.translate(W / 2 - 32, H - 230);
    ctx.scale(0.125, 0.125);
    ctx.fillStyle = muted;
    ctx.fill(new Path2D(DROP));
    ctx.restore();
    text('نيّة', H - 100, 50, ink);
    return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('blob'))), 'image/png'));
  }

  const note = (s) => { $('#share-note').textContent = s; };
  const copy = () => navigator.clipboard?.writeText(TEXT).then(() => true, () => false) ?? Promise.resolve(false);
  const canShare = () => !!file && !!navigator.canShare?.({ files: [file] });

  function download() {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // نافذة المشاركة في الجوال: المستخدم يختار التطبيق منها
  async function send(hint) {
    if (!file) return;
    const copied = copy(); // بعض التطبيقات تتجاهل النص مع الصورة، فننسخه أيضاً
    if (canShare()) {
      if (hint) note(`اختر ${hint} من القائمة، والرسالة منسوخة للصقها.`);
      try { await navigator.share({ files: [file], text: TEXT }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    download();
    note((await copied) ? 'حُفظت الصورة ونُسخت الرسالة.' : 'حُفظت الصورة.');
  }

  function tweet() {
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(TEXT)}`, '_blank', 'noopener');
  }

  const titleOf = (sel) => (!sel ? 'شارك تجربتك' : sel.wholePage ? 'مشاركة الوجه' : sel.from === sel.to ? 'مشاركة الآية' : 'مشاركة الآيات');

  async function open(sel) {
    const my = ++job;
    file = null;
    const isAyah = !!sel;
    $('#share-title').textContent = titleOf(sel);
    $('#share-img').hidden = true;
    $('#share-main').disabled = true;
    $('#share-ig').disabled = true;
    $('#share-tt').disabled = true;
    $('#share-text').textContent = TEXT;
    note('جارٍ تجهيز الصورة…');
    N.openSheet('sheet-share');
    // منصة X: للتجربة نص جاهز، وللآية الصورة من قائمة المشاركة
    $('#share-x').onclick = () => (isAyah && canShare() ? send('X') : tweet());
    try {
      const blob = await draw(isAyah ? await gather(sel) : null, sel?.wholePage);
      if (my !== job) return;
      const fname = !isAyah ? 'niyah' : sel.wholePage ? `niyah-page-${sel.page}` : `niyah-${[...new Set([sel.from, sel.to])].join('_').replaceAll(':', '-')}`;
      file = new File([blob], `${fname}.png`, { type: 'image/png' });
      const img = $('#share-img');
      if (img.src) URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
      img.hidden = false;
      $('#share-main').disabled = $('#share-ig').disabled = $('#share-tt').disabled = false;
      note('');
    } catch (e) {
      if (my === job) note(e instanceof RangeError ? 'المدى طويل على صورة وحدة. اختر ٣ أوجه أو أقل.' : 'تعذّر تجهيز الصورة.');
    }
  }

  N.share = open;
  document.addEventListener('nia:ready', () => {
    $('#share-main').onclick = () => send();
    $('#share-ig').onclick = () => send('انستغرام');
    $('#share-tt').onclick = () => send('تيك توك');
    $('#menu-share').onclick = () => open();
  });
})();

// نيّة — مشاركة الآية كصورة، ومشاركة التطبيق
(() => {
  const N = window.Nia;
  const { $, ar } = N;
  const URL_SITE = 'niyah.marwanbarbood.com';
  const TEXT = `ادخل نيّة واقرأ القرآن بأبسط طريقة\n${URL_SITE}`;
  const DROP = 'M256 62C212 128 128 236 128 318a128 128 0 0 0 256 0C384 236 300 128 256 62Z';
  let file = null;
  let job = 0;

  // كلمات الآية برموز المصحف نفسها وبترتيبها، بدون أي تعديل
  async function ayahWords(vk, page) {
    const data = await N.getPage(page);
    const words = data.lines.flatMap((l) => l.words).filter((w) => w.verse_key === vk);
    if (!words.length) throw new Error('ayah ' + vk);
    const fonts = [...new Set(words.map((w) => w.font))];
    await Promise.all(fonts.map(N.ensureFont));
    if (!fonts.every((f) => N.state.loadedFonts.has(f))) throw new Error('font');
    return words.map((w) => ({ char: w.char || String.fromCodePoint(w.code), font: w.font }));
  }

  async function draw(ayah) {
    await Promise.all(['400 40px "Amiri UI"', '700 40px "Amiri UI"'].map((f) => document.fonts.load(f, 'نيّة')));
    const W = 1080, PAD = 90, SIZE = 76, LINE = 150;
    const dark = document.documentElement.dataset.theme === 'dark';
    const ink = dark ? '#ececec' : '#1c1c1e', muted = '#8e8e93';
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    // توزيع الكلمات على أسطر
    const lines = [[]];
    let used = 0;
    for (const w of ayah?.words || []) {
      ctx.font = `${SIZE}px "${w.font}"`;
      const width = ctx.measureText(w.char).width;
      if (used + width > W - PAD * 2 && lines[lines.length - 1].length) { lines.push([]); used = 0; }
      lines[lines.length - 1].push({ ...w, width });
      used += width;
    }
    canvas.width = W;
    canvas.height = Math.max(W, (ayah ? lines.length * LINE : 300) + 560);
    const H = canvas.height;

    ctx.fillStyle = dark ? '#000000' : '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = dark ? '#242424' : '#e2e2e2';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    const text = (s, y, size, color, weight = 400) => {
      ctx.font = `${weight} ${size}px "Amiri UI"`;
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.direction = 'rtl';
      ctx.fillText(s, W / 2, y);
    };

    if (ayah) {
      text(ayah.title, 160, 40, muted);
      ctx.fillStyle = ink;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      let y = (H - 100) / 2 - (lines.length * LINE) / 2 + LINE / 2;
      for (const line of lines) {
        let x = (W + line.reduce((s, w) => s + w.width, 0)) / 2;
        for (const w of line) {
          ctx.font = `${SIZE}px "${w.font}"`;
          ctx.fillText(w.char, x, y);
          x -= w.width;
        }
        y += LINE;
      }
      ctx.textBaseline = 'alphabetic';
    } else {
      text('اقرأ القرآن بأبسط طريقة', H / 2 + 20, 60, ink, 700);
    }

    ctx.save();
    ctx.translate(W / 2 - 32, H - 285);
    ctx.scale(0.125, 0.125);
    ctx.fillStyle = muted;
    ctx.fill(new Path2D(DROP));
    ctx.restore();
    text('نيّة', H - 175, 50, ink, 700);
    text(URL_SITE, H - 105, 34, muted);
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

  async function open(vk, page) {
    const my = ++job;
    file = null;
    const isAyah = !!vk;
    $('#share-title').textContent = isAyah ? 'مشاركة الآية' : 'شارك تجربتك';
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
      let ayah = null;
      if (isAyah) {
        const [s, a] = vk.split(':').map(Number);
        const name = N.state.chapters.find((c) => c.id === s)?.name_arabic || ar(s);
        ayah = { words: await ayahWords(vk, page), title: `سورة ${name} · الآية ${ar(a)}` };
      }
      const blob = await draw(ayah);
      if (my !== job) return;
      file = new File([blob], isAyah ? `niyah-${vk.replace(':', '-')}.png` : 'niyah.png', { type: 'image/png' });
      const img = $('#share-img');
      if (img.src) URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
      img.hidden = false;
      $('#share-main').disabled = $('#share-ig').disabled = $('#share-tt').disabled = false;
      note('');
    } catch (e) {
      if (my === job) note('تعذّر تجهيز الصورة.');
    }
  }

  N.shareAyah = open;
  document.addEventListener('nia:ready', () => {
    $('#share-main').onclick = () => send();
    $('#share-ig').onclick = () => send('انستغرام');
    $('#share-tt').onclick = () => send('تيك توك');
    $('#menu-share').onclick = () => open();
  });
})();

// نيّة — التسميع بمفتاح المستخدم (Gemini أو OpenAI). المفتاح يُحفظ في جهازه فقط ويُرسل للمزوّد نفسه
(() => {
  const N = window.Nia;
  const { $ } = N;
  const KEY = 'nia.ai';

  // نماذج رخيصة فقط
  const PROVIDERS = {
    phone: { name: 'جهازك (مجاني، بدون مفتاح)' },
    gemini: {
      name: 'Google Gemini', keys: 'https://aistudio.google.com/apikey',
      models: [['gemini-3.1-flash-lite', 'Gemini 3.1 Flash-Lite (الأرخص)'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite']],
    },
    openai: {
      name: 'OpenAI', keys: 'https://platform.openai.com/api-keys',
      models: [['gpt-4o-mini-transcribe', 'GPT-4o mini Transcribe (الأرخص، يتوقف ٢٦ فبراير ٢٠٢٧)'], ['gpt-transcribe', 'GPT Transcribe']],
    },
  };
  // لا نرسل للنموذج نص الآيات، عشان ما «يصحّح» خطأ القارئ
  const PROMPT = 'فرّغ هذا المقطع الصوتي العربي حرفياً. اكتب ما تسمعه فقط حتى لو كان فيه خطأ: لا تصحّح ولا تكمل ولا تضف شيئاً. بدون تشكيل ولا ترقيم. إذا لم تسمع كلاماً فلا تكتب شيئاً.';

  function settings() {
    let s;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    s = { provider: 'phone', model: {}, key: {}, ...s };
    if (!PROVIDERS[s.provider]) s.provider = 'phone';
    return s;
  }
  const modelOf = (s, p) => (PROVIDERS[p].models.some(([id]) => id === s.model[p]) ? s.model[p] : PROVIDERS[p].models[0][0]);
  // المزوّد الفعّال: يحتاج مفتاحاً، وإلا نرجع لتعرف الجهاز
  function active() {
    const s = settings();
    const p = s.provider;
    if (p === 'phone' || !s.key[p]) return null;
    return { provider: p, name: PROVIDERS[p].name, model: modelOf(s, p), key: s.key[p] };
  }

  // ---------- الصوت ----------
  function wav(chunks, rate) {
    const length = chunks.reduce((n, c) => n + c.length, 0);
    const all = new Float32Array(length);
    chunks.reduce((at, c) => { all.set(c, at); return at + c.length; }, 0);
    const OUT = 16000;
    const step = Math.max(1, rate / OUT);
    const out = Math.round(rate < OUT ? rate : OUT);
    const n = Math.floor(length / step);
    const view = new DataView(new ArrayBuffer(44 + n * 2));
    const str = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    str(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, out, true); view.setUint32(28, out * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step));
      let sum = 0;
      for (let j = a; j < b; j++) sum += all[j];
      view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / (b - a))) * 0x7fff, true);
    }
    return new Blob([view], { type: 'audio/wav' });
  }

  const base64 = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });

  async function transcribe(cfg, blob) {
    let url, init;
    if (cfg.provider === 'gemini') {
      url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent`;
      init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: 'audio/wav', data: await base64(blob) } }] }],
          generationConfig: { temperature: 0 },
        }),
      };
    } else {
      url = 'https://api.openai.com/v1/audio/transcriptions';
      const body = new FormData();
      body.append('file', blob, 'recitation.wav');
      body.append('model', cfg.model);
      body.append(cfg.model === 'gpt-transcribe' ? 'languages[]' : 'language', 'ar');
      init = { method: 'POST', headers: { Authorization: `Bearer ${cfg.key}` }, body };
    }
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout?.(45000) });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw Object.assign(new Error(detail.slice(0, 300)), { status: res.status });
    }
    const data = await res.json();
    if (cfg.provider === 'openai') return data.text || '';
    return (data.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join(' ');
  }

  function explain(err) {
    const s = err.status;
    if (s === 401 || s === 403 || (s === 400 && /api.?key/i.test(err.message))) return 'المفتاح غير صحيح أو ما له صلاحية.';
    if (s === 404) return 'النموذج غير متاح لمفتاحك. اختر نموذجاً ثانياً.';
    if (s === 429) return 'وصلت حد الاستخدام أو ما فيه رصيد في حسابك.';
    if (s) return `المزوّد رفض الطلب (${s}).`;
    return 'تعذّر الاتصال. تأكد من الإنترنت.';
  }

  // يستمع ويقطّع عند السكوت، ويرسل المقاطع بالترتيب
  function listen(cfg, { onText, onBusy, onError }) {
    let stream = null, ctx = null, node = null;
    let chunks = [], length = 0, voiced = 0, silent = 0;
    let queue = Promise.resolve(), waiting = 0, dead = false, closed = false;

    function release() {
      closed = true;
      node?.disconnect();
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close().catch(() => {});
      node = stream = ctx = null;
    }
    function send(rate) {
      const part = chunks, spoke = voiced > rate * 0.3;
      chunks = []; length = voiced = silent = 0;
      if (!spoke) return; // سكوت: لا نرسله ولا ندفع عليه
      const blob = wav(part, rate);
      onBusy(++waiting);
      queue = queue.then(async () => {
        if (dead) return;
        try {
          const text = await transcribe(cfg, blob);
          if (!dead) onText(text);
        } catch (err) {
          if (!dead) { dead = true; release(); onError(explain(err)); }
        }
        if (--waiting >= 0) onBusy(waiting);
      });
    }

    (async () => {
      try {
        // يُنشأ مع ضغطة الزر، وإلا يبقى موقوفاً في سفاري
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
        if (closed) { media.getTracks().forEach((t) => t.stop()); return; }
        stream = media;
        await ctx.resume();
        const rate = ctx.sampleRate;
        node = ctx.createScriptProcessor(4096, 1, 1);
        node.onaudioprocess = (e) => {
          const data = new Float32Array(e.inputBuffer.getChannelData(0));
          const loud = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length) > 0.012;
          chunks.push(data); length += data.length;
          if (loud) { voiced += data.length; silent = 0; } else silent += data.length;
          if (!voiced && length > rate) { length -= chunks.shift().length; return; }
          if (voiced && ((silent > rate * 0.9 && length > rate * 3) || length > rate * 20)) send(rate);
        };
        ctx.createMediaStreamSource(stream).connect(node);
        node.connect(ctx.destination);
      } catch (err) {
        if (closed) return;
        dead = true;
        release();
        onError(err.name === 'NotAllowedError' ? 'اسمح للموقع باستخدام المايك من إعدادات المتصفح.' : 'ما قدرت أشغّل المايك.');
      }
    })();

    return {
      // إيقاف مع إرسال ما بقي
      stop() { if (ctx && node) send(ctx.sampleRate); release(); },
      cancel() { dead = true; release(); },
    };
  }

  // ---------- الإعدادات ----------
  let back = null; // نرجع للتسميع بعد الحفظ
  function render(provider) {
    const s = settings();
    const p = provider || s.provider;
    const info = PROVIDERS[p];
    const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
    const option = (value, textContent, cur) => el('option', { value, textContent, selected: value === cur });

    const prov = el('select', { id: 'ai-provider' }, ...Object.entries(PROVIDERS).map(([id, v]) => option(id, v.name, p)));
    prov.onchange = () => render(prov.value);
    const model = info.models && el('select', { id: 'ai-model' }, ...info.models.map(([id, t]) => option(id, t, modelOf(s, p))));
    const key = info.models && el('input', { id: 'ai-key', type: 'password', autocomplete: 'off', spellcheck: false, dir: 'ltr', value: s.key[p] || '', placeholder: 'الصق مفتاحك هنا' });
    const done = () => { const r = back; back = null; if (r) N.recite(r); else N.closeSheets(); };
    const save = () => {
      const next = settings();
      if (info.models) {
        const value = key.value.trim();
        if (!value) { key.focus(); return; }
        next.key[p] = value;
        next.model[p] = model.value;
      }
      next.provider = p;
      localStorage.setItem(KEY, JSON.stringify(next));
      done();
    };

    $('#ai-body').replaceChildren(...[
      el('label', { className: 'ai-field' }, el('span', { textContent: 'من يسمعك؟' }), prov),
      model && el('label', { className: 'ai-field' }, el('span', { textContent: 'النموذج' }), model),
      key && el('label', { className: 'ai-field' }, el('span', { textContent: 'مفتاح API' }), key),
      info.keys && el('a', { href: info.keys, target: '_blank', rel: 'noopener', textContent: 'من وين أجيب المفتاح؟' }),
      el('button', { type: 'button', className: 'primary', textContent: 'حفظ', onclick: save }),
      info.models && s.key[p] && el('button', { type: 'button', className: 'secondary', textContent: 'حذف المفتاح', onclick: () => {
        const next = settings(); delete next.key[p]; next.provider = 'phone';
        localStorage.setItem(KEY, JSON.stringify(next)); render('phone');
      } }),
      info.models && el('p', { className: 'muted', textContent: 'المفتاح يُحفظ في هذا الجهاز فقط ويُرسل مع صوتك للمزوّد مباشرة، والتكلفة على حسابك. لا تحطه في جهاز مشترك، وحدّد له حد صرف.' }),
      p === 'gemini' && el('p', { className: 'muted', textContent: 'في الباقة المجانية قد تستخدم Google ما ترسله لتحسين خدماتها.' }),
      el('p', { className: 'muted', textContent: 'Claude غير متاح هنا لأن واجهته لا تستقبل الصوت.' }),
    ].filter(Boolean));
  }

  N.ai = {
    active,
    listen,
    open(range) { N.openSheet('sheet-ai'); back = range || null; render(); },
  };
  document.addEventListener('nia:ready', () => $('#menu-ai').addEventListener('click', () => N.ai.open()));
})();

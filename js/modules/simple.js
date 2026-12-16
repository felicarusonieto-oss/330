// MODO SIMPLE (para quien no lee, ej. Sergio): todo con íconos grandes.
//  🎤  Grabar un audio y mandarlo (le llega a Felipe como tarea)
//  🔧  Mis tareas: foto / audio grandes. 👁 = "la vi"  ·  ✓ = "la terminé"
//  📢  Recordatorios: ✓ verde = "lo vi"
export async function render(el, ctx) {
  const { sb, esc, must } = ctx;
  const meId = ctx.me.id;
  await ctx.loadUsersBasic();
  const felipe = ctx.usersBasic.find((u) => u.username === 'felipe');
  const nombre = (id) => { const n = ctx.userName(id); return n.charAt(0).toUpperCase() + n.slice(1); };
  const inicial = (id) => nombre(id).charAt(0);

  // Su nombre, grande y en rojo, en todo lo que es para él
  const miNombre = nombre(meId);
  const yoHtml = `<div class="simple-yo">👤 ${esc(miNombre.toUpperCase())}</div>`;
  const reNombre = new RegExp(`\\b(${[ctx.me.username, miNombre].filter(Boolean)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');
  const meMenciona = (txt) => { reNombre.lastIndex = 0; return !!txt && reNombre.test(txt); };
  const marcarNombre = (txt) => esc(txt).replace(reNombre, (m) => `<b class="simple-nombre">${m}</b>`);

  // Audio: un botón grande 🔊 (es lo principal); el reproductor queda escondido
  const audioBtn = (path) => `
    <button type="button" class="simple-play" data-play aria-label="Escuchar audio">🔊</button>
    <audio class="simple-audio" preload="none" data-adj="${esc(path)}"></audio>`;

  el.innerHTML = `
    <div class="simple" data-simple>
      <section class="simple-rec-box">
        <button class="simple-mic" data-mic aria-label="Grabar audio">🎤</button>
        <div class="simple-rec-status" data-rec-status></div>
        <div class="simple-rec-actions hidden" data-rec-actions>
          <button type="button" class="simple-play" data-play aria-label="Escuchar lo que grabé">🔊</button>
          <audio class="simple-audio" data-rec-preview></audio>
          <div class="simple-rec-btns">
            <button class="simple-ok" data-enviar aria-label="Enviar audio">✓</button>
            <button class="simple-no" data-descartar aria-label="Borrar audio">✕</button>
          </div>
        </div>
      </section>

      <h2 class="simple-h" title="Mis tareas">🔧</h2>
      <div class="simple-list" data-tareas></div>

      <h2 class="simple-h" title="Recordatorios">📢</h2>
      <div class="simple-list" data-recs></div>
    </div>`;

  const q = (s) => el.querySelector(s);

  // ---------------------------------------------------------- tareas y recordatorios
  async function load() {
    const [ts, rs, vs] = await Promise.all([
      sb.from('tareas').select('id, titulo, descripcion, foto_path, audio_path, visto_at, creado_por, estado')
        .eq('asignado_a', meId).neq('estado', 'hecha').order('asignada_at', { ascending: false }),
      sb.from('recordatorios').select('id, texto, foto_path, audio_path, creado_por, created_at')
        .order('created_at', { ascending: false }).limit(20),
      sb.from('recordatorios_vistos').select('recordatorio_id').eq('user_id', meId),
    ]);
    const tareas = must(ts);
    const recs = must(rs);
    const vistos = new Set((vs.data || []).map((v) => v.recordatorio_id));

    q('[data-tareas]').innerHTML = tareas.length ? tareas.map((t) => `
      <div class="simple-card para-mi ${t.visto_at ? '' : 'nueva'}">
        <div class="simple-media">
          ${yoHtml}
          ${t.audio_path ? audioBtn(t.audio_path) : ''}
          ${t.foto_path ? ctx.adjuntosHtml(t.foto_path, null, 'grande') : t.audio_path ? '' : '<div class="simple-noimg">🔧</div>'}
          <small class="simple-txt">${marcarNombre(t.titulo)}</small>
        </div>
        <div class="simple-side">
          <span class="simple-avatar" title="${esc(nombre(t.creado_por))}">${esc(inicial(t.creado_por))}</span>
          ${t.visto_at
            ? `<button class="simple-ok" data-hecha="${t.id}" aria-label="Terminada">✓</button>`
            : `<button class="simple-ok ojo" data-vista="${t.id}" aria-label="La vi">👁</button>`}
        </div>
      </div>`).join('')
      : '<div class="simple-vacio">😀 ✓</div>';

    q('[data-recs]').innerHTML = recs.length ? recs.map((r) => {
      const visto = vistos.has(r.id) || r.creado_por === meId;
      const paraMi = meMenciona(r.texto);
      return `
      <div class="simple-card ${paraMi ? 'para-mi' : ''} ${visto ? 'vista' : 'nueva'}">
        <div class="simple-media">
          ${paraMi ? yoHtml : ''}
          ${r.audio_path ? audioBtn(r.audio_path) : ''}
          ${r.foto_path ? ctx.adjuntosHtml(r.foto_path, null, 'grande') : ''}
          ${r.texto ? `<small class="simple-txt">${marcarNombre(r.texto)}</small>` : ''}
          ${!r.foto_path && !r.audio_path && !r.texto ? '<div class="simple-noimg">📢</div>' : ''}
        </div>
        <div class="simple-side">
          <span class="simple-avatar" title="${esc(nombre(r.creado_por))}">${esc(inicial(r.creado_por))}</span>
          ${visto
            ? '<span class="simple-done">✓</span>'
            : `<button class="simple-ok" data-rec-visto="${r.id}" aria-label="Lo vi">✓</button>`}
        </div>
      </div>`;
    }).join('')
      : '<div class="simple-vacio">📢 —</div>';

    ctx.hidratarAdjuntos(el);
    ctx.refreshReminders?.();
  }

  // ---------------------------------------------------------- grabar audio
  let rec = null, chunks = [], blob = null, timer = null, stream = null;
  const status = (txt) => { q('[data-rec-status]').textContent = txt; };

  async function empezar() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return ctx.toast('🎤 ✕');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return ctx.toast('🎤 ✕ (permiso del micrófono)'); }
    chunks = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((tr) => tr.stop());
      q('[data-mic]').classList.remove('grabando');
      blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      q('[data-rec-preview]').src = URL.createObjectURL(blob);
      q('[data-rec-actions]').classList.remove('hidden');
      q('[data-mic]').classList.add('hidden');
      status('');
    };
    rec.start();
    q('[data-mic]').classList.add('grabando');
    const t0 = Date.now();
    const tick = () => {
      const s = Math.floor((Date.now() - t0) / 1000);
      status(`● ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
      if (s >= 180) rec.stop();
    };
    tick(); timer = setInterval(tick, 500);
  }

  function descartar() {
    blob = null;
    q('[data-rec-actions]').classList.add('hidden');
    q('[data-mic]').classList.remove('hidden');
    q('[data-rec-preview]').removeAttribute('src');
    status('');
  }

  async function enviar(btn) {
    if (!blob) return;
    btn.disabled = true;
    status('⏳');
    try {
      const path = await ctx.subirAdjunto(blob, 'audio');
      must(await sb.from('tareas').insert({
        area: 'taller',
        titulo: `🎤 Audio de ${nombre(meId)}`,
        asignado_a: felipe?.id ?? null,
        audio_path: path,
      }));
      descartar();
      status('✓');
      ctx.toast('🎤 ✓');
      setTimeout(() => status(''), 2500);
    } catch (err) {
      status('✕');
      ctx.toast(err.message);
    } finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------- escuchar audio (botón grande)
  const quieto = (btn) => { btn.classList.remove('sonando'); btn.textContent = '🔊'; };
  async function tocarAudio(btn) {
    const audio = btn.nextElementSibling;
    if (!audio || audio.tagName !== 'AUDIO') return;
    if (!audio.paused) { audio.pause(); return quieto(btn); }
    // Para cualquier otro audio que esté sonando
    el.querySelectorAll('[data-play].sonando').forEach((b) => { b.nextElementSibling.pause(); quieto(b); });
    if (!audio.src) await ctx.hidratarAdjuntos(btn.parentElement);
    audio.onended = () => quieto(btn);
    audio.onpause = () => quieto(btn);
    try {
      btn.classList.add('sonando'); btn.textContent = '⏸';
      await audio.play();
    } catch { quieto(btn); ctx.toast('🔊 ✕'); }
  }

  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-play]')) return tocarAudio(b);
    if (b.matches('[data-mic]')) return rec && rec.state === 'recording' ? rec.stop() : empezar();
    if (b.matches('[data-descartar]')) return descartar();
    if (b.matches('[data-enviar]')) return enviar(b);
    b.disabled = true;
    try {
      if (b.dataset.vista) must(await sb.from('tareas').update({ visto_at: new Date().toISOString() }).eq('id', Number(b.dataset.vista)));
      if (b.dataset.hecha) must(await sb.from('tareas').update({ estado: 'hecha' }).eq('id', Number(b.dataset.hecha)));
      if (b.dataset.recVisto) must(await sb.from('recordatorios_vistos').insert({ recordatorio_id: Number(b.dataset.recVisto) }));
      ctx.toast('✓');
      load();
    } catch (err) { b.disabled = false; ctx.toast(err.message); }
  };

  await load();

  // Se actualiza solo cada minuto mientras esté abierta
  const marca = q('[data-simple]');
  const iv = setInterval(() => {
    if (!document.body.contains(marca)) return clearInterval(iv);
    if (!(rec && rec.state === 'recording') && !blob) load();
  }, 60_000);
}

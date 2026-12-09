// TAREAS PENDIENTES de una persona (ej. Felipe): todas sus tareas abiertas de Taller y Oficina en una lista.
// Cualquiera puede cargarle una tarea. Felipe ve todas; los demás ven las que ellos le cargaron.
const AREAS = { taller: 'Taller', oficina: 'Oficina' };
const ESTADOS = { pendiente: 'Pendiente', en_curso: 'En curso', hecha: 'Hecha' };

export async function render(el, ctx, { persona = 'felipe' } = {}) {
  const { sb, esc, date, must } = ctx;
  await ctx.loadUsersBasic();
  const quien = ctx.usersBasic.find((u) => u.username === persona);
  const meId = ctx.me.id;
  const nombre = (id) => { const n = ctx.userName(id); return n.charAt(0).toUpperCase() + n.slice(1); };
  const titulo = quien ? nombre(quien.id) : persona;
  let ver = 'pendientes';   // pendientes | hechas
  let area = '';            // '' = todas
  let rows = [];

  if (!quien) {
    el.innerHTML = `${ctx.backLink}<div class="card empty">No encontré el usuario "${esc(persona)}".</div>`;
    return;
  }
  const esEl = quien.id === meId;

  el.innerHTML = `
    ${ctx.backLink}
    <div class="page-head">
      <h1>✅ Tareas pendientes · ${esc(titulo)}</h1>
      <button class="btn primary" data-new>+ Nueva tarea para ${esc(titulo)}</button>
    </div>
    <div class="toolbar">
      <div class="segmented" data-seg="ver">
        <button data-v="pendientes" class="on">Pendientes</button>
        <button data-v="hechas">Hechas</button>
      </div>
      <div class="segmented" data-seg="area">
        <button data-v="" class="on">Todas</button>
        <button data-v="taller">Taller</button>
        ${ctx.me.acceso_oficina ? '<button data-v="oficina">Oficina</button>' : ''}
      </div>
      <span class="hint" data-count style="margin:0"></span>
    </div>
    <div class="tasks" data-list></div>`;

  const q = (s) => el.querySelector(s);

  async function load() {
    let query = sb.from('tareas').select('*').eq('asignado_a', quien.id);
    query = ver === 'hechas'
      ? query.eq('estado', 'hecha').order('completada_at', { ascending: false }).limit(50)
      : query.neq('estado', 'hecha');
    if (area) query = query.eq('area', area);
    rows = must(await query);

    const hoy = ctx.today();
    if (ver === 'pendientes') {
      // Primero las vencidas, después por fecha límite, y al final las que no tienen fecha
      rows.sort((a, b) => {
        const la = a.fecha_limite || '9999-12-31', lb = b.fecha_limite || '9999-12-31';
        return la.localeCompare(lb) || (b.created_at || '').localeCompare(a.created_at || '');
      });
    }
    const vencidas = rows.filter((t) => t.estado !== 'hecha' && t.fecha_limite && t.fecha_limite < hoy).length;
    q('[data-count]').textContent = ver === 'pendientes'
      ? `${rows.length} pendiente${rows.length === 1 ? '' : 's'}${vencidas ? ` · ${vencidas} vencida${vencidas === 1 ? '' : 's'}` : ''}`
      : `Últimas ${rows.length} hechas`;

    q('[data-list]').innerHTML = rows.length ? rows.map((t) => {
      const late = t.estado !== 'hecha' && t.fecha_limite && t.fecha_limite < hoy;
      const puedeCerrar = esEl || ctx.isAdmin || t.creado_por === meId;
      const puedeBorrar = ctx.isAdmin || t.creado_por === meId;
      const sinVer = esEl && !t.visto_at && t.estado !== 'hecha';
      return `
        <div class="task ${t.estado === 'hecha' ? 'done' : ''} ${late ? 'late-task' : ''} ${sinVer ? 'unseen' : ''}">
          <input type="checkbox" data-done="${t.id}" ${t.estado === 'hecha' ? 'checked' : ''} ${puedeCerrar ? '' : 'disabled'} title="Marcar como hecha" />
          <div>
            <div class="task-title">${esc(t.titulo)}</div>
            ${t.descripcion ? `<div class="task-desc">${esc(t.descripcion)}</div>` : ''}
            ${t.foto_path || t.audio_path ? `<div class="adj-row">${ctx.adjuntosHtml(t.foto_path, t.audio_path)}</div>` : ''}
            <div class="task-meta">
              <span class="tag">${AREAS[t.area] || t.area}</span>
              ${t.fecha_limite ? `<span class="tag ${late ? 'late' : ''}">📅 ${late ? 'Venció' : 'Vence'} ${date(t.fecha_limite)}</span>` : ''}
              <span class="tag ${t.estado === 'hecha' ? 'ok' : t.estado === 'en_curso' ? 'prog' : 'pending'}">${ESTADOS[t.estado]}</span>
              <span class="tag">Cargada por ${esc(t.creado_por === meId ? 'vos' : nombre(t.creado_por))}</span>
              ${t.estado === 'hecha' && t.completada_at ? `<span class="tag ok">✓ ${date(t.completada_at.slice(0, 10))}</span>` : ''}
            </div>
          </div>
          <div class="task-actions">
            ${sinVer ? `<button class="btn small primary" data-seen="${t.id}">✓ La vi</button>` : ''}
            ${puedeBorrar ? `<button class="btn small danger" data-del="${t.id}">Borrar</button>` : ''}
          </div>
        </div>`;
    }).join('')
      : `<div class="card empty">${ver === 'pendientes' ? `🎉 ${esc(titulo)} no tiene tareas pendientes.` : 'Todavía no hay tareas hechas.'}</div>`;
    ctx.hidratarAdjuntos(q('[data-list]'));
  }

  el.onchange = async (e) => {
    const cb = e.target.closest('[data-done]');
    if (!cb) return;
    const estado = cb.checked ? 'hecha' : 'pendiente';
    cb.disabled = true;
    try {
      must(await sb.from('tareas').update({ estado }).eq('id', Number(cb.dataset.done)));
      ctx.toast(estado === 'hecha' ? '¡Tarea hecha!' : 'Tarea reabierta');
      load();
    } catch (err) { cb.checked = !cb.checked; cb.disabled = false; ctx.toast(err.message); }
  };

  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const seg = b.closest('[data-seg]');
    if (seg) {
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      if (seg.dataset.seg === 'ver') ver = b.dataset.v; else area = b.dataset.v;
      return load();
    }
    if (b.matches('[data-new]')) return nueva();
    if (b.dataset.seen) {
      try { must(await sb.from('tareas').update({ visto_at: new Date().toISOString() }).eq('id', Number(b.dataset.seen))); ctx.refreshUnseen?.(); load(); }
      catch (err) { ctx.toast(err.message); }
      return;
    }
    if (b.dataset.del) {
      const t = rows.find((x) => x.id === Number(b.dataset.del));
      if (!ctx.confirm(`¿Borrar la tarea "${t.titulo}"?`)) return;
      try { must(await sb.from('tareas').delete().eq('id', t.id)); ctx.toast('Tarea borrada'); load(); }
      catch (err) { ctx.toast(err.message); }
    }
  };

  async function nueva() {
    let grab = null;
    const r = await ctx.openForm({
      title: `Nueva tarea para ${titulo}`,
      html: `
        <label>Tarea <input name="titulo" placeholder="Ej: Llamar al proveedor de vidrios" /></label>
        <label>Detalle <textarea name="descripcion"></textarea></label>
        <div class="grid2">
          <label>Área
            <select name="area">
              <option value="taller">Taller</option>
              ${ctx.me.acceso_oficina ? '<option value="oficina">Oficina</option>' : ''}
            </select>
          </label>
          <label>Fecha límite <input name="fecha_limite" type="date" /></label>
        </div>
        <div class="grid2 adj-form">
          <label>📷 Foto <small class="muted">(opcional)</small> <input type="file" name="foto" accept="image/*" capture="environment" /></label>
          <div><div class="field-label">🎤 Audio <small class="muted">(opcional)</small></div>${ctx.grabadorHtml('Tocá el micrófono para grabar')}</div>
        </div>`,
      init(f) { grab = ctx.bindGrabador(f.querySelector('[data-rec]'), { label: 'Tocá el micrófono para grabar' }); },
      async submit(f) {
        const data = {
          titulo: f.titulo.value.trim(),
          descripcion: f.descripcion.value.trim(),
          area: f.area.value,
          fecha_limite: f.fecha_limite.value || null,
          asignado_a: quien.id,
        };
        const foto = f.foto.files[0];
        const audio = grab?.getBlob();
        if (!data.titulo && (foto || audio)) data.titulo = foto ? '📷 Tarea con foto' : '🎤 Tarea con audio';
        if (!data.titulo) throw new Error('Escribí la tarea (o agregá una foto o un audio).');
        if (foto) data.foto_path = await ctx.subirAdjunto(foto, 'foto');
        if (audio) data.audio_path = await ctx.subirAdjunto(audio, 'audio');
        must(await sb.from('tareas').insert(data));
        ctx.toast(`Tarea cargada para ${titulo}`);
      },
    });
    if (r) load();
  }

  await load();
}

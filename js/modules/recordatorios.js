// RECORDATORIOS: los ven y escriben todos. Pueden ser texto, audio y/o foto.
// Cada uno tiene un ✓ verde "Lo vi"; Felipe ve quién lo vio.
// Lo puede borrar quien lo escribió o el administrador.
export async function render(el, ctx) {
  const { sb, esc, must } = ctx;
  await ctx.loadUsersBasic();
  const meId = ctx.me.id;
  const nombre = (id) => { const n = ctx.userName(id); return n.charAt(0).toUpperCase() + n.slice(1); };
  const hora = (ts) => new Date(ts).toLocaleString('es-AR',
    { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

  // Lo que había sin ver antes de entrar (para resaltarlo)
  const vistoAntes = localStorage.getItem(`rec_visto_${meId}`) || '1970-01-01T00:00:00Z';

  el.innerHTML = `
    ${ctx.backLink}
    <div class="page-head"><h1>📝 Recordatorios</h1></div>
    ${ctx.necesitaPermisoIcono?.() ? `
      <div class="card badge-tip" data-badge-tip>
        <span>🔴 <b>¿Querés ver en el ícono de la app cuántos recordatorios tenés sin leer?</b><br>
        <small class="muted">El iPhone pide permiso de notificaciones para mostrar el número.</small></span>
        <button class="btn primary small" data-badge-on>Activar</button>
      </div>` : ''}
    <div class="card reminders">
      <form class="reminder-form" data-form autocomplete="off">
        <input name="texto" maxlength="500" placeholder="Escribí un recordatorio para todos…" />
        <label class="btn rem-foto" title="Agregar foto">📷<input type="file" name="foto" accept="image/*" capture="environment" hidden /></label>
        <button type="submit" class="btn primary">Agregar</button>
      </form>
      <div class="rem-extra">
        ${ctx.grabadorHtml('o grabá un audio')}
        <span class="muted" data-foto-name></span>
      </div>
      <ul class="reminder-list" data-list></ul>
    </div>`;

  const q = (s) => el.querySelector(s);
  const grab = ctx.bindGrabador(q('[data-rec]'), { label: 'o grabá un audio' });
  q('[name=foto]').onchange = (e) => {
    const f = e.target.files[0];
    q('[data-foto-name]').textContent = f ? `📷 ${f.name}` : '';
  };

  async function load() {
    const [rs, vs] = await Promise.all([
      sb.from('recordatorios').select('id, texto, creado_por, created_at, foto_path, audio_path')
        .order('created_at', { ascending: false }).limit(200),
      sb.from('recordatorios_vistos').select('recordatorio_id, user_id'),
    ]);
    const data = must(rs);
    const vistosPor = {};
    (vs.data || []).forEach((v) => { (vistosPor[v.recordatorio_id] ||= new Set()).add(v.user_id); });
    if (data.some((r) => !ctx.usersBasic.find((u) => u.id === r.creado_por))) await ctx.loadUsersBasic();

    q('[data-list]').innerHTML = data.length ? data.map((r) => {
      const quienes = vistosPor[r.id] || new Set();
      const loVi = quienes.has(meId) || r.creado_por === meId;
      const nuevo = r.created_at > vistoAntes && r.creado_por !== meId;
      return `
      <li class="${nuevo && !loVi ? 'nuevo' : ''}">
        <div class="rem-body">
          ${r.texto ? `<div class="reminder-text">${nuevo && !loVi ? '<span class="tag pending">Nuevo</span> ' : ''}${esc(r.texto)}</div>` : ''}
          ${r.foto_path || r.audio_path ? `<div class="adj-row">${ctx.adjuntosHtml(r.foto_path, r.audio_path)}</div>` : ''}
          <small class="muted">— <b>${esc(r.creado_por === meId ? 'Vos' : nombre(r.creado_por))}</b> · ${hora(r.created_at)}</small>
          ${ctx.isAdmin && quienes.size
            ? `<div class="rem-vistos">✓ Lo vieron: ${[...quienes].map((u) => esc(nombre(u))).join(', ')}</div>` : ''}
        </div>
        <div class="rem-actions">
          ${loVi
            ? (r.creado_por === meId ? '' : '<span class="rem-visto" title="Ya lo viste">✓</span>')
            : `<button class="btn-visto" data-visto="${r.id}" title="Lo vi">✓</button>`}
          ${ctx.isAdmin || r.creado_por === meId
            ? `<button class="x" data-del="${r.id}" title="Borrar recordatorio">✕</button>` : ''}
        </div>
      </li>`;
    }).join('')
      : '<li class="muted">No hay recordatorios. ¡Escribí el primero!</li>';
    ctx.hidratarAdjuntos(q('[data-list]'));
    ctx.marcarRecordatoriosVistos?.();
  }

  q('[data-form]').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const texto = f.texto.value.trim();
    const foto = f.foto.files[0];
    const audio = grab.getBlob();
    if (!texto && !foto && !audio) return f.texto.focus();
    const btn = f.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      const row = { texto };
      if (foto) row.foto_path = await ctx.subirAdjunto(foto, 'foto');
      if (audio) row.audio_path = await ctx.subirAdjunto(audio, 'audio');
      must(await sb.from('recordatorios').insert(row));
      f.reset();
      grab.reset();
      q('[data-foto-name]').textContent = '';
      ctx.toast('Recordatorio agregado');
      await load();
    } catch (err) { ctx.toast(err.message); }
    finally { btn.disabled = false; }
  };

  el.onclick = async (e) => {
    if (e.target.closest('[data-badge-on]')) {
      await ctx.activarNumeroIcono?.();
      if (!ctx.necesitaPermisoIcono?.()) q('[data-badge-tip]')?.remove();
      return;
    }
    const v = e.target.closest('[data-visto]');
    if (v) {
      v.disabled = true;
      try { must(await sb.from('recordatorios_vistos').insert({ recordatorio_id: Number(v.dataset.visto) })); load(); }
      catch (err) { v.disabled = false; ctx.toast(err.message); }
      return;
    }
    const b = e.target.closest('[data-del]');
    if (!b || !ctx.confirm('¿Borrar este recordatorio?')) return;
    try { must(await sb.from('recordatorios').delete().eq('id', Number(b.dataset.del))); load(); }
    catch (err) { ctx.toast(err.message); }
  };

  await load();
}

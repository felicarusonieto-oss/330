// STOCK de perfiles (Oficina). Cada fila muestra un cuadradito con el color de referencia de la planilla.
// Colores de la planilla original (se pueden elegir al cargar o editar)
const PALETA = ['#974706', '#FFC000', '#FFFF66', '#CC9900', '#EE1270', '#7030A0', '#FF8870', '#538DD5', '#B1A0C7'];

export async function render(el, ctx, { back } = {}) {
  const { sb, esc, must } = ctx;
  let all = [];
  let enCatalogo = {};   // clave del stock -> códigos del catálogo que le corresponden
  const clave = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
  const f = { texto: '', proveedor: '', acabado: '', color: '' };   // filtros

  const porPerfil = (a, b) => a.perfil.localeCompare(b.perfil, 'es', { numeric: true, sensitivity: 'base' })
    || (parseFloat(a.medida) || 0) - (parseFloat(b.medida) || 0);
  const swatch = (c) => c
    ? `<span class="swatch" style="background:${esc(c)}" title="Color de referencia ${esc(c)}"></span>`
    : '<span class="swatch none" title="Sin color"></span>';
  const num = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

  el.innerHTML = `
    ${back || ctx.backLink}
    <div class="page-head">
      <h1>📦 Stock</h1>
      <button class="btn primary" data-new>+ Agregar perfil</button>
    </div>
    <div class="stats" data-stats></div>
    <div class="toolbar stock-toolbar">
      <input type="search" data-q placeholder="Buscar perfil, medida, acabado, obra…" />
      <label class="inline">Proveedor <select data-prov></select></label>
      <label class="inline">Acabado <select data-acab></select></label>
    </div>
    <div class="chips-row color-filter" data-colors></div>
    <div class="card">
      <table class="table stock-table">
        <thead><tr>
          <th></th><th>Perfil</th><th>Catálogo</th><th class="num">Medida</th><th class="num">Cant.</th><th>Acabado</th>
          <th>Proveedor</th><th>Obra</th><th>Detalle / dato</th><th>F. planilla</th><th>F. control</th><th></th>
        </tr></thead>
        <tbody data-rows></tbody>
      </table>
    </div>`;

  const q = (s) => el.querySelector(s);

  async function load() {
    const [st, cat, cats] = await Promise.all([
      sb.from('stock').select('*').limit(5000),
      sb.from('catalogo').select('codigo, alias, descripcion, catalogo_id').limit(5000),
      sb.from('catalogos').select('id, nombre'),
    ]);
    all = must(st);
    // Cruce con el catálogo: por número de código o por cómo se lo anota en el stock (25x25, t50x25…)
    const nombreCarpeta = Object.fromEntries((cats.data || []).map((c) => [c.id, c.nombre]));
    enCatalogo = {};
    (cat.data || []).forEach((c) => {
      const item = { codigo: c.codigo, descripcion: c.descripcion, carpeta: nombreCarpeta[c.catalogo_id] || '' };
      [...new Set([c.codigo, ...(c.alias || [])].map(clave))].forEach((k) => { (enCatalogo[k] ||= []).push(item); });
    });
    all.sort(porPerfil);
    fillFilters();
    draw();
  }

  function fillFilters() {
    const uniq = (k) => [...new Set(all.map((r) => r[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    const opts = (list, sel) => '<option value="">Todos</option>' + list.map((x) => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
    q('[data-prov]').innerHTML = opts(uniq('proveedor'), f.proveedor);
    q('[data-acab]').innerHTML = opts(uniq('acabado'), f.acabado);
    const cuenta = {};
    all.forEach((r) => { const k = r.color || ''; cuenta[k] = (cuenta[k] || 0) + 1; });
    const colores = [...PALETA.filter((c) => cuenta[c]), ...Object.keys(cuenta).filter((c) => c && !PALETA.includes(c))];
    q('[data-colors]').innerHTML = `<small class="muted">Color:</small>
      <button class="chip color-chip ${f.color === '' ? 'on' : ''}" data-color="">Todos</button>
      ${colores.map((c) => `<button class="chip color-chip ${f.color === c ? 'on' : ''}" data-color="${esc(c)}">${swatch(c)} ${cuenta[c]}</button>`).join('')}
      ${cuenta[''] ? `<button class="chip color-chip ${f.color === '-' ? 'on' : ''}" data-color="-">${swatch('')} ${cuenta['']}</button>` : ''}`;
  }

  // Chip con el código del catálogo que corresponde (si hay varios espesores posibles, dice cuántos más)
  function catalogoHtml(perfil) {
    const m = enCatalogo[clave(perfil)];
    if (!m) return '<span class="muted">—</span>';
    const tip = m.map((x) => `${x.codigo} · ${x.descripcion}${x.carpeta ? ' (' + x.carpeta + ')' : ''}`).join('\n');
    return `<span class="cat-chip" title="${esc(tip)}">📘 ${esc(m[0].codigo)}${m.length > 1 ? ` <b>+${m.length - 1}</b>` : ''}</span>`;
  }

  function draw() {
    const t = f.texto.toLowerCase();
    const rows = all.filter((r) =>
      (!f.proveedor || r.proveedor === f.proveedor) &&
      (!f.acabado || r.acabado === f.acabado) &&
      (!f.color || (f.color === '-' ? !r.color : r.color === f.color)) &&
      (!t || [r.perfil, r.medida, r.acabado, r.proveedor, r.obra, r.detalle, r.dato].join(' ').toLowerCase().includes(t)));

    const piezas = rows.reduce((a, r) => a + Number(r.cantidad || 0), 0);
    const codigos = new Set(rows.map((r) => r.perfil)).size;
    q('[data-stats]').innerHTML = `
      <div class="stat"><span>Registros${rows.length !== all.length ? ' (filtrados)' : ''}</span><b>${rows.length}</b></div>
      <div class="stat"><span>Piezas</span><b>${num(piezas)}</b></div>
      <div class="stat"><span>Perfiles distintos</span><b>${codigos}</b></div>`;

    q('[data-rows]').innerHTML = rows.length ? rows.map((r) => `
      <tr>
        <td>${swatch(r.color)}</td>
        <td><b>${esc(r.perfil)}</b></td>
        <td>${catalogoHtml(r.perfil)}</td>
        <td class="num">${esc(r.medida)}</td>
        <td class="num">${num(r.cantidad)}</td>
        <td>${esc(r.acabado)}</td>
        <td>${esc(r.proveedor)}</td>
        <td>${esc(r.obra)}</td>
        <td><small>${esc([r.detalle, r.dato].filter(Boolean).join(' · '))}</small></td>
        <td><small>${esc(r.fecha_planilla)}</small></td>
        <td><small>${esc(r.fecha_control)}</small></td>
        <td class="actions">
          <button class="btn small" data-edit="${r.id}">Editar</button>
          <button class="btn small danger" data-del="${r.id}">Borrar</button>
        </td>
      </tr>`).join('')
      : '<tr><td colspan="12" class="empty">No hay perfiles con esos filtros.</td></tr>';
  }

  let timer;
  el.oninput = (e) => {
    if (!e.target.matches('[data-q]')) return;
    clearTimeout(timer);
    timer = setTimeout(() => { f.texto = e.target.value.trim(); draw(); }, 150);
  };
  el.onchange = (e) => {
    if (e.target.matches('[data-prov]')) { f.proveedor = e.target.value; draw(); }
    if (e.target.matches('[data-acab]')) { f.acabado = e.target.value; draw(); }
  };
  el.onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.color !== undefined) { f.color = b.dataset.color; fillFilters(); return draw(); }
    if (b.matches('[data-new]')) return edit(null);
    if (b.dataset.edit) return edit(all.find((r) => r.id === Number(b.dataset.edit)));
    if (b.dataset.del) {
      const r = all.find((x) => x.id === Number(b.dataset.del));
      if (!ctx.confirm(`¿Borrar del stock el perfil ${r.perfil} de ${r.medida} (${r.acabado})?`)) return;
      try { must(await sb.from('stock').delete().eq('id', r.id)); ctx.toast('Perfil borrado del stock'); load(); }
      catch (err) { ctx.toast(err.message); }
    }
  };

  // ---------------------------------------------------------- formulario
  async function edit(r) {
    const dl = (id, k) => `<datalist id="${id}">${[...new Set(all.map((x) => x[k]).filter(Boolean))].sort()
      .map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
    const colorActual = r?.color ?? '';
    await ctx.openForm({
      title: r ? `Editar perfil ${r.perfil}` : 'Agregar perfil al stock',
      wide: true,
      html: `
        ${dl('dl-stock-acab', 'acabado')}${dl('dl-stock-prov', 'proveedor')}
        <div class="grid3">
          <label>Perfil <input name="perfil" value="${esc(r?.perfil ?? '')}" placeholder="Ej: 6034" /></label>
          <label>Medida <input name="medida" value="${esc(r?.medida ?? '')}" placeholder="Ej: 3690" /></label>
          <label>Cantidad <input name="cantidad" inputmode="decimal" value="${r?.cantidad ?? 1}" /></label>
          <label>Acabado <input name="acabado" list="dl-stock-acab" value="${esc(r?.acabado ?? '')}" placeholder="Ej: blanco sm" /></label>
          <label>Proveedor <input name="proveedor" list="dl-stock-prov" value="${esc(r?.proveedor ?? '')}" /></label>
          <label>Obra <input name="obra" value="${esc(r?.obra ?? '')}" /></label>
        </div>
        <div class="grid2">
          <label>Detalle <input name="detalle" value="${esc(r?.detalle ?? '')}" /></label>
          <label>Dato <input name="dato" value="${esc(r?.dato ?? '')}" placeholder="Ej: TECHO" /></label>
          <label>Fecha planilla <input name="fecha_planilla" value="${esc(r?.fecha_planilla ?? '')}" placeholder="dd/mm/aaaa" /></label>
          <label>Fecha control <input name="fecha_control" value="${esc(r?.fecha_control ?? ctx.date(ctx.today()))}" /></label>
        </div>
        <div class="field-label">Color de referencia</div>
        <div class="color-options">
          <label class="color-option"><input type="radio" name="color" value="" ${colorActual === '' ? 'checked' : ''} /><span class="swatch none"></span></label>
          ${PALETA.map((c) => `<label class="color-option"><input type="radio" name="color" value="${c}" ${colorActual.toUpperCase() === c ? 'checked' : ''} /><span class="swatch" style="background:${c}"></span></label>`).join('')}
        </div>`,
      async submit(form) {
        const data = {
          perfil: form.perfil.value.trim(),
          medida: form.medida.value.trim(),
          cantidad: ctx.num(form.cantidad.value),
          acabado: form.acabado.value.trim(),
          proveedor: form.proveedor.value.trim(),
          obra: form.obra.value.trim(),
          detalle: form.detalle.value.trim(),
          dato: form.dato.value.trim(),
          fecha_planilla: form.fecha_planilla.value.trim(),
          fecha_control: form.fecha_control.value.trim(),
          color: form.querySelector('[name=color]:checked')?.value ?? '',
        };
        if (!data.perfil) throw new Error('Poné el número de perfil.');
        if (r) must(await sb.from('stock').update(data).eq('id', r.id));
        else must(await sb.from('stock').insert(data));
        ctx.toast(r ? 'Perfil actualizado' : 'Perfil agregado al stock');
      },
    }) && load();
  }

  await load();
}

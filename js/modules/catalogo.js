// CATÁLOGO de perfiles (Oficina): código bien resaltado + para qué sirve (usos).
// También muestra cuántas piezas de ese código hay en Stock.
export const USOS = {
  'marco': '#1f5f9e', 'hoja': '#1e8449', 'corrediza': '#7d3c98', 'de abrir': '#e67e22',
  'puerta': '#c0392b', 'ventana': '#009ee3', 'paño fijo': '#5d6d7e', 'premarco': '#2e4053',
  'contravidrio': '#16a085', 'travesaño': '#a04000', 'parante': '#6c3483', 'mosquitero': '#117a65',
  'tapajuntas': '#b9770e', 'umbral': '#784212', 'zócalo': '#4d5656', 'guía / riel': '#1a5276', 'acople': '#943126',
  'accesorio': '#7b7d7d',
  // Perfiles estructurales
  'estructural': '#34495e', 'ángulo': '#b03a2e', 'tubo': '#1f618d', 'planchuela': '#7e5109',
  'perfil U': '#6c3483', 'perfil T': '#117864', 'doble T': '#873600',
  'otro': '#95a5a6',
};

// Clave para comparar con el stock: minúsculas y sin espacios ("25X25" = "25x25", "redondo 45" = "redondo45")
export const claveStock = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
// Claves de un código del catálogo: su número y cómo se lo anota en el stock
const clavesDe = (c) => [...new Set([claveStock(c.codigo), ...(c.alias || []).map(claveStock)].filter(Boolean))];

// Pantalla principal: carpetas de catálogos (cada una con su nombre), crear / renombrar / borrar.
export async function render(el, ctx, { back } = {}) {
  const { sb, esc, must } = ctx;
  let carpetas = [];
  const folderIco = `<svg class="folder-ico" viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
    <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.38a1.5 1.5 0 0 1 1.06.44L11.5 7h8A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>`;

  async function mostrarCarpetas() {
    el.onclick = el.onchange = el.oninput = null;
    const [cs, cods, st] = await Promise.all([
      sb.from('catalogos').select('*').order('nombre'),
      sb.from('catalogo').select('catalogo_id, codigo, alias').limit(5000),
      sb.from('stock').select('perfil').limit(5000),
    ]);
    carpetas = must(cs);
    const enStock = new Set((st.data || []).map((r) => claveStock(r.perfil)));
    const cuenta = {}, conStock = {};
    (cods.data || []).forEach((c) => {
      cuenta[c.catalogo_id] = (cuenta[c.catalogo_id] || 0) + 1;
      if (clavesDe(c).some((k) => enStock.has(k))) conStock[c.catalogo_id] = (conStock[c.catalogo_id] || 0) + 1;
    });

    el.innerHTML = `
      ${back || ctx.backLink}
      <div class="page-head">
        <h1>📘 Catálogos</h1>
        <button class="btn primary" data-nueva>+ Nuevo catálogo</button>
      </div>
      <div class="folders folders-big">
        ${carpetas.length ? carpetas.map((c) => `
          <div class="folder cat-folder" data-abrir="${c.id}" role="button" tabindex="0">
            <div class="cat-folder-tools">
              <button class="icon-btn" data-renombrar="${c.id}" title="Cambiar el nombre">✏️</button>
              ${cuenta[c.id] ? '' : `<button class="icon-btn" data-borrar="${c.id}" title="Borrar carpeta vacía">🗑️</button>`}
            </div>
            ${folderIco}
            <span class="folder-name">${esc(c.nombre)}</span>
            <span class="folder-total">${cuenta[c.id] || 0} códigos</span>
            <span class="folder-meta">${conStock[c.id] ? `📦 ${conStock[c.id]} con stock` : (c.descripcion ? esc(c.descripcion) : 'Tocá para entrar')}</span>
          </div>`).join('')
        : '<div class="card empty">Todavía no hay catálogos. Tocá <b>+ Nuevo catálogo</b>.</div>'}
      </div>`;

    el.onclick = async (e) => {
      if (e.target.closest('[data-nueva]')) return nombrar(null);
      const ren = e.target.closest('[data-renombrar]');
      if (ren) return nombrar(carpetas.find((c) => c.id === Number(ren.dataset.renombrar)));
      const bor = e.target.closest('[data-borrar]');
      if (bor) {
        const c = carpetas.find((x) => x.id === Number(bor.dataset.borrar));
        if (!ctx.confirm(`¿Borrar la carpeta "${c.nombre}"? Está vacía.`)) return;
        try { must(await sb.from('catalogos').delete().eq('id', c.id)); ctx.toast('Carpeta borrada'); mostrarCarpetas(); }
        catch (err) { ctx.toast(err.message); }
        return;
      }
      const ab = e.target.closest('[data-abrir]');
      if (ab) abrir(carpetas.find((c) => c.id === Number(ab.dataset.abrir)));
    };
  }

  async function nombrar(c) {
    const r = await ctx.openForm({
      title: c ? 'Cambiar nombre del catálogo' : 'Nuevo catálogo',
      html: `
        <label>Nombre <input name="nombre" value="${esc(c?.nombre ?? '')}" placeholder="Ej: Línea Módena, Línea Herrero, A30 New…" /></label>
        <label>Descripción <small class="muted">(opcional)</small> <input name="descripcion" value="${esc(c?.descripcion ?? '')}" placeholder="Ej: Aluar, catálogo 2003" /></label>`,
      async submit(f) {
        const data = { nombre: f.nombre.value.trim(), descripcion: f.descripcion.value.trim() };
        if (!data.nombre) throw new Error('Poné un nombre para el catálogo.');
        const res = c ? await sb.from('catalogos').update(data).eq('id', c.id) : await sb.from('catalogos').insert(data);
        if (res.error?.code === '23505') throw new Error(`Ya hay un catálogo llamado "${data.nombre}".`);
        must(res);
        ctx.toast(c ? 'Nombre actualizado' : 'Catálogo creado');
      },
    });
    if (r) mostrarCarpetas();
  }

  async function abrir(carpeta) {
    el.onclick = el.onchange = el.oninput = null;
    await renderCarpeta(el, ctx, { carpeta, volver: mostrarCarpetas });
  }

  await mostrarCarpetas();
}

// Adentro de una carpeta: los códigos de ese catálogo.
async function renderCarpeta(el, ctx, { carpeta, volver }) {
  const { sb, esc, must } = ctx;
  let all = [];
  let enStock = {};
  const f = { texto: '', usos: new Set(), linea: '' };

  const porCodigo = (a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true, sensitivity: 'base' });
  const usoTag = (u) => `<span class="uso-tag" style="background:${USOS[u] || USOS.otro}">${esc(u)}</span>`;
  const num = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

  el.innerHTML = `
    <button type="button" class="back back-btn" data-to-carpetas>← Catálogos</button>
    <div class="page-head">
      <h1>📘 ${esc(carpeta.nombre)}</h1>
      <button class="btn primary" data-new>+ Agregar código</button>
    </div>
    <div class="toolbar">
      <input type="search" class="cat-search" data-q placeholder="Buscar código, descripción…" />
      <span class="hint" data-count style="margin:0"></span>
    </div>
    <div class="chips-row uso-filter" data-usos></div>
    <div class="cat-grid" data-list></div>`;

  const q = (s) => el.querySelector(s);

  async function load() {
    const [cat, st] = await Promise.all([
      sb.from('catalogo').select('*').eq('catalogo_id', carpeta.id).limit(5000),
      sb.from('stock').select('perfil, cantidad').limit(5000),
    ]);
    all = must(cat).sort(porCodigo);
    enStock = {};
    (st.data || []).forEach((r) => {
      const k = claveStock(r.perfil);
      enStock[k] = (enStock[k] || 0) + Number(r.cantidad || 0);
    });
    fillFilters();
    draw();
  }

  function fillFilters() {
    const cuenta = {};
    all.forEach((r) => (r.usos || []).forEach((u) => { cuenta[u] = (cuenta[u] || 0) + 1; }));
    q('[data-usos]').innerHTML = '<small class="muted">Para qué sirve:</small>' +
      Object.keys(USOS).map((u) => `
        <button class="uso-chip ${f.usos.has(u) ? 'on' : ''}" data-uso="${esc(u)}" style="--c:${USOS[u]}">
          ${esc(u)}${cuenta[u] ? ` <b>${cuenta[u]}</b>` : ''}</button>`).join('') +
      (f.usos.size ? '<button class="link-btn" data-uso-clear>Limpiar</button>' : '');
  }

  function draw() {
    const t = f.texto.toLowerCase();
    const rows = all.filter((r) =>
      (!f.linea || r.linea === f.linea) &&
      [...f.usos].every((u) => (r.usos || []).includes(u)) &&
      (!t || [r.codigo, r.descripcion, r.linea, r.proveedor, r.notas, (r.usos || []).join(' '), (r.alias || []).join(' ')].join(' ').toLowerCase().includes(t)));
    q('[data-count]').textContent = all.length
      ? `${rows.length} de ${all.length} códigos` : '';
    q('[data-list]').innerHTML = rows.length ? rows.map((r) => {
      // Piezas en stock: por número de código o por cómo se lo anota en el stock (25x25, t50x25…)
      const claves = clavesDe(r).filter((k) => enStock[k]);
      const stock = claves.reduce((a, k) => a + enStock[k], 0);
      const como = claves.filter((k) => k !== claveStock(r.codigo));
      return `
      <div class="cat-card" data-edit="${r.id}" title="Tocá para editar">
        <div class="cat-head">
          <span class="cat-code">${esc(r.codigo)}</span>
          ${stock ? `<span class="cat-stock" title="Piezas en Stock${como.length ? ' (anotado como ' + como.join(', ') + ')' : ''}">📦 ${num(stock)} en stock${como.length ? `<br><small>como ${esc(como.join(', '))}</small>` : ''}</span>` : ''}
        </div>
        <div class="cat-usos">${(r.usos || []).length ? r.usos.map(usoTag).join('') : '<small class="muted">Sin uso cargado</small>'}</div>
        ${r.linea || r.proveedor ? `<div class="cat-line">${esc([r.linea, r.proveedor].filter(Boolean).join(' · '))}</div>` : ''}
        ${r.descripcion ? `<div class="cat-desc">${esc(r.descripcion)}</div>` : ''}
        ${r.peso_kg_m ? `<div class="cat-meta">Peso: ${num(r.peso_kg_m)} kg/m</div>` : ''}
        ${r.notas ? `<div class="cat-meta">${esc(r.notas)}</div>` : ''}
      </div>`;
    }).join('')
      : `<div class="card empty">${all.length ? 'No hay códigos con esos filtros.' : 'El catálogo está vacío. Tocá <b>+ Agregar código</b> para cargar el primero.'}</div>`;
  }

  let timer;
  el.oninput = (e) => {
    if (!e.target.matches('[data-q]')) return;
    clearTimeout(timer);
    timer = setTimeout(() => { f.texto = e.target.value.trim(); draw(); }, 150);
  };
  el.onchange = null;
  el.onclick = (e) => {
    if (e.target.closest('[data-to-carpetas]')) return volver();
    if (e.target.closest('[data-new]')) return edit(null);
    const u = e.target.closest('[data-uso]');
    if (u) { const k = u.dataset.uso; f.usos.has(k) ? f.usos.delete(k) : f.usos.add(k); fillFilters(); return draw(); }
    if (e.target.closest('[data-uso-clear]')) { f.usos.clear(); fillFilters(); return draw(); }
    const card = e.target.closest('[data-edit]');
    if (card) edit(all.find((r) => r.id === Number(card.dataset.edit)));
  };

  // ---------------------------------------------------------- formulario
  async function edit(r) {
    const lineas = [...new Set(all.map((x) => x.linea).filter(Boolean))].sort();
    const provs = [...new Set(all.map((x) => x.proveedor).filter(Boolean))].sort();
    const usosR = new Set(r?.usos || []);
    const res = await ctx.openForm({
      title: r ? `Código ${r.codigo}` : 'Agregar código al catálogo',
      wide: true,
      html: `
        <datalist id="dl-cat-linea">${lineas.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <datalist id="dl-cat-prov">${provs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        <div class="grid3">
          <label>Código de perfil <input name="codigo" class="cat-code-input" value="${esc(r?.codigo ?? '')}" placeholder="Ej: 6034" /></label>
          <label>Línea <input name="linea" list="dl-cat-linea" value="${esc(r?.linea ?? '')}" placeholder="Ej: Módena" /></label>
          <label>Proveedor <input name="proveedor" list="dl-cat-prov" value="${esc(r?.proveedor ?? '')}" /></label>
        </div>
        <div class="field-label">¿Para qué sirve? <small class="muted">(podés marcar varios)</small></div>
        <div class="uso-options">
          ${Object.keys(USOS).map((u) => `
            <label class="uso-option" style="--c:${USOS[u]}">
              <input type="checkbox" name="uso" value="${esc(u)}" ${usosR.has(u) ? 'checked' : ''} /><span>${esc(u)}</span>
            </label>`).join('')}
        </div>
        <label>Descripción <textarea name="descripcion" placeholder="Ej: marco perimetral para ventana corrediza de 2 hojas">${esc(r?.descripcion ?? '')}</textarea></label>
        <div class="grid2">
          <label>Peso (kg/m) <small class="muted">(opcional)</small> <input name="peso" inputmode="decimal" value="${r?.peso_kg_m ?? ''}" /></label>
          <label>Cómo figura en el stock <small class="muted">(separado por comas)</small> <input name="alias" value="${esc((r?.alias || []).join(', '))}" placeholder="Ej: 25x25, t50x25, u15x40" /></label>
          <label>Notas <input name="notas" value="${esc(r?.notas ?? '')}" /></label>
        </div>
        ${r ? '<p class="hint"><button type="button" class="btn small danger" data-cat-del>Borrar este código</button></p>' : ''}`,
      init(form) {
        form.onclick = async (e) => {
          if (!e.target.closest('[data-cat-del]')) return;
          if (!ctx.confirm(`¿Borrar el código ${r.codigo} del catálogo?`)) return;
          try { must(await sb.from('catalogo').delete().eq('id', r.id)); document.querySelector('#dlg-form').close(); ctx.toast('Código borrado'); load(); }
          catch (err) { ctx.toast(err.message); }
        };
      },
      async submit(form) {
        const data = {
          codigo: form.codigo.value.trim(),
          linea: form.linea.value.trim(),
          proveedor: form.proveedor.value.trim(),
          usos: [...form.querySelectorAll('[name=uso]:checked')].map((c) => c.value),
          descripcion: form.descripcion.value.trim(),
          peso_kg_m: form.peso.value.trim() ? ctx.num(form.peso.value) : null,
          notas: form.notas.value.trim(),
          alias: form.alias.value.split(',').map((x) => x.trim()).filter(Boolean),
        };
        if (!data.codigo) throw new Error('Poné el código de perfil.');
        const resp = r ? await sb.from('catalogo').update(data).eq('id', r.id)
                       : await sb.from('catalogo').insert({ ...data, catalogo_id: carpeta.id });
        if (resp.error?.code === '23505') throw new Error(`El código ${data.codigo} ya está en "${carpeta.nombre}".`);
        must(resp);
        ctx.toast(r ? 'Código actualizado' : 'Código agregado');
      },
    });
    if (res) load();
  }

  await load();
}

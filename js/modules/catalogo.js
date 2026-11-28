// CATÁLOGO de perfiles (Oficina): código bien resaltado + para qué sirve (usos).
// También muestra cuántas piezas de ese código hay en Stock.
export const USOS = {
  'marco': '#1f5f9e', 'hoja': '#1e8449', 'corrediza': '#7d3c98', 'de abrir': '#e67e22',
  'puerta': '#c0392b', 'ventana': '#009ee3', 'paño fijo': '#5d6d7e', 'premarco': '#2e4053',
  'contravidrio': '#16a085', 'travesaño': '#a04000', 'parante': '#6c3483', 'mosquitero': '#117a65',
  'tapajuntas': '#b9770e', 'umbral': '#784212', 'zócalo': '#4d5656', 'guía / riel': '#1a5276', 'acople': '#943126',
  'accesorio': '#7b7d7d', 'otro': '#95a5a6',
};

export async function render(el, ctx, { back } = {}) {
  const { sb, esc, must } = ctx;
  let all = [];
  let enStock = {};
  const f = { texto: '', usos: new Set(), linea: '' };

  const porCodigo = (a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true, sensitivity: 'base' });
  const usoTag = (u) => `<span class="uso-tag" style="background:${USOS[u] || USOS.otro}">${esc(u)}</span>`;
  const num = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

  el.innerHTML = `
    ${back || ctx.backLink}
    <div class="page-head">
      <h1>📘 Catálogo</h1>
      <button class="btn primary" data-new>+ Agregar código</button>
    </div>
    <div class="toolbar">
      <input type="search" class="cat-search" data-q placeholder="Buscar código, descripción, línea…" />
      <label class="inline">Línea <select data-linea></select></label>
      <span class="hint" data-count style="margin:0"></span>
    </div>
    <div class="chips-row uso-filter" data-usos></div>
    <div class="cat-grid" data-list></div>`;

  const q = (s) => el.querySelector(s);

  async function load() {
    const [cat, st] = await Promise.all([
      sb.from('catalogo').select('*').limit(5000),
      sb.from('stock').select('perfil, cantidad').limit(5000),
    ]);
    all = must(cat).sort(porCodigo);
    enStock = {};
    (st.data || []).forEach((r) => {
      const k = String(r.perfil).trim().toLowerCase();
      enStock[k] = (enStock[k] || 0) + Number(r.cantidad || 0);
    });
    fillFilters();
    draw();
  }

  function fillFilters() {
    const lineas = [...new Set(all.map((r) => r.linea).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    q('[data-linea]').innerHTML = '<option value="">Todas</option>' +
      lineas.map((x) => `<option ${x === f.linea ? 'selected' : ''}>${esc(x)}</option>`).join('');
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
      (!t || [r.codigo, r.descripcion, r.linea, r.proveedor, r.notas, (r.usos || []).join(' ')].join(' ').toLowerCase().includes(t)));
    q('[data-count]').textContent = all.length
      ? `${rows.length} de ${all.length} códigos` : '';
    q('[data-list]').innerHTML = rows.length ? rows.map((r) => {
      const stock = enStock[r.codigo.trim().toLowerCase()];
      return `
      <div class="cat-card" data-edit="${r.id}" title="Tocá para editar">
        <div class="cat-head">
          <span class="cat-code">${esc(r.codigo)}</span>
          ${stock ? `<span class="cat-stock" title="Piezas en Stock">📦 ${num(stock)} en stock</span>` : ''}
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
  el.onchange = (e) => {
    if (e.target.matches('[data-linea]')) { f.linea = e.target.value; draw(); }
  };
  el.onclick = (e) => {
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
        };
        if (!data.codigo) throw new Error('Poné el código de perfil.');
        const resp = r ? await sb.from('catalogo').update(data).eq('id', r.id)
                       : await sb.from('catalogo').insert(data);
        if (resp.error?.code === '23505') throw new Error(`El código ${data.codigo} ya está en el catálogo.`);
        must(resp);
        ctx.toast(r ? 'Código actualizado' : 'Código agregado');
      },
    });
    if (res) load();
  }

  await load();
}

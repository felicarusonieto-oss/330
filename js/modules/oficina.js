// OFICINA (solo felipe y andrea): carpetas "Tareas", "Stock" y "Catálogo".
export async function render(el, ctx, opts = {}) {
  const { sb } = ctx;
  const V = new URL(import.meta.url).search;
  const back = '<a href="#" class="back" data-module="oficina">← Oficina</a>';

  async function abrir(cual) {
    el.onclick = el.onchange = el.oninput = null;
    el.innerHTML = '<p class="hint">Cargando…</p>';
    if (cual === 'tareas') {
      const m = await import(`./tareas.js${V}`);
      return m.render(el, ctx, { area: 'oficina', titulo: 'Oficina · Tareas', back });
    }
    const m = await import(`./${cual === 'catalogo' ? 'catalogo' : 'stock'}.js${V}`);
    return m.render(el, ctx, { back });
  }

  if (opts.abrir) return abrir(opts.abrir);

  const [pend, mias, stock, cat, cats] = await Promise.all([
    sb.from('tareas').select('id', { count: 'exact', head: true }).eq('area', 'oficina').neq('estado', 'hecha'),
    sb.from('tareas').select('id', { count: 'exact', head: true }).eq('area', 'oficina').neq('estado', 'hecha').eq('asignado_a', ctx.me.id),
    sb.from('stock').select('cantidad'),
    sb.from('catalogo').select('id', { count: 'exact', head: true }),
    sb.from('catalogos').select('id', { count: 'exact', head: true }),
  ]);
  const piezas = (stock.data || []).reduce((a, r) => a + Number(r.cantidad || 0), 0);
  const folderIco = `<svg class="folder-ico" viewBox="0 0 24 24" width="52" height="52" aria-hidden="true">
    <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.38a1.5 1.5 0 0 1 1.06.44L11.5 7h8A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>`;

  el.innerHTML = `
    ${ctx.backLink}
    <div class="page-head"><h1>Oficina</h1></div>
    <div class="folders folders-big">
      <button class="folder" data-open="tareas">
        ${folderIco}
        <span class="folder-name">📋 Tareas</span>
        <span class="folder-total">${pend.count || 0} pendientes</span>
        <span class="folder-meta">${mias.count || 0} asignadas a vos</span>
      </button>
      <button class="folder" data-open="stock">
        ${folderIco}
        <span class="folder-name">📦 Stock</span>
        <span class="folder-total">${(stock.data || []).length} perfiles</span>
        <span class="folder-meta">${piezas.toLocaleString('es-AR')} piezas en total</span>
      </button>
      <button class="folder" data-open="catalogo">
        ${folderIco}
        <span class="folder-name">📘 Catálogo</span>
        <span class="folder-total">${cats.count || 0} ${cats.count === 1 ? 'catálogo' : 'catálogos'}</span>
        <span class="folder-meta">${cat.count || 0} códigos de perfil</span>
      </button>
    </div>`;

  el.onclick = (e) => {
    const b = e.target.closest('[data-open]');
    if (b) abrir(b.dataset.open);
  };
}

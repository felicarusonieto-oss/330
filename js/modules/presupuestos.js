// PRESUPUESTOS (solo Felipe y Andrea)
//  · Calcular: elegís línea, tipología, medidas y vidrio → perfiles a cortar (según el vidrio),
//    barras de 6 m, rezago, kilos, qué hay en stock y advertencias (vidrio / medidas máximas).
//  · Tipologías: la lista de perfiles de cada tipología, sacada del catálogo (se puede corregir).
import { claveStock } from './catalogo.js';

const GRUPOS = {
  corrediza: 'Corredizas', abrir: 'Ventanas de abrir', desplazable: 'Ventanas desplazables',
  puerta: 'Puertas de rebatir', vaiven: 'Puertas vaivén', pano_fijo: 'Paños fijos',
};
const TIPOS = { normal: '', premarco: 'premarco', mosquitero: 'mosquitero', opcional: 'opcional', contravidrio: 'contravidrio' };

// Vidrios: espesores disponibles
const CRUDO = [3, 4, 5, 6, 8, 10, 12, 15, 19];
const TEMPLADO = [5, 6, 8, 10, 12, 15, 19, 20];
const LAMINADO = ['3+3', '4+4', '5+5'];
const CAMARAS = [6, 9, 12, 15, 20];
const HOJA_DVH = ['3', '4', '5', '6', '8', '10', '3+3', '4+4', '5+5'];   // cada vidrio del DVH
const espesorDe = (v) => String(v).includes('+')
  ? String(v).split('+').reduce((a, x) => a + Number(x), 0) + 0.38   // laminado: + PVB
  : Number(v);
const kgVidrio = (v) => String(v).split('+').reduce((a, x) => a + Number(x), 0) * 2.5;   // kg/m² (vidrio 2,5 kg/m²/mm)

// Curvas del catálogo (corredizas, parante central, viento 80 kg/m²): alto máx (cm) según ancho (cm)
const CURVA_6035 = [[200, 255], [250, 247], [300, 240], [350, 236], [400, 235], [500, 234]];
const CURVA_6091 = [[200, 300], [250, 300], [300, 289], [350, 282], [400, 279], [500, 278]];
const interp = (curva, x) => {
  if (x <= curva[0][0]) return curva[0][1];
  for (let i = 1; i < curva.length; i++) {
    const [x0, y0] = curva[i - 1], [x1, y1] = curva[i];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return curva[curva.length - 1][1];
};

export async function render(el, ctx) {
  const { sb, esc, must } = ctx;
  const mm = (n) => `${Math.round(n).toLocaleString('es-AR')}`;
  const mm1 = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const kg = (n) => `${n.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg`;

  // ---------------------------------------------------------- datos
  const [cats, tips] = await Promise.all([
    sb.from('catalogos').select('id, nombre').order('nombre'),
    sb.from('presup_tipologias').select('*').order('orden'),
  ]);
  const tipologias = must(tips);
  const lineas = must(cats).filter((c) => tipologias.some((t) => t.catalogo_id === c.id));
  let lineaId = lineas[0]?.id ?? null;
  let vista = 'calcular';
  let perfilesCache = {};       // tipologia_id -> filas
  let pesos = {};               // código -> kg/m
  let descCat = {};             // código -> descripción en el catálogo
  let stock = [];               // filas de stock (perfil, medida, cantidad, acabado)
  let alojamientos = [];        // variantes de perfil según el espacio para el vidrio

  async function cargarLinea() {
    const ids = tipologias.filter((t) => t.catalogo_id === lineaId).map((t) => t.id);
    const [pf, cat, st, al] = await Promise.all([
      sb.from('presup_tipologia_perfiles').select('*').in('tipologia_id', ids.length ? ids : [0]).order('orden').limit(5000),
      sb.from('catalogo').select('codigo, descripcion, peso_kg_m, catalogo_id').limit(5000),
      sb.from('stock').select('perfil, medida, cantidad, acabado').limit(5000),
      sb.from('presup_alojamientos').select('*').eq('catalogo_id', lineaId).order('alojamiento'),
    ]);
    perfilesCache = {};
    must(pf).forEach((r) => (perfilesCache[r.tipologia_id] ||= []).push(r));
    pesos = {}; descCat = {};
    // Peso y descripción: primero los del catálogo de esta línea
    must(cat).sort((a, b) => (a.catalogo_id === lineaId ? 1 : 0) - (b.catalogo_id === lineaId ? 1 : 0))
      .forEach((c) => { if (c.peso_kg_m) pesos[c.codigo] = Number(c.peso_kg_m); descCat[c.codigo] = c.descripcion; });
    stock = st.data || [];
    alojamientos = (al.data || []).map((a) => ({ ...a, alojamiento: Number(a.alojamiento) }));
  }

  el.innerHTML = `
    ${ctx.backLink}
    <div class="page-head">
      <h1>📐 Presupuestos</h1>
      <div class="segmented" data-seg>
        <button data-v="calcular" class="on">Calcular</button>
        <button data-v="tipologias">Tipologías</button>
      </div>
    </div>
    <div class="toolbar">
      <label class="inline">Línea
        <select data-linea>${lineas.map((l) => `<option value="${l.id}">${esc(l.nombre)}</option>`).join('')}</select>
      </label>
    </div>
    <div data-body></div>`;
  const q = (s) => el.querySelector(s);

  if (!lineas.length) {
    q('[data-body]').innerHTML = '<div class="card empty">Todavía no hay tipologías cargadas.</div>';
    return;
  }

  // ---------------------------------------------------------- calcular
  const estado = { tipId: null, ancho: '', alto: '', unidades: 1, vidrio: 'crudo', esp: '4', lam: '3+3',
    dvh1: '4', cam: '9', dvh2: '4', premarco: true, mosquitero: true, opcionales: false,
    usarStock: true, acabado: '', disco: 4 };

  function opcionesTip() {
    const lista = tipologias.filter((t) => t.catalogo_id === lineaId);
    if (!lista.some((t) => t.id === estado.tipId)) estado.tipId = lista[0]?.id ?? null;
    return Object.entries(GRUPOS).map(([g, nom]) => {
      const de = lista.filter((t) => t.grupo === g);
      return de.length ? `<optgroup label="${esc(nom)}">${de.map((t) =>
        `<option value="${t.id}" ${t.id === estado.tipId ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('')}</optgroup>` : '';
    }).join('');
  }
  const sel = (arr, v, fmt = (x) => x) => arr.map((x) => `<option value="${x}" ${String(x) === String(v) ? 'selected' : ''}>${fmt(x)}</option>`).join('');

  function vidrioHtml() {
    const e = estado;
    if (e.vidrio === 'crudo') return `<label>Espesor <select data-k="esp">${sel(CRUDO, e.esp, (x) => `${x} mm`)}</select></label>`;
    if (e.vidrio === 'templado') return `<label>Espesor <select data-k="esp">${sel(TEMPLADO, e.esp, (x) => `${x} mm`)}</select></label>`;
    if (e.vidrio === 'laminado') return `<label>Laminado <select data-k="lam">${sel(LAMINADO, e.lam)}</select></label>`;
    return `<div class="dvh-row">
      <label>Vidrio 1 <select data-k="dvh1">${sel(HOJA_DVH, e.dvh1)}</select></label>
      <label>Cámara <select data-k="cam">${sel(CAMARAS, e.cam, (x) => `${x} mm`)}</select></label>
      <label>Vidrio 2 <select data-k="dvh2">${sel(HOJA_DVH, e.dvh2)}</select></label></div>`;
  }
  // Espesor total, peso por m² y texto del vidrio elegido
  function vidrio() {
    const e = estado;
    if (e.vidrio === 'dvh') {
      const esp = espesorDe(e.dvh1) + Number(e.cam) + espesorDe(e.dvh2);
      return { esp, simple: false, kgm2: kgVidrio(e.dvh1) + kgVidrio(e.dvh2), txt: `DVH ${e.dvh1} / ${e.cam} / ${e.dvh2} (${mm(esp)} mm)` };
    }
    if (e.vidrio === 'laminado') return { esp: espesorDe(e.lam), simple: true, kgm2: kgVidrio(e.lam), txt: `Laminado ${e.lam} (${mm1(espesorDe(e.lam))} mm)` };
    return { esp: Number(e.esp), simple: true, kgm2: kgVidrio(e.esp), txt: `${e.vidrio === 'templado' ? 'Templado' : 'Crudo'} ${e.esp} mm` };
  }

  function drawCalcular() {
    const t = tipologias.find((x) => x.id === estado.tipId);
    const filas = perfilesCache[estado.tipId] || [];
    const tiene = (tipo) => filas.some((r) => r.tipo === tipo);
    const acabados = [...new Set(stock.map((s) => (s.acabado || '').trim()).filter(Boolean))].sort();
    q('[data-body]').innerHTML = `
      <div class="card presu-form">
        <div class="grid2">
          <label>Tipología <select data-k="tipId">${opcionesTip()}</select></label>
          <div class="grid3">
            <label>Ancho (mm) <input data-k="ancho" inputmode="numeric" placeholder="Ej: 1500" value="${esc(estado.ancho)}" /></label>
            <label>Alto (mm) <input data-k="alto" inputmode="numeric" placeholder="Ej: 1100" value="${esc(estado.alto)}" /></label>
            <label>Unidades <input data-k="unidades" inputmode="numeric" value="${esc(estado.unidades)}" /></label>
          </div>
        </div>
        <div class="grid2">
          <div>
            <label>Vidrio
              <select data-k="vidrio">${sel(['crudo', 'templado', 'laminado', 'dvh'], estado.vidrio,
                (x) => ({ crudo: 'Crudo (float)', templado: 'Templado', laminado: 'Laminado', dvh: 'DVH (doble vidriado)' })[x])}</select>
            </label>
            <div data-vidrio>${vidrioHtml()}</div>
          </div>
          <div class="presu-checks">
            ${tiene('premarco') ? `<label class="check"><input type="checkbox" data-k="premarco" ${estado.premarco ? 'checked' : ''}/> Con premarco</label>` : ''}
            ${tiene('mosquitero') ? `<label class="check"><input type="checkbox" data-k="mosquitero" ${estado.mosquitero ? 'checked' : ''}/> Con mosquitero</label>` : ''}
            ${tiene('opcional') ? `<label class="check"><input type="checkbox" data-k="opcionales" ${estado.opcionales ? 'checked' : ''}/> Con travesaños opcionales</label>` : ''}
            <label class="check"><input type="checkbox" data-k="usarStock" ${estado.usarStock ? 'checked' : ''}/> Usar recortes del stock</label>
            <label>Acabado / color del stock
              <select data-k="acabado"><option value="">Cualquiera</option>${sel(acabados, estado.acabado)}</select></label>
            <label>Espesor del disco (mm) <input data-k="disco" inputmode="numeric" value="${esc(estado.disco)}" /></label>
          </div>
        </div>
        ${t?.notas ? `<p class="hint">${esc(t.notas)}</p>` : ''}
      </div>
      <div data-result></div>`;
    calcular();
  }

  // Fórmula del catálogo → mm. A = ancho, H = alto. "(2A/3)-12" también vale.
  function evalF(f, A, H) {
    const s = String(f || '').replace(/\s/g, '').replace(/(\d)([AH])/g, '$1*$2')
      .replace(/A/g, `(${A})`).replace(/H/g, `(${H})`);
    if (!s || !/^[0-9+\-*/().]+$/.test(s)) return null;
    try { const v = Function(`"use strict";return (${s})`)(); return Number.isFinite(v) ? Math.round(v) : null; }
    catch { return null; }
  }

  // Corte en barras: "mejor lugar" (best-fit decreciente), primero en recortes del stock
  function cortar(piezas, stockPiezas, barra, disco) {
    const bins = stockPiezas.map((s) => ({ ...s, libre: s.largo, cortes: [], stock: true }));
    piezas.sort((a, b) => b - a).forEach((p) => {
      const need = p + disco;
      let mejor = null;
      bins.forEach((b) => { if (b.libre >= need - (b.cortes.length ? 0 : disco) && (!mejor || b.libre < mejor.libre)) mejor = b; });
      if (!mejor) { mejor = { largo: barra, libre: barra, cortes: [], stock: false }; bins.push(mejor); }
      mejor.cortes.push(p);
      mejor.libre -= need;
    });
    const usados = bins.filter((b) => b.cortes.length);
    usados.forEach((b) => { b.libre = Math.max(0, b.libre); });
    return { nuevas: usados.filter((b) => !b.stock), deStock: usados.filter((b) => b.stock) };
  }

  function calcular() {
    const box = q('[data-result]');
    const t = tipologias.find((x) => x.id === estado.tipId);
    const A = Number(String(estado.ancho).replace(',', '.')), H = Number(String(estado.alto).replace(',', '.'));
    const U = Math.max(1, parseInt(estado.unidades, 10) || 1);
    if (!t || !A || !H) { box.innerHTML = '<div class="card empty">Poné el ancho y el alto en milímetros.</div>'; return; }

    const v = vidrio();
    const avisos = [];     // { nivel: 'error' | 'warn' | 'info', txt }
    const aviso = (nivel, txt) => avisos.push({ nivel, txt });

    // --- vidrio → qué perfil va según su alojamiento (espacio para el vidrio)
    //     Entra si quedan al menos 2 mm para sellar. Vidrio simple: siempre burlete.
    const SELLADO = 2;
    const BURLETES = [['B29', 2], ['B30', 3], ['B31', 5]];   // cuña: espesor + 0,5 de compresión
    const usados = {};   // perfil elegido -> { aloj, hueco, base, notas }
    let noEntra = [];
    const perfilPara = (r) => {
      const ops = alojamientos.filter((a) => a.base === r.perfil).sort((a, b) => a.alojamiento - b.alojamiento);
      if (!ops.length) return r.perfil;                  // no depende del vidrio
      const ok = ops.find((a) => a.alojamiento - v.esp >= SELLADO);
      if (!ok) { noEntra.push(`${r.perfil} (máx. ${mm1(ops[ops.length - 1].alojamiento)} mm)`); return ops[ops.length - 1].perfil; }
      usados[ok.perfil] = { aloj: Number(ok.alojamiento), hueco: ok.alojamiento - v.esp, base: r.perfil, notas: ok.notas };
      return ok.perfil;
    };

    const filas = (perfilesCache[t.id] || []).filter((r) => r.tipo === 'normal' || r.tipo === 'contravidrio'
      || (r.tipo === 'premarco' && estado.premarco) || (r.tipo === 'mosquitero' && estado.mosquitero)
      || (r.tipo === 'opcional' && estado.opcionales));

    // Medidas de referencia para los contravidrios ("se replantea"): las de la hoja o del paño
    const ref = (re) => filas.find((r) => re.test(r.descripcion) && r.formula !== '*');
    const refV = ref(/^jambas (hoja|paño fijo)/i) || ref(/^jambas marco/i);
    const refH = ref(/^(zócalo y cabezal|cabezal)( de)? hoja|^umbral y dintel paño fijo/i) || ref(/^(umbral y dintel|dintel) marco/i);

    const cortes = [];   // { perfil, desc, largo, cant, corte, aprox }
    filas.forEach((r) => {
      const perfil = perfilPara(r);
      if (r.formula.trim() === '*') {
        const lv = evalF(refV?.formula || 'H', A, H), lh = evalF(refH?.formula || 'A', A, H);
        cortes.push({ perfil, desc: `${r.descripcion} (verticales)`, largo: lv, cant: (r.cantidad / 2) * U, corte: r.corte, aprox: true });
        cortes.push({ perfil, desc: `${r.descripcion} (horizontales)`, largo: lh, cant: (r.cantidad / 2) * U, corte: r.corte, aprox: true });
      } else {
        cortes.push({ perfil, desc: r.descripcion, largo: evalF(r.formula, A, H), cant: r.cantidad * U, corte: r.corte, formula: r.formula });
      }
    });
    if (noEntra.length) aviso('error', `El vidrio ${v.txt} no entra: necesita ${mm1(v.esp + SELLADO)} mm de alojamiento (vidrio + 2 mm de sellado) y no alcanza en ${[...new Set(noEntra)].join(', ')}.`);
    // Un aviso por cada alojamiento usado: hueco, sellado y burlete
    const porAloj = {};
    Object.entries(usados).forEach(([p, u]) => { (porAloj[u.aloj] ||= { ...u, perfiles: [] }).perfiles.push(p); });
    Object.values(porAloj).forEach((u) => {
      const libre = u.hueco - SELLADO;
      const corrediza = t.grupo === 'corrediza' && !/contravidrio/i.test(u.notas);
      const b = corrediza ? ['U B60'] : [...BURLETES].reverse().find(([, e]) => e <= u.hueco);
      let txt = `${u.perfiles.join(', ')} (alojamiento ${mm1(u.aloj)} mm): vidrio de ${mm1(v.esp)} mm, quedan ${mm1(u.hueco)} mm → 2 mm de sellado`;
      if (v.simple) txt += ` + burlete ${b[0]} (el vidrio simple lleva burlete siempre).`;
      else txt += libre >= 1.5 ? ` y sobran ${mm1(libre)} mm: puede llevar burlete ${b[0]}.` : '.';
      aviso('info', txt);
      if (/no hay/i.test(u.notas)) aviso('warn', `${u.perfiles.join(', ')}: ${u.notas}.`);
    });
    const malos = cortes.filter((c) => !c.largo || c.largo <= 0);
    if (malos.length) aviso('error', `Las medidas no alcanzan para: ${[...new Set(malos.map((c) => c.desc))].join(', ')}.`);

    // --- medidas máximas según el catálogo
    const hojaA = A / (t.hojas || 1);
    if (t.grupo === 'corrediza') {
      const maxNormal = interp(CURVA_6035, A / 10) * 10, maxRef = interp(CURVA_6091, A / 10) * 10;
      if (H > maxRef) aviso('error', `Alto ${mm(H)} mm: supera lo que permite la línea para ${mm(A)} mm de ancho, aun con parante reforzado 6091 (máx. ≈ ${mm(maxRef)} mm, viento 80 kg/m²).`);
      else if (H > maxNormal) aviso('warn', `Alto ${mm(H)} mm: con parante central 6035 el máximo es ≈ ${mm(maxNormal)} mm para este ancho. Usá el parante reforzado 6091 (hasta ≈ ${mm(maxRef)} mm).`);
      const pesoHoja = (hojaA / 1000) * (H / 1000) * v.kgm2;
      if (pesoHoja > 180) aviso('error', `Cada hoja pesa ≈ ${kg(pesoHoja)} de vidrio: supera el máximo de 180 kg aun con ruedas dobles.`);
      else if (pesoHoja > 90) aviso('warn', `Cada hoja pesa ≈ ${kg(pesoHoja)} de vidrio: lleva ruedas dobles R47 (las simples R46 aguantan 90 kg).`);
      if (hojaA > 1000 && H > 2000) aviso('info', 'Hoja de más de 1000 mm de ancho y 2000 mm de alto: el catálogo recomienda zócalo y cabezal 6062 (simple) o 6074 (DVH).');
    }
    if (t.grupo === 'abrir') {
      if (hojaA > 1200) aviso('error', `Cada hoja mide ${mm(hojaA)} mm de ancho: el máximo para ventana de abrir es 1200 mm.`);
      const maxH = hojaA <= 700 ? 2400 : 2400 - 2 * (hojaA - 700);
      const minH = hojaA <= 800 ? 600 : 600 + (hojaA - 800);
      if (H > maxH) aviso('error', `Alto ${mm(H)} mm: para una hoja de ${mm(hojaA)} mm el máximo es ${mm(maxH)} mm.`);
      if (H < minH) aviso('error', `Alto ${mm(H)} mm: para una hoja de ${mm(hojaA)} mm el mínimo es ${mm(minH)} mm.`);
      aviso('info', `Bisagras: ${H <= 1600 ? '2' : '3'} × ${hojaA <= 1000 ? 'H61' : 'H62'} por hoja.`);
    }
    if (t.grupo === 'puerta' || t.grupo === 'vaiven') {
      if (hojaA > 1400) aviso('error', `Cada hoja mide ${mm(hojaA)} mm de ancho: el máximo es 1400 mm.`);
      const maxH = hojaA <= 1000 ? 2800 : 2800 - 2 * (hojaA - 1000);
      if (H > maxH) aviso('error', `Alto ${mm(H)} mm: para una hoja de ${mm(hojaA)} mm el máximo es ${mm(maxH)} mm.`);
      if (t.grupo === 'puerta') aviso('info', `Bisagras: 3 × ${hojaA <= 1000 ? 'H61 (o H103)' : 'H62 (o H104)'} por hoja.`);
      else aviso('info', 'Puerta vaivén: el peso máximo depende de la caja de piso.');
    }
    if (t.grupo === 'desplazable') {
      if (H > 2000 || A > 2200) aviso('error', 'Ventana desplazable: máximo 2000 mm de alto y 2200 mm de ancho (con tijera President 730A).');
      else if (H > 1300 || A > 1800) aviso('warn', 'Más de 1300 mm de alto o 1800 mm de ancho: lleva tijera President 730A (abre solo 15º).');
      else aviso('info', `Tijera: ${H <= 750 && A <= 1900 ? 'Senator 250' : H <= 1100 ? 'Senator 400' : 'Senator 550'}${A > 1200 ? ' + limitador de apertura' : ''}.`);
    }
    if (t.grupo === 'pano_fijo' && (A / 1000) * (H / 1000) * v.kgm2 > 150) {
      aviso('warn', `El vidrio pesa ≈ ${kg((A / 1000) * (H / 1000) * v.kgm2)}: verificá el espesor según el viento de la zona.`);
    }

    // --- barras de 6 m por perfil
    const BARRA = 6000, disco = Math.max(0, Number(estado.disco) || 0);
    const porPerfil = {};
    cortes.filter((c) => c.largo > 0).forEach((c) => {
      const p = (porPerfil[c.perfil] ||= { perfil: c.perfil, items: [], piezas: [] });
      p.items.push(c);
      for (let i = 0; i < c.cant; i++) p.piezas.push(c.largo);
    });
    const largas = cortes.filter((c) => c.largo > BARRA);
    if (largas.length) aviso('error', `Hay cortes de más de 6 m (${[...new Set(largas.map((c) => c.desc))].join(', ')}): no salen de una barra.`);

    const acab = estado.acabado.toLowerCase();
    let totKg = 0, totBarras = 0, totStock = 0, totRezago = 0;
    const res = Object.values(porPerfil).map((p) => {
      const st = stock.filter((s) => claveStock(s.perfil) === claveStock(p.perfil)
        && (!acab || (s.acabado || '').toLowerCase().includes(acab)));
      const stPiezas = [];
      st.forEach((s) => {
        const largo = parseFloat(String(s.medida).replace(',', '.'));
        if (largo > 0) for (let i = 0; i < Math.max(1, Math.round(Number(s.cantidad) || 1)); i++) stPiezas.push({ largo, acabado: s.acabado || '' });
      });
      const { nuevas, deStock } = cortar(p.piezas.filter((x) => x <= BARRA), estado.usarStock ? stPiezas : [], BARRA, disco);
      const metros = p.piezas.reduce((a, x) => a + x, 0) / 1000;
      const kgm = pesos[p.perfil] || 0;
      const rezago = nuevas.reduce((a, b) => a + b.libre, 0);
      totKg += metros * kgm; totBarras += nuevas.length; totStock += deStock.length; totRezago += rezago;
      return { ...p, nuevas, deStock, metros, kgm, rezago, stPiezas, kgBarras: nuevas.length * 6 * kgm };
    }).sort((a, b) => a.perfil.localeCompare(b.perfil, 'es', { numeric: true }));
    const kgBarras = res.reduce((a, r) => a + r.kgBarras, 0);

    const iconos = { error: '⛔', warn: '⚠️', info: 'ℹ️' };
    box.innerHTML = `
      ${avisos.length ? `<div class="presu-avisos">${avisos.map((a) =>
        `<div class="presu-aviso ${a.nivel}">${iconos[a.nivel]} ${esc(a.txt)}</div>`).join('')}</div>` : ''}
      <div class="stats presu-stats">
        <div class="stat"><span>${esc(t.nombre)}</span><b>${mm(A)} × ${mm(H)}</b><small>${U} ${U === 1 ? 'unidad' : 'unidades'} · ${esc(v.txt)}</small></div>
        <div class="stat"><span>Barras de 6 m a comprar</span><b>${totBarras}</b><small>${kg(kgBarras)}</small></div>
        <div class="stat"><span>Recortes del stock</span><b>${totStock}</b><small>${estado.usarStock ? 'piezas que se aprovechan' : 'no se usa el stock'}</small></div>
        <div class="stat"><span>Rezago</span><b>${mm(totRezago)} mm</b><small>sobrante de las barras nuevas</small></div>
        <div class="stat"><span>Aluminio que queda en la abertura</span><b>${kg(totKg)}</b></div>
      </div>
      <div class="card">
        <table class="table presu-table">
          <thead><tr><th>Perfil</th><th>Cortes</th><th class="num">Barras 6 m</th><th>Del stock</th><th>Rezago</th><th class="num">Kg</th></tr></thead>
          <tbody>${res.map((r) => `
            <tr>
              <td><b class="presu-code">${esc(r.perfil)}</b><br><small class="muted">${esc(descCat[r.perfil] || '')}</small></td>
              <td>${r.items.map((c) => `<div class="presu-corte">${c.cant} × <b>${mm(c.largo)}</b> <small class="muted">${esc(c.desc)}${c.formula ? ` · ${esc(c.formula)}` : ''} · ${esc(c.corte)}${c.aprox ? ' · aprox., se replantea' : ''}</small></div>`).join('')}</td>
              <td class="num"><b>${r.nuevas.length}</b></td>
              <td>${r.deStock.length ? r.deStock.map((b) => `<span class="chip">${mm(b.largo)}${b.acabado ? ` ${esc(b.acabado)}` : ''}</span>`).join(' ')
                : r.stPiezas.length ? `<small class="muted">${r.stPiezas.length} en stock, ninguno sirve</small>` : '<small class="muted">No hay</small>'}</td>
              <td>${r.nuevas.length ? r.nuevas.map((b) => `<small>${mm(b.libre)}</small>`).join(' · ') : '<small class="muted">—</small>'}</td>
              <td class="num">${r.kgm ? kg(r.metros * r.kgm) : '<small class="muted">sin peso</small>'}</td>
            </tr>`).join('')}</tbody>
        </table>
      </div>
      <p class="hint">Barras de 6 m, ${disco} mm de disco por corte. "Del stock" son recortes con la medida del stock que alcanzan para algún corte${estado.acabado ? ` (acabado ${esc(estado.acabado)})` : ''}. Los contravidrios son aproximados: se replantean con la abertura armada.</p>`;
  }

  // ---------------------------------------------------------- tipologías (ver y corregir)
  let abierta = null;
  function drawTipologias() {
    const lista = tipologias.filter((t) => t.catalogo_id === lineaId);
    q('[data-body]').innerHTML = Object.entries(GRUPOS).map(([g, nom]) => {
      const de = lista.filter((t) => t.grupo === g);
      if (!de.length) return '';
      return `<h3 class="presu-grupo">${esc(nom)}</h3>` + de.map((t) => {
        const filas = perfilesCache[t.id] || [];
        const open = abierta === t.id;
        return `<div class="card presu-tip">
          <button class="presu-tip-head" data-abrir="${t.id}"><b>${esc(t.nombre)}</b> <small class="muted">${esc(t.codigo)} · ${filas.length} perfiles</small> <span>${open ? '▲' : '▼'}</span></button>
          ${open ? `
          <table class="table presu-table">
            <thead><tr><th class="num">Cant.</th><th>Perfil</th><th>Según el vidrio</th><th>Descripción</th><th>Medida</th><th>Corte</th><th></th><th></th></tr></thead>
            <tbody>${filas.map((r) => `<tr>
              <td class="num"><b>${r.cantidad}</b></td><td><b class="presu-code">${esc(r.perfil)}</b></td>
              <td>${variantes(r.perfil)}</td>
              <td>${esc(r.descripcion)}</td><td>${esc(r.formula)}</td><td>${esc(r.corte)}</td>
              <td>${TIPOS[r.tipo] ? `<span class="tag">${TIPOS[r.tipo]}</span>` : ''}</td>
              <td class="actions"><button class="btn small" data-edit-fila="${r.id}">Editar</button></td></tr>`).join('')}</tbody>
          </table>
          <button class="btn small" data-nueva-fila="${t.id}">+ Agregar perfil</button>` : ''}
        </div>`;
      }).join('');
    }).join('') + alojHtml() + '<p class="hint">A = ancho, H = alto (en mm). "*" = se replantea en la abertura armada. Si un perfil o una medida no coincide con lo que usan en el taller, corregilo acá y la calculadora lo toma.</p>';
  }

  // Variantes de un perfil según el vidrio (espacio para el vidrio en mm)
  const variantes = (perfil) => {
    const ops = alojamientos.filter((a) => a.base === perfil);
    return ops.length ? ops.map((a) => `<span class="chip">${esc(a.perfil)} · ${mm1(a.alojamiento)} mm</span>`).join(' ') : '<span class="muted">—</span>';
  };
  function alojHtml() {
    const bases = [...new Set(alojamientos.map((a) => a.base))];
    return `<h3 class="presu-grupo">Espacio para el vidrio</h3>
      <div class="card">
        <p class="hint">El vidrio entra si quedan al menos 2 mm para sellar (vidrio + 2 mm ≤ espacio). Se usa el perfil más chico donde entra.</p>
        <table class="table presu-table">
          <thead><tr><th>En la tipología</th><th>Perfil que se usa</th><th class="num">Espacio</th><th class="num">Vidrio hasta</th><th>Nota</th><th></th></tr></thead>
          <tbody>${bases.map((b) => alojamientos.filter((a) => a.base === b).map((a, i) => `<tr>
            <td>${i ? '' : `<b class="presu-code">${esc(b)}</b>`}</td><td><b>${esc(a.perfil)}</b></td>
            <td class="num">${mm1(a.alojamiento)} mm</td><td class="num">${mm1(a.alojamiento - 2)} mm</td>
            <td><small class="muted">${esc(a.notas)}</small></td>
            <td class="actions"><button class="btn small" data-edit-aloj="${a.id}">Editar</button></td></tr>`).join('')).join('')}</tbody>
        </table>
        <button class="btn small" data-nuevo-aloj>+ Agregar</button>
      </div>`;
  }
  async function editarAloj(a) {
    const ok = await ctx.openForm({
      title: a ? `Espacio para vidrio · ${a.perfil}` : 'Agregar espacio para vidrio',
      html: `
        <div class="grid3">
          <label>Perfil en la tipología <input name="base" value="${esc(a?.base ?? '')}" placeholder="Ej: 6035" /></label>
          <label>Perfil que se usa <input name="perfil" value="${esc(a?.perfil ?? '')}" placeholder="Ej: 6072" /></label>
          <label>Espacio (mm) <input name="alojamiento" inputmode="decimal" value="${a ? a.alojamiento : ''}" /></label>
        </div>
        <label>Nota <input name="notas" value="${esc(a?.notas ?? '')}" /></label>
        ${a ? '<button type="button" class="btn small danger" data-borrar-aloj>Borrar</button>' : ''}`,
      init(f) {
        f.querySelector('[data-borrar-aloj]')?.addEventListener('click', async () => {
          if (!ctx.confirm(`¿Borrar ${a.perfil} (${mm1(a.alojamiento)} mm) de las variantes de ${a.base}?`)) return;
          try { must(await sb.from('presup_alojamientos').delete().eq('id', a.id)); document.querySelector('#dlg-form').close(); ctx.toast('Borrado'); await cargarLinea(); draw(); }
          catch (err) { ctx.toast(err.message); }
        });
      },
      async submit(f) {
        const data = { base: f.base.value.trim(), perfil: f.perfil.value.trim(),
          alojamiento: Number(f.alojamiento.value.replace(',', '.')), notas: f.notas.value.trim() };
        if (!data.base || !data.perfil) throw new Error('Poné los dos códigos de perfil.');
        if (!(data.alojamiento > 0)) throw new Error('Poné el espacio para el vidrio en mm.');
        if (a) must(await sb.from('presup_alojamientos').update(data).eq('id', a.id));
        else must(await sb.from('presup_alojamientos').insert({ ...data, catalogo_id: lineaId }));
        ctx.toast('Guardado');
      },
    });
    if (ok) { await cargarLinea(); draw(); }
  }

  async function editarFila(r, tipId) {
    const ok = await ctx.openForm({
      title: r ? `Editar perfil ${r.perfil}` : 'Agregar perfil a la tipología',
      html: `
        <div class="grid3">
          <label>Cantidad <input name="cantidad" inputmode="numeric" value="${r?.cantidad ?? 1}" /></label>
          <label>Perfil <input name="perfil" value="${esc(r?.perfil ?? '')}" /></label>
        </div>
        <label>Descripción <input name="descripcion" value="${esc(r?.descripcion ?? '')}" /></label>
        <div class="grid3">
          <label>Medida <input name="formula" value="${esc(r?.formula ?? '')}" placeholder="Ej: (A/2)-14 · H-86 · *" /></label>
          <label>Corte <input name="corte" value="${esc(r?.corte ?? '90-90')}" /></label>
          <label>Tipo <select name="tipo">${Object.keys(TIPOS).map((k) => `<option value="${k}" ${k === (r?.tipo ?? 'normal') ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
        </div>
        ${r ? '<button type="button" class="btn small danger" data-borrar-fila>Borrar este perfil</button>' : ''}`,
      init(f) {
        f.querySelector('[data-borrar-fila]')?.addEventListener('click', async () => {
          if (!ctx.confirm(`¿Borrar el perfil ${r.perfil} (${r.descripcion}) de esta tipología?`)) return;
          try { must(await sb.from('presup_tipologia_perfiles').delete().eq('id', r.id)); document.querySelector('#dlg-form').close(); ctx.toast('Perfil borrado'); await cargarLinea(); draw(); }
          catch (err) { ctx.toast(err.message); }
        });
      },
      async submit(f) {
        const data = {
          cantidad: parseInt(f.cantidad.value, 10), perfil: f.perfil.value.trim(),
          descripcion: f.descripcion.value.trim(), formula: f.formula.value.trim(), corte: f.corte.value.trim(), tipo: f.tipo.value,
        };
        if (!data.cantidad || data.cantidad < 1) throw new Error('Poné la cantidad.');
        if (!data.perfil) throw new Error('Poné el código del perfil.');
        if (data.formula !== '*' && evalF(data.formula, 1000, 1000) === null) throw new Error('La medida no se entiende. Usá A (ancho) y H (alto), ej: (A/2)-14');
        if (r) must(await sb.from('presup_tipologia_perfiles').update(data).eq('id', r.id));
        else must(await sb.from('presup_tipologia_perfiles').insert({ ...data, tipologia_id: tipId, orden: 999 }));
        ctx.toast('Guardado');
      },
    });
    if (ok) { await cargarLinea(); draw(); }
  }

  // ---------------------------------------------------------- eventos
  function draw() { vista === 'calcular' ? drawCalcular() : drawTipologias(); }

  el.oninput = (e) => {
    const k = e.target.dataset.k;
    if (!k || e.target.type === 'checkbox' || e.target.tagName === 'SELECT') return;
    estado[k] = e.target.value;
    calcular();
  };
  el.onchange = async (e) => {
    if (e.target.matches('[data-linea]')) { lineaId = Number(e.target.value); await cargarLinea(); return draw(); }
    const k = e.target.dataset.k;
    if (!k) return;
    estado[k] = e.target.type === 'checkbox' ? e.target.checked : k === 'tipId' ? Number(e.target.value) : e.target.value;
    if (k === 'vidrio') {
      if (estado.vidrio === 'crudo' && !CRUDO.includes(Number(estado.esp))) estado.esp = '4';
      if (estado.vidrio === 'templado' && !TEMPLADO.includes(Number(estado.esp))) estado.esp = '6';
      q('[data-vidrio]').innerHTML = vidrioHtml();
    }
    if (k === 'tipId') return drawCalcular();   // cambian las opciones (mosquitero, premarco…)
    calcular();
  };
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.closest('[data-seg]')) {
      vista = b.dataset.v;
      b.closest('[data-seg]').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      return draw();
    }
    if (b.dataset.abrir) { const id = Number(b.dataset.abrir); abierta = abierta === id ? null : id; return drawTipologias(); }
    if (b.dataset.editFila) {
      const r = Object.values(perfilesCache).flat().find((x) => x.id === Number(b.dataset.editFila));
      return editarFila(r, r.tipologia_id);
    }
    if (b.dataset.nuevaFila) return editarFila(null, Number(b.dataset.nuevaFila));
    if (b.dataset.editAloj) return editarAloj(alojamientos.find((a) => a.id === Number(b.dataset.editAloj)));
    if (b.dataset.nuevoAloj !== undefined) return editarAloj(null);
  };

  await cargarLinea();
  draw();
}

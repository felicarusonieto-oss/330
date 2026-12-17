import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
// config.js se pide con la misma versión que app.js para que tampoco quede en caché
const { SUPABASE_URL, SUPABASE_ANON_KEY, EMAIL_DOMAIN } =
  await import('./config.js' + new URL(import.meta.url).search);

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let me = null;      // perfil del usuario logueado
let users = [];     // cache de usuarios (admin)

// ---------------------------------------------------------------- utilidades
const toEmail = (username) => `${username.trim().toLowerCase()}@${EMAIL_DOMAIN}`;

function setMsg(form, text, type = 'error') {
  const el = $('[data-msg]', form);
  el.textContent = text || '';
  el.className = `msg ${text ? type : ''}`;
}

function busy(form, on) {
  $$('button', form).forEach((b) => (b.disabled = on));
}

function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), 3000);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function friendlyError(err) {
  const m = err?.message || String(err);
  if (/invalid login credentials/i.test(m)) return 'Usuario o contraseña incorrectos.';
  if (/banned/i.test(m)) return 'El usuario está desactivado. Consultá con el administrador.';
  if (/failed to fetch/i.test(m)) return 'No se pudo conectar con el servidor.';
  return m;
}

function checkNewPassword(form) {
  const p1 = form.password.value;
  const p2 = form.password2.value;
  if (p1.length < 6) return 'La contraseña debe tener al menos 6 caracteres.';
  if (p1 !== p2) return 'Las contraseñas no coinciden.';
  return null;
}

// ---------------------------------------------------------------- navegación
function showAuth(viewId) {
  $('#app-screen').classList.add('hidden');
  $('#auth-screen').classList.remove('hidden');
  $$('.auth-view').forEach((v) => v.classList.toggle('hidden', v.id !== viewId));
  $$('.auth-view').forEach((v) => setMsg(v, ''));
  $(`#${viewId} input`)?.focus();
}

function showApp() {
  $('#auth-screen').classList.add('hidden');
  $('#app-screen').classList.remove('hidden');
  const isAdmin = me.role === 'admin';
  $$('.admin-only').forEach((el) => el.classList.toggle('hidden', !isAdmin));
  // Compras y Ventas: solo usuarios con acceso comercial (felipe y andrea)
  $$('.comercial-only').forEach((el) => el.classList.toggle('hidden', !me.acceso_comercial));
  // Oficina (tareas y stock): solo usuarios con acceso a Oficina (felipe y andrea)
  $$('.oficina-only').forEach((el) => el.classList.toggle('hidden', !me.acceso_oficina));
  // Cuadrados solo para ciertos usuarios (ej. Tareas pendientes Felipe: felipe y andrea)
  $$('.solo-usuarios').forEach((el) => el.classList.toggle('hidden', !el.dataset.usuarios.split(',').includes(me.username)));
  $('#current-user').innerHTML =
    `<b>${escapeHtml(me.full_name || me.username)}</b><br><small>${isAdmin ? 'Administrador' : 'Usuario'}</small>`;
  toggleSettings(false);
  showPage('home');
  if (isAdmin) refreshResetCount();
  refreshUnseen();
  refreshReminders();   // número de recordatorios sin leer (cuadrado e ícono)
}

function toggleSettings(open) {
  const menu = $('#settings-menu');
  const show = open ?? menu.classList.contains('hidden');
  menu.classList.toggle('hidden', !show);
  $('#btn-settings').setAttribute('aria-expanded', String(show));
}

async function refreshResetCount() {
  const { count } = await sb.from('password_reset_requests')
    .select('id', { count: 'exact', head: true }).is('resolved_at', null);
  setResetBadge(count || 0);
}

function setResetBadge(n) {
  $('#reset-badge').textContent = n;
  $('#reset-badge').classList.toggle('hidden', n === 0);
  $('#gear-badge').classList.toggle('hidden', n === 0);
  $('#tile-badge').textContent = n;
  $('#tile-badge').classList.toggle('hidden', n === 0);
}

function showPage(name) {
  // Modo simple (ej. Sergio): en vez del inicio con cuadrados, su pantalla de íconos grandes
  if (name === 'home' && me?.modo_simple) return openModule('simple');
  toggleSettings(false);
  if (name === 'users' && me?.role !== 'admin') name = 'home'; // solo administradores
  $$('.page').forEach((p) => p.classList.toggle('hidden', p.id !== `page-${name}`));
  $$('#menu a').forEach((a) => a.classList.toggle('active', a.dataset.page === name));
  if (name === 'home' && me) { refreshTaskBadges(); refreshLateAlert(); refreshAdminNotices(); refreshReminders(); }
  if (name === 'users') loadUsers();
  if (name === 'my-password') { $('#my-password-form').reset(); setMsg($('#my-password-form'), ''); }
}

// ---------------------------------------------------------------- módulos
// Cada módulo vive en js/modules/<archivo>.js y exporta render(contenedor, ctx, opciones)
const V = new URL(import.meta.url).search;
const MODULES = {
  ventas:           { file: 'ventas',      comercial: true },
  compras:          { file: 'compras',     comercial: true },
  presupuestos:     { file: 'presupuestos', comercial: true },
  monotributo:      { file: 'monotributo', admin: true },
  gastos:           { file: 'gastos',      admin: true },
  'tareas-taller':  { file: 'tareas',      opts: { area: 'taller' } },
  oficina:          { file: 'oficina',     oficina: true },
  'tareas-oficina': { file: 'oficina',     oficina: true, opts: { abrir: 'tareas' } },
  recordatorios:    { file: 'recordatorios' },
  'pendientes-felipe': { file: 'pendientes', opts: { persona: 'felipe' }, usuarios: ['felipe', 'andrea'] },
  simple:           { file: 'simple' },
};

async function openModule(name) {
  const mod = MODULES[name];
  if (!mod || (mod.admin && me?.role !== 'admin') || (mod.comercial && !me?.acceso_comercial)
      || (mod.oficina && !me?.acceso_oficina)
      || (mod.usuarios && !mod.usuarios.includes(me?.username))) return showPage('home');
  showPage('module');
  const el = $('#page-module');
  el.onclick = el.onchange = el.oninput = null; // limpia eventos del módulo anterior
  el.innerHTML = '<p class="hint">Cargando…</p>';
  try {
    const m = await import(`./modules/${mod.file}.js${V}`);
    await m.render(el, ctx, mod.opts || {});
  } catch (e) {
    el.innerHTML = `${ctx.backLink}<div class="card"><p class="msg error">${escapeHtml(friendlyError(e))}</p></div>`;
  }
}

async function refreshTaskBadges() {
  for (const area of ['taller', 'oficina']) {
    const { count } = await sb.from('tareas').select('id', { count: 'exact', head: true })
      .eq('area', area).eq('asignado_a', me.id).neq('estado', 'hecha');
    const b = $(`#badge-tareas-${area}`);
    b.textContent = count || 0;
    b.classList.toggle('hidden', !count);
  }
  // Tareas pendientes de Felipe (todas las áreas que cada uno puede ver)
  if (!ctx.usersBasic.length) await ctx.loadUsersBasic();
  const felipe = ctx.usersBasic.find((u) => u.username === 'felipe');
  const bf = $('#badge-pendientes-felipe');
  if (felipe && bf) {
    const { count } = await sb.from('tareas').select('id', { count: 'exact', head: true })
      .eq('asignado_a', felipe.id).neq('estado', 'hecha');
    bf.textContent = count || 0;
    bf.classList.toggle('hidden', !count);
  }
}

// --- Tareas: "La vi" obligatorio y alerta de demoras para el admin
const DEMORA_MS = 2 * 60 * 60 * 1000;
const AREA = { taller: 'Taller', oficina: 'Oficina' };
function hace(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

async function refreshUnseen() {
  if (!me || me.modo_simple) return;   // el modo simple lo muestra en su propia pantalla
  const { data } = await sb.from('tareas')
    .select('id, area, titulo, descripcion, creado_por, asignada_at, foto_path, audio_path')
    .eq('asignado_a', me.id).is('visto_at', null).neq('estado', 'hecha')
    .order('asignada_at');
  const dlg = $('#dlg-unseen');
  if (!data?.length) { if (dlg.open) dlg.close(); return; }
  if (!ctx.usersBasic.length) await ctx.loadUsersBasic();
  $('#unseen-count').textContent = data.length === 1 ? '1 tarea' : `${data.length} tareas`;
  $('#unseen-list').innerHTML = data.map((t) => `
    <li>
      <div>
        <b>${escapeHtml(t.titulo)}</b> <span class="tag">${AREA[t.area]}</span>
        ${t.descripcion ? `<div class="task-desc">${escapeHtml(t.descripcion)}</div>` : ''}
        ${t.foto_path || t.audio_path ? `<div class="adj-row">${adjuntosHtml(t.foto_path, t.audio_path)}</div>` : ''}
        <small class="muted">${me.role === 'admin' ? `Publicada hace ${hace(Date.now() - new Date(t.asignada_at))} por` : 'Cargada por'} ${escapeHtml(cap(ctx.userName(t.creado_por)))}</small>
      </div>
      <button class="btn primary" data-ack="${t.id}">✓ La vi</button>
    </li>`).join('');
  if (!dlg.open) dlg.showModal();
  hidratarAdjuntos(dlg);
}

async function refreshLateAlert() {
  const box = $('#late-alert');
  if (me?.role !== 'admin') { box.classList.add('hidden'); return; }
  const cutoff = new Date(Date.now() - DEMORA_MS).toISOString();
  const { data } = await sb.from('tareas')
    .select('id, area, titulo, asignado_a, asignada_at')
    .is('visto_at', null).not('asignado_a', 'is', null).neq('estado', 'hecha')
    .lt('asignada_at', cutoff).order('asignada_at');
  box.classList.toggle('hidden', !data?.length);
  if (!data?.length) return;
  if (!ctx.usersBasic.length) await ctx.loadUsersBasic();
  $('#late-list').innerHTML = data.map((t) => `
    <li><b>${escapeHtml(cap(ctx.userName(t.asignado_a)))}</b> no vio “${escapeHtml(t.titulo)}”
      <span class="tag">${AREA[t.area]}</span>
      <small>· publicada hace ${hace(Date.now() - new Date(t.asignada_at))}</small>
      <button class="link-btn" data-module="tareas-${t.area}">Ver</button></li>`).join('');
}

// Felipe: tareas que un usuario le cargó a otro (aviso hasta que lo marque como visto)
async function refreshAdminNotices() {
  const box = $('#new-alert');
  if (me?.role !== 'admin') { box.classList.add('hidden'); return; }
  const { data } = await sb.from('tareas')
    .select('id, area, titulo, asignado_a, creado_por, created_at')
    .is('aviso_admin_at', null).order('created_at', { ascending: false }).limit(50);
  box.classList.toggle('hidden', !data?.length);
  if (!data?.length) return;
  if (!ctx.usersBasic.length) await ctx.loadUsersBasic();
  const hora = (ts) => new Date(ts).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  $('#new-list').innerHTML = data.map((t) => `
    <li>
      <span><b>${escapeHtml(cap(ctx.userName(t.creado_por)))}</b> le cargó a <b>${escapeHtml(cap(ctx.userName(t.asignado_a)))}</b>:
        “${escapeHtml(t.titulo)}” <span class="tag">${AREA[t.area]}</span> <small>· ${hora(t.created_at)}</small></span>
      <button class="btn small" data-notice="${t.id}">OK</button>
    </li>`).join('');
}

$('#new-alert').addEventListener('click', async (e) => {
  const one = e.target.closest('[data-notice]');
  const all = e.target.closest('[data-notice-all]');
  if (!one && !all) return;
  let q = sb.from('tareas').update({ aviso_admin_at: new Date().toISOString() });
  q = one ? q.eq('id', Number(one.dataset.notice)) : q.is('aviso_admin_at', null);
  const { error } = await q;
  if (error) return toast(friendlyError(error));
  refreshAdminNotices();
});

// --- Recordatorios sin leer: los que escribieron otros y todavía no marcaste con ✓ "Lo vi"
// (últimos 60 días). Se muestra en el cuadrado y como número sobre el ícono de la app.
const recVistoKey = () => `rec_visto_${me?.id}`;
let recSinLeer = 0;
async function refreshReminders() {
  if (!me) return;
  const desde = new Date(Date.now() - 60 * 86400000).toISOString();
  const [rs, vs] = await Promise.all([
    sb.from('recordatorios').select('id').neq('creado_por', me.id).gte('created_at', desde).limit(1000),
    sb.from('recordatorios_vistos').select('recordatorio_id').eq('user_id', me.id).limit(5000),
  ]);
  if (rs.error) return;
  const vistos = new Set((vs.data || []).map((v) => v.recordatorio_id));
  recSinLeer = (rs.data || []).filter((r) => !vistos.has(r.id)).length;
  const b = $('#badge-recordatorios');
  if (b) {
    b.textContent = recSinLeer;
    b.title = 'Recordatorios sin leer';
    b.classList.toggle('hidden', !recSinLeer);
  }
  ponerNumeroEnIcono(recSinLeer);
}

// Número sobre el ícono de la app instalada (iPhone con permiso de notificaciones; computadoras)
function ponerNumeroEnIcono(n) {
  try {
    if (!('setAppBadge' in navigator)) return;
    if (n > 0) navigator.setAppBadge(n).catch(() => {});
    else navigator.clearAppBadge().catch(() => {});
  } catch { /* el navegador no lo permite */ }
}
const iconoNumeroDisponible = () => 'setAppBadge' in navigator;
const necesitaPermisoIcono = () => esIOS && 'Notification' in window && Notification.permission !== 'granted';

async function activarNumeroIcono() {
  if (!iconoNumeroDisponible()) {
    return toast(esIOS ? 'Instalá la app en el iPhone (Agregar a inicio) y abrila desde el ícono para activar el número.'
                       : 'Este celular no permite poner el número sobre el ícono. Lo vas a ver dentro de la app.');
  }
  if ('Notification' in window && Notification.permission !== 'granted') {
    const r = await Notification.requestPermission();
    if (r !== 'granted') return toast('Sin el permiso, el iPhone no muestra el número en el ícono.');
  }
  await refreshReminders();
  toast(recSinLeer ? `Listo: el ícono muestra ${recSinLeer}` : 'Listo: cuando haya recordatorios sin leer vas a ver el número en el ícono');
}

// No se puede cerrar con Escape: hay que marcar "La vi"
$('#dlg-unseen').addEventListener('cancel', (e) => e.preventDefault());
$('#dlg-unseen').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-ack]');
  if (!b) return;
  b.disabled = true;
  const { error } = await sb.from('tareas').update({ visto_at: new Date().toISOString() }).eq('id', Number(b.dataset.ack));
  if (error) { b.disabled = false; return toast(friendlyError(error)); }
  b.closest('li').remove();
  await refreshUnseen();
  if ($('#page-module').classList.contains('hidden') === false) toast('Marcada como vista');
  refreshTaskBadges();
});

// Revisa cada minuto si llegaron tareas nuevas o hay demoras
setInterval(() => {
  if (!me || $('#app-screen').classList.contains('hidden')) return;
  refreshUnseen();
  refreshReminders();   // número de recordatorios sin leer (también sobre el ícono)
  if (!$('#page-home').classList.contains('hidden')) { refreshLateAlert(); refreshAdminNotices(); }
}, 60_000);

// --- herramientas compartidas con los módulos
const moneyFmt = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const isoDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

const ctx = {
  sb,
  $, $$,
  esc: escapeHtml,
  toast,
  get me() { return me; },
  get isAdmin() { return me?.role === 'admin'; },
  backLink: '<a href="#" class="back" data-page="home">← Inicio</a>',
  money: (n) => moneyFmt.format(Number(n) || 0),
  // "15/11/2026" a partir de "2026-11-15"
  date: (d) => { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}/${m}/${y}`; },
  today: () => isoDate(new Date()),
  monthNow: () => isoDate(new Date()).slice(0, 7),
  // "2026-11" -> { from: "2026-11-01", to: "2026-12-01" } (to excluido)
  monthRange: (ym) => {
    const [y, m] = ym.split('-').map(Number);
    return { from: `${ym}-01`, to: isoDate(new Date(y, m, 1)) };
  },
  addMonths: (ym, n) => { const [y, m] = ym.split('-').map(Number); return isoDate(new Date(y, m - 1 + n, 1)).slice(0, 7); },
  monthName: (ym) => {
    const [y, m] = ym.split('-').map(Number);
    const s = new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  },
  // Acepta "1500", "1500,50", "1.500,50", "1500.5", "$ 1.500"
  num: (s) => {
    let t = String(s ?? '').replace(/[^\d.,-]/g, '');
    if (!t) return 0;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const n = parseFloat(t);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
  },
  // Devuelve los datos o lanza el error de Supabase
  must: (res) => { if (res.error) throw res.error; return res.data; },
  usersBasic: [],
  async loadUsersBasic() {
    const { data } = await sb.rpc('list_users_basic');
    this.usersBasic = data || [];
    return this.usersBasic;
  },
  userName(id) {
    const u = this.usersBasic.find((x) => x.id === id);
    return u ? (u.full_name || u.username) : '—';
  },
  // Proveedores habituales (en Compras aparecen como opciones + "Otro")
  PROVEEDORES: ['Alucor', 'Pintura Alucor', 'Exa', 'Piazze', 'Young', 'Bagneschi', 'Fernanda',
                'Herramix', 'Jorge Nicolás', 'Multimarca Fragueiro'],
  // Quién trae la venta (campo "Venta de" en Compras y Ventas)
  VENDEDORES: ['Felipe', 'Andrea', 'Diego', 'Braian', 'Sergio', 'Payo'],

  // ---- Formas de pago (Ventas y Compras): varias por operación, cada una con su monto
  MEDIOS_PAGO: { transf_payo: 'Transferencia Payo', transf_felipe: 'Transferencia Felipe', transf_cliente: 'Transferencia cliente', efectivo: 'Efectivo' },
  pagoLineHtml(p = {}) {
    return `<div class="pago-line">
      <select name="pago_medio">
        <option value="">— Forma de pago —</option>
        ${Object.entries(this.MEDIOS_PAGO).map(([k, v]) => `<option value="${k}" ${p.medio === k ? 'selected' : ''}>${v}</option>`).join('')}
      </select>
      <input name="pago_monto" inputmode="decimal" placeholder="$ Monto" value="${p.monto ?? ''}" />
      <button type="button" class="x" data-pago-del title="Quitar">✕</button>
    </div>`;
  },
  // Bloque completo para un formulario. label = "Cobrado" (ventas) o "Pagado" (compras)
  pagosHtml(pagos = [], label = 'Pagado') {
    const list = pagos.length ? pagos : [{}];
    return `<div class="pagos-box">
      <div class="section-title"><h3>Formas de pago</h3>
        <button type="button" class="btn small" data-pago-add>+ Agregar forma de pago</button></div>
      <div data-pagos>${list.map((p) => this.pagoLineHtml(p)).join('')}</div>
      <div class="pagos-sum"><span>${label}: <b data-pago-total>$ 0</b></span> <span data-pago-falta></span></div>
    </div>`;
  },
  // Engancha los botones y el cálculo "pagado / falta". getTotal() = total de la operación
  bindPagos(f, getTotal) {
    const upd = () => {
      const pagado = this.readPagos(f).reduce((a, p) => a + p.monto, 0);
      const total = getTotal();
      f.querySelector('[data-pago-total]').textContent = this.money(pagado);
      const falta = Math.round((total - pagado) * 100) / 100;
      const el = f.querySelector('[data-pago-falta]');
      el.className = falta > 0 ? 'neg' : falta < 0 ? 'neg' : 'pos';
      el.textContent = !total ? '' : falta > 0 ? `· Falta ${this.money(falta)}` : falta < 0 ? `· Sobra ${this.money(-falta)}` : '· Completo ✓';
    };
    // Los eventos van en el bloque de pagos (se crea nuevo en cada formulario).
    // Si cambia el total de la operación, el módulo llama a la función que se devuelve.
    const box = f.querySelector('.pagos-box');
    box.addEventListener('input', upd);
    box.addEventListener('change', upd);
    box.addEventListener('click', (e) => {
      if (e.target.closest('[data-pago-add]')) {
        f.querySelector('[data-pagos]').insertAdjacentHTML('beforeend', this.pagoLineHtml());
        f.querySelector('.pago-line:last-child select').focus();
      }
      const del = e.target.closest('[data-pago-del]');
      if (del) del.closest('.pago-line').remove();
      upd();
    });
    upd();
    return upd;
  },
  // Lee las líneas con forma de pago y monto (ignora las vacías)
  readPagos(f) {
    return [...f.querySelectorAll('.pago-line')].map((l) => ({
      medio: l.querySelector('[name=pago_medio]').value,
      monto: this.num(l.querySelector('[name=pago_monto]').value),
    })).filter((p) => p.medio || p.monto);
  },
  validarPagos(pagos) {
    if (pagos.some((p) => !p.medio)) throw new Error('Elegí la forma de pago en cada línea.');
    if (pagos.some((p) => !p.monto)) throw new Error('Poné el monto en cada forma de pago.');
  },
  // Resumen corto para tablas: "Efectivo $ 10.000 · Transf. Payo $ 5.000"
  pagosResumen(pagos = []) {
    if (!pagos?.length) return '<span class="muted">—</span>';
    return pagos.map((p) => `<span class="pago-chip pago-${p.medio}">${escapeHtml((this.MEDIOS_PAGO[p.medio] || p.medio).replace('Transferencia', 'Transf.'))} ${this.money(p.monto)}</span>`).join(' ');
  },
  async loadProveedores() {
    const { data } = await sb.from('compras').select('proveedor').order('proveedor').limit(2000);
    const list = [...new Set([...this.PROVEEDORES, ...(data || []).map((r) => r.proveedor)])]
      .sort((a, b) => a.localeCompare(b, 'es'));
    $('#dl-proveedores').innerHTML = list.map((p) => `<option value="${escapeHtml(p)}">`).join('');
    return list;
  },
  confirm: (msg) => window.confirm(msg),
  openForm,
  refreshUnseen: () => refreshUnseen(),
  subirAdjunto: (b, t) => subirAdjunto(b, t),
  adjuntosHtml: (f, a, c) => adjuntosHtml(f, a, c),
  hidratarAdjuntos: (root) => hidratarAdjuntos(root),
  grabadorHtml: (l) => grabadorHtml(l),
  bindGrabador: (box, o) => bindGrabador(box, o),
  marcarRecordatoriosVistos: () => { localStorage.setItem(recVistoKey(), new Date().toISOString()); refreshReminders(); },
  refreshReminders: () => refreshReminders(),
  necesitaPermisoIcono: () => necesitaPermisoIcono() && iconoNumeroDisponible(),
  activarNumeroIcono: () => activarNumeroIcono(),
};

// ---------------------------------------------------------------- fotos y audios
// Se guardan en el bucket privado "adjuntos" de Supabase.
const urlCache = new Map();

// Achica la foto (máx. 1600 px, JPEG) para que suba rápido desde el celular
async function comprimirFoto(file) {
  if (!file.type.startsWith('image/')) return file;
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.82));
  } catch { return file; }
}

async function subirAdjunto(blob, tipo) {
  if (tipo === 'foto') blob = await comprimirFoto(blob);
  if (blob.size > 15 * 1024 * 1024) throw new Error('El archivo es muy grande (máx. 15 MB).');
  const t = blob.type || '';
  const ext = tipo === 'foto' ? 'jpg' : t.includes('mp4') || t.includes('m4a') ? 'm4a' : t.includes('ogg') ? 'ogg' : 'webm';
  const path = `${tipo}s/${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('adjuntos').upload(path, blob, { contentType: t || undefined });
  if (error) throw error;
  return path;
}

async function adjuntoUrl(path) {
  const c = urlCache.get(path);
  if (c && c.exp > Date.now()) return c.url;
  const { data, error } = await sb.storage.from('adjuntos').createSignedUrl(path, 3600);
  if (error) throw error;
  urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

// HTML para mostrar foto y/o audio; después llamar a hidratarAdjuntos(contenedor)
function adjuntosHtml(foto, audio, clase = '') {
  return (foto ? `<img class="adj-foto ${clase}" data-adj="${escapeHtml(foto)}" alt="Foto" loading="lazy" />` : '') +
         (audio ? `<audio class="adj-audio ${clase}" controls preload="none" data-adj="${escapeHtml(audio)}"></audio>` : '');
}
async function hidratarAdjuntos(root) {
  await Promise.all([...root.querySelectorAll('[data-adj]:not([data-ok])')].map(async (el) => {
    el.dataset.ok = '1';
    try { el.src = await adjuntoUrl(el.dataset.adj); } catch { el.replaceWith(Object.assign(document.createElement('small'), { textContent: '(no se pudo cargar)' })); }
  }));
}

// Grabador de audio: botón 🎤 (tocar para grabar, tocar otra vez para parar)
function grabadorHtml(label = 'Grabar audio') {
  return `<div class="rec" data-rec>
    <button type="button" class="rec-btn" data-rec-toggle title="Grabar audio">🎤</button>
    <span class="rec-status" data-rec-status>${escapeHtml(label)}</span>
    <audio class="rec-preview hidden" controls data-rec-preview></audio>
    <button type="button" class="x hidden" data-rec-clear title="Borrar audio">✕</button>
  </div>`;
}
function bindGrabador(box, { onChange, label = 'Grabar audio', maxSeg = 180 } = {}) {
  const btn = box.querySelector('[data-rec-toggle]');
  const st = box.querySelector('[data-rec-status]');
  const prev = box.querySelector('[data-rec-preview]');
  const clr = box.querySelector('[data-rec-clear]');
  let rec = null, chunks = [], blob = null, timer = null, t0 = 0, stream = null;
  const reset = () => { blob = null; prev.classList.add('hidden'); prev.removeAttribute('src'); clr.classList.add('hidden'); st.textContent = label; onChange?.(null); };
  const parar = () => { if (rec && rec.state !== 'inactive') rec.stop(); };
  btn.onclick = async () => {
    if (rec && rec.state === 'recording') return parar();
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('Este navegador no permite grabar audio.');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return toast('No se pudo usar el micrófono. Revisá el permiso del navegador.'); }
    chunks = [];
    rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((tr) => tr.stop());
      box.classList.remove('recording');
      blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      prev.src = URL.createObjectURL(blob);
      prev.classList.remove('hidden');
      clr.classList.remove('hidden');
      st.textContent = '✓ Audio listo';
      onChange?.(blob);
    };
    rec.start();
    box.classList.add('recording');
    t0 = Date.now();
    const tick = () => {
      const s = Math.floor((Date.now() - t0) / 1000);
      st.textContent = `● Grabando ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (s >= maxSeg) parar();
    };
    tick(); timer = setInterval(tick, 500);
  };
  clr.onclick = reset;
  return { getBlob: () => blob, reset, parar };
}

// Solo para pruebas en la PC (no se expone en la página publicada)
if (location.hostname === 'localhost') window.__ctx = ctx;

// Abre el formulario genérico. submit(form) debe lanzar un error si algo falla.
// extraLabel: segundo botón de guardar (submit recibe extra = true cuando se usa ese botón).
function openForm({ title, html, submitLabel = 'Guardar', extraLabel = '', wide = false, init, submit }) {
  const dlg = $('#dlg-form');
  const f = $('#form-generic');
  dlg.classList.toggle('wide', wide);
  // El botón principal va primero en el HTML (Enter lo usa) y se muestra último
  f.innerHTML = `<h2>${escapeHtml(title)}</h2>${html}
    <p class="msg" data-msg></p>
    <div class="modal-actions">
      <button type="submit" class="btn primary" style="order:3">${escapeHtml(submitLabel)}</button>
      ${extraLabel ? `<button type="submit" class="btn" value="extra" style="order:2">${escapeHtml(extraLabel)}</button>` : ''}
      <button type="button" class="btn ghost" data-close style="order:1">Cancelar</button>
    </div>`;
  return new Promise((resolve) => {
    f.onsubmit = async (e) => {
      e.preventDefault();
      setMsg(f, '');
      busy(f, true);
      try {
        const r = await submit(f, e.submitter?.value === 'extra');
        dlg.close();
        resolve(r ?? true);
      } catch (err) {
        setMsg(f, friendlyError(err));
      } finally {
        busy(f, false);
      }
    };
    dlg.onclose = () => resolve(false);
    dlg.showModal();
    init?.(f);
    f.querySelector('input:not([type=hidden]), select, textarea')?.focus();
  });
}

// ---------------------------------------------------------------- sesión
async function loadMe() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data, error } = await sb.from('profiles').select('*').eq('id', user.id).single();
  if (error) throw error;
  return data;
}

async function route() {
  try {
    me = await loadMe();
  } catch (e) {
    me = null;
  }
  if (!me) return showAuth('login-form');
  if (!me.active) {
    await sb.auth.signOut();
    showAuth('login-form');
    return setMsg($('#login-form'), 'El usuario está desactivado.');
  }
  if (me.must_change_password) return showAuth('force-change-form');
  showApp();
}

async function logout() {
  if ($('#dlg-unseen').open) $('#dlg-unseen').close();
  await sb.auth.signOut();
  me = null;
  showAuth('login-form');
}

// ---------------------------------------------------------------- formularios de acceso
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  setMsg(f, '');
  busy(f, true);
  const { error } = await sb.auth.signInWithPassword({
    email: toEmail(f.username.value),
    password: f.password.value,
  });
  busy(f, false);
  if (error) return setMsg(f, friendlyError(error));
  f.reset();
  await route();
});

$('#forgot-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  busy(f, true);
  const { error } = await sb.rpc('request_password_reset', { p_username: f.username.value });
  busy(f, false);
  if (error) return setMsg(f, friendlyError(error));
  f.reset();
  setMsg(f, 'Listo. El administrador recibió tu solicitud y te va a dar una clave temporal.', 'ok');
});

$('#force-change-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const bad = checkNewPassword(f);
  if (bad) return setMsg(f, bad);
  busy(f, true);
  const { error } = await sb.rpc('change_own_password', { p_new_password: f.password.value });
  busy(f, false);
  if (error) return setMsg(f, friendlyError(error));
  f.reset();
  toast('Contraseña actualizada');
  await route();
});

$('#my-password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  const bad = checkNewPassword(f);
  if (bad) return setMsg(f, bad);
  busy(f, true);
  const { error } = await sb.rpc('change_own_password', { p_new_password: f.password.value });
  busy(f, false);
  if (error) return setMsg(f, friendlyError(error));
  f.reset();
  setMsg(f, 'Contraseña actualizada.', 'ok');
});

// ---------------------------------------------------------------- usuarios (admin)
async function loadUsers() {
  const [{ data: list, error }, { data: reqs }] = await Promise.all([
    sb.from('profiles').select('*').order('username'),
    sb.from('password_reset_requests')
      .select('id, created_at, profile_id').is('resolved_at', null).order('created_at'),
  ]);
  if (error) return toast(friendlyError(error));
  users = list;
  renderUsers();
  renderRequests(reqs || []);
}

function renderUsers() {
  $('#users-tbody').innerHTML = users.map((u) => `
    <tr class="${u.active ? '' : 'inactive'}">
      <td><b>${escapeHtml(u.username)}</b></td>
      <td>${escapeHtml(u.full_name)}</td>
      <td>
        <select class="role-select ${u.role}" data-role="${u.id}" ${u.id === me.id ? 'disabled title="No podés cambiar tu propio rol"' : ''}>
          <option value="user" ${u.role === 'user' ? 'selected' : ''}>Usuario</option>
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrador</option>
        </select>
      </td>
      <td>${u.active ? '<span class="tag ok">Activo</span>' : '<span class="tag off">Inactivo</span>'}</td>
      <td>${u.acceso_comercial ? '<span class="tag ok">✓ Sí</span>' : '<span class="muted">No</span>'}</td>
      <td>${u.acceso_oficina ? '<span class="tag ok">✓ Sí</span>' : '<span class="muted">No</span>'}</td>
      <td>${u.modo_simple ? '<span class="tag prog">🎤 Sí</span>' : '<span class="muted">No</span>'}</td>
      <td>${u.must_change_password ? '<span class="tag pending">Debe cambiarla</span>' : '—'}</td>
      <td class="actions">
        <button class="btn small" data-edit="${u.id}">Editar</button>
        <button class="btn small" data-pass="${u.id}">Cambiar clave</button>
      </td>
    </tr>`).join('');
}

function renderRequests(reqs) {
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  $('#reset-requests').classList.toggle('hidden', reqs.length === 0);
  setResetBadge(reqs.length);
  $('#reset-list').innerHTML = reqs.map((r) => {
    const u = byId[r.profile_id] || {};
    const when = new Date(r.created_at).toLocaleString('es-AR');
    return `<li>
      <span><b>${escapeHtml(u.username)}</b> ${escapeHtml(u.full_name || '')} <small>· ${when}</small></span>
      <span>
        <button class="btn small primary" data-pass="${r.profile_id}">Asignar clave</button>
        <button class="btn small ghost" data-dismiss="${r.id}">Descartar</button>
      </span>
    </li>`;
  }).join('');
}

// Delegación de clicks en la página de usuarios
$('#page-users').addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.edit) openUserDialog(users.find((u) => u.id === t.dataset.edit));
  if (t.dataset.pass) openPasswordDialog(users.find((u) => u.id === t.dataset.pass));
  if (t.dataset.dismiss) {
    const { error } = await sb.rpc('admin_dismiss_request', { p_request_id: Number(t.dataset.dismiss) });
    if (error) return toast(friendlyError(error));
    loadUsers();
  }
});

// Cambio de rol directo desde la tabla
$('#page-users').addEventListener('change', async (e) => {
  const sel = e.target.closest('[data-role]');
  if (!sel) return;
  const u = users.find((x) => x.id === sel.dataset.role);
  const role = sel.value;
  const label = role === 'admin' ? 'Administrador' : 'Usuario';
  if (!confirmRole(u, label)) { sel.value = u.role; return; }
  sel.disabled = true;
  const { error } = await sb.rpc('admin_update_user', {
    p_user_id: u.id, p_full_name: u.full_name, p_role: role, p_active: u.active,
  });
  sel.disabled = false;
  if (error) { sel.value = u.role; return toast(friendlyError(error)); }
  toast(`${u.username} ahora es ${label}`);
  loadUsers();
});

function confirmRole(u, label) {
  return window.confirm(`¿Cambiar a "${u.username}" a ${label}?`);
}

$('#btn-new-user').addEventListener('click', () => openUserDialog(null));

// --- modal usuario (alta / edición)
let editing = null;
function openUserDialog(user) {
  editing = user;
  const dlg = $('#dlg-user');
  const f = $('#user-form');
  f.reset();
  setMsg(f, '');
  $('[data-title]', f).textContent = user ? `Editar usuario` : 'Nuevo usuario';
  $$('.only-new', f).forEach((el) => el.classList.toggle('hidden', !!user));
  $$('.only-edit', f).forEach((el) => el.classList.toggle('hidden', !user));
  f.username.disabled = !!user;
  f.password.required = !user;
  if (user) {
    f.username.value = user.username;
    f.full_name.value = user.full_name;
    f.role.value = user.role;
    f.active.checked = user.active;
    f.acceso_comercial.checked = !!user.acceso_comercial;
    f.acceso_oficina.checked = !!user.acceso_oficina;
    f.modo_simple.checked = !!user.modo_simple;
  }
  dlg.showModal();
}

$('#user-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  busy(f, true);
  let error;
  let userId = editing?.id;
  if (editing) {
    ({ error } = await sb.rpc('admin_update_user', {
      p_user_id: editing.id,
      p_full_name: f.full_name.value,
      p_role: f.role.value,
      p_active: f.active.checked,
    }));
  } else {
    let data;
    ({ data, error } = await sb.rpc('admin_create_user', {
      p_username: f.username.value,
      p_full_name: f.full_name.value,
      p_password: f.password.value,
      p_role: f.role.value,
    }));
    userId = data;
  }
  // Acceso a Compras y Ventas (solo si cambió)
  if (!error && userId && f.acceso_comercial.checked !== !!editing?.acceso_comercial) {
    ({ error } = await sb.rpc('admin_set_comercial', { p_user_id: userId, p_value: f.acceso_comercial.checked }));
  }
  // Acceso a Oficina (solo si cambió)
  if (!error && userId && f.acceso_oficina.checked !== !!editing?.acceso_oficina) {
    ({ error } = await sb.rpc('admin_set_oficina', { p_user_id: userId, p_value: f.acceso_oficina.checked }));
  }
  // Modo simple (solo si cambió)
  if (!error && userId && f.modo_simple.checked !== !!editing?.modo_simple) {
    ({ error } = await sb.rpc('admin_set_modo_simple', { p_user_id: userId, p_value: f.modo_simple.checked }));
  }
  busy(f, false);
  if (error) return setMsg(f, friendlyError(error));
  $('#dlg-user').close();
  toast(editing ? 'Usuario actualizado' : 'Usuario creado');
  loadUsers();
});

// --- modal clave temporal
let passTarget = null;
function openPasswordDialog(user) {
  if (!user) return;
  passTarget = user;
  const f = $('#password-form');
  f.reset();
  setMsg(f, '');
  $('[data-username]', f).textContent = user.username;
  $('#dlg-password').showModal();
}

$('#password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget;
  busy(f, true);
  const { error } = await sb.rpc('admin_set_password', {
    p_user_id: passTarget.id,
    p_password: f.password.value,
  });
  busy(f, false);
  if (error) return setMsg(f, friendlyError(error));
  $('#dlg-password').close();
  toast(`Clave temporal asignada a ${passTarget.username}`);
  loadUsers();
});

// ---------------------------------------------------------------- actualizaciones
// Cada vez que se publica un cambio se sube el número en version.json.
// La app lo revisa cada minuto (y al volver a la pestaña) y avisa con un globito.
let latestVersion = window.APP_VERSION;

async function checkForUpdate() {
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    const { version, notes } = await r.json();
    latestVersion = version;
    const hasUpdate = window.APP_VERSION && version !== window.APP_VERSION;
    $('#update-badge').classList.toggle('hidden', !hasUpdate);
    $('#update-bubble').classList.toggle('hidden', !hasUpdate);
    $('#update-notes').textContent = notes || '';
    $('#btn-update').title = hasUpdate ? 'Hay una versión nueva: tocá para actualizar' : `Actualizar (versión ${window.APP_VERSION})`;
  } catch (e) { /* sin conexión: se reintenta en el próximo ciclo */ }
}

function forceUpdate() {
  $('#btn-update').classList.add('spinning');
  // URL nueva => el navegador vuelve a pedir todo al servidor
  const url = new URL(location.href);
  url.searchParams.set('v', latestVersion || Date.now());
  location.replace(url);
}

setInterval(checkForUpdate, 60_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
checkForUpdate();

// ---------------------------------------------------------------- eventos generales
document.addEventListener('click', (e) => {
  // Tocar una foto la abre grande
  const foto = e.target.closest('img.adj-foto');
  if (foto?.src) { window.open(foto.src, '_blank'); return; }
  if (e.target.closest('#btn-update, #update-bubble')) return forceUpdate();
  if (e.target.closest('#btn-settings')) return toggleSettings();
  if (!e.target.closest('#settings-menu')) toggleSettings(false);

  const go = e.target.closest('[data-go]');
  if (go) { e.preventDefault(); showAuth(go.dataset.go); }

  const page = e.target.closest('[data-page]');
  if (page) { e.preventDefault(); showPage(page.dataset.page); }

  const mod = e.target.closest('[data-module]');
  if (mod) { e.preventDefault(); openModule(mod.dataset.module); }

  if (e.target.closest('[data-action="logout"]')) { e.preventDefault(); toggleSettings(false); logout(); }

  const close = e.target.closest('[data-close]');
  if (close) close.closest('dialog').close();
});

route();

// ---------------------------------------------------------------- instalar la app (PWA)
// Android/Chrome: botón "Instalar". iPhone (Safari): instrucciones "Compartir → Agregar a inicio".
const instalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let promptInstalar = null;

function mostrarInstalar(forzar = false) {
  if (instalada()) { if (forzar) toast('La app ya está instalada en este dispositivo ✓'); return; }
  if (!forzar && localStorage.getItem('install_cerrado')) return;
  const b = $('#install-banner');
  const go = b.querySelector('[data-install-go]');
  if (promptInstalar) {
    b.querySelector('[data-install-text]').innerHTML = '<b>Instalá la app 330</b><br><small>Queda en tu pantalla de inicio, como cualquier app.</small>';
    go.classList.remove('hidden');
  } else if (esIOS) {
    // En iPhone no hay botón automático: se explica según el navegador.
    // (El cartel va arriba para no tapar la barra de Safari; los dibujos son solo de guía.)
    const ua = navigator.userAgent;
    const enOtraApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|GSA\//i.test(ua);
    const enChrome = /CriOS/i.test(ua);
    let txt;
    if (enOtraApp) {
      txt = '<b>Para instalar la app, abrí este link en Safari.</b><br><small>Tocá <b>⋯</b> o el ícono de brújula y elegí <b>“Abrir en Safari”</b>.</small>';
    } else if (enChrome) {
      txt = '<b>Instalá la app 330</b><br><small>Tocá el botón <b>Compartir</b> de Chrome (arriba a la derecha, en la barra de la dirección) → <b>“Agregar a pantalla de inicio”</b>.</small>';
    } else {
      txt = '<b>Instalá la app 330</b><br><small>1) Tocá <b>⋯</b> (abajo a la derecha de Safari) o el botón <b>Compartir</b> de Safari.<br>' +
            '2) Elegí <b>“Agregar a inicio”</b> (si no aparece, tocá <b>“Ver más”</b>).<br>' +
            '<i>Los dibujos de este cartel son solo de guía: hay que tocar los botones de Safari.</i></small>';
    }
    b.querySelector('[data-install-text]').innerHTML = txt;
    b.classList.add('ios');
    go.classList.add('hidden');
  } else if (forzar) {
    b.querySelector('[data-install-text]').innerHTML = '<b>Instalar la app</b><br><small>Abrí esta página en <b>Chrome</b> (Android) o <b>Safari</b> (iPhone) desde el celular y elegí “Instalar app” / “Agregar a inicio”.</small>';
    go.classList.add('hidden');
  } else return;
  b.classList.remove('hidden');
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  promptInstalar = e;
  mostrarInstalar();
});
window.addEventListener('appinstalled', () => { $('#install-banner').classList.add('hidden'); toast('¡App instalada! ✓'); });

$('#install-banner').addEventListener('click', async (e) => {
  if (e.target.closest('[data-install-close]')) {
    localStorage.setItem('install_cerrado', '1');
    return $('#install-banner').classList.add('hidden');
  }
  if (e.target.closest('[data-install-go]') && promptInstalar) {
    promptInstalar.prompt();
    await promptInstalar.userChoice;
    promptInstalar = null;
    $('#install-banner').classList.add('hidden');
  }
});
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-action="install"]')) { e.preventDefault(); toggleSettings(false); mostrarInstalar(true); }
});
// En iPhone el aviso aparece solo (no hay botón automático)
if (esIOS) setTimeout(() => mostrarInstalar(), 2500);

// Al volver a la app desde segundo plano, se actualiza el número de recordatorios sin leer
document.addEventListener('visibilitychange', () => { if (!document.hidden && me) refreshReminders(); });
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-action="badge"]')) { e.preventDefault(); toggleSettings(false); activarNumeroIcono(); }
});

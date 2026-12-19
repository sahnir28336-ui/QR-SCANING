/* =====================================================================
   QR Menu — one engine, two venues (restaurant + theatre). Demo build.
   Mirrors architecture/multi_venue.sql: a VENUE PROFILE per branch decides
   the words, screens and rules; everything else is shared.
   ===================================================================== */
(() => {
'use strict';

const CFG = window.QR_CONFIG || {};
const GST = 5;
const MIN = 60000;

// ---------------------------------------------------------------- profiles
const PROFILES = {
  restaurant: { spot: 'Table', zone: 'Section', shell: 'table', payFirst: false, needsSession: false,
                deliver: ['now'], modules: ['kitchen', 'bar', 'waiter', 'cashier', 'menu', 'reports'] },
  theatre:    { spot: 'Seat', zone: 'Screen', shell: 'seat', payFirst: true, needsSession: true, windowMin: 30,
                deliver: ['now', 'interval', 'pickup'],
                modules: ['kitchen', 'counter', 'runner', 'cashier', 'menu', 'shows', 'reports'] }
};
const MODULE_NAMES = { kitchen: 'Kitchen', bar: 'Bar', counter: 'Snack counter', waiter: 'Waiter',
  runner: 'Seat runner', cashier: 'Cashier', menu: 'Menu & stock', shows: 'Shows', reports: 'Today' };
const DELIVER_NAMES = { now: 'Bring it now', interval: 'At the interval', pickup: "I'll pick up at counter" };

// ---------------------------------------------------------------- branches
const OUTLETS = {
  r: { id: 'r', name: 'Ragam Kitchen', venue: 'restaurant', tagline: 'Kerala kitchen · Thrissur', tables: 8 },
  t: { id: 't', name: 'Ragam Cinemas', venue: 'theatre', tagline: '2 screens · Thrissur',
       halls: [{ id: 'S1', name: 'Screen 1', rows: 'ABCDEF', per: 12 },
               { id: 'S2', name: 'Screen 2', rows: 'ABCDEF', per: 12 }] }
};

const MENU = [
  { id: 'r1', o: 'r', cat: 'Mains', name: 'Kerala Parotta (2)', price: 40, type: 'veg', st: 'kitchen' },
  { id: 'r2', o: 'r', cat: 'Mains', name: 'Beef Fry', price: 190, type: 'nonveg', st: 'kitchen', desc: 'Slow-roasted with coconut slivers', addons: [{ name: 'Extra onion', price: 10 }] },
  { id: 'r3', o: 'r', cat: 'Mains', name: 'Chicken Biriyani', price: 220, type: 'nonveg', st: 'kitchen', desc: 'Thalassery style, kaima rice', addons: [{ name: 'Extra raita', price: 20 }, { name: 'Boiled egg', price: 20 }] },
  { id: 'r4', o: 'r', cat: 'Mains', name: 'Appam & Veg Stew', price: 150, type: 'veg', st: 'kitchen' },
  { id: 'r5', o: 'r', cat: 'Meals', name: 'Fish Curry Meals', price: 180, type: 'nonveg', st: 'kitchen', desc: 'Matta rice, meen curry, thoran, pickle' },
  { id: 'r6', o: 'r', cat: 'Meals', name: 'Kerala Veg Meals', price: 160, type: 'veg', st: 'kitchen' },
  { id: 'r7', o: 'r', cat: 'Drinks', name: 'Fresh Lime Soda', price: 60, type: 'veg', st: 'bar', addons: [{ name: 'Salted', price: 0 }, { name: 'Mint', price: 10 }] },
  { id: 'r8', o: 'r', cat: 'Drinks', name: 'Sulaimani', price: 30, type: 'veg', st: 'bar' },
  { id: 'r9', o: 'r', cat: 'Desserts', name: 'Palada Payasam', price: 90, type: 'veg', st: 'kitchen' },
  { id: 't1', o: 't', cat: 'Snacks', name: 'Popcorn', price: 180, type: 'veg', st: 'counter', desc: 'Salted, freshly popped', addons: [{ name: 'Caramel', price: 50 }, { name: 'Large tub', price: 80 }] },
  { id: 't2', o: 't', cat: 'Snacks', name: 'Loaded Nachos', price: 220, type: 'veg', st: 'counter' },
  { id: 't3', o: 't', cat: 'Snacks', name: 'Chicken Puffs (2)', price: 90, type: 'nonveg', st: 'counter' },
  { id: 't4', o: 't', cat: 'Hot food', name: 'Veg Burger', price: 160, type: 'veg', st: 'kitchen' },
  { id: 't5', o: 't', cat: 'Hot food', name: 'Chicken Shawarma Roll', price: 180, type: 'nonveg', st: 'kitchen' },
  { id: 't6', o: 't', cat: 'Hot food', name: 'French Fries', price: 140, type: 'veg', st: 'kitchen', addons: [{ name: 'Peri-peri', price: 20 }, { name: 'Cheese dip', price: 30 }] },
  { id: 't7', o: 't', cat: 'Drinks', name: 'Pepsi (500 ml)', price: 120, type: 'veg', st: 'counter' },
  { id: 't8', o: 't', cat: 'Drinks', name: 'Cold Coffee', price: 150, type: 'veg', st: 'counter' },
  { id: 't9', o: 't', cat: 'Combos', name: 'Couple Combo', price: 520, type: 'veg', st: 'counter', desc: '2 popcorn + 2 Pepsi' }
];
const dish = id => MENU.find(d => d.id === id);

function seedShows() {
  const n = Date.now();
  return {
    S1: { id: uid(), title: 'Monsoon Express', starts: n + 150 * MIN, interval: n + 215 * MIN, ends: n + 300 * MIN },
    S2: { id: uid(), title: 'Pooram Nights', starts: n - 10 * MIN, interval: n + 55 * MIN, ends: n + 150 * MIN }
  };
}

// ---------------------------------------------------------------- store
const Store = {
  mode: 'local', orders: {}, kv: {}, subs: [], sb: null,

  async init() {
    const sbLib = window.supabase;
    if (CFG.supabaseUrl && CFG.supabaseAnonKey && sbLib) {
      try { await this.initCloud(sbLib); this.mode = 'cloud'; }
      catch (e) { console.warn('Cloud sync failed, using local mode', e); this.initLocal(); }
    } else this.initLocal();
    if (!this.kv.shows) await this.setKV('shows', seedShows());
    if (!this.kv.soldout) await this.setKV('soldout', {});
    if (!this.kv.calls) await this.setKV('calls', []);
  },

  initLocal() {
    const load = () => {
      try { this.orders = JSON.parse(localStorage.getItem('qd.orders') || '{}');
            this.kv = JSON.parse(localStorage.getItem('qd.kv') || '{}'); }
      catch { this.orders = {}; this.kv = {}; }
    };
    load();
    window.addEventListener('storage', e => { if (e.key && e.key.startsWith('qd.')) { load(); this.emit(); } });
  },
  persistLocal() {
    try { localStorage.setItem('qd.orders', JSON.stringify(this.orders));
          localStorage.setItem('qd.kv', JSON.stringify(this.kv)); } catch {}
  },

  async initCloud(lib) {
    const sb = this.sb = lib.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey);
    const since = new Date(Date.now() - 24 * 60 * MIN).toISOString();
    const [o, k] = await Promise.all([
      sb.from('demo_orders').select('id,data').gte('created_at', since),
      sb.from('demo_kv').select('key,value')]);
    if (o.error) throw o.error; if (k.error) throw k.error;
    o.data.forEach(r => { this.orders[r.id] = r.data; });
    k.data.forEach(r => { this.kv[r.key] = r.value; });
    sb.channel('demo')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'demo_orders' }, p => {
        if (p.eventType === 'DELETE') delete this.orders[p.old.id];
        else this.orders[p.new.id] = p.new.data;
        this.emit();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'demo_kv' }, p => {
        if (p.new && p.new.key) { this.kv[p.new.key] = p.new.value; this.emit(); }
      })
      .subscribe();
  },

  async saveOrder(o) {
    this.orders[o.id] = o;
    if (this.mode === 'cloud') {
      const { error } = await this.sb.from('demo_orders').upsert({ id: o.id, data: o });
      if (error) toast('Sync error: ' + error.message);
    } else this.persistLocal();
    this.emit();
  },
  async setKV(key, value) {
    this.kv[key] = value;
    if (this.mode === 'cloud') {
      const { error } = await this.sb.from('demo_kv').upsert({ key, value });
      if (error) toast('Sync error: ' + error.message);
    } else this.persistLocal();
    this.emit();
  },
  async reset() {
    this.orders = {};
    if (this.mode === 'cloud') await this.sb.from('demo_orders').delete().neq('id', '');
    await this.setKV('shows', seedShows());
    await this.setKV('soldout', {});
    await this.setKV('calls', []);
  },
  on(fn) { this.subs.push(fn); },
  emit() { this.subs.forEach(f => f()); }
};

// ---------------------------------------------------------------- helpers
const $app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rs = n => '₹' + Number(n).toLocaleString('en-IN');
const time = t => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const ago = t => { const m = Math.floor((Date.now() - t) / MIN); return m < 1 ? 'just now' : m + ' min'; };
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const startOfDay = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const ordersToday = o => Object.values(Store.orders).filter(x => x.outlet === o && x.created >= startOfDay());
const session = (() => { try { let s = localStorage.getItem('qd.session'); if (!s) { s = uid(); localStorage.setItem('qd.session', s); } return s; } catch { return uid(); } })();

function orderCode() {
  const al = 'ACDEFHJKMNPRTUVWXY3479';
  const used = new Set(Object.values(Store.orders).map(o => o.code));
  let c; do { c = Array.from({ length: 4 }, () => al[Math.floor(Math.random() * al.length)]).join(''); } while (used.has(c));
  return c;
}

function currentShow(hallId) {
  const s = (Store.kv.shows || {})[hallId]; if (!s) return null;
  const now = Date.now(), win = PROFILES.theatre.windowMin * MIN;
  return now >= s.starts - win && now <= s.ends ? { ...s, id: s.id || hallId + '@' + s.starts } : null;
}

// spot id in URL: restaurant '5', theatre 'S2-F12'
function resolveSpot(outletId, spotId) {
  const o = OUTLETS[outletId]; if (!o) return null;
  if (o.venue === 'restaurant') {
    const n = parseInt(spotId, 10);
    return n >= 1 && n <= o.tables ? { id: String(n), label: 'Table ' + n, short: 'T' + n, zone: null, row: null, seat: n } : null;
  }
  const m = /^([A-Z0-9]+)-([A-Z])(\d+)$/.exec(spotId || '');
  if (!m) return null;
  const h = o.halls.find(x => x.id === m[1]);
  const seat = +m[3];
  if (!h || !h.rows.includes(m[2]) || seat < 1 || seat > h.per) return null;
  return { id: spotId, label: spotId, short: spotId, zone: h.id, zoneName: h.name, row: m[2], seat };
}

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------------------------------------------------------------- router
let ui = {};
let lastRoute = '';
function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').map(decodeURIComponent);
  return { name: parts[0] || 'home', a: parts[1], b: parts[2] };
}
function render(force) {
  const ae = document.activeElement;
  if (!force && ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT')) { render.pending = true; return; }
  render.pending = false;
  const r = route();
  const key = location.hash;
  if (key !== lastRoute) { ui = { cart: {}, cat: null, sheet: null, note: '', deliver: 'now' }; lastRoute = key; window.scrollTo(0, 0); }
  let html;
  if (r.name === 'q') html = guestView(r.a, r.b);
  else if (r.name === 'staff') html = staffView(r.a, r.b);
  else html = homeView();
  $app.innerHTML = html;
  if (r.name === 'home') drawQR();
}
document.addEventListener('focusout', () => setTimeout(() => render.pending && render(), 0));

// ================================================================= HOME
function homeView() {
  document.body.className = 'theme-home';
  const r = OUTLETS.r, t = OUTLETS.t;
  const tables = Array.from({ length: r.tables }, (_, i) => i + 1)
    .map(n => `<a class="tbl" href="#/q/r/${n}" target="_blank">${n}</a>`).join('');
  const halls = t.halls.map(h => {
    const sh = currentShow(h.id), s = Store.kv.shows[h.id];
    const state = sh ? `<span class="pill ok">Ordering open · ${esc(s.title)}</span>`
                     : `<span class="pill">Closed · next show ${s ? time(s.starts) : '—'}</span>`;
    const rows = h.rows.split('').map(row => `<div class="srow"><span>${row}</span>${
      Array.from({ length: h.per }, (_, i) => `<a class="seat" title="${h.id}-${row}${i + 1}" href="#/q/t/${h.id}-${row}${i + 1}" target="_blank"></a>`).join('')}</div>`).join('');
    return `<div class="hall"><div class="hall-h"><b>${h.name}</b>${state}</div><div class="screenbar">SCREEN</div>${rows}</div>`;
  }).join('');
  const staff = o => PROFILES[OUTLETS[o].venue].modules
    .map(m => `<a class="chip" href="#/staff/${o}/${m}" target="_blank">${MODULE_NAMES[m]}</a>`).join('');

  return `
  <header class="home-hero">
    <div class="brand-mark">◎</div>
    <h1>One engine. Every venue.</h1>
    <p>The same QR ordering system runs a restaurant and a cinema. Only the <b>venue profile</b> changes: the words, the screens and the rules.</p>
    <div class="mode ${Store.mode}">${Store.mode === 'cloud' ? '● Cloud sync on: phones and laptops share orders' : '● Local demo: orders sync between tabs of this browser'}</div>
    <p class="tip">Demo tip: open a <b>guest</b> link and a <b>staff</b> screen in two windows side by side.</p>
  </header>

  <main class="home-grid">
    <section class="venue-card rest">
      <div class="vc-top"><div><span class="kind">Restaurant</span><h2>${r.name}</h2><p>${r.tagline}</p></div></div>
      <ul class="rules"><li>Scan a <b>table</b> QR</li><li>Order anytime · pay at the end</li><li>Kitchen + bar tickets</li></ul>
      <h3>Guest: pick a table</h3><div class="tables">${tables}</div>
      <h3>Staff screens</h3><div class="chips">${staff('r')}</div>
      <button class="qr-btn" data-act="qr" data-url="#/q/r/5">Show QR for Table 5</button>
    </section>

    <section class="venue-card thea">
      <div class="vc-top"><div><span class="kind">Theatre</span><h2>${t.name}</h2><p>${t.tagline}</p></div></div>
      <ul class="rules"><li>Scan a <b>seat</b> QR (S2-F12)</li><li>Pay first · deliver now / interval / pickup</li><li>Opens 30 min before the show</li></ul>
      <h3>Guest: tap any seat</h3><div class="halls">${halls}</div>
      <h3>Staff screens</h3><div class="chips">${staff('t')}</div>
      <button class="qr-btn" data-act="qr" data-url="#/q/t/S2-F12">Show QR for seat S2-F12</button>
    </section>
  </main>

  <footer class="home-foot">
    <button class="link" data-act="reset">Reset demo data</button>
    <span>Demo build · prices include ${GST}% GST at checkout</span>
  </footer>
  ${ui.qr ? `<div class="modal" data-act="closeqr"><div class="modal-card" data-stop>
      <h3>Scan with a phone</h3><div id="qrbox"></div><p class="mono">${esc(ui.qr)}</p>
      ${Store.mode === 'local' ? '<p class="warn">Local mode: the phone will open the menu, but its orders stay on the phone. Turn on cloud sync (README) so they reach this screen.</p>' : ''}
      <button class="btn" data-act="closeqr">Close</button></div></div>` : ''}`;
}
function drawQR() {
  const box = document.getElementById('qrbox');
  if (!box) return;
  if (window.QRCode) new window.QRCode(box, { text: ui.qr, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M });
  else box.textContent = 'QR library could not load.';
}

// ================================================================= GUEST
function guestView(outletId, spotId) {
  const o = OUTLETS[outletId], spot = resolveSpot(outletId, spotId);
  if (!o || !spot) { document.body.className = 'theme-home'; return `<div class="empty-page"><h2>Unknown code</h2><p>This QR isn't valid.</p><a class="btn" href="#/">Back</a></div>`; }
  const p = PROFILES[o.venue];
  document.body.className = o.venue === 'theatre' ? 'theme-t guest' : 'theme-r guest';
  const show = spot.zone ? currentShow(spot.zone) : null;
  const canOrder = !p.needsSession || !!show;
  const sold = Store.kv.soldout || {};
  const items = MENU.filter(d => d.o === outletId);
  const cats = [...new Set(items.map(d => d.cat))];
  const cat = ui.cat || cats[0];

  const mine = Object.values(Store.orders)
    .filter(x => x.outlet === outletId && x.spot === spot.id && x.session === session && x.created > Date.now() - 12 * 60 * MIN
            && (!show || x.show === show.id))
    .sort((a, b) => b.created - a.created);

  let head;
  if (o.venue === 'theatre') {
    const s = Store.kv.shows[spot.zone];
    head = `<div class="g-head"><div class="g-brand">${esc(o.name)}</div>
      <div class="g-spot"><span class="big">${esc(spot.label)}</span><span>${esc(spot.zoneName)} · Row ${spot.row} · Seat ${spot.seat}</span></div>
      ${show ? `<div class="g-show">🎬 ${esc(show.title)} · Interval ${time(show.interval)}</div>`
             : `<div class="g-closed">Ordering opens ${s ? time(s.starts - p.windowMin * MIN) : 'before the next show'}${s ? ' · ' + esc(s.title) + ' at ' + time(s.starts) : ''}</div>`}</div>`;
  } else {
    head = `<div class="g-head"><div class="g-brand">${esc(o.name)}</div>
      <div class="g-spot"><span class="big">${esc(spot.label)}</span><span>${esc(o.tagline)}</span></div>
      <div class="g-actions"><button class="ghost" data-act="call" data-kind="waiter">🙋 Call waiter</button><button class="ghost" data-act="call" data-kind="bill">🧾 Ask for bill</button></div></div>`;
  }

  const tracker = mine.length ? `<section class="track">${mine.map(x => trackCard(x, o.venue)).join('')}</section>` : '';

  const list = items.filter(d => d.cat === cat).map(d => {
    const q = Object.values(ui.cart).filter(c => c.id === d.id).reduce((a, c) => a + c.qty, 0);
    const out = sold[d.id];
    return `<div class="dish ${out ? 'out' : ''}">
      <div class="d-info"><div class="d-name"><i class="ft ${d.type}"></i>${esc(d.name)}</div>
        ${d.desc ? `<div class="d-desc">${esc(d.desc)}</div>` : ''}
        <div class="d-price">${rs(d.price)}${d.addons ? ' <span class="cust">customisable</span>' : ''}</div></div>
      <div class="d-act">${out ? '<span class="soldtag">Sold out</span>'
        : !canOrder ? '<button class="add" disabled>Add</button>'
        : q && !d.addons ? `<div class="stepper"><button data-act="dec" data-key="${d.id}|">−</button><b>${q}</b><button data-act="inc" data-key="${d.id}|">+</button></div>`
        : `<button class="add" data-act="add" data-id="${d.id}">${q ? 'Add ' + '<small>(' + q + ')</small>' : 'Add'}</button>`}</div></div>`;
  }).join('');

  const count = Object.values(ui.cart).reduce((a, c) => a + c.qty, 0);
  const sub = cartSubtotal();
  const bar = count ? `<button class="cartbar" data-act="opencart"><span>${count} item${count > 1 ? 's' : ''} · ${rs(sub)}</span><b>View order →</b></button>` : '';

  return `${head}${tracker}
    <nav class="cats">${cats.map(c => `<button class="${c === cat ? 'on' : ''}" data-act="cat" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</nav>
    <main class="dishes">${list}</main>
    <div class="spacer"></div>${bar}${sheetView(o, p)}`;
}

function cartSubtotal() {
  return Object.values(ui.cart).reduce((a, c) => a + unitPrice(c) * c.qty, 0);
}
function unitPrice(c) {
  const d = dish(c.id);
  return d.price + c.addons.reduce((a, n) => a + ((d.addons || []).find(x => x.name === n)?.price || 0), 0);
}

function sheetView(o, p) {
  if (!ui.sheet) return '';
  if (ui.sheet.addonFor) {
    const d = dish(ui.sheet.addonFor);
    return `<div class="sheet-bg" data-act="close"><div class="sheet" data-stop>
      <h3>${esc(d.name)}</h3><p class="muted">Choose add-ons</p>
      ${d.addons.map(a => `<label class="opt"><input type="checkbox" data-act="pick" data-name="${esc(a.name)}" ${ui.sheet.picks.includes(a.name) ? 'checked' : ''}>
        <span>${esc(a.name)}</span><b>${a.price ? '+' + rs(a.price) : 'free'}</b></label>`).join('')}
      <button class="btn wide" data-act="addconfirm">Add · ${rs(d.price + ui.sheet.picks.reduce((s, n) => s + (d.addons.find(x => x.name === n)?.price || 0), 0))}</button>
    </div></div>`;
  }
  const lines = Object.entries(ui.cart);
  const sub = cartSubtotal(), tax = Math.round(sub * GST / 100);
  return `<div class="sheet-bg" data-act="close"><div class="sheet" data-stop>
    <h3>Your order</h3>
    ${lines.map(([k, c]) => `<div class="line"><div><div>${esc(dish(c.id).name)}</div>${c.addons.length ? `<small>${c.addons.map(esc).join(', ')}</small>` : ''}</div>
      <div class="stepper sm"><button data-act="dec" data-key="${esc(k)}">−</button><b>${c.qty}</b><button data-act="inc" data-key="${esc(k)}">+</button></div>
      <div class="lp">${rs(unitPrice(c) * c.qty)}</div></div>`).join('')}
    <textarea id="note" placeholder="Note for the kitchen (less spicy, no onion…)">${esc(ui.note)}</textarea>
    ${p.deliver.length > 1 ? `<div class="deliver"><p class="muted">When should we bring it?</p>${p.deliver.map(v =>
      `<button class="${ui.deliver === v ? 'on' : ''}" data-act="deliver" data-v="${v}">${DELIVER_NAMES[v]}</button>`).join('')}</div>` : ''}
    <div class="totals"><span>Subtotal</span><span>${rs(sub)}</span><span>GST ${GST}%</span><span>${rs(tax)}</span><b>Total</b><b>${rs(sub + tax)}</b></div>
    <button class="btn wide" data-act="place">${p.payFirst ? 'Place order & pay ' + rs(sub + tax) : 'Send to kitchen'}</button>
    ${p.payFirst ? '<p class="muted center">Pay first, then we start making it. No one chases you in the dark.</p>' : '<p class="muted center">Pay at the end of your meal.</p>'}
  </div></div>`;
}

const STEPS = ['Placed', 'Preparing', 'Ready', 'Delivered'];
function stepOf(s) { return { held: 0, new: 0, preparing: 1, ready: 2, served: 3 }[s] ?? 0; }
function trackCard(x, venue) {
  let msg;
  if (x.status === 'held') msg = 'Waiting for payment';
  else if (x.status === 'new') msg = venue === 'theatre' ? 'Paid · sent to kitchen' : 'Sent to kitchen';
  else if (x.status === 'preparing') msg = 'Being prepared';
  else if (x.status === 'ready') msg = venue === 'restaurant' ? 'Ready · coming to your table'
        : x.deliver === 'pickup' ? 'Ready at the counter · show this code'
        : x.deliver === 'interval' ? 'Ready · arrives at the interval' : 'On the way to your seat';
  else if (x.status === 'served') msg = 'Delivered · enjoy!';
  else msg = x.status;
  const st = stepOf(x.status);
  return `<div class="tcard ${x.status}">
    <div class="t-top"><div><div class="t-code">${x.code}</div><small>Order #${x.daily} · ${rs(x.total)}${x.deliver !== 'now' ? ' · ' + DELIVER_NAMES[x.deliver] : ''}</small></div>
      <div class="t-msg">${msg}</div></div>
    <div class="steps">${STEPS.map((s, i) => `<span class="${i <= st ? 'done' : ''}">${s}</span>`).join('')}</div>
    ${x.status === 'held' ? `<div class="pay"><span>Pay code <b>${x.payCode}</b></span><button class="btn" data-act="pay" data-id="${x.id}">Pay ${rs(x.total)} (demo UPI)</button></div>` : ''}
    <small class="t-items">${x.items.map(i => i.qty + '× ' + esc(i.name)).join(' · ')}</small>
  </div>`;
}

async function placeOrder() {
  const r = route(), o = OUTLETS[r.a], spot = resolveSpot(r.a, r.b), p = PROFILES[o.venue];
  const show = spot.zone ? currentShow(spot.zone) : null;
  if (p.needsSession && !show) return toast('Ordering opens 30 minutes before the show');
  const sold = Store.kv.soldout || {};
  const lines = Object.values(ui.cart);
  if (!lines.length) return;
  if (lines.some(c => sold[c.id])) return toast('A dish just sold out. Please check your order.');
  const recent = Object.values(Store.orders).filter(x => x.outlet === o.id && x.spot === spot.id && x.created > Date.now() - 10 * MIN);
  if (recent.length >= 6) return toast('Too many orders in a few minutes. Please ask a staff member.');
  const items = lines.map(c => { const d = dish(c.id); return { id: d.id, name: d.name, qty: c.qty, price: unitPrice(c), addons: c.addons, station: d.st, done: false }; });
  const sub = items.reduce((a, i) => a + i.price * i.qty, 0), tax = Math.round(sub * GST / 100);
  const order = {
    id: uid(), outlet: o.id, venue: o.venue, spot: spot.id, label: spot.short, zone: spot.zone, row: spot.row, seat: spot.seat,
    show: show ? show.id : null, status: p.payFirst ? 'held' : 'new',
    payCode: p.payFirst ? String(Math.floor(Math.random() * 10000)).padStart(4, '0') : null,
    deliver: p.deliver.includes(ui.deliver) ? ui.deliver : 'now',
    code: orderCode(), daily: ordersToday(o.id).length + 1,
    items, note: (ui.note || '').slice(0, 300), subtotal: sub, tax, total: sub + tax,
    paid: false, session, created: Date.now()
  };
  ui.cart = {}; ui.sheet = null; ui.note = ''; ui.deliver = 'now';
  await Store.saveOrder(order);
  toast(p.payFirst ? 'Order placed. Pay to confirm.' : 'Sent to the kitchen!');
}

// ================================================================= STAFF
function staffView(outletId, mod) {
  const o = OUTLETS[outletId];
  if (!o) { location.hash = '#/'; return ''; }
  const p = PROFILES[o.venue];
  mod = p.modules.includes(mod) ? mod : p.modules[0];
  document.body.className = 'staff ' + (o.venue === 'theatre' ? 'staff-t' : 'staff-r');
  const tabs = p.modules.map(m => `<a class="${m === mod ? 'on' : ''}" href="#/staff/${outletId}/${m}">${MODULE_NAMES[m]}${badge(outletId, m)}</a>`).join('');
  const body = ({ kitchen: stationBoard, bar: stationBoard, counter: stationBoard, waiter: waiterView, runner: runnerView,
                  cashier: cashierView, menu: menuView, shows: showsView, reports: reportsView })[mod](o, mod);
  return `<header class="s-head"><a href="#/" class="s-home">◎</a><div><b>${esc(o.name)}</b><small>${o.venue === 'theatre' ? 'Theatre' : 'Restaurant'} · ${MODULE_NAMES[mod]}</small></div>
    <span class="mode-sm ${Store.mode}">${Store.mode === 'cloud' ? 'Cloud' : 'Local'}</span></header>
    <nav class="s-tabs">${tabs}</nav><main class="s-body">${body}</main>`;
}
function badge(oid, m) {
  const list = ordersToday(oid);
  let n = 0;
  if (['kitchen', 'bar', 'counter'].includes(m)) n = list.filter(x => ['new', 'preparing'].includes(x.status) && x.items.some(i => i.station === m && !i.done)).length;
  else if (m === 'cashier') n = list.filter(x => x.status === 'held').length;
  else if (m === 'runner' || m === 'waiter') n = list.filter(x => x.status === 'ready').length + (m === 'waiter' ? (Store.kv.calls || []).filter(c => c.outlet === oid).length : 0);
  return n ? ` <i class="badge">${n}</i>` : '';
}
const empty = t => `<div class="s-empty">${t}</div>`;

function ticket(x, inner, actions, cls = '') {
  const late = Date.now() - x.created > 15 * MIN && x.status !== 'served';
  return `<div class="ticket ${cls} ${late ? 'late' : ''}">
    <div class="tk-h"><span class="tk-code">${x.code}</span><span class="tk-spot">${esc(x.label)}</span><span class="tk-age">${ago(x.created)}</span></div>
    ${x.deliver !== 'now' ? `<div class="tk-tag ${x.deliver}">${DELIVER_NAMES[x.deliver]}</div>` : ''}
    ${inner}${x.note ? `<div class="tk-note">📝 ${esc(x.note)}</div>` : ''}
    <div class="tk-a">${actions}</div></div>`;
}
const itemLines = (items, strike = false) => `<ul class="tk-items">${items.map(i => `<li class="${strike && i.done ? 'done' : ''}"><b>${i.qty}×</b> ${esc(i.name)}${i.addons.length ? `<small> + ${i.addons.map(esc).join(', ')}</small>` : ''}</li>`).join('')}</ul>`;

function stationBoard(o, station) {
  const list = ordersToday(o.id).sort((a, b) => a.created - b.created);
  const mine = x => x.items.filter(i => i.station === station);
  const col = (title, arr, fn) => `<div class="col"><h3>${title} <span>${arr.length}</span></h3>${arr.length ? arr.map(fn).join('') : empty('Nothing here')}</div>`;
  const live = x => ['new', 'preparing'].includes(x.status);
  const fresh = list.filter(x => live(x) && mine(x).some(i => !i.done && !i.started));
  const cooking = list.filter(x => live(x) && mine(x).some(i => i.started && !i.done));
  const done = list.filter(x => mine(x).length && mine(x).every(i => i.done) && x.status !== 'served').slice(-8).reverse();
  const waiting = list.filter(x => x.status === 'held' && mine(x).length).length;
  return `${waiting ? `<p class="s-note">${waiting} order(s) waiting for payment: they appear here once paid.</p>` : ''}
  <div class="board">
    ${col('New', fresh, x => ticket(x, itemLines(mine(x), true), `<button class="btn" data-act="start" data-id="${x.id}" data-st="${station}">Start</button>`, 'new'))}
    ${col('Preparing', cooking, x => ticket(x, itemLines(mine(x), true), `<button class="btn ok" data-act="done" data-id="${x.id}" data-st="${station}">Done ✓</button>`, 'prep'))}
    ${col('Done', done, x => ticket(x, itemLines(mine(x), true), `<span class="muted">${x.status === 'ready' ? 'Waiting for pickup' : 'Other station still cooking'}</span>`, 'fin'))}
  </div>`;
}

function waiterView(o) {
  const calls = (Store.kv.calls || []).filter(c => c.outlet === o.id);
  const ready = ordersToday(o.id).filter(x => x.status === 'ready').sort((a, b) => a.seat - b.seat);
  return `${calls.length ? `<h3 class="s-h">Calls</h3><div class="calls">${calls.map(c =>
      `<div class="call ${c.kind}"><b>${esc(c.label)}</b> ${c.kind === 'bill' ? 'wants the bill' : 'needs a waiter'} <small>${ago(c.at)}</small>
       <button class="btn sm" data-act="calldone" data-cid="${c.id}">Done</button></div>`).join('')}</div>` : ''}
    <h3 class="s-h">Ready to serve</h3>
    <div class="grid">${ready.length ? ready.map(x => ticket(x, itemLines(x.items), `<button class="btn ok" data-act="served" data-id="${x.id}">Served</button>`)).join('') : empty('No dishes waiting')}</div>`;
}

function runnerView(o) {
  const ready = ordersToday(o.id).filter(x => x.status === 'ready')
    .sort((a, b) => (a.zone + a.row).localeCompare(b.zone + b.row) || a.seat - b.seat);
  const shows = Store.kv.shows;
  const group = (title, arr, act) => `<h3 class="s-h">${title} <span>${arr.length}</span></h3><div class="grid">${arr.length ? arr.map(act).join('') : empty('None')}</div>`;
  const now = ready.filter(x => x.deliver === 'now');
  const inter = ready.filter(x => x.deliver === 'interval');
  const pick = ready.filter(x => x.deliver === 'pickup');
  const deliverBtn = x => ticket(x, itemLines(x.items), `<button class="btn ok" data-act="served" data-id="${x.id}">Delivered · code ${x.code}</button>`);
  return `<p class="s-note">Sorted screen → row → seat, so one runner walks a row and drops everything in one pass. Check the code on the guest's phone at handover.</p>
    ${group('Deliver now', now, deliverBtn)}
    ${group('At the interval', inter, x => {
      const s = shows[x.zone]; const mins = s ? Math.round((s.interval - Date.now()) / MIN) : 0;
      return ticket(x, itemLines(x.items) + `<div class="tk-when">${mins > 0 ? 'Interval in ' + mins + ' min' : '⏰ Interval now: go!'}</div>`,
        `<button class="btn ok" data-act="served" data-id="${x.id}">Delivered · code ${x.code}</button>`, mins <= 0 ? 'urgent' : '');
    })}
    ${group('Counter pickup', pick, x => ticket(x, itemLines(x.items), `<button class="btn ok" data-act="served" data-id="${x.id}">Picked up · code ${x.code}</button>`))}`;
}

function cashierView(o) {
  const list = ordersToday(o.id).sort((a, b) => b.created - a.created);
  const held = list.filter(x => x.status === 'held');
  let html = `<h3 class="s-h">Waiting for payment <span>${held.length}</span></h3><div class="grid">${held.length ? held.map(x =>
    ticket(x, itemLines(x.items) + `<div class="tk-pay">Pay code <b>${x.payCode}</b> · ${rs(x.total)}</div>`,
      `<button class="btn ok" data-act="markpaid" data-id="${x.id}">Paid ✓ (cash/UPI)</button>`)).join('') : empty('Nobody waiting')}</div>`;
  if (o.venue === 'restaurant') {
    const open = {};
    list.filter(x => !x.paid && x.status !== 'held').forEach(x => { (open[x.label] = open[x.label] || []).push(x); });
    const ent = Object.entries(open);
    html += `<h3 class="s-h">Open bills <span>${ent.length}</span></h3><div class="grid">${ent.length ? ent.map(([lab, os]) => {
      const tot = os.reduce((a, x) => a + x.total, 0);
      return `<div class="ticket"><div class="tk-h"><span class="tk-spot big">${esc(lab)}</span><span class="tk-age">${os.length} order(s)</span></div>
        ${itemLines(os.flatMap(x => x.items))}<div class="tk-pay">Total <b>${rs(tot)}</b> incl. GST</div>
        <div class="tk-a"><button class="btn ok" data-act="settle" data-label="${esc(lab)}">Settle bill</button></div></div>`;
    }).join('') : empty('No open bills')}</div>`;
  }
  const paid = list.filter(x => x.paid);
  html += `<h3 class="s-h">Paid today <span>${paid.length} · ${rs(paid.reduce((a, x) => a + x.total, 0))}</span></h3>
    <table class="tbl-list">${paid.slice(0, 20).map(x => `<tr><td>${x.code}</td><td>${esc(x.label)}</td><td>${time(x.created)}</td><td>${rs(x.total)}</td></tr>`).join('') || '<tr><td>None yet</td></tr>'}</table>`;
  return html;
}

function menuView(o) {
  const sold = Store.kv.soldout || {};
  return `<p class="s-note">Tap to mark a dish sold out. It disappears from every guest phone instantly.</p>
  <div class="menu-list">${MENU.filter(d => d.o === o.id).map(d => `<div class="m-row ${sold[d.id] ? 'off' : ''}">
    <i class="ft ${d.type}"></i><div><b>${esc(d.name)}</b><small>${esc(d.cat)} · ${MODULE_NAMES[d.st] || d.st} · ${rs(d.price)}</small></div>
    <button class="toggle ${sold[d.id] ? '' : 'on'}" data-act="soldout" data-id="${d.id}">${sold[d.id] ? 'Sold out' : 'Available'}</button></div>`).join('')}</div>`;
}

function showsView(o) {
  return `<p class="s-note">Guests can order from 30 minutes before a show until it ends. Use these buttons to test.</p>
  <div class="grid">${o.halls.map(h => {
    const s = Store.kv.shows[h.id], open = currentShow(h.id);
    return `<div class="ticket"><div class="tk-h"><span class="tk-spot big">${h.name}</span><span class="pill ${open ? 'ok' : ''}">${open ? 'Ordering open' : 'Closed'}</span></div>
      ${s ? `<p><b>${esc(s.title)}</b></p><p class="muted">Starts ${time(s.starts)} · Interval ${time(s.interval)} · Ends ${time(s.ends)}</p>` : ''}
      <div class="tk-a"><button class="btn" data-act="showstart" data-hall="${h.id}">Start show now</button>
      <button class="btn" data-act="showint" data-hall="${h.id}">Interval now</button>
      <button class="btn ghost" data-act="showend" data-hall="${h.id}">End show</button></div></div>`;
  }).join('')}</div>`;
}

function reportsView(o) {
  const list = ordersToday(o.id);
  const rev = list.reduce((a, x) => a + x.total, 0);
  const done = list.filter(x => x.status === 'served').length;
  const counts = {}; const byStation = {};
  list.forEach(x => x.items.forEach(i => { counts[i.name] = (counts[i.name] || 0) + i.qty; byStation[i.station] = (byStation[i.station] || 0) + i.qty * i.price; }));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = top[0]?.[1] || 1;
  return `<div class="kpis"><div><small>Orders</small><b>${list.length}</b></div><div><small>Sales (incl. GST)</small><b>${rs(rev)}</b></div>
    <div><small>Average order</small><b>${list.length ? rs(Math.round(rev / list.length)) : '—'}</b></div><div><small>Delivered</small><b>${done}</b></div></div>
    <h3 class="s-h">Top items</h3><div class="bars">${top.map(([n, c]) => `<div class="barrow"><span>${esc(n)}</span><div><i style="width:${(c / max) * 100}%"></i></div><b>${c}</b></div>`).join('') || empty('No orders yet')}</div>
    <h3 class="s-h">Sales by station</h3><div class="bars">${Object.entries(byStation).map(([s, v]) => `<div class="barrow"><span>${MODULE_NAMES[s] || s}</span><div><i style="width:${(v / Math.max(...Object.values(byStation))) * 100}%"></i></div><b>${rs(v)}</b></div>`).join('') || empty('—')}</div>`;
}

// ================================================================= ACTIONS
async function act(name, el) {
  const id = el.dataset.id;
  const ord = id && Store.orders[id];
  switch (name) {
    // guest
    case 'cat': ui.cat = el.dataset.cat; break;
    case 'add': { const d = dish(id); if (d.addons) ui.sheet = { addonFor: id, picks: [] }; else addToCart(id, []); break; }
    case 'pick': { const n = el.dataset.name, p = ui.sheet.picks; ui.sheet.picks = p.includes(n) ? p.filter(x => x !== n) : [...p, n]; break; }
    case 'addconfirm': addToCart(ui.sheet.addonFor, ui.sheet.picks); ui.sheet = null; toast('Added'); break;
    case 'inc': ui.cart[el.dataset.key] ? ui.cart[el.dataset.key].qty++ : addToCart(el.dataset.key.split('|')[0], []); break;
    case 'dec': { const c = ui.cart[el.dataset.key]; if (c) { c.qty--; if (c.qty <= 0) delete ui.cart[el.dataset.key]; }
                  if (!Object.keys(ui.cart).length && ui.sheet && !ui.sheet.addonFor) ui.sheet = null; break; }
    case 'opencart': ui.sheet = { cart: true }; break;
    case 'close': ui.sheet = null; break;
    case 'deliver': ui.deliver = el.dataset.v; break;
    case 'place': await placeOrder(); break;
    case 'pay': if (ord && ord.status === 'held') { await Store.saveOrder({ ...ord, status: 'new', paid: true, paidAt: Date.now() }); toast('Payment received. Kitchen has it.'); } break;
    case 'call': {
      const r = route(), spot = resolveSpot(r.a, r.b);
      await Store.setKV('calls', [...(Store.kv.calls || []), { id: uid(), outlet: r.a, label: spot.label, kind: el.dataset.kind, at: Date.now() }]);
      toast(el.dataset.kind === 'bill' ? 'Bill requested' : 'A waiter is on the way'); break;
    }
    // staff
    case 'start': if (ord) {
      const items = ord.items.map(i => i.station === el.dataset.st ? { ...i, started: true } : i);
      await Store.saveOrder({ ...ord, items, status: 'preparing', acceptedAt: ord.acceptedAt || Date.now() });
    } break;
    case 'done': if (ord) {
      const items = ord.items.map(i => i.station === el.dataset.st ? { ...i, done: true } : i);
      const all = items.every(i => i.done);
      await Store.saveOrder({ ...ord, items, status: all ? 'ready' : ord.status, readyAt: all ? Date.now() : ord.readyAt });
    } break;
    case 'served': if (ord) await Store.saveOrder({ ...ord, status: 'served', servedAt: Date.now() }); break;
    case 'markpaid': if (ord) await Store.saveOrder({ ...ord, status: 'new', paid: true, paidAt: Date.now() }); break;
    case 'settle': {
      const r = route();
      for (const x of ordersToday(r.a).filter(x => x.label === el.dataset.label && !x.paid && x.status !== 'held'))
        await Store.saveOrder({ ...x, paid: true, paidAt: Date.now(), status: x.status === 'ready' || x.status === 'served' ? 'served' : x.status });
      await Store.setKV('calls', (Store.kv.calls || []).filter(c => !(c.label === el.dataset.label && c.kind === 'bill')));
      toast('Bill settled'); break;
    }
    case 'calldone': await Store.setKV('calls', (Store.kv.calls || []).filter(c => c.id !== el.dataset.cid)); break;
    case 'soldout': { const s = { ...(Store.kv.soldout || {}) }; s[id] ? delete s[id] : (s[id] = true); await Store.setKV('soldout', s); break; }
    case 'showstart': case 'showint': case 'showend': {
      const h = el.dataset.hall, s = { ...Store.kv.shows }, n = Date.now(), cur = s[h] || { title: 'New show' };
      if (name === 'showstart') s[h] = { ...cur, id: uid(), starts: n, interval: n + 60 * MIN, ends: n + 150 * MIN };
      if (name === 'showint') s[h] = { ...cur, starts: Math.min(cur.starts || n, n - 60 * MIN), interval: n, ends: Math.max(cur.ends || 0, n + 80 * MIN) };
      if (name === 'showend') s[h] = { ...cur, id: uid(), starts: n + 180 * MIN, interval: n + 245 * MIN, ends: n + 330 * MIN };
      await Store.setKV('shows', s); break;
    }
    // home
    case 'qr': ui.qr = location.origin + location.pathname + el.dataset.url; break;
    case 'closeqr': ui.qr = null; break;
    case 'reset': if (confirm('Clear all demo orders and reset shows?')) { await Store.reset(); toast('Demo reset'); } break;
  }
  render(true);
}
function addToCart(id, addons) {
  const key = id + '|' + [...addons].sort().join(',');
  ui.cart[key] = ui.cart[key] || { id, addons: [...addons].sort(), qty: 0 };
  ui.cart[key].qty++;
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (e.target.closest('[data-stop]') && !e.target.closest('[data-stop] [data-act]') ) return;
  if (el.tagName === 'INPUT') { act(el.dataset.act, el); return; }
  e.preventDefault();
  act(el.dataset.act, el);
});
document.addEventListener('input', e => { if (e.target.id === 'note') ui.note = e.target.value; });

// ================================================================= BOOT
window.addEventListener('hashchange', () => render(true));
window.addEventListener('load', async () => {
  await Store.init();
  Store.on(() => render());
  render(true);
  setInterval(() => render(), 20000);   // keeps timers and show windows fresh
});
})();

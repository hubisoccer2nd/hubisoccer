// ============================================================
//  HUBISOCCER — HUBIMARKET · MON PANIER (panier.js)
//  Les lignes sont regroupées par boutique ; une commande est créée par boutique au paiement.
//  Les montants affichés sont convertis dans la devise du portefeuille HubIS de l'acheteur.
// ============================================================
'use strict';

const C = { items: [], cur: 'XOF', sel: new Set(), first: true };
const h = escapeHtml;

async function init() {
    setLoader(true, 'Chargement du panier...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'index.html'; });
    MK.mountTabs('cart');
    await load();
    setLoader(false);
    const app = document.getElementById('app');
    app.addEventListener('click', onClick);
    app.addEventListener('change', onChange);
}

async function load() {
    const { data, error } = await sb.rpc('mk_cart_get');
    if (error) { document.getElementById('app').innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + ' <button class="mk-btn small ghost" id="retry">Réessayer</button></div>'; const r = document.getElementById('retry'); if (r) r.onclick = () => { setLoader(true, 'Chargement du panier...', 40); load().then(() => setLoader(false)); }; return; }
    C.items = data.items || []; C.cur = data.currency || 'XOF';
    MK.setCartCount(Number(data.count) || 0);
    const ids = new Set(C.items.map(i => i.id));
    if (C.first) { C.items.forEach(i => { if (!i.problem) C.sel.add(i.id); }); C.first = false; }
    C.sel.forEach(id => { const it = C.items.find(x => x.id === id); if (!ids.has(id) || (it && it.problem)) C.sel.delete(id); });
    render();
}

// ----- Calculs -----
const unit = i => (i.unit_conv != null ? Number(i.unit_conv) : Number(i.unit_price));
const unitCur = i => (i.unit_conv != null ? C.cur : i.currency);
const ship = i => (i.ship_conv != null ? Number(i.ship_conv) : Number(i.shipping_fee || 0));
function totals(items) {
    let a = 0, s = 0, mixed = false;
    items.forEach(i => { a += unit(i) * i.qty; s += ship(i); if (i.unit_conv == null || (i.shipping_fee > 0 && i.ship_conv == null)) mixed = true; });
    return { items: a, ship: s, total: a + s, mixed };
}

// ----- Affichage -----
function render() {
    const app = document.getElementById('app');
    if (!C.items.length) { app.innerHTML = '<div class="mk-card mk-vide"><i class="fas fa-cart-shopping"></i><h2>Votre panier est vide</h2><p class="mk-muted" style="margin:6px 0 14px">Ajoutez des articles pour les retrouver ici.</p><a class="mk-btn primary" href="index.html"><i class="fas fa-store"></i> Découvrir HubiMarket</a></div>'; removeBar(); return; }
    const groups = new Map();
    C.items.forEach(i => { const k = i.seller.hid; if (!groups.has(k)) groups.set(k, { seller: i.seller, items: [] }); groups.get(k).items.push(i); });
    let html = '<div class="mk-note" style="display:flex;gap:8px;align-items:center"><i class="fas fa-lock"></i><span>Paiement HubIS sécurisé : l\'argent est bloqué jusqu\'à la livraison. Livraison assurée par HubISoccer.</span></div>';
    groups.forEach(g => {
        const sel = g.items.filter(i => C.sel.has(i.id)), pickable = g.items.filter(i => !i.problem);
        const shipTotal = sel.reduce((n, i) => n + ship(i), 0);
        html += '<section class="mk-cart-shop" data-shop="' + escapeAttr(g.seller.hid) + '">' +
            '<div class="mk-cart-shophead"><label class="mk-check"><input type="checkbox" data-shopsel="' + escapeAttr(g.seller.hid) + '"' + (pickable.length && pickable.every(i => C.sel.has(i.id)) ? ' checked' : '') + (pickable.length ? '' : ' disabled') + '><span></span></label>' +
            '<a href="boutique.html?id=' + encodeURIComponent(g.seller.hid) + '" class="mk-cart-shopname"><i class="fas fa-store"></i> ' + h(g.seller.name) + '</a>' + MK.chipNiveau(g.seller.kind) + '</div>' +
            g.items.map(line).join('') +
            '<div class="mk-cart-shopfoot"><i class="fas fa-truck-fast"></i> Livraison HubISoccer : ' + (sel.length ? (shipTotal > 0 ? '<b>' + h(MK.money(shipTotal, C.cur)) + '</b>' : '<b class="free">Gratuite</b>') : '<span class="mk-muted">—</span>') + '</div></section>';
    });
    app.innerHTML = html;
    paintBar();
}

function line(i) {
    const cover = MK.img(i.cover), bad = !!i.problem;
    const over = bad && /^Plus que/.test(i.problem);
    return '<div class="mk-cl' + (bad ? ' off' : '') + '" data-id="' + i.id + '">' +
        '<label class="mk-check"><input type="checkbox" data-sel="' + i.id + '"' + (C.sel.has(i.id) ? ' checked' : '') + (bad ? ' disabled' : '') + '><span></span></label>' +
        '<a class="mk-cl-img" href="article.html?id=' + encodeURIComponent(i.product_id) + '">' + (cover ? '<img src="' + escapeAttr(cover) + '" alt="" loading="lazy">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>') + '</a>' +
        '<div class="mk-cl-body"><a class="mk-cl-title" href="article.html?id=' + encodeURIComponent(i.product_id) + '">' + h(i.title) + '</a>' +
        (i.option_label ? '<div class="mk-cl-opt">' + h(i.option_label) + '</div>' : '') +
        (bad ? '<div class="mk-cl-bad"><i class="fas fa-triangle-exclamation"></i> ' + h(i.problem) + (over ? ' <button class="mk-btn small ghost" data-fix="' + i.id + '" data-max="' + i.max_qty + '">Ajuster à ' + i.max_qty + '</button>' : '') + '</div>' : '') +
        '<div class="mk-cl-row"><div class="mk-cl-price"><b>' + h(MK.money(unit(i), unitCur(i))) + '</b>' + (i.flash ? '<span class="mk-cl-flash"><i class="fas fa-bolt"></i> Prix flash</span>' : '') + (Number(i.ship_conv != null ? i.ship_conv : i.shipping_fee) > 0 ? '' : '<span class="mk-cl-free"><i class="fas fa-truck-fast"></i> Livraison gratuite</span>') + '</div>' +
        '<div class="mk-cqty"><button data-q="-1" data-id="' + i.id + '" aria-label="Moins"' + (i.qty <= 1 || bad && !over ? ' disabled' : '') + '>−</button><span>' + i.qty + '</span><button data-q="1" data-id="' + i.id + '" aria-label="Plus"' + (i.qty >= i.max_qty || (bad && !over) ? ' disabled' : '') + '>+</button></div></div></div>' +
        '<button class="mk-cl-del" data-del="' + i.id + '" aria-label="Retirer du panier"><i class="far fa-trash-can"></i></button></div>';
}

function removeBar() { const b = document.getElementById('mkCartBar'); if (b) b.remove(); }
function paintBar() {
    let bar = document.getElementById('mkCartBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'mkCartBar'; bar.className = 'mk-cartbar'; document.body.appendChild(bar); }
    const sel = C.items.filter(i => C.sel.has(i.id)), t = totals(sel), pickable = C.items.filter(i => !i.problem);
    bar.innerHTML = '<label class="mk-check"><input type="checkbox" id="selAll"' + (pickable.length && pickable.every(i => C.sel.has(i.id)) ? ' checked' : '') + (pickable.length ? '' : ' disabled') + '><span></span><em>Tout</em></label>' +
        '<div class="mk-cartbar-tot"><div class="l">Total</div><b id="cartTotal">' + (sel.length ? h(MK.money(t.total, C.cur)) : '—') + '</b>' + (sel.length ? '<small>dont livraison ' + (t.ship > 0 ? h(MK.money(t.ship, C.cur)) : 'gratuite') + '</small>' : '') + '</div>' +
        '<button class="mk-btn gold" id="goPay"' + (sel.length ? '' : ' disabled') + '>Commander' + (sel.length ? ' (' + sel.reduce((n, i) => n + i.qty, 0) + ')' : '') + '</button>';
    document.getElementById('selAll').addEventListener('change', e => { const on = e.target.checked; C.items.forEach(i => { if (!i.problem) { on ? C.sel.add(i.id) : C.sel.delete(i.id); } }); render(); });
    document.getElementById('goPay').addEventListener('click', () => { if (C.sel.size) location.href = 'commande.html?items=' + [...C.sel].join(','); });
}

// ----- Actions -----
function onChange(e) {
    const s = e.target.closest('[data-sel]'), sh = e.target.closest('[data-shopsel]');
    if (s) { const id = Number(s.dataset.sel); e.target.checked ? C.sel.add(id) : C.sel.delete(id); render(); }
    else if (sh) { C.items.filter(i => i.seller.hid === sh.dataset.shopsel && !i.problem).forEach(i => { e.target.checked ? C.sel.add(i.id) : C.sel.delete(i.id); }); render(); }
}
async function onClick(e) {
    const q = e.target.closest('[data-q]'), del = e.target.closest('[data-del]'), fix = e.target.closest('[data-fix]');
    if (q) {
        const it = C.items.find(x => x.id === Number(q.dataset.id)); if (!it || it._busy) return;
        const n = it.qty + Number(q.dataset.q); if (n < 1 || n > it.max_qty) return;
        it._busy = true;
        const { error } = await sb.rpc('mk_cart_set_qty', { p_item_id: it.id, p_qty: n });
        it._busy = false;
        if (error) { toast(MK.errMsg(error), 'error'); return load(); }
        it.qty = n; render(); MK.refreshCartCount();
    } else if (fix) {
        const { error } = await sb.rpc('mk_cart_set_qty', { p_item_id: Number(fix.dataset.fix), p_qty: Number(fix.dataset.max) });
        if (error) toast(MK.errMsg(error), 'error');
        await load(); MK.refreshCartCount();
    } else if (del) {
        if (!confirm('Retirer cet article du panier ?')) return;
        const { error } = await sb.rpc('mk_cart_remove', { p_item_ids: [Number(del.dataset.del)] });
        if (error) return toast(MK.errMsg(error), 'error');
        C.sel.delete(Number(del.dataset.del)); await load(); MK.refreshCartCount(); toast('Article retiré du panier', 'success');
    }
}
document.addEventListener('DOMContentLoaded', init);

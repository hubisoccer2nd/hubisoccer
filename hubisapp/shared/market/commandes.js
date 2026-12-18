// ============================================================
//  HUBISOCCER — HUBIMARKET · MES COMMANDES (commandes.js)
//  Onglets : Toutes · En préparation · En livraison · Livrées · Annulées.
// ============================================================
'use strict';

const O = { group: 'all', offset: 0, total: 0, loading: false, done: false, counts: {}, io: null };
const PAGE = 15;
const h = escapeHtml;
const TABS = [['all', 'Toutes'], ['pending', 'En préparation'], ['shipped', 'En livraison'], ['delivered', 'Livrées'], ['returns', 'Retours'], ['cancelled', 'Annulées']];

async function init() {
    setLoader(true, 'Chargement de vos commandes...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'vous.html'; });
    const g = new URLSearchParams(location.search).get('g'); if (TABS.some(t => t[0] === g)) O.group = g;
    MK.mountTabs('me');
    document.getElementById('app').innerHTML = '<div id="ordPlans"></div><div class="mk-tabs" id="ordTabs"></div><div id="ordNote"></div><div id="ordList"></div><div class="mk-sentinel" id="ordSentinel"></div>';
    document.getElementById('ordTabs').addEventListener('click', e => { const t = e.target.closest('[data-g]'); if (t && t.dataset.g !== O.group) { O.group = t.dataset.g; history.replaceState(null, '', '?g=' + O.group); reset(); } });
    document.getElementById('ordList').addEventListener('click', onClick);
    O.io = MK.infinite(document.getElementById('ordSentinel'), loadMore);
    setLoader(false);
    reset();
    loadPlans();
}

async function loadPlans() {
    try {
        const { data, error } = await sb.rpc('mk_my_plans');
        if (error || !data) return;
        const box = document.getElementById('ordPlans'); const pl = data.plans || [];
        if (!pl.length) { box.innerHTML = ''; return; }
        box.innerHTML = '<div class="mk-card mk-inst-plan"><h2><i class="fas fa-calendar-check"></i> Mes paiements échelonnés</h2>' + (data.blocked ? '<div class="mk-note err"><i class="fas fa-triangle-exclamation"></i> Vous avez du retard : vous ne pouvez plus commander tant qu\'il n\'est pas réglé.</div>' : '') +
            pl.map(x => '<a class="mk-inst-line' + (x.status === 'defaulted' || x.late > 0 ? ' late' : '') + '" href="commande-detail.html?id=' + encodeURIComponent(x.order_id) + '"><span><b>' + h(x.number) + '</b> · ' + h(x.seller || '') + '<small>' + (x.next ? 'Prochaine échéance : ' + h(MK.money(x.next.amount, x.currency)) + ' le ' + h(MK.dateFr(x.next.due_at)) + (x.next.status === 'late' ? ' (en retard)' : '') : '') + '</small></span><b>Reste ' + h(MK.money(x.remaining, x.currency)) + '</b></a>').join('') + '</div>';
    } catch (e) { /* facultatif */ }
}

function paintTabs() {
    document.getElementById('ordTabs').innerHTML = TABS.map(t => '<button class="mk-tab' + (O.group === t[0] ? ' active' : '') + '" data-g="' + t[0] + '">' + t[1] + (O.counts[t[0]] ? '<span class="n">' + O.counts[t[0]] + '</span>' : '') + '</button>').join('');
    const tc = Number(O.counts.to_confirm || 0);
    document.getElementById('ordNote').innerHTML = tc ? '<div class="mk-note warn"><i class="fas fa-house-circle-check"></i> ' + tc + ' commande' + (tc > 1 ? 's livrées attendent' : ' livrée attend') + ' votre confirmation de réception.</div>' : '';
}

function reset() { O.offset = 0; O.total = 0; O.done = false; O.loading = false; document.getElementById('ordList').innerHTML = ''; document.getElementById('ordSentinel').innerHTML = ''; paintTabs(); loadMore(); }

async function loadMore() {
    if (O.loading || O.done) return;
    O.loading = true; const sen = document.getElementById('ordSentinel'); sen.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    const g = O.group;
    const { data, error } = await sb.rpc('mk_my_orders', { p_group: g, p_limit: PAGE, p_offset: O.offset });
    O.loading = false;
    if (g !== O.group) return;
    if (error) { sen.innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + ' <button class="mk-btn small ghost" id="retry">Réessayer</button></div>'; document.getElementById('retry').onclick = loadMore; return; }
    const rows = data.rows || []; O.total = data.total; O.counts = data.counts || {}; O.offset += rows.length; paintTabs();
    document.getElementById('ordList').insertAdjacentHTML('beforeend', rows.map(card).join(''));
    if (O.offset >= O.total || !rows.length) { O.done = true; sen.innerHTML = O.total ? '' : '<div class="mk-card mk-vide"><i class="fas fa-box-open"></i><h2>Aucune commande ici</h2><p class="mk-muted" style="margin:6px 0 14px">' + (O.group === 'all' ? 'Vos achats apparaîtront ici.' : 'Aucune commande dans cette catégorie.') + '</p><a class="mk-btn primary" href="index.html"><i class="fas fa-store"></i> Découvrir HubiMarket</a></div>'; }
    else { sen.innerHTML = ''; if (sen.getBoundingClientRect().top < window.innerHeight + 400) setTimeout(loadMore, 50); }
}

function card(o) {
    const e = MK.ETATS_COMMANDE[o.status] || [o.status, '', '', ''];
    return '<div class="mk-card mk-ord" data-id="' + o.id + '"><a class="mk-ord-main" href="commande-detail.html?id=' + encodeURIComponent(o.id) + '">' +
        '<div class="mk-ord-head"><span class="mk-ord-shop"><i class="fas fa-store"></i> ' + h(o.seller.name) + '</span>' + MK.chipCommande(o.status) + '</div>' +
        '<div class="mk-ord-imgs">' + (o.previews || []).map(p => MK.img(p.image) ? '<img src="' + escapeAttr(MK.img(p.image)) + '" alt="" loading="lazy">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>').join('') + '</div>' +
        '<div class="mk-ord-meta"><span>N° ' + h(o.number) + ' · ' + h(MK.dateFr(o.created_at)) + '</span><span>' + o.count + ' article' + (o.count > 1 ? 's' : '') + ' · <b>' + h(MK.money(o.total, o.currency)) + '</b></span></div>' +
        '<div class="mk-ord-hint">' + h(e[3] || '') + '</div>' + instLine(o) + '</a>' +
        (o.status === 'delivered' ? '<div class="mk-row" style="margin-top:8px"><button class="mk-btn ok small" data-confirm="' + o.id + '"><i class="fas fa-check"></i> J\'ai reçu ma commande</button></div>' : '') + '</div>';
}

function instLine(o) {
    if (!o.pay_mode || o.pay_mode === 'full') return '';
    const late = o.plan_status === 'defaulted';
    return '<div class="mk-ord-inst' + (late ? ' late' : '') + '"><i class="fas fa-calendar-check"></i> ' + (o.pay_mode === 'credit' ? 'Pris d\'abord' : 'Payé petit à petit') + ' : <b>' + h(MK.money(o.paid_total, o.currency)) + '</b> payés sur ' + h(MK.money(o.total, o.currency)) + (o.plan_status === 'done' ? ' · soldé' : late ? ' · en retard' : o.plan_status === 'cancelled' ? ' · annulé' : '') + '</div>';
}

async function onClick(e) {
    const b = e.target.closest('[data-confirm]'); if (!b) return;
    if (!confirm('Confirmez-vous avoir bien reçu cette commande en bon état ? Le vendeur sera alors payé et vous ne pourrez plus demander de retour.')) return;
    b.disabled = true;
    const { error } = await sb.rpc('mk_order_confirm_receipt', { p_id: Number(b.dataset.confirm) });
    if (error) { b.disabled = false; return toast(MK.errMsg(error), 'error'); }
    toast('Merci ! Réception confirmée.', 'success'); reset();
}
document.addEventListener('DOMContentLoaded', init);

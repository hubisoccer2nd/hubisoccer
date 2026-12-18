// ============================================================
//  HUBISOCCER — HUBIMARKET · COMMANDES REÇUES PAR LA BOUTIQUE (ventes.js)
//  ?plateforme=1 : boutique officielle HubiMarket (réservé à l'administration).
//  Le vendeur ne voit jamais l'adresse du client : HubISoccer assure la livraison.
// ============================================================
'use strict';

const V = { group: 'all', offset: 0, total: 0, loading: false, done: false, counts: {}, platform: false };
const PAGE = 15;
const h = escapeHtml;
const TABS = [['all', 'Toutes'], ['todo', 'À accepter'], ['preparing', 'En préparation'], ['transit', 'En livraison'], ['done', 'Livrées'], ['returns', 'Retours'], ['cancelled', 'Annulées']];

async function init() {
    setLoader(true, 'Chargement des commandes...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    V.platform = new URLSearchParams(location.search).get('plateforme') === '1';
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'vendre.html' + (V.platform ? '?plateforme=1' : ''); });
    if (V.platform) document.getElementById('topTitle').textContent = 'Commandes — boutique officielle';
    document.getElementById('app').innerHTML = '<div id="vtMoney"></div><div class="mk-tabs" id="ordTabs"></div><div id="ordList"></div><div class="mk-sentinel" id="ordSentinel"></div>';
    document.getElementById('ordTabs').addEventListener('click', e => { const t = e.target.closest('[data-g]'); if (t && t.dataset.g !== V.group) { V.group = t.dataset.g; reset(); } });
    MK.infinite(document.getElementById('ordSentinel'), loadMore);
    setLoader(false);
    reset();
}

function paintTabs() {
    document.getElementById('ordTabs').innerHTML = TABS.map(t => '<button class="mk-tab' + (V.group === t[0] ? ' active' : '') + '" data-g="' + t[0] + '">' + t[1] + (V.counts[t[0]] ? '<span class="n">' + V.counts[t[0]] + '</span>' : '') + '</button>').join('');
}
function money(list) { return (list || []).length ? list.map(x => '<b>' + h(MK.money(x.amount, x.currency)) + '</b>').join(' + ') : '<b>0</b>'; }

function reset() { V.offset = 0; V.total = 0; V.done = false; V.loading = false; document.getElementById('ordList').innerHTML = ''; document.getElementById('ordSentinel').innerHTML = ''; paintTabs(); loadMore(); }

async function loadMore() {
    if (V.loading || V.done) return;
    V.loading = true; const sen = document.getElementById('ordSentinel'); sen.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    const g = V.group;
    const { data, error } = await sb.rpc('mk_seller_orders', { p_platform: V.platform, p_group: g, p_limit: PAGE, p_offset: V.offset });
    V.loading = false;
    if (g !== V.group) return;
    if (error) { sen.innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + ' <button class="mk-btn small ghost" id="retry">Réessayer</button></div>'; document.getElementById('retry').onclick = loadMore; return; }
    const rows = data.rows || []; V.total = data.total; V.counts = data.counts || {}; V.offset += rows.length; paintTabs();
    document.getElementById('vtMoney').innerHTML = '<div class="mk-money"><div><span>En attente de livraison (votre net)</span>' + money(data.held) + '</div><div><span>Déjà versé sur votre compte HubIS</span>' + money(data.paid) + '</div></div>' +
        (V.counts.todo ? '<div class="mk-note warn"><i class="fas fa-bell"></i> ' + V.counts.todo + ' nouvelle' + (V.counts.todo > 1 ? 's commandes attendent' : ' commande attend') + ' votre acceptation.</div>' : '');
    document.getElementById('ordList').insertAdjacentHTML('beforeend', rows.map(card).join(''));
    if (V.offset >= V.total || !rows.length) { V.done = true; sen.innerHTML = V.total ? '' : '<div class="mk-card mk-vide"><i class="fas fa-box-open"></i><h2>Aucune commande ici</h2><p class="mk-muted" style="margin-top:6px">Les commandes de vos clients apparaîtront ici.</p></div>'; }
    else { sen.innerHTML = ''; if (sen.getBoundingClientRect().top < window.innerHeight + 400) setTimeout(loadMore, 50); }
}

function card(o) {
    return '<a class="mk-card mk-ord mk-ord-main" href="commande-detail.html?id=' + encodeURIComponent(o.id) + '">' +
        '<div class="mk-ord-head"><span class="mk-ord-shop"><i class="fas fa-hashtag"></i> ' + h(o.number) + '</span>' + MK.chipCommande(o.status) + '</div>' +
        '<div class="mk-ord-imgs">' + (o.previews || []).map(p => MK.img(p.image) ? '<img src="' + escapeAttr(MK.img(p.image)) + '" alt="" loading="lazy">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>').join('') + '</div>' +
        '<div class="mk-ord-meta"><span>' + h(MK.dateFr(o.created_at)) + ' · ' + o.count + ' article' + (o.count > 1 ? 's' : '') + '</span><span>Articles <b>' + h(MK.money(o.items_total, o.currency)) + '</b></span></div>' +
        '<div class="mk-ord-hint">Commission ' + h(MK.money(o.commission_total, o.currency)) + ' · <b>Net ' + h(MK.money(o.seller_net, o.currency)) + '</b>' + (o.escrow_status === 'released' ? ' · versé' : o.escrow_status === 'refunded' ? ' · remboursé au client' : '') + '</div>' +
        (o.pay_mode && o.pay_mode !== 'full' ? '<div class="mk-ord-inst' + (o.inst_hold ? ' wait' : '') + '"><i class="fas fa-calendar-check"></i> ' + (o.pay_mode === 'credit' ? 'Pris d\'abord' : 'Payé petit à petit') + ' : <b>' + h(MK.money(o.paid_total, o.currency)) + '</b> payés sur ' + h(MK.money(o.total, o.currency)) + (o.inst_hold ? ' · à préparer quand tout est payé' : '') + '</div>' : '') + '</a>';
}
document.addEventListener('DOMContentLoaded', init);

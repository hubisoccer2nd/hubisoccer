// ============================================================
//  HUBISOCCER — HUBIMARKET · SUIVI D'UNE COMMANDE (commande-detail.js)
//  Une seule page pour trois points de vue, décidés par le serveur (mk_order_detail) :
//   • acheteur  : suivi, adresse, annulation, confirmation de réception
//   • vendeur   : articles, net après commission, accepter / marquer « prêt » (pas d'adresse du client)
//   • admin     : logistique HubISoccer (collecte, livraison), suspension et versement du vendeur
// ============================================================
'use strict';

const D = { id: 0, d: null };
const h = escapeHtml;
const LOGI = { collected: ['Colis collecté chez la boutique', 'fa-warehouse'], shipped: ['Mettre en livraison', 'fa-truck-fast'], delivered: ['Marquer comme livré', 'fa-house-circle-check'] };

async function init() {
    setLoader(true, 'Chargement de la commande...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'commandes.html'; });
    D.id = Number(new URLSearchParams(location.search).get('id'));
    if (!Number.isInteger(D.id) || D.id <= 0) { setLoader(false); return gone('Commande introuvable'); }
    await load();
    setLoader(false);
    document.getElementById('app').addEventListener('click', onClick);
}
function gone(msg) { document.getElementById('app').innerHTML = '<div class="mk-card mk-vide"><i class="fas fa-box-open"></i><h2>' + h(msg) + '</h2><a class="mk-btn primary" href="commandes.html" style="margin-top:12px"><i class="fas fa-box"></i> Mes commandes</a></div>'; }

async function load() {
    const { data, error } = await sb.rpc('mk_order_detail', { p_id: D.id });
    if (error) return gone(MK.errMsg(error));
    D.d = data; render();
}

function heroText(d) {
    const o = d.order, p = d.perspective;
    if (p === 'buyer') {
        if (o.status === 'delivered') return 'Votre colis est livré. Confirmez la réception pour que le vendeur soit payé' + (o.auto_release_at ? ' — sans action de votre part, le paiement sera versé automatiquement le ' + MK.dateFr(o.auto_release_at) + '.' : '.');
        return (MK.ETATS_COMMANDE[o.status] || [])[3] || '';
    }
    const s = { paid: 'Nouvelle commande : acceptez-la pour commencer la préparation.', preparing: 'Préparez le colis, puis marquez-le « prêt » : HubISoccer viendra le collecter.', ready: 'Colis prêt : en attente de la collecte par HubISoccer.',
        collected: 'Le colis a été collecté par HubISoccer.', shipped: 'HubISoccer livre le colis au client.', delivered: 'Livré : le vendeur est payé à la confirmation du client' + (o.auto_release_at ? ' ou automatiquement le ' + MK.dateFr(o.auto_release_at) : '') + '.',
        completed: 'Commande terminée : le versement a été effectué.', cancelled: 'Commande annulée et remboursée.' };
    return s[o.status] || '';
}

function escrowHtml(d) {
    const o = d.order, p = d.perspective, cur = o.currency;
    if (o.escrow_status === 'refunded') return '<div class="mk-note ok"><i class="fas fa-rotate-left"></i> ' + (p === 'buyer' ? 'Vous avez été remboursé de <b>' + h(MK.money(o.total, cur)) + '</b> sur votre ' + (o.pay_source === 'card' ? 'carte' : 'compte') + ' HubIS.' : 'L\'acheteur a été remboursé intégralement.') + '</div>';
    if (o.escrow_status === 'released') return '<div class="mk-note ok"><i class="fas fa-circle-check"></i> ' + (p === 'buyer' ? 'Le vendeur a été payé.' : o.seller_credit != null ? '<b>' + h(MK.money(o.seller_credit, o.seller_credit_currency)) + '</b> ont été crédités sur le compte HubIS du vendeur.' : 'Versement effectué.') + '</div>';
    const hold = o.release_hold ? ' <b>Versement suspendu par HubISoccer' + (o.admin_note ? ' : ' + h(o.admin_note) : '') + '.</b>' : '';
    if (p === 'buyer') return '<div class="mk-note"><i class="fas fa-lock"></i> Votre paiement de <b>' + h(MK.money(o.total, cur)) + '</b> est conservé en sécurité par HubISoccer. Le vendeur n\'est payé qu\'après votre confirmation de réception.' + hold + '</div>';
    if (p === 'seller') return '<div class="mk-note"><i class="fas fa-lock"></i> Paiement conservé par HubISoccer. Votre net de <b>' + h(MK.money(o.seller_net, cur)) + '</b> vous sera versé après la livraison.' + hold + '</div>';
    return '<div class="mk-note"><i class="fas fa-lock"></i> Argent conservé : <b>' + h(MK.money(o.total, cur)) + '</b> (net vendeur ' + h(MK.money(o.seller_net, cur)) + ').' + hold + '</div>';
}

function render() {
    const d = D.d, o = d.order, p = d.perspective, perm = d.perms, cur = o.currency, e = MK.ETATS_COMMANDE[o.status] || [o.status, 'fa-circle', 'paid', ''];
    document.getElementById('topTitle').textContent = 'Commande ' + o.number;
    let html = '<section class="mk-card mk-ohero ' + escapeAttr(e[2]) + '"><div class="mk-ohero-ic"><i class="fas ' + e[1] + '"></i></div><div><div class="mk-ohero-t">' + h(e[0]) + '</div><div class="mk-ohero-s">' + h(heroText(d)) + '</div></div></section>';
    // actions
    const acts = [];
    if (perm.can_confirm) acts.push('<button class="mk-btn ok" data-act="confirm"><i class="fas fa-check"></i> J\'ai reçu ma commande</button>');
    if (perm.can_accept) acts.push('<button class="mk-btn primary" data-act="accept"><i class="fas fa-check"></i> Accepter la commande</button>');
    if (perm.can_ready) acts.push('<button class="mk-btn primary" data-act="ready"><i class="fas fa-box"></i> Le colis est prêt</button>');
    if (perm.next_logistic && LOGI[perm.next_logistic]) acts.push('<button class="mk-btn gold" data-act="logi" data-to="' + perm.next_logistic + '"><i class="fas ' + LOGI[perm.next_logistic][1] + '"></i> ' + LOGI[perm.next_logistic][0] + '</button>');
    if (perm.can_release) acts.push('<button class="mk-btn ok" data-act="release"><i class="fas fa-coins"></i> Verser le vendeur maintenant</button>');
    if (p === 'admin' && o.escrow_status === 'held') acts.push('<button class="mk-btn line" data-act="hold" data-hold="' + (o.release_hold ? '0' : '1') + '"><i class="fas ' + (o.release_hold ? 'fa-play' : 'fa-pause') + '"></i> ' + (o.release_hold ? 'Rétablir le versement' : 'Suspendre le versement') + '</button>');
    if (perm.can_cancel) acts.push('<button class="mk-btn danger" data-act="cancel"><i class="fas fa-xmark"></i> Annuler la commande</button>');
    if (acts.length) html += '<div class="mk-act">' + acts.join('') + '</div>';
    html += escrowHtml(d);
    // suivi
    html += '<section class="mk-card"><h2><i class="fas fa-route"></i> Suivi de la commande</h2><ol class="mk-tl">' + d.events.slice().reverse().map((ev, i) => {
        const ee = MK.ETATS_COMMANDE[ev.status] || ['', 'fa-circle'];
        return '<li class="' + (i === 0 ? 'now' : '') + '"><span class="dot"><i class="fas ' + (ev.status === 'cancelled' ? 'fa-xmark' : ee[1]) + '"></i></span><div><b>' + h(ev.title) + '</b>' + (ev.note ? '<p>' + h(ev.note) + '</p>' : '') + (ev.location ? '<p class="loc"><i class="fas fa-location-dot"></i> ' + h(ev.location) + '</p>' : '') + '<time>' + h(MK.dateFr(ev.at, true)) + '</time></div></li>';
    }).join('') + '</ol></section>';
    // articles
    html += '<section class="mk-card"><h2><i class="fas fa-box"></i> Articles</h2>' + d.items.map(i => '<div class="mk-co-line"><div class="mk-cl-img">' + (MK.img(i.image) ? '<img src="' + escapeAttr(MK.img(i.image)) + '" alt="" loading="lazy">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>') + '</div><div class="mk-cl-body">' +
        (i.product_id && p === 'buyer' ? '<a class="mk-cl-title" href="article.html?id=' + encodeURIComponent(i.product_id) + '">' + h(i.title) + '</a>' : '<div class="mk-cl-title">' + h(i.title) + '</div>') + (i.option_label ? '<div class="mk-cl-opt">' + h(i.option_label) + '</div>' : '') +
        '<div class="mk-co-qty"><span>' + h(MK.money(i.unit_paid, cur)) + ' × ' + i.qty + '</span><b>' + h(MK.money(i.line_total, cur)) + '</b></div>' +
        (p === 'buyer' && i.can_review ? '<div class="mk-row" style="margin-top:6px">' + (i.review ? MK.stars(i.review.rating) + (i.review.editable ? '<button class="mk-btn small ghost" data-act="review" data-item="' + i.id + '"><i class="fas fa-pen"></i> Modifier mon avis</button>' : '') : '<button class="mk-btn small gold" data-act="review" data-item="' + i.id + '"><i class="fas fa-star"></i> Donner mon avis</button>') + '</div>' : '') +
        (i.commission_rate != null ? '<div class="mk-hint">Commission ' + Number(i.commission_rate) + ' % : ' + h(MK.money(i.commission_amount, cur)) + ' · net ' + h(MK.money(i.net_amount, cur)) + '</div>' : '') + '</div></div>').join('') + '</section>';
    // montants
    html += '<section class="mk-card"><h2><i class="fas fa-receipt"></i> Récapitulatif</h2><div class="mk-sumrows">' +
        '<div><span>Articles</span><b>' + h(MK.money(o.items_total, cur)) + '</b></div><div><span>Livraison HubISoccer</span><b>' + (Number(o.shipping_total) > 0 ? h(MK.money(o.shipping_total, cur)) : 'Gratuite') + '</b></div>' +
        '<div class="tot"><span>Total payé</span><b>' + h(MK.money(o.total, cur)) + '</b></div>' +
        (o.commission_total != null ? '<div class="sub"><span>Commission HubISoccer</span><b>− ' + h(MK.money(o.commission_total, cur)) + '</b></div><div class="sub"><span>Net vendeur</span><b>' + h(MK.money(o.seller_net, cur)) + '</b></div>' : '') +
        (o.payment_ref ? '<div class="sub"><span>Paiement</span><b>' + (o.pay_source === 'card' ? 'Carte' : 'Compte') + ' HubIS · ' + h(o.payment_ref) + '</b></div>' : '') +
        '<div class="sub"><span>Commandé le</span><b>' + h(MK.dateFr(o.created_at, true)) + '</b></div></div></section>';
    // adresse
    if (o.address) {
        html += '<section class="mk-card"><h2><i class="fas fa-location-dot"></i> Livraison</h2><div class="mk-co-addr">' + MK.addrLines(o.address) + '</div>' + (o.note ? '<div class="mk-hint" style="margin-top:6px"><i class="fas fa-comment"></i> ' + h(o.note) + '</div>' : '') +
            (o.buyer ? '<div class="mk-hint" style="margin-top:8px">Client : <b>' + h(o.buyer.name) + '</b> (' + h(o.buyer.hid) + ')' + (o.buyer.phone ? ' · ' + h(o.buyer.phone) : '') + '</div>' : '') + '</section>';
    }
    // boutique
    html += '<section class="mk-card"><div class="mk-row" style="justify-content:space-between"><span><i class="fas fa-store"></i> <b>' + h(d.seller.name || 'Boutique') + '</b> ' + MK.chipNiveau(d.seller.kind) + '</span>' +
        (p === 'buyer' ? '<a class="mk-btn small ghost" href="boutique.html?id=' + encodeURIComponent(d.seller.hid) + '">Voir la boutique</a>' : '') + '</div></section>';
    document.getElementById('app').innerHTML = html;
}

// ----- Fenêtre de saisie (motif, note…) -----
function ask(o) {
    return new Promise(resolve => {
        document.getElementById('askHost') && document.getElementById('askHost').remove();
        const host = document.createElement('div'); host.id = 'askHost';
        host.innerHTML = '<div class="mk-modal" id="modalAsk"><div class="mk-sheet"><h3>' + o.title + '</h3>' + (o.intro ? '<p class="mk-muted" style="margin-bottom:10px">' + o.intro + '</p>' : '') +
            o.fields.map(f => '<div class="mk-field"><label for="ask_' + f.id + '">' + h(f.label) + '</label>' + (f.line ? '<input class="mk-input" id="ask_' + f.id + '" maxlength="' + (f.max || 120) + '" placeholder="' + escapeAttr(f.ph || '') + '">' : '<textarea class="mk-textarea" id="ask_' + f.id + '" maxlength="' + (f.max || 500) + '" style="min-height:84px" placeholder="' + escapeAttr(f.ph || '') + '"></textarea>') + '</div>').join('') +
            '<div class="mk-note err" id="askErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="askNo">Annuler</button><button class="mk-btn ' + (o.danger ? 'danger' : 'primary') + '" id="askYes">' + o.ok + '</button></div></div></div>';
        document.body.appendChild(host);
        const done = v => { closeModal('modalAsk'); host.remove(); resolve(v); };
        document.getElementById('askNo').onclick = () => done(null);
        document.getElementById('askYes').onclick = () => {
            const v = {}; for (const f of o.fields) { v[f.id] = document.getElementById('ask_' + f.id).value.trim(); if (f.required && v[f.id].length < 3) { const e = document.getElementById('askErr'); e.hidden = false; e.textContent = 'Merci de renseigner : ' + f.label.toLowerCase() + '.'; return; } }
            done(v);
        };
        openModal('modalAsk');
    });
}

async function run(label, call) {
    const { data, error } = await call();
    if (error) { toast(MK.errMsg(error), 'error'); return false; }
    if (data && data.ok === false) { toast(data.message || 'Action refusée', 'error'); return false; }
    toast(label, 'success'); await load(); return true;
}

async function onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const act = b.dataset.act, d = D.d, p = d.perspective;
    if (act === 'review') {
        const it = d.items.find(x => x.id === Number(b.dataset.item)); if (!it) return;
        return MK.reviewModal.open({ orderItemId: it.id, title: it.title, image: it.image, existing: it.review || null, onSaved: load });
    }
    if (act === 'confirm') { if (!confirm('Confirmez-vous avoir bien reçu cette commande ? Le vendeur sera alors payé.')) return; return run('Merci ! Réception confirmée.', () => sb.rpc('mk_order_confirm_receipt', { p_id: D.id })); }
    if (act === 'accept') return run('Commande acceptée.', () => sb.rpc('mk_seller_order_advance', { p_id: D.id, p_action: 'accept' }));
    if (act === 'ready') return run('Colis marqué comme prêt.', () => sb.rpc('mk_seller_order_advance', { p_id: D.id, p_action: 'ready' }));
    if (act === 'release') { if (!confirm('Verser maintenant le vendeur ? Cette action est définitive.')) return; return run('Vendeur payé.', () => sb.rpc('mk_admin_order_release', { p_id: D.id })); }
    if (act === 'cancel') {
        const r = await ask({ title: '<i class="fas fa-xmark"></i> Annuler la commande', intro: p === 'buyer' ? 'Vous serez remboursé intégralement.' : 'L\'acheteur sera remboursé intégralement.', fields: [{ id: 'why', label: p === 'buyer' ? 'Motif (facultatif)' : 'Motif de l\'annulation', required: p !== 'buyer', ph: 'Ex. : rupture de stock' }], ok: 'Annuler la commande', danger: true });
        if (!r) return; return run('Commande annulée et remboursée.', () => sb.rpc('mk_order_cancel', { p_id: D.id, p_reason: r.why || null }));
    }
    if (act === 'logi') {
        const to = b.dataset.to;
        const r = await ask({ title: '<i class="fas ' + LOGI[to][1] + '"></i> ' + h(LOGI[to][0]), intro: 'L\'acheteur est prévenu à chaque étape.', fields: [{ id: 'loc', label: 'Lieu (facultatif)', line: true, max: 120, ph: 'Ex. : Entrepôt de Cotonou' }, { id: 'note', label: 'Message (facultatif)', ph: 'Ex. : remis au gardien' }], ok: 'Valider' });
        if (!r) return; return run('Étape enregistrée.', () => sb.rpc('mk_admin_order_set_status', { p_id: D.id, p_status: to, p_note: r.note || null, p_location: r.loc || null }));
    }
    if (act === 'hold') {
        const on = b.dataset.hold === '1';
        const r = await ask({ title: '<i class="fas ' + (on ? 'fa-pause' : 'fa-play') + '"></i> ' + (on ? 'Suspendre le versement' : 'Rétablir le versement'), intro: on ? 'Le vendeur ne sera pas payé tant que la suspension dure (même après 3 jours).' : '', fields: [{ id: 'why', label: on ? 'Motif de la suspension' : 'Message (facultatif)', required: on }], ok: 'Valider' });
        if (!r) return; return run(on ? 'Versement suspendu.' : 'Versement rétabli.', () => sb.rpc('mk_admin_order_hold', { p_id: D.id, p_hold: on, p_note: r.why || null }));
    }
}
document.addEventListener('DOMContentLoaded', init);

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
const RET_LIB = { approve: 'Accepter le retour', reject: 'Refuser le retour', receive: 'Colis retour reçu', refund: 'Rembourser l\'acheteur' };
const RET_ICON = { approve: 'fa-thumbs-up', reject: 'fa-ban', receive: 'fa-warehouse', refund: 'fa-coins' };
const RET_STATUS = { requested: ['En attente de décision', 'return'], approved: ['Accepté — collecte du colis', 'return'], received: ['Colis reçu — remboursement à venir', 'return'], refunded: ['Remboursé', 'done'], rejected: ['Refusé', 'cancelled'] };
const MOTIFS = [['defective', 'Article défectueux', 'Il ne fonctionne pas ou il est cassé'], ['damaged', 'Abîmé à la livraison', 'Le colis ou l\'article est endommagé'], ['not_as_described', 'Ne correspond pas à la description', 'Couleur, taille, qualité…'], ['wrong_item', 'Mauvais article reçu', 'Ce n\'est pas ce que j\'ai commandé'], ['changed_mind', 'J\'ai changé d\'avis', 'Les frais de livraison ne sont pas remboursés'], ['other', 'Autre motif', 'Précisez-le ci-dessous']];
function returnHtml(d) {
    const r = d.return; if (!r) return '';
    const st = RET_STATUS[r.status] || [r.status, 'return'], ph = (r.photos || []).filter(MK.mediaOk);
    return '<section class="mk-card mk-ret"><h2><i class="fas fa-rotate-left"></i> Retour</h2><div class="mk-ret-row"><span class="mk-st ' + st[1] + '">' + h(st[0]) + '</span><b>' + h(r.reason_label) + '</b></div>' +
        (r.details ? '<p>' + h(r.details) + '</p>' : '') +
        (ph.length ? '<div class="mk-rv-photos">' + ph.map(u => '<button type="button" data-zoom="' + escapeAttr(u) + '"><img src="' + escapeAttr(u) + '" alt="Photo du retour" loading="lazy"></button>').join('') + '</div>' : '') +
        (r.seller_response ? '<span class="lbl">Réponse de la boutique</span><p>' + h(r.seller_response) + '</p>' : '') +
        (r.admin_note ? '<span class="lbl">Message de HubISoccer</span><p>' + h(r.admin_note) + '</p>' : '') +
        (r.refund_amount != null ? '<span class="lbl">Remboursement</span><p><b>' + h(MK.money(r.refund_amount, d.order.currency)) + '</b>' + (r.restocked ? ' · article remis en stock' : '') + '</p>' : '') + '</section>';
}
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

const RET_STEP = { requested: 'HubISoccer examine la demande de retour. Le paiement reste bloqué.', approved: 'Retour accepté : HubISoccer organise la collecte du colis.', received: 'Colis reçu par HubISoccer : le remboursement va être effectué.' };
function heroText(d) {
    const o = d.order, p = d.perspective;
    if (o.status === 'return_requested' && d.return) return RET_STEP[d.return.status] || '';
    if (o.status === 'returned') return p === 'buyer' ? 'Retour terminé : vous avez été remboursé.' : 'Commande retournée : l\'acheteur a été remboursé, aucun versement n\'est dû au vendeur.';
    if (p === 'buyer') {
        if (o.inst_hold && o.status === 'paid') return 'Votre commande sera préparée et livrée dès que vous aurez fini de payer. Suivez vos échéances ci-dessous.';
        if (o.status === 'delivered') return 'Votre colis est livré. Confirmez la réception pour que le vendeur soit payé' + (o.auto_release_at ? ' — sans action de votre part, le paiement sera versé automatiquement le ' + MK.dateFr(o.auto_release_at) + '.' : '.') + (d.perms.can_return ? ' Un souci ? Vous pouvez demander un retour jusqu\'à cette date.' : '');
        return (MK.ETATS_COMMANDE[o.status] || [])[3] || '';
    }
    if (o.inst_hold && o.status === 'paid') return 'Paiement échelonné : la préparation commencera quand l\'acheteur aura tout payé. Vous serez prévenu.';
    const s = { paid: 'Nouvelle commande : acceptez-la pour commencer la préparation.', preparing: 'Préparez le colis, puis marquez-le « prêt » : HubISoccer viendra le collecter.', ready: 'Colis prêt : en attente de la collecte par HubISoccer.',
        collected: 'Le colis a été collecté par HubISoccer.', shipped: 'HubISoccer livre le colis au client.', delivered: 'Livré : le vendeur est payé à la confirmation du client' + (o.auto_release_at ? ' ou automatiquement le ' + MK.dateFr(o.auto_release_at) : '') + '.',
        completed: 'Commande terminée : le versement a été effectué.', cancelled: 'Commande annulée et remboursée.' };
    return s[o.status] || '';
}

function escrowHtml(d) {
    const o = d.order, p = d.perspective, cur = o.currency;
    if (o.escrow_status === 'refunded') return '<div class="mk-note ok"><i class="fas fa-rotate-left"></i> ' + (p === 'buyer' ? 'Vous avez été remboursé de <b>' + h(MK.money(d.return && d.return.refund_amount != null ? d.return.refund_amount : o.paid_total, cur)) + '</b> sur votre ' + (o.pay_source === 'card' ? 'carte' : 'compte') + ' HubIS.' : 'L\'acheteur a été remboursé intégralement.') + '</div>';
    if (o.escrow_status === 'released') return '<div class="mk-note ok"><i class="fas fa-circle-check"></i> ' + (p === 'buyer' ? 'Le vendeur a été payé.' : o.seller_credit != null ? '<b>' + h(MK.money(o.seller_credit, o.seller_credit_currency)) + '</b> ont été crédités sur le compte HubIS du vendeur.' : 'Versement effectué.') + '</div>';
    if (o.status === 'return_requested') return '<div class="mk-note warn"><i class="fas fa-lock"></i> Retour en cours : le paiement de <b>' + h(MK.money(o.total, cur)) + '</b> reste bloqué jusqu\'à la décision de HubISoccer. Le vendeur n\'est pas payé tant que le retour n\'est pas réglé.</div>';
    const hold = o.release_hold ? ' <b>Versement suspendu par HubISoccer' + (o.admin_note ? ' : ' + h(o.admin_note) : '') + '.</b>' : '';
    const part = Number(o.paid_total) < Number(o.total);
    if (p === 'buyer') return '<div class="mk-note"><i class="fas fa-lock"></i> ' + (part ? 'Vos paiements (<b>' + h(MK.money(o.paid_total, cur)) + '</b> sur ' + h(MK.money(o.total, cur)) + ') sont conservés' : 'Votre paiement de <b>' + h(MK.money(o.total, cur)) + '</b> est conservé') + ' en sécurité par HubISoccer. Le vendeur n\'est payé qu\'après votre confirmation de réception' + (part ? ' (à hauteur de ce qui est payé, puis au fil des échéances).' : '.') + hold + '</div>';
    if (p === 'seller') return '<div class="mk-note"><i class="fas fa-lock"></i> Paiement conservé par HubISoccer. Votre net de <b>' + h(MK.money(o.seller_net, cur)) + '</b> vous sera versé après la livraison.' + hold + '</div>';
    return '<div class="mk-note"><i class="fas fa-lock"></i> Argent conservé : <b>' + h(MK.money(o.total, cur)) + '</b> (net vendeur ' + h(MK.money(o.seller_net, cur)) + ').' + hold + '</div>';
}

function render() {
    const d = D.d, o = d.order, p = d.perspective, perm = d.perms, cur = o.currency, e = (o.inst_hold && o.status === 'paid') ? ['Paiement en cours', 'fa-hourglass-half', 'paid', ''] : (MK.ETATS_COMMANDE[o.status] || [o.status, 'fa-circle', 'paid', '']);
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
    if (perm.can_return) acts.push('<button class="mk-btn line" data-act="return"><i class="fas fa-rotate-left"></i> Demander un retour</button>');
    if (perm.can_cancel_return) acts.push('<button class="mk-btn danger" data-act="cancelret"><i class="fas fa-xmark"></i> Annuler ma demande de retour</button>');
    if (perm.can_reply_return) acts.push('<button class="mk-btn ghost" data-act="replyret"><i class="fas fa-reply"></i> Répondre au retour</button>');
    (perm.return_actions || []).forEach(a => acts.push('<button class="mk-btn ' + (a === 'reject' ? 'danger' : a === 'refund' ? 'ok' : 'gold') + '" data-act="ret_' + a + '"><i class="fas ' + RET_ICON[a] + '"></i> ' + RET_LIB[a] + '</button>'));
    if (perm.can_cancel) acts.push('<button class="mk-btn danger" data-act="cancel"><i class="fas fa-xmark"></i> Annuler la commande</button>');
    if (acts.length) html += '<div class="mk-act">' + acts.join('') + '</div>';
    html += escrowHtml(d);
    html += MK.inst.planHtml(d);
    // suivi
    html += '<section class="mk-card"><h2><i class="fas fa-route"></i> Suivi de la commande</h2><ol class="mk-tl">' + d.events.slice().reverse().map((ev, i) => {
        const ee = MK.ETATS_COMMANDE[ev.status] || ['', 'fa-circle'];
        return '<li class="' + (i === 0 ? 'now' : '') + '"><span class="dot"><i class="fas ' + (ev.status === 'cancelled' ? 'fa-xmark' : ee[1]) + '"></i></span><div><b>' + h(ev.title) + '</b>' + (ev.note ? '<p>' + h(ev.note) + '</p>' : '') + (ev.location ? '<p class="loc"><i class="fas fa-location-dot"></i> ' + h(ev.location) + '</p>' : '') + '<time>' + h(MK.dateFr(ev.at, true)) + '</time></div></li>';
    }).join('') + '</ol></section>';
    html += returnHtml(d);
    // articles
    html += '<section class="mk-card"><h2><i class="fas fa-box"></i> Articles</h2>' + d.items.map(i => '<div class="mk-co-line"><div class="mk-cl-img">' + (MK.img(i.image) ? '<img src="' + escapeAttr(MK.img(i.image)) + '" alt="" loading="lazy">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>') + '</div><div class="mk-cl-body">' +
        (i.product_id && p === 'buyer' ? '<a class="mk-cl-title" href="article.html?id=' + encodeURIComponent(i.product_id) + '">' + h(i.title) + '</a>' : '<div class="mk-cl-title">' + h(i.title) + '</div>') + (i.option_label ? '<div class="mk-cl-opt">' + h(i.option_label) + '</div>' : '') +
        '<div class="mk-co-qty"><span>' + h(MK.money(i.unit_paid, cur)) + ' × ' + i.qty + '</span><b>' + h(MK.money(i.line_total, cur)) + '</b></div>' +
        (p === 'buyer' && i.can_review ? '<div class="mk-row" style="margin-top:6px">' + (i.review ? MK.stars(i.review.rating) + (i.review.editable ? '<button class="mk-btn small ghost" data-act="review" data-item="' + i.id + '"><i class="fas fa-pen"></i> Modifier mon avis</button>' : '') : '<button class="mk-btn small gold" data-act="review" data-item="' + i.id + '"><i class="fas fa-star"></i> Donner mon avis</button>') + '</div>' : '') +
        (i.commission_rate != null ? '<div class="mk-hint">Commission ' + Number(i.commission_rate) + ' % : ' + h(MK.money(i.commission_amount, cur)) + ' · net ' + h(MK.money(i.net_amount, cur)) + '</div>' : '') + '</div></div>').join('') + '</section>';
    // montants
    html += '<section class="mk-card"><h2><i class="fas fa-receipt"></i> Récapitulatif</h2><div class="mk-sumrows">' +
        '<div><span>Articles</span><b>' + h(MK.money(o.items_total, cur)) + '</b></div><div><span>Livraison HubISoccer</span><b>' + (Number(o.shipping_total) > 0 ? h(MK.money(o.shipping_total, cur)) : 'Gratuite') + '</b></div>' +
        (Number(o.discount_total) > 0 ? '<div><span>Remise (code ' + h(o.coupon_code || '') + ')' + (o.coupon_funder ? ' <small class="mk-muted">' + (o.coupon_funder === 'platform' ? '· offerte par HubISoccer' : '· financée par la boutique') + '</small>' : '') + '</span><b class="free">− ' + h(MK.money(o.discount_total, cur)) + '</b></div>' : '') +
        (Number(o.paid_total) < Number(o.total) || (d.plan && d.plan.status !== 'cancelled' && o.pay_mode !== 'full')
            ? '<div class="tot"><span>Total de la commande</span><b>' + h(MK.money(o.total, cur)) + '</b></div><div class="sub"><span>Déjà payé</span><b>' + h(MK.money(o.paid_total, cur)) + '</b></div>'
            : '<div class="tot"><span>Total payé</span><b>' + h(MK.money(o.total, cur)) + '</b></div>') +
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
            o.fields.map(f => f.check ? '<label class="mk-check" style="margin-bottom:12px"><input type="checkbox" id="ask_' + f.id + '"' + (f.value ? ' checked' : '') + '><span></span> ' + h(f.label) + '</label>' : '<div class="mk-field"><label for="ask_' + f.id + '">' + h(f.label) + '</label>' + (f.line ? '<input class="mk-input" id="ask_' + f.id + '" maxlength="' + (f.max || 120) + '" placeholder="' + escapeAttr(f.ph || '') + '">' : '<textarea class="mk-textarea" id="ask_' + f.id + '" maxlength="' + (f.max || 500) + '" style="min-height:84px" placeholder="' + escapeAttr(f.ph || '') + '"></textarea>') + '</div>').join('') +
            '<div class="mk-note err" id="askErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="askNo">Annuler</button><button class="mk-btn ' + (o.danger ? 'danger' : 'primary') + '" id="askYes">' + o.ok + '</button></div></div></div>';
        document.body.appendChild(host);
        const done = v => { closeModal('modalAsk'); host.remove(); resolve(v); };
        document.getElementById('askNo').onclick = () => done(null);
        document.getElementById('askYes').onclick = () => {
            const v = {}; for (const f of o.fields) { if (f.check) { v[f.id] = document.getElementById('ask_' + f.id).checked; continue; } v[f.id] = document.getElementById('ask_' + f.id).value.trim(); if (f.required && v[f.id].length < 3) { const e = document.getElementById('askErr'); e.hidden = false; e.textContent = 'Merci de renseigner : ' + f.label.toLowerCase() + '.'; return; } }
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
    if (act === 'instNext' || act === 'instAll') return MK.inst.openPay({ orderId: D.id, plan: d.plan, order: d.order, all: act === 'instAll', onDone: load });
    if (act === 'confirm') { if (!confirm('Confirmez-vous avoir bien reçu cette commande en bon état ? Le vendeur sera alors payé et vous ne pourrez plus demander de retour.')) return; return run('Merci ! Réception confirmée.', () => sb.rpc('mk_order_confirm_receipt', { p_id: D.id })); }
    if (act === 'accept') return run('Commande acceptée.', () => sb.rpc('mk_seller_order_advance', { p_id: D.id, p_action: 'accept' }));
    if (act === 'ready') return run('Colis marqué comme prêt.', () => sb.rpc('mk_seller_order_advance', { p_id: D.id, p_action: 'ready' }));
    if (act === 'release') { if (!confirm('Verser maintenant le vendeur ? Cette action est définitive.')) return; return run('Vendeur payé.', () => sb.rpc('mk_admin_order_release', { p_id: D.id })); }
    if (act === 'return') return openReturn();
    if (act === 'cancelret') { if (!confirm('Retirer votre demande de retour ?')) return; return run('Demande de retour annulée.', () => sb.rpc('mk_return_cancel', { p_order_id: D.id })); }
    if (act === 'replyret') {
        const r = await ask({ title: '<i class="fas fa-reply"></i> Répondre au retour', intro: 'Votre réponse est lue par HubISoccer et par l\'acheteur.', fields: [{ id: 'txt', label: 'Votre réponse', required: true }], ok: 'Envoyer' });
        if (!r) return; return run('Réponse envoyée.', () => sb.rpc('mk_return_seller_reply', { p_order_id: D.id, p_text: r.txt }));
    }
    if (act === 'ret_approve') {
        const r = await ask({ title: '<i class="fas fa-thumbs-up"></i> Accepter le retour', intro: 'HubISoccer organisera la collecte du colis chez l\'acheteur.', fields: [{ id: 'note', label: 'Message pour l\'acheteur (facultatif)' }], ok: 'Accepter' });
        if (!r) return; return run('Retour accepté.', () => sb.rpc('mk_admin_return_decide', { p_order_id: D.id, p_decision: 'approve', p_note: r.note || null }));
    }
    if (act === 'ret_reject') {
        const r = await ask({ title: '<i class="fas fa-ban"></i> Refuser le retour', intro: 'La commande revient à « livrée » : le vendeur sera payé 2 jours plus tard.', fields: [{ id: 'note', label: 'Motif du refus', required: true }], ok: 'Refuser', danger: true });
        if (!r) return; return run('Retour refusé.', () => sb.rpc('mk_admin_return_decide', { p_order_id: D.id, p_decision: 'reject', p_note: r.note }));
    }
    if (act === 'ret_receive') {
        const r = await ask({ title: '<i class="fas fa-warehouse"></i> Colis retour reçu', fields: [{ id: 'note', label: 'Remarque (facultatif)' }], ok: 'Valider' });
        if (!r) return; return run('Réception enregistrée.', () => sb.rpc('mk_admin_return_decide', { p_order_id: D.id, p_decision: 'receive', p_note: r.note || null }));
    }
    if (act === 'ret_refund') {
        const rt = d.return || {}, amt = rt.reason === 'changed_mind' ? Number(d.order.total) - Number(d.order.shipping_total) : Number(d.order.total);
        const r = await ask({ title: '<i class="fas fa-coins"></i> Rembourser l\'acheteur', intro: 'Montant : <b>' + h(MK.money(amt, d.order.currency)) + '</b>' + (rt.reason === 'changed_mind' && Number(d.order.shipping_total) > 0 ? ' (frais de livraison non remboursés : changement d\'avis).' : '.') + ' Le vendeur ne sera pas payé.', fields: [{ id: 'restock', label: 'Remettre les articles en stock', check: true, value: true }, { id: 'note', label: 'Remarque (facultatif)' }], ok: 'Rembourser' });
        if (!r) return; return run('Acheteur remboursé.', () => sb.rpc('mk_admin_return_refund', { p_order_id: D.id, p_restock: r.restock, p_note: r.note || null }));
    }
    if (act === 'cancel') {
        const r = await ask({ title: '<i class="fas fa-xmark"></i> Annuler la commande', intro: Number(d.order.paid_total) < Number(d.order.total) ? (p === 'buyer' ? 'Vous serez remboursé de ce que vous avez déjà payé (' + h(MK.money(d.order.paid_total, d.order.currency)) + ') et les échéances restantes seront annulées.' : 'L\'acheteur sera remboursé de ce qu\'il a déjà payé (' + h(MK.money(d.order.paid_total, d.order.currency)) + ') et les échéances restantes seront annulées.') : (p === 'buyer' ? 'Vous serez remboursé intégralement.' : 'L\'acheteur sera remboursé intégralement.'), fields: [{ id: 'why', label: p === 'buyer' ? 'Motif (facultatif)' : 'Motif de l\'annulation', required: p !== 'buyer', ph: 'Ex. : rupture de stock' }], ok: 'Annuler la commande', danger: true });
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

// ----- Demande de retour (acheteur) -----
let retReason = null, retPhotos = [], retBusy = false;
function openReturn() {
    let m = document.getElementById('modalReturn');
    if (!m) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalReturn"><div class="mk-sheet"><h3><i class="fas fa-rotate-left"></i> Demander un retour</h3>' +
            '<p class="mk-muted" style="margin-bottom:10px">Votre paiement reste bloqué pendant l\'examen. Si le retour est accepté, HubISoccer récupère le colis puis vous rembourse.</p>' +
            '<div class="mk-reasons" id="retReasons">' + MOTIFS.map(x => '<label data-r="' + x[0] + '"><span><b>' + x[1] + '</b><small>' + x[2] + '</small></span></label>').join('') + '</div>' +
            '<div class="mk-field"><label for="retDet">Décrivez le problème</label><textarea class="mk-textarea" id="retDet" maxlength="1000" style="min-height:80px"></textarea></div>' +
            '<div class="mk-field"><label>Photos (3 au maximum, facultatif)</label><div class="mk-rv-up" id="retPhotos"></div><input type="file" id="retFile" accept="image/*" multiple hidden></div>' +
            '<div class="mk-note err" id="retErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="retNo" type="button">Annuler</button><button class="mk-btn primary" id="retYes" type="button"><i class="fas fa-paper-plane"></i> Envoyer la demande</button></div></div></div>');
        document.getElementById('retReasons').addEventListener('click', e => { const l = e.target.closest('[data-r]'); if (!l) return; retReason = l.dataset.r; document.querySelectorAll('#retReasons label').forEach(x => x.classList.toggle('on', x === l)); });
        document.getElementById('retNo').addEventListener('click', () => closeModal('modalReturn'));
        document.getElementById('retYes').addEventListener('click', sendReturn);
        document.getElementById('retFile').addEventListener('change', async e => {
            const files = [...e.target.files]; e.target.value = ''; retErr('');
            for (const f of files) { if (retPhotos.length >= 3) break; if (MK.kindOf(f) !== 'image') { retErr('Seules les photos sont acceptées.'); continue; } try { retPhotos.push((await MK.upload(f)).url); paintRetPhotos(); } catch (ex) { retErr(ex.message || 'Envoi impossible'); } }
        });
        document.getElementById('retPhotos').addEventListener('click', e => { if (e.target.closest('[data-add]')) return document.getElementById('retFile').click(); const x = e.target.closest('[data-del]'); if (x) { MK.removeFiles([retPhotos.splice(Number(x.dataset.del), 1)[0]]); paintRetPhotos(); } });
    }
    retReason = null; retPhotos = []; retBusy = false; document.querySelectorAll('#retReasons label').forEach(x => x.classList.remove('on')); document.getElementById('retDet').value = ''; retErr(''); paintRetPhotos();
    openModal('modalReturn');
}
function retErr(msg) { const e = document.getElementById('retErr'); e.hidden = !msg; e.textContent = msg || ''; }
function paintRetPhotos() {
    document.getElementById('retPhotos').innerHTML = retPhotos.map((u, i) => '<div class="mk-rv-ph"><img src="' + escapeAttr(u) + '" alt=""><button type="button" data-del="' + i + '" aria-label="Retirer la photo"><i class="fas fa-xmark"></i></button></div>').join('') +
        (retPhotos.length < 3 ? '<button type="button" class="mk-rv-add" data-add><i class="fas fa-camera"></i><span>Ajouter</span></button>' : '');
}
async function sendReturn() {
    if (retBusy) return; retErr('');
    const det = document.getElementById('retDet').value.trim();
    if (!retReason) return retErr('Choisissez le motif du retour.');
    if (retReason === 'other' && det.length < 5) return retErr('Précisez le motif du retour.');
    retBusy = true; const b = document.getElementById('retYes'); b.disabled = true;
    const { error } = await sb.rpc('mk_return_request', { p_order_id: D.id, p_reason: retReason, p_details: det || null, p_photos: retPhotos });
    retBusy = false; b.disabled = false;
    if (error) return retErr(MK.errMsg(error));
    closeModal('modalReturn'); toast('Demande de retour envoyée. Votre paiement reste bloqué pendant l\'examen.', 'success'); load();
}
document.addEventListener('DOMContentLoaded', init);

// ============================================================
//  HUBISOCCER — HUBIMARKET · PAIEMENT (commande.js)
//  Adresse de livraison + paiement HubIS (compte ou carte) + code PIN.
//  L'argent est débité puis conservé par HubISoccer jusqu'à la livraison (séquestre).
//  Tous les montants viennent du serveur (mk_checkout_preview) : la page n'en calcule aucun.
// ============================================================
'use strict';

const K = { ids: [], pv: null, addrs: [], addrId: null, src: null, profile: null, paying: false, coupon: null, couponErr: null };
const h = escapeHtml;

function readIds() {
    const raw = new URLSearchParams(location.search).get('items') || '';
    return [...new Set(raw.split(',').map(x => Number(x)).filter(n => Number.isInteger(n) && n > 0))].slice(0, 50);
}

async function init() {
    setLoader(true, 'Préparation du paiement...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    K.profile = auth.profile;
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'panier.html'; });
    K.ids = readIds();
    if (!K.ids.length) { setLoader(false); return empty('Aucun article à payer.', 'Retournez au panier pour choisir ce que vous voulez commander.'); }
    await load();
    setLoader(false);
}

function empty(t, p) {
    document.getElementById('app').innerHTML = '<div class="mk-card mk-vide"><i class="fas fa-cart-shopping"></i><h2>' + h(t) + '</h2><p class="mk-muted" style="margin:6px 0 14px">' + h(p) + '</p><a class="mk-btn primary" href="panier.html"><i class="fas fa-cart-shopping"></i> Retour au panier</a></div>';
}

async function load() {
    const [pv, ad] = await Promise.all([sb.rpc('mk_checkout_preview', { p_item_ids: K.ids, p_coupon: K.coupon }), sb.rpc('mk_address_list')]);
    if (pv.error) return empty('Impossible de préparer le paiement', MK.errMsg(pv.error));
    K.pv = pv.data; K.addrs = ad.error ? [] : (ad.data || []);
    if (K.pv.coupon && !K.pv.coupon.ok) { K.couponErr = K.pv.coupon.error; K.coupon = null; } else if (K.pv.coupon) K.couponErr = null;
    if (!K.addrs.some(a => a.id === K.addrId)) K.addrId = (K.addrs.find(a => a.is_default) || K.addrs[0] || {}).id || null;
    const w = K.pv.wallet || {};
    const okW = Number(w.balance) >= Number(K.pv.total), okC = Number(w.card_balance) >= Number(K.pv.total);
    if (!K.src || (K.src === 'wallet' && !okW && okC) || (K.src === 'card' && !okC && okW)) K.src = okW ? 'wallet' : okC ? 'card' : 'wallet';
    render();
    if (!K.addrs.length) openAddr();
}

function walletLink() {
    let href = '../community/feed.html';
    try { if (typeof getRoleHome === 'function' && K.profile && K.profile.role_code) href = getRoleHome(K.profile.role_code); } catch (e) { /* lien par défaut */ }
    return href;
}

function canPay() {
    const pv = K.pv, w = pv.wallet || {};
    if (!pv.ok || !K.addrId || !w.exists || w.status !== 'active') return false;
    return Number(K.src === 'card' ? w.card_balance : w.balance) >= Number(pv.total);
}

function render() {
    const pv = K.pv, w = pv.wallet || {}, cur = pv.currency;
    let html = '';
    if ((pv.problems || []).length) html += '<div class="mk-note err"><b>Certains articles posent problème :</b><ul style="margin:6px 0 8px 18px">' + pv.problems.map(p => '<li>' + h(p) + '</li>').join('') + '</ul><a class="mk-btn small ghost" href="panier.html">Modifier mon panier</a></div>';
    // 1. Adresse
    const a = K.addrs.find(x => x.id === K.addrId);
    html += '<section class="mk-card mk-co"><h2><i class="fas fa-location-dot"></i> Adresse de livraison</h2>' +
        (a ? '<div class="mk-co-addr">' + MK.addrLines(a) + '</div><button class="mk-btn small ghost" id="chgAddr"><i class="fas fa-pen"></i> Changer</button>'
           : '<p class="mk-muted" style="margin:6px 0 10px">Ajoutez l\'adresse où HubISoccer doit livrer votre commande.</p><button class="mk-btn primary" id="addAddr"><i class="fas fa-plus"></i> Ajouter une adresse</button>') + '</section>';
    // 2. Commandes par boutique
    (pv.orders || []).forEach(o => {
        html += '<section class="mk-card mk-co"><div class="mk-co-shop"><i class="fas fa-store"></i> <b>' + h(o.seller.name) + '</b> ' + MK.chipNiveau(o.seller.kind) + '</div>' +
            o.items.map(i => '<div class="mk-co-line"><div class="mk-cl-img">' + (MK.img(i.image) ? '<img src="' + escapeAttr(MK.img(i.image)) + '" alt="">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>') + '</div>' +
                '<div class="mk-cl-body"><div class="mk-cl-title">' + h(i.title) + '</div>' + (i.option_label ? '<div class="mk-cl-opt">' + h(i.option_label) + '</div>' : '') +
                (i.problem ? '<div class="mk-cl-bad"><i class="fas fa-triangle-exclamation"></i> ' + h(i.problem) + '</div>' : '') +
                '<div class="mk-co-qty"><span>' + h(MK.money(i.unit_paid, cur)) + ' × ' + i.qty + '</span><b>' + h(MK.money(i.line_total, cur)) + '</b></div></div></div>').join('') +
            '<div class="mk-co-sum"><span><i class="fas fa-truck-fast"></i> Livraison HubISoccer</span><b>' + (Number(o.shipping_total) > 0 ? h(MK.money(o.shipping_total, cur)) : '<span class="free">Gratuite</span>') + '</b></div>' +
            (Number(o.discount) > 0 ? '<div class="mk-co-sum"><span><i class="fas fa-ticket"></i> Remise (' + h(pv.coupon && pv.coupon.code || '') + ')</span><b class="free">− ' + h(MK.money(o.discount, cur)) + '</b></div>' : '') + '</section>';
    });
    // 3. Code promo
    html += '<section class="mk-card mk-co"><h2><i class="fas fa-ticket"></i> Code promo</h2>' +
        (pv.coupon && pv.coupon.ok ? '<div class="mk-coupon"><span><i class="fas fa-circle-check"></i> <b>' + h(pv.coupon.code) + '</b>' + (pv.coupon.title ? ' — ' + h(pv.coupon.title) : '') + ' : −' + h(MK.money(pv.coupon.amount, cur)) + '</span><button class="mk-btn small ghost" id="cpRemove" type="button">Retirer</button></div>'
          : '<div class="mk-co-coupon"><input class="mk-input" id="cpIn" placeholder="Entrez votre code" maxlength="20" autocapitalize="characters" autocomplete="off"><button class="mk-btn small primary" id="cpApply" type="button">Appliquer</button></div>' + (K.couponErr ? '<div class="mk-note err" id="cpErr" style="margin:8px 0 0">' + h(K.couponErr) + '</div>' : '')) + '</section>';
    // 4. Paiement
    const okW = Number(w.balance) >= Number(pv.total), okC = Number(w.card_balance) >= Number(pv.total);
    html += '<section class="mk-card mk-co"><h2><i class="fas fa-wallet"></i> Paiement HubIS</h2>';
    if (!w.exists) html += '<div class="mk-note warn">Vous n\'avez pas encore de compte HubIS. Ouvrez-le depuis « Mes revenus » dans votre espace, puis revenez payer. <a href="' + escapeAttr(walletLink()) + '">Aller à mon espace</a></div>';
    else if (w.status !== 'active') html += '<div class="mk-note err">Votre compte HubIS est suspendu. Contactez le support.</div>';
    else {
        const opt = (k, ic, label, bal, ok, hint) => '<label class="mk-pay' + (K.src === k ? ' on' : '') + (ok ? '' : ' off') + '"><input type="radio" name="src" value="' + k + '"' + (K.src === k ? ' checked' : '') + '><i class="fas ' + ic + '"></i><div><b>' + label + '</b><span>Solde : ' + h(MK.money(bal, cur)) + '</span>' + (ok ? '' : '<em>' + hint + '</em>') + '</div></label>';
        html += opt('wallet', 'fa-wallet', 'Compte HubIS', w.balance, okW, 'Solde insuffisant : il manque ' + h(MK.money(Number(pv.total) - Number(w.balance), cur)) + '.') +
            opt('card', 'fa-credit-card', 'Carte HubIS', w.card_balance, okC, 'Solde insuffisant : rechargez la carte depuis « Mes revenus ».');
        html += '<div class="mk-hint" style="margin-top:8px"><i class="fas fa-circle-info"></i> Les prix en ' + h(cur) + ' sont convertis depuis la devise de chaque article.</div>';
        if (!okW) html += '<a class="mk-btn gold block" id="rcLink" href="recharge.html" style="margin-top:10px"><i class="fas fa-mobile-screen"></i> Recharger mon compte (Mobile Money)</a>';
    }
    html += '</section>';
    // 4. Note + garantie
    html += '<section class="mk-card mk-co"><div class="mk-field" style="margin:0"><label for="coNote">Message pour le livreur (facultatif)</label><textarea class="mk-textarea" id="coNote" maxlength="300" style="min-height:70px" placeholder="Ex. : appeler avant de passer"></textarea></div></section>';
    html += '<div class="mk-ctrust"><div><i class="fas fa-lock"></i> <b>Argent bloqué jusqu\'à la livraison</b><br><span>Le vendeur n\'est payé qu\'après votre confirmation de réception, ou automatiquement 3 jours après la livraison.</span></div>' +
        '<div><i class="fas fa-rotate-left"></i> <b>Annulation et remboursement intégral</b><br><span>Vous pouvez annuler tant que la boutique n\'a pas accepté la commande.</span></div></div>';
    document.getElementById('app').innerHTML = html + '<div id="pinHost"></div>';
    wire();
    paintBar();
}

function paintBar() {
    let bar = document.getElementById('mkCartBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'mkCartBar'; bar.className = 'mk-cartbar mk-cartbar-pay'; document.body.appendChild(bar); }
    const pv = K.pv;
    bar.innerHTML = '<div class="mk-cartbar-tot"><div class="l">Total à payer</div><b>' + h(MK.money(pv.total, pv.currency)) + '</b><small>dont livraison ' + (Number(pv.shipping_total) > 0 ? h(MK.money(pv.shipping_total, pv.currency)) : 'gratuite') + (Number(pv.discount_total) > 0 ? ' · remise −' + h(MK.money(pv.discount_total, pv.currency)) : '') + '</small></div>' +
        '<button class="mk-btn gold" id="goPay"' + (canPay() ? '' : ' disabled') + '><i class="fas fa-lock"></i> Payer</button>';
    document.getElementById('goPay').addEventListener('click', askPin);
}

function wire() {
    document.querySelectorAll('input[name="src"]').forEach(r => r.addEventListener('change', () => { K.src = r.value; render(); }));
    const ca = document.getElementById('cpApply'), ci = document.getElementById('cpIn'), cr = document.getElementById('cpRemove');
    const applyCode = async () => { const v = (ci.value || '').trim().toUpperCase(); if (!v) return; K.coupon = v; K.couponErr = null; setLoader(true, 'Vérification du code...', 60); await load(); setLoader(false); };
    if (ca) ca.addEventListener('click', applyCode);
    if (ci) ci.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyCode(); } });
    if (cr) cr.addEventListener('click', async () => { K.coupon = null; K.couponErr = null; setLoader(true, 'Mise à jour...', 60); await load(); setLoader(false); });
    const c = document.getElementById('chgAddr'); if (c) c.addEventListener('click', openPicker);
    const n = document.getElementById('addAddr'); if (n) n.addEventListener('click', openAddr);
}

// ----- Adresses -----
function openAddr(addr) { MK.addrModal.open({ addr: addr || null, name: K.profile && (K.profile.display_name || K.profile.full_name) || '', forceDefault: !K.addrs.length, onSaved: async id => { const r = await sb.rpc('mk_address_list'); K.addrs = r.error ? K.addrs : r.data; K.addrId = id || K.addrId; closeModal('modalPick'); render(); } }); }
function openPicker() {
    let m = document.getElementById('modalPick');
    if (!m) { document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalPick"><div class="mk-sheet"><h3><i class="fas fa-location-dot"></i> Choisir une adresse</h3><div id="pickList"></div><div class="mk-row" style="margin-top:12px;justify-content:space-between"><button class="mk-btn line" id="pickNew"><i class="fas fa-plus"></i> Nouvelle adresse</button><button class="mk-btn ghost" id="pickClose">Fermer</button></div></div></div>'); document.getElementById('pickClose').onclick = () => closeModal('modalPick'); document.getElementById('pickNew').onclick = () => openAddr(); }
    document.getElementById('pickList').innerHTML = K.addrs.map(a => '<div class="mk-pick' + (a.id === K.addrId ? ' on' : '') + '" data-pick="' + a.id + '"><div>' + (a.label ? '<span class="mk-chip member">' + h(a.label) + '</span> ' : '') + (a.is_default ? '<span class="mk-chip platform">Par défaut</span>' : '') + '<div style="margin-top:4px">' + MK.addrLines(a) + '</div></div><button class="mk-btn small ghost" data-edit="' + a.id + '"><i class="fas fa-pen"></i></button></div>').join('');
    document.getElementById('pickList').onclick = e => {
        const ed = e.target.closest('[data-edit]'); if (ed) { e.stopPropagation(); return openAddr(K.addrs.find(a => a.id === Number(ed.dataset.edit))); }
        const p = e.target.closest('[data-pick]'); if (p) { K.addrId = Number(p.dataset.pick); closeModal('modalPick'); render(); }
    };
    openModal('modalPick');
}

// ----- Code PIN puis paiement -----
function askPin() {
    if (!canPay() || K.paying) return;
    const pv = K.pv;
    document.getElementById('pinHost').innerHTML = '<div class="mk-modal" id="modalPin"><div class="mk-sheet"><h3><i class="fas fa-lock"></i> Confirmer le paiement</h3>' +
        '<p class="mk-muted" style="margin-bottom:10px">Montant : <b>' + h(MK.money(pv.total, pv.currency)) + '</b> depuis votre ' + (K.src === 'card' ? 'carte' : 'compte') + ' HubIS.</p>' +
        '<div class="mk-field"><label for="pinIn">Votre code PIN HubIS (6 chiffres)</label><input class="mk-input mk-pin" id="pinIn" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="••••••"></div>' +
        '<div class="mk-note err" id="pinErr" hidden></div>' +
        '<div class="mk-row" style="margin-top:12px;justify-content:flex-end"><button class="mk-btn ghost" id="pinCancel">Annuler</button><button class="mk-btn primary" id="pinOk"><i class="fas fa-check"></i> Payer</button></div></div></div>';
    document.getElementById('pinCancel').onclick = () => closeModal('modalPin');
    document.getElementById('pinOk').onclick = pay;
    document.getElementById('pinIn').addEventListener('keydown', e => { if (e.key === 'Enter') pay(); });
    openModal('modalPin');
    setTimeout(() => { const i = document.getElementById('pinIn'); if (i) i.focus(); }, 80);
}
function pinErr(msg) { const e = document.getElementById('pinErr'); if (e) { e.hidden = !msg; e.textContent = msg || ''; } }

async function pay() {
    if (K.paying) return;
    const pin = document.getElementById('pinIn').value.trim();
    pinErr('');
    if (!/^[0-9]{6}$/.test(pin)) return pinErr('Saisissez votre code PIN à 6 chiffres.');
    K.paying = true; const ok = document.getElementById('pinOk'); ok.disabled = true; ok.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Paiement…';
    const note = (document.getElementById('coNote') || {}).value || '';
    const { data, error } = await sb.rpc('mk_checkout_place', { p_item_ids: K.ids, p_address_id: K.addrId, p_source: K.src, p_pin: pin, p_note: note.trim() || null, p_coupon: K.coupon, p_expected_total: Number(K.pv.total) });
    K.paying = false; ok.disabled = false; ok.innerHTML = '<i class="fas fa-check"></i> Payer';
    if (error) return pinErr(MK.errMsg(error));
    if (!data || data.ok === false) return pinErr((data && data.message) || 'Paiement refusé.');
    closeModal('modalPin');
    success(data);
}

function success(d) {
    const bar = document.getElementById('mkCartBar'); if (bar) bar.remove();
    MK.refreshCartCount();
    const one = d.orders.length === 1;
    document.getElementById('topTitle').textContent = 'Commande payée';
    document.getElementById('app').innerHTML = '<div class="mk-card mk-done"><div class="mk-done-ic"><i class="fas fa-check"></i></div><h2>Merci, votre paiement est confirmé !</h2>' +
        '<p class="mk-muted">' + h(MK.money(d.total, d.currency)) + ' débités. Votre argent est conservé en sécurité jusqu\'à la livraison.</p>' +
        '<div class="mk-done-list">' + d.orders.map(o => '<a href="commande-detail.html?id=' + encodeURIComponent(o.id) + '"><span><i class="fas fa-box"></i> ' + h(o.number) + ' · ' + h(o.seller) + '</span><b>' + h(MK.money(o.total, d.currency)) + '</b></a>').join('') + '</div>' +
        '<div class="mk-row" style="justify-content:center;margin-top:16px">' + (one ? '<a class="mk-btn primary" href="commande-detail.html?id=' + encodeURIComponent(d.orders[0].id) + '"><i class="fas fa-truck-fast"></i> Suivre ma commande</a>' : '<a class="mk-btn primary" href="commandes.html"><i class="fas fa-box"></i> Mes commandes</a>') + '<a class="mk-btn line" href="index.html">Continuer mes achats</a></div></div>';
    window.scrollTo(0, 0);
}
document.addEventListener('DOMContentLoaded', init);

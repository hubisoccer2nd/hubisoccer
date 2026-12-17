// ============================================================
//  HUBISOCCER — HUBICERTIF.JS
//  Demande de certification d'un compte de la communauté (badge ✔) :
//  forfait à la journée, à la semaine, au mois, au trimestre ou à l'année, payé avec le compte HubIS.
//  Tout est décidé côté serveur : prix, durée, paiement, remboursement, expiration.
// ============================================================
'use strict';

let HC = null;                 // état renvoyé par hubicertif_me()
let chosen = null;             // code du forfait choisi
let paySrc = 'wallet';
let busy = false;

// ========== DEBUT : SESSION ==========
async function initSessionAndProfile() {
    const auth = await requireAuth();
    if (!auth) return false;
    let attempts = 0;
    while ((!currentProfile || !currentProfile.hubisoccer_id) && attempts < 30) {
        await new Promise(r => setTimeout(r, 200));
        attempts++;
    }
    if (!currentProfile || !currentProfile.hubisoccer_id) {
        toast('Profil non chargé. Redirection...', 'error');
        window.location.href = 'feed-setup.html';
        return false;
    }
    document.getElementById('userName').textContent = currentProfile.full_name || currentProfile.display_name || 'Utilisateur';
    updateAvatarDisplay(currentProfile.avatar_url, currentProfile.full_name || currentProfile.display_name, 'userAvatar', 'userAvatarInitials');
    if (typeof applyRoleLinks === 'function') applyRoleLinks(currentProfile.role_code);
    else { const dd = document.getElementById('dropDashboard'); if (dd) dd.href = '../construction.html'; }
    return true;
}
function updateAvatarDisplay(url, name, imgId, initialsId) {
    const img = document.getElementById(imgId), ini = document.getElementById(initialsId);
    if (!img || !ini) return;
    if (url) { img.src = url; img.style.display = 'block'; ini.style.display = 'none'; }
    else { img.style.display = 'none'; ini.style.display = 'flex'; ini.textContent = getInitials(name); }
}
// ========== FIN : SESSION ==========

// ========== DEBUT : AFFICHAGE ==========
const nbsp = s => String(s).replace(/\u202f/g, '\u00a0');   // espace insécable ordinaire : visible avec toutes les polices
const fcfa = n => nbsp(new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(n))) + '\u00a0F\u00a0CFA';
function money(amount, cur) {
    const n = Number(amount); if (!isFinite(n)) return '—';
    const c = String(cur || 'XOF').toUpperCase();
    if (c === 'XOF' || c === 'XAF') return fcfa(n);
    try { return nbsp(new Intl.NumberFormat('fr-FR', { style: 'currency', currency: c, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n)); } catch (e) { return n + ' ' + c; }
}
function dateLong(iso) { try { return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }
function daysLeft(iso) { return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000)); }
const planLabel = code => ((HC && HC.plans || []).find(p => p.code === code) || {}).label || code;

function stateCard() {
    const s = HC, last = s.last || {};
    let cls = '', ic = 'fa-circle-question', title = 'Compte non certifié', text = 'Choisissez un forfait ci-dessous : le badge s\'affichera à côté du nom de votre communauté dès que l\'équipe aura validé votre demande.', actions = '';
    if (s.certified) {
        cls = 'ok'; ic = 'fa-circle-check'; title = 'Votre compte est certifié';
        text = s.until ? 'Votre badge est actif jusqu\'au <b>' + escapeHtml(dateLong(s.until)) + '</b> (encore ' + daysLeft(s.until) + ' jour' + (daysLeft(s.until) > 1 ? 's' : '') + '). Vous pouvez le prolonger à tout moment : la nouvelle durée s\'ajoute à la suite.' : 'Votre badge est actif.';
    } else if (s.pending) {
        cls = 'wait'; ic = 'fa-hourglass-half'; title = 'Demande en cours d\'examen';
        text = 'Forfait <b>' + escapeHtml(planLabel(last.plan_code)) + '</b> payé. L\'équipe HubISoccer examine votre compte et vous prévient dès que la décision est prise. Si la demande est refusée, vous êtes remboursé.';
        actions = '<button class="btn-ghost" id="hcCancel" type="button"><i class="fas fa-rotate-left"></i> Annuler et être remboursé</button>';
    } else if (last.status === 'rejected') {
        cls = 'ko'; ic = 'fa-circle-xmark'; title = 'Dernière demande refusée';
        text = 'Motif : ' + escapeHtml(last.note || 'non précisé') + (last.refunded ? '. Votre paiement vous a été remboursé.' : '.') + ' Vous pouvez refaire une demande.';
    } else if (last.status === 'revoked') {
        cls = 'ko'; ic = 'fa-ban'; title = 'Certification retirée';
        text = 'Motif : ' + escapeHtml(last.note || 'non précisé') + '. Une nouvelle demande passera par un nouvel examen.';
    } else if (last.status === 'expired') {
        cls = 'wait'; ic = 'fa-clock'; title = 'Votre certification a expiré';
        text = 'Le badge n\'est plus affiché depuis le ' + escapeHtml(dateLong(last.ends_at)) + '. Renouvelez-le ci-dessous : <b>pas de nouvel examen</b>, il est réactivé tout de suite.';
    } else if (last.status === 'cancelled') {
        text = 'Votre dernière demande a été annulée et remboursée. Vous pouvez en faire une nouvelle quand vous voulez.';
    }
    return '<section class="hc-card"><div class="hc-state ' + cls + '"><div class="hc-state-ic"><i class="fas ' + ic + '"></i></div><div><b>' + title + '</b><p>' + text + '</p>' + (actions ? '<div class="hc-actions">' + actions + '</div>' : '') + '</div></div></section>';
}

function plansCard() {
    const s = HC, w = s.wallet || {};
    const renewal = s.certified || s.fast_track;
    const locked = s.pending;
    const best = (s.plans || []).reduce((a, p) => (a == null || p.price_xof / p.days < a.price_xof / a.days) ? p : a, null);
    const cards = (s.plans || []).map(p => {
        const perDay = p.price_xof / p.days;
        const conv = w.currency && w.currency !== 'XOF' && w.currency !== 'XAF' && p.amount != null ? '<span class="c">≈ ' + escapeHtml(money(p.amount, w.currency)) + '</span>' : '';
        return '<button type="button" class="hc-plan' + (chosen === p.code ? ' on' : '') + '" data-plan="' + escapeAttr(p.code) + '"' + (locked ? ' disabled' : '') + '>' +
            (best && best.code === p.code && p.days > 1 ? '<span class="tag">Meilleur prix</span>' : '') +
            '<span class="l">' + escapeHtml(p.label) + '</span><span class="d">' + escapeHtml(p.days) + ' jour' + (p.days > 1 ? 's' : '') + (p.days > 1 ? ' · ' + escapeHtml(fcfa(Math.round(perDay))) + '/jour' : '') + '</span>' +
            '<span class="p">' + escapeHtml(fcfa(p.price_xof)) + '</span>' + conv + '</button>';
    }).join('');
    const p = (s.plans || []).find(x => x.code === chosen);
    let go = '';
    if (!w.exists) go = '<div class="hc-note red">Il vous faut un compte HubIS pour payer. Ouvrez-le depuis « Mes revenus » dans votre espace, puis revenez ici.</div>';
    else if (w.status !== 'active') go = '<div class="hc-note red">Votre compte HubIS est suspendu. Contactez le support.</div>';
    else go = '<button class="btn-primary" id="hcGo" type="button"' + (p && !locked ? '' : ' disabled') + '><i class="fas fa-' + (renewal ? 'rotate' : 'certificate') + '"></i> ' + (p ? (renewal ? 'Renouveler' : 'Demander la certification') + ' — ' + escapeHtml(p.label) + ' · ' + escapeHtml(fcfa(p.price_xof)) : (locked ? 'Une demande est déjà en cours' : 'Choisissez un forfait')) + '</button>' +
        '<span class="hint">' + (renewal ? 'Votre compte a déjà été validé : le renouvellement est activé immédiatement, sans nouvel examen.' : 'Le forfait est payé maintenant avec votre compte HubIS. S\'il est refusé, vous êtes remboursé intégralement ; s\'il est accepté, la durée commence à ce moment-là.') + '</span>';
    return '<section class="hc-card"><h2><i class="fas fa-tags"></i> ' + (renewal ? 'Prolonger mon badge' : 'Choisir mon forfait') + '</h2><div class="hc-plans" id="hcPlans">' + cards + '</div><div class="hc-go">' + go + '</div></section>';
}

function infoCard() {
    return '<section class="hc-card"><h2><i class="fas fa-circle-info"></i> Comment ça marche</h2><ol class="hc-steps" style="padding:0">' +
        '<li><div><b>Choisissez un forfait</b><span>Journée, semaine, mois, trimestre ou année : plus la durée est longue, moins le jour coûte cher.</span></div></li>' +
        '<li><div><b>Payez avec votre compte HubIS</b><span>Le montant est converti dans la devise de votre compte au taux du jour.</span></div></li>' +
        '<li><div><b>L\'équipe examine votre compte</b><span>Compte authentique, communauté active, respect des règles. Remboursement total en cas de refus.</span></div></li>' +
        '<li><div><b>Votre badge ✔ s\'affiche</b><span>À côté de votre nom partout dans la communauté, jusqu\'à la fin du forfait. Vous recevez un rappel 3 jours avant.</span></div></li></ol>' +
        '<div class="hc-note" style="margin-top:14px"><i class="fas fa-triangle-exclamation"></i> Le badge peut être retiré en cas de manquement aux règles (faux compte, usurpation, contenu trompeur). Un badge retiré n\'est pas remboursé.</div></section>';
}

function hero() {
    return '<section class="hc-hero"><h1><i class="fas fa-award"></i> HubiCertif</h1><p>Le badge de confiance de HubISoccer : il montre à tous que votre compte est authentique et vérifié par l\'équipe, comme les comptes certifiés des grands réseaux.</p></section>';
}

function render() {
    const app = document.getElementById('hcApp');
    app.innerHTML = hero() + stateCard() + plansCard() + infoCard();
    document.getElementById('hcPlans').addEventListener('click', e => { const b = e.target.closest('[data-plan]'); if (b && !b.disabled) { chosen = b.dataset.plan; render(); } });
    const go = document.getElementById('hcGo'); if (go) go.addEventListener('click', openPay);
    const c = document.getElementById('hcCancel'); if (c) c.addEventListener('click', () => openModal('modalCancel'));
}
// ========== FIN : AFFICHAGE ==========

// ========== DEBUT : PAIEMENT ==========
function openPay() {
    const p = (HC.plans || []).find(x => x.code === chosen), w = HC.wallet || {};
    if (!p) return;
    const amt = Number(p.amount);
    const okW = Number(w.balance) >= amt, okC = Number(w.card_balance) >= amt;
    if (!(paySrc === 'card' ? okC : okW)) paySrc = okW ? 'wallet' : okC ? 'card' : 'wallet';
    const renewal = HC.certified || HC.fast_track;
    document.getElementById('payBody').innerHTML =
        '<div class="hc-pay-line"><span>Forfait</span><b>' + escapeHtml(p.label) + ' · ' + escapeHtml(p.days) + ' j</b></div>' +
        '<div class="hc-pay-line"><span>Prix</span><b>' + escapeHtml(fcfa(p.price_xof)) + '</b></div>' +
        (w.currency && w.currency !== 'XOF' && w.currency !== 'XAF' ? '<div class="hc-pay-line"><span>Débité sur votre compte</span><b>' + escapeHtml(money(amt, w.currency)) + '</b></div>' : '') +
        '<div class="hc-src' + (paySrc === 'wallet' ? ' on' : '') + (okW ? '' : ' off') + '" data-src="wallet"><i class="fas fa-wallet"></i><div><b>Compte HubIS</b><small>Solde : ' + escapeHtml(money(w.balance, w.currency)) + '</small>' + (okW ? '' : '<em>Solde insuffisant</em>') + '</div></div>' +
        '<div class="hc-src' + (paySrc === 'card' ? ' on' : '') + (okC ? '' : ' off') + '" data-src="card"><i class="fas fa-credit-card"></i><div><b>Carte HubIS</b><small>Solde : ' + escapeHtml(money(w.card_balance, w.currency)) + '</small>' + (okC ? '' : '<em>Solde insuffisant</em>') + '</div></div>' +
        (!okW && !okC ? '<div class="hc-note red">Solde insuffisant. <a href="../market/recharge.html" style="color:var(--primary);font-weight:700">Recharger mon compte (Mobile Money)</a></div>' : '') +
        '<label style="display:block;margin-top:12px;font-size:.84rem;font-weight:600" for="payPin">Votre code PIN HubIS (6 chiffres)</label>' +
        '<input class="hc-pin" id="payPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="••••••">' +
        '<div class="hc-note">' + (renewal ? 'Renouvellement immédiat, sans nouvel examen.' : 'Si la demande est refusée, vous êtes remboursé intégralement.') + '</div>' +
        '<div class="hc-err" id="payErr" hidden></div>';
    document.getElementById('payBody').onclick = e => { const s = e.target.closest('[data-src]'); if (!s) return; const k = s.dataset.src; if (k === 'card' ? okC : okW) { paySrc = k; document.querySelectorAll('#payBody .hc-src').forEach(x => x.classList.toggle('on', x.dataset.src === k)); } };
    document.getElementById('payOk').disabled = !(okW || okC);
    openModal('modalPay');
    setTimeout(() => { const i = document.getElementById('payPin'); if (i) i.focus(); }, 80);
}
function payErr(m) { const e = document.getElementById('payErr'); if (e) { e.hidden = !m; e.textContent = m || ''; } }

async function pay() {
    if (busy) return;
    const pin = (document.getElementById('payPin').value || '').trim();
    payErr('');
    if (!/^[0-9]{6}$/.test(pin)) return payErr('Saisissez votre code PIN à 6 chiffres.');
    busy = true; const b = document.getElementById('payOk'); b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Paiement…';
    const { data, error } = await sb.rpc('hubicertif_request', { p_plan: chosen, p_source: paySrc, p_pin: pin });
    busy = false; b.disabled = false; b.innerHTML = '<i class="fas fa-check"></i> Payer';
    if (error) return payErr(error.message || 'Paiement impossible.');
    if (!data || data.ok === false) return payErr((data && data.message) || 'Paiement refusé.');
    closeModal('modalPay');
    toast(data.status === 'approved' ? 'Badge prolongé jusqu\'au ' + dateLong(data.ends_at) + ' ✅' : 'Demande envoyée : l\'équipe va examiner votre compte ✅', 'success');
    chosen = null;
    await load();
}

async function cancelRequest() {
    if (busy) return;
    busy = true; const b = document.getElementById('cancelOk'); b.disabled = true;
    const { data, error } = await sb.rpc('hubicertif_cancel');
    busy = false; b.disabled = false;
    closeModal('modalCancel');
    if (error) return toast(error.message || 'Annulation impossible', 'error');
    toast(data && data.refunded ? 'Demande annulée : vous êtes remboursé ✅' : 'Demande annulée', 'success');
    await load();
}
// ========== FIN : PAIEMENT ==========

async function load() {
    const { data, error } = await sb.rpc('hubicertif_me');
    if (error || !data) {
        document.getElementById('hcApp').innerHTML = '<div class="hc-card"><b>Impossible de charger HubiCertif</b><p style="color:var(--gray);margin-top:6px">' + escapeHtml((error && error.message) || 'Réessayez dans un instant.') + '</p></div>';
        return;
    }
    HC = data;
    if (HC.plans && !HC.plans.some(p => p.code === chosen)) chosen = null;
    render();
}

async function init() {
    setLoader(true, 'Vérification de la session...', 30);
    const ok = await initSessionAndProfile();
    if (!ok) { setLoader(false); return; }
    await load();
    setLoader(false);
    document.getElementById('payOk').addEventListener('click', pay);
    document.getElementById('cancelOk').addEventListener('click', cancelRequest);
    document.getElementById('modalPay').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'payPin') pay(); });
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'feed.html'; });
    document.getElementById('userMenu').addEventListener('click', e => { e.stopPropagation(); document.getElementById('userDropdown').classList.toggle('show'); });
    document.addEventListener('click', () => { const d = document.getElementById('userDropdown'); if (d) d.classList.remove('show'); });
    document.querySelectorAll('.c-modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeModal(m.id); }));
    const lo = document.getElementById('dropLogout'); if (lo) lo.addEventListener('click', logout);
}
document.addEventListener('DOMContentLoaded', init);

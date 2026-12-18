// ============================================================
//  HUBISOCCER — HUBIMARKET · RECHARGER MON COMPTE HUBIS (recharge.js)
//  Paiement par Mobile Money ou carte via FedaPay. Le crédit est décidé par le serveur
//  (fonction fedapay-pay / notification de FedaPay) : cette page ne fait que lancer le paiement
//  puis demander au serveur si l'argent est bien arrivé.
// ============================================================
'use strict';

const R = { wallet: null, amount: 0, busy: false, tx: null };
const h = escapeHtml;
const QUICK = [1000, 2000, 5000, 10000, 25000, 50000];
const MIN = 500, MAX = 500000;
const POLL = window.__RECHARGE_POLL || { ms: 3000, max: 40 };
const fcfa = n => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(n) + ' F CFA';

async function init() {
    setLoader(true, 'Chargement de votre compte...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1 && !/[?&]id=/.test(location.search)) history.back(); else location.href = 'vous.html'; });
    MK.mountTabs('me');
    const qs = new URLSearchParams(location.search);
    const tx = Number(qs.get('id')) > 0 ? Number(qs.get('id')) : null;
    if (tx) { setLoader(false); return verifyReturn(tx); }
    try { R.tx = Number(sessionStorage.getItem('mkRechargeTx')) || null; } catch (e) { R.tx = null; }
    await loadWallet();
    setLoader(false);
    renderForm();
}

async function loadWallet() {
    const { data } = await sb.from('supabaseAuthPrive_hubis_wallets').select('balance,card_balance,currency,status').eq('auth_uuid', (await sb.auth.getUser()).data.user.id).maybeSingle();
    R.wallet = data || null;
    await MK.loadRates();
}

function convertedHint(amount) {
    const w = R.wallet; if (!w || !amount) return '';
    const cur = String(w.currency || '').toUpperCase();
    if (cur === 'XOF' || cur === 'XAF') return '';
    const c = MK.convert(amount, 'XOF', cur);
    return c == null ? '' : 'Votre compte sera crédité d\'environ <b>' + h(MK.money(c, cur)) + '</b> (taux du jour).';
}

function renderForm(msg) {
    const w = R.wallet;
    const app = document.getElementById('app');
    if (!w) { app.innerHTML = '<div class="mk-card mk-vide"><i class="fas fa-wallet"></i><h2>Pas encore de compte HubIS</h2><p class="mk-muted" style="margin:6px 0 14px">Ouvrez votre compte depuis « Mes revenus » dans votre espace, puis revenez le recharger.</p><a class="mk-btn primary" href="vous.html">Retour</a></div>'; return; }
    if (w.status && w.status !== 'active') { app.innerHTML = '<div class="mk-note err">Votre compte HubIS est suspendu. Contactez le support.</div>'; return; }
    app.innerHTML =
        '<section class="mk-card"><div class="mk-rc-bal"><span>Solde de votre compte</span><b>' + h(MK.money(w.balance, w.currency)) + '</b></div>' +
        '<p class="mk-muted" style="margin-top:4px">Rechargez par Mobile Money (MTN, Moov…) ou par carte bancaire. L\'argent arrive sur votre compte HubIS dès que le paiement est confirmé.</p></section>' +
        (R.tx ? '<div class="mk-note warn" id="rcPending">Un paiement est peut-être en cours de confirmation. <button class="mk-btn small gold" id="rcCheck" type="button" style="margin-left:6px">Vérifier mon paiement</button></div>' : '') +
        (msg ? '<div class="mk-note err" id="rcMsg">' + h(msg) + '</div>' : '') +
        '<section class="mk-card"><h2><i class="fas fa-mobile-screen"></i> Montant à recharger</h2>' +
        '<div class="mk-rc-quick" id="rcQuick">' + QUICK.map(n => '<button type="button" class="mk-pill" data-q="' + n + '">' + h(fcfa(n)) + '</button>').join('') + '</div>' +
        '<div class="mk-field" style="margin-top:12px"><label for="rcAmount">Autre montant (en francs CFA)</label><input class="mk-input" id="rcAmount" type="number" inputmode="numeric" min="' + MIN + '" max="' + MAX + '" step="1" placeholder="Ex. 15000"><div class="mk-hint" id="rcHint">De ' + h(fcfa(MIN)) + ' à ' + h(fcfa(MAX)) + ' par recharge.</div></div>' +
        '<div class="mk-note" id="rcConv" hidden></div>' +
        '<button class="mk-btn gold block" id="rcGo" type="button" disabled><i class="fas fa-lock"></i> Payer</button>' +
        '<p class="mk-muted" style="margin-top:10px;font-size:.78rem"><i class="fas fa-shield-halved"></i> Le paiement se fait sur la page sécurisée de FedaPay. HubISoccer ne voit ni votre numéro ni vos codes.</p></section>';
    const inp = document.getElementById('rcAmount');
    const upd = () => {
        const v = Number(inp.value);
        R.amount = Number.isInteger(v) && v >= MIN && v <= MAX ? v : 0;
        document.getElementById('rcGo').disabled = !R.amount || R.busy;
        document.getElementById('rcGo').innerHTML = '<i class="fas fa-lock"></i> Payer' + (R.amount ? ' ' + h(fcfa(R.amount)) : '');
        const cv = document.getElementById('rcConv'); const t = convertedHint(R.amount); cv.hidden = !t; cv.innerHTML = t;
        document.querySelectorAll('#rcQuick [data-q]').forEach(b => b.classList.toggle('on', Number(b.dataset.q) === R.amount));
    };
    inp.addEventListener('input', upd);
    document.getElementById('rcQuick').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) { inp.value = b.dataset.q; upd(); } });
    document.getElementById('rcGo').addEventListener('click', startPayment);
    const chk = document.getElementById('rcCheck'); if (chk) chk.addEventListener('click', () => verifyReturn(R.tx));
}

async function fnError(error) {
    try { const j = await error.context.json(); if (j && j.error) return j.error; } catch (e) { /* message générique */ }
    return 'Le service de paiement est momentanément indisponible. Réessayez dans un instant.';
}

async function startPayment() {
    if (R.busy || !R.amount) return;
    R.busy = true;
    const b = document.getElementById('rcGo'); b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Ouverture du paiement…';
    const { data, error } = await sb.functions.invoke('fedapay-pay', { body: { action: 'create', amount: R.amount } });
    R.busy = false;
    if (error || !data || !data.url) { const m = error ? await fnError(error) : 'Paiement indisponible pour le moment.'; renderForm(m); return; }
    try { sessionStorage.setItem('mkRechargeTx', String(data.tx)); } catch (e) { /* facultatif */ }
    location.href = data.url;
}

// ----- Retour de FedaPay : on demande au serveur si le paiement est arrivé -----
function renderState(kind, title, text, extra) {
    const ic = { wait: 'fa-spinner fa-spin', ok: 'fa-circle-check', ko: 'fa-circle-xmark', warn: 'fa-triangle-exclamation' }[kind];
    document.getElementById('topTitle').textContent = kind === 'ok' ? 'Compte rechargé' : 'Recharge du compte';
    document.getElementById('app').innerHTML = '<div class="mk-card mk-done"><div class="mk-done-ic ' + (kind === 'ok' ? '' : kind) + '"><i class="fas ' + ic + '"></i></div><h2>' + h(title) + '</h2><p class="mk-muted">' + text + '</p>' + (extra || '') + '</div>';
}

// Retour à la page d'où la recharge est partie (ex. le wallet d'un espace), si elle est sur le site.
function backUrl() {
    try {
        const b = sessionStorage.getItem('mkRechargeBack');
        if (!b) return null;
        const u = new URL(b, location.href);
        return u.origin === location.origin && /\/hubisapp\//.test(u.pathname) ? u.href : null;
    } catch (e) { return null; }
}

async function verifyReturn(tx) {
    renderState('wait', 'Vérification du paiement…', 'Nous confirmons votre paiement auprès de FedaPay. Cela prend quelques secondes.');
    for (let i = 0; i < POLL.max; i++) {
        const { data, error } = await sb.functions.invoke('fedapay-pay', { body: { action: 'verify', tx: tx } });
        if (error) { renderState('warn', 'Vérification impossible', h(await fnError(error)), '<div class="mk-row" style="justify-content:center;margin-top:14px"><a class="mk-btn line" href="vous.html">Retour</a></div>'); return; }
        const st = data && data.status;
        if (st === 'approved') {
            const back = backUrl();
            try { sessionStorage.removeItem('mkRechargeTx'); sessionStorage.removeItem('mkRechargeBack'); } catch (e) { /* facultatif */ }
            const cr = data.credit_amount != null ? ' ' + h(MK.money(data.credit_amount, data.credit_currency)) : '';
            renderState('ok', 'Paiement confirmé !', 'Votre compte HubIS a été crédité' + (cr ? ' de <b>' + cr.trim() + '</b>' : '') + '. Vous pouvez maintenant payer vos commandes.',
                '<div class="mk-row" style="justify-content:center;margin-top:16px">' +
                (back ? '<a class="mk-btn primary" href="' + h(back) + '"><i class="fas fa-wallet"></i> Retour à mon wallet</a><a class="mk-btn line" href="panier.html"><i class="fas fa-cart-shopping"></i> Mon panier</a>'
                      : '<a class="mk-btn primary" href="panier.html"><i class="fas fa-cart-shopping"></i> Retour au panier</a><a class="mk-btn line" href="index.html">Continuer mes achats</a>') + '</div>');
            return;
        }
        if (st === 'failed') { try { sessionStorage.removeItem('mkRechargeTx'); sessionStorage.removeItem('mkRechargeBack'); } catch (e) { /* facultatif */ } renderState('ko', 'Paiement non abouti', 'Le paiement a été refusé ou annulé : aucun montant n\'a été prélevé sur votre compte HubIS.', '<div class="mk-row" style="justify-content:center;margin-top:16px"><a class="mk-btn primary" href="recharge.html"><i class="fas fa-rotate-right"></i> Réessayer</a></div>'); return; }
        if (st === 'mismatch') { renderState('warn', 'Montant non conforme', 'Le montant payé ne correspond pas à votre demande. Contactez le support en indiquant le numéro de transaction <b>' + h(tx) + '</b>.', '<div class="mk-row" style="justify-content:center;margin-top:16px"><a class="mk-btn line" href="vous.html">Retour</a></div>'); return; }
        await new Promise(r => setTimeout(r, POLL.ms));
    }
    renderState('warn', 'Confirmation en attente', 'FedaPay n\'a pas encore confirmé votre paiement. Si vous avez bien payé, votre compte sera crédité automatiquement dès que la confirmation arrive : inutile de payer une seconde fois.',
        '<div class="mk-row" style="justify-content:center;margin-top:16px"><button class="mk-btn primary" id="rcAgain" type="button"><i class="fas fa-rotate"></i> Vérifier à nouveau</button><a class="mk-btn line" href="vous.html">Retour</a></div>');
    document.getElementById('rcAgain').addEventListener('click', () => verifyReturn(tx));
}

document.addEventListener('DOMContentLoaded', init);

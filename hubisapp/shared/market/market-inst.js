// ============================================================
//  HUBISOCCER — HUBIMARKET · PAIEMENT ÉCHELONNÉ (market-inst.js)
//  Outils communs : réglages du vendeur (par article), conditions affichées à l'acheteur,
//  calendrier d'échéances, suivi d'un plan et paiement d'une échéance.
//  Les montants réels viennent toujours du serveur ; les exemples montrés au vendeur sont indicatifs.
// ============================================================
(function () {
    'use strict';
    const M = window.MK, h = escapeHtml, a = escapeAttr;
    const I = M.inst = {};
    const EVERY = [[7, 'Chaque semaine (7 jours)'], [14, 'Toutes les 2 semaines (14 jours)'], [30, 'Chaque mois (30 jours)']];
    const EVERY_SHORT = { 7: 'chaque semaine', 14: 'toutes les 2 semaines', 30: 'chaque mois' };
    const DAY_PRESETS = [30, 60, 90, 180, 365];
    const INT_CUR = { XOF: 1, XAF: 1 };
    I.EVERY_SHORT = EVERY_SHORT;
    I.MODES = { credit: 'Le client prend d\'abord', layaway: 'Payé petit à petit avant livraison' };
    I.INST_ST = { pending: ['À venir', 'pending'], late: ['En retard', 'late'], paid: ['Payée', 'paid'], cancelled: ['Annulée', 'cancelled'] };
    I.PLAN_ST = { active: ['En cours', 'pending'], done: ['Terminé', 'paid'], defaulted: ['En retard', 'late'], cancelled: ['Annulé', 'cancelled'], written_off: ['Clôturé', 'cancelled'] };

    function up(x, cur) { return INT_CUR[String(cur || 'XOF').toUpperCase()] ? Math.ceil(x - 1e-9) : Math.ceil(x * 100 - 1e-9) / 100; }
    function down(x, cur) { return INT_CUR[String(cur || 'XOF').toUpperCase()] ? Math.floor(x + 1e-9) : Math.floor(x * 100 + 1e-9) / 100; }
    function chip(map, k) { const e = map[k] || [k, 'pending']; return '<span class="mk-inst-chip ' + a(e[1]) + '">' + h(e[0]) + '</span>'; }
    I.chipInst = function (k) { return chip(I.INST_ST, k); };
    I.chipPlan = function (k) { return chip(I.PLAN_ST, k); };

    // ----- Limites fixées par l'administration -----
    I.limits = null;
    I.loadLimits = async function () {
        if (I.limits) return I.limits;
        try { const r = await sb.rpc('mk_installment_limits'); I.limits = (r.error || !r.data) ? { enabled: false, min_pct_floor: 10, max_days: 365 } : r.data; }
        catch (e) { I.limits = { enabled: false, min_pct_floor: 10, max_days: 365 }; }
        return I.limits;
    };

    // ----- Exemple indicatif (même calcul que le serveur) -----
    I.example = function (v, price, cur) {
        const p = Number(price); if (!(p > 0) || !(v.pct > 0) || !(v.days > 0) || !(v.every > 0)) return null;
        const dep = up(p * v.pct / 100, cur), rem = p - dep; if (!(rem > 0)) return null;
        const n = Math.max(1, Math.ceil(v.days / v.every));
        return { deposit: dep, remaining: rem, n: n, per: down(rem / n, cur), days: v.days, every: v.every };
    };
    function exampleHtml(v, price, cur) {
        const ex = I.example(v, price, cur);
        if (!ex) return 'Indiquez le prix de l\'article pour voir un exemple.';
        return 'Exemple pour <b>' + h(M.money(price, cur)) + '</b> : acompte de <b>' + h(M.money(ex.deposit, cur)) + '</b>, puis <b>' + ex.n + '</b> échéance' + (ex.n > 1 ? 's' : '') + ' d\'environ <b>' + h(M.money(ex.per, cur)) + '</b> (' + h(EVERY_SHORT[v.every] || '') + '), tout est payé en <b>' + ex.days + ' jours</b> au plus.';
    }

    // ----- Formulaire du vendeur (éditeur d'article et fenêtre « Paiement échelonné ») -----
    I.formHtml = function (id, v, L) {
        v = Object.assign({ credit: false, layaway: false, pct: 30, days: 90, every: 30, minOrder: null }, v || {});
        v.pct = Number(v.pct); v.days = Number(v.days); v.every = Number(v.every);
        L = L || { min_pct_floor: 10, max_days: 365 };
        const on = v.credit || v.layaway;
        return '<div class="mk-inst-form" id="' + id + '">' +
            '<label class="mk-check"><input type="checkbox" id="' + id + 'Cr"' + (v.credit ? ' checked' : '') + '><span></span> <b>Le client prend d\'abord</b></label>' +
            '<div class="mk-hint mk-inst-sub">Il paie un acompte, reçoit l\'article, puis paie le reste petit à petit. Vous êtes payé au fil de ses paiements.</div>' +
            '<label class="mk-check"><input type="checkbox" id="' + id + 'Lay"' + (v.layaway ? ' checked' : '') + '><span></span> <b>Le client paie petit à petit avant de prendre</b></label>' +
            '<div class="mk-hint mk-inst-sub">Il paie par échéances et ne reçoit l\'article que lorsque tout est payé. S\'il ne finit pas à temps, il est remboursé et l\'article est remis en vente.</div>' +
            '<div id="' + id + 'Opts"' + (on ? '' : ' hidden') + '>' +
            '<div class="mk-grid2"><div class="mk-field"><label for="' + id + 'Pct">Acompte minimum (%)</label><input class="mk-input" id="' + id + 'Pct" type="number" inputmode="numeric" min="' + a(L.min_pct_floor) + '" max="90" step="1" value="' + a(v.pct) + '"><div class="mk-hint">Entre ' + h(L.min_pct_floor) + ' et 90 %, par exemple 25 % ou 40 %.</div></div>' +
            '<div class="mk-field"><label for="' + id + 'Days">Délai pour finir de payer (jours)</label><input class="mk-input" id="' + id + 'Days" type="number" inputmode="numeric" min="7" max="' + a(L.max_days) + '" step="1" value="' + a(v.days) + '"><div class="mk-hint">De 7 à ' + h(L.max_days) + ' jours.</div></div></div>' +
            '<div class="mk-row" style="margin:-4px 0 10px">' + DAY_PRESETS.filter(d => d <= L.max_days).map(d => '<button type="button" class="mk-pill" data-days="' + d + '">' + (d === 365 ? '1 an' : d + ' j') + '</button>').join('') + '</div>' +
            '<div class="mk-field"><label for="' + id + 'Every">Rythme des échéances</label><select class="mk-select" id="' + id + 'Every">' + EVERY.map(e => '<option value="' + e[0] + '"' + (e[0] === v.every ? ' selected' : '') + '>' + e[1] + '</option>').join('') + '</select></div>' +
            '<div class="mk-field"><label for="' + id + 'Min">Commande minimale pour proposer ce paiement <span class="mk-muted">(facultatif)</span></label><input class="mk-input" id="' + id + 'Min" type="number" inputmode="decimal" min="0" step="any" placeholder="Aucune limite" value="' + (v.minOrder > 0 ? a(v.minOrder) : '') + '"><div class="mk-hint">Laissez vide : le paiement en plusieurs fois est proposé quel que soit le montant de la commande. Sinon, il ne l\'est qu\'à partir de ce montant (dans la devise de l\'article).</div></div>' +
            '<div class="mk-note" id="' + id + 'Ex"></div></div></div>';
    };
    I.formRead = function (id) {
        const g = x => document.getElementById(id + x);
        const mo = String(g('Min').value || '').trim().replace(',', '.');
        return { credit: g('Cr').checked, layaway: g('Lay').checked, pct: Number(g('Pct').value), days: Number(g('Days').value), every: Number(g('Every').value), minOrder: mo === '' ? null : Number(mo) };
    };
    I.formCheck = function (v, L) {
        if (!(v.credit || v.layaway)) return '';
        if (!Number.isInteger(v.pct) || v.pct < L.min_pct_floor || v.pct > 90) return 'L\'acompte minimum doit être un nombre entier entre ' + L.min_pct_floor + ' et 90 %.';
        if (!Number.isInteger(v.days) || v.days < 7 || v.days > L.max_days) return 'Le délai doit être un nombre entier de jours entre 7 et ' + L.max_days + '.';
        if ([7, 14, 30].indexOf(v.every) === -1) return 'Choisissez le rythme des échéances.';
        if (v.minOrder != null && !(v.minOrder >= 0 && v.minOrder <= 1e9)) return 'La commande minimale doit être un montant positif, ou laissée vide.';
        return '';
    };
    I.formBind = function (id, getCtx, onChange) {
        const root = document.getElementById(id); if (!root) return;
        const refresh = () => {
            const v = I.formRead(id), c = getCtx() || {};
            document.getElementById(id + 'Opts').hidden = !(v.credit || v.layaway);
            document.getElementById(id + 'Ex').innerHTML = exampleHtml(v, c.price, c.cur);
        };
        const changed = () => { refresh(); if (onChange) onChange(); };
        root.addEventListener('input', changed); root.addEventListener('change', changed);
        root.addEventListener('click', e => { const b = e.target.closest('[data-days]'); if (b) { document.getElementById(id + 'Days').value = b.dataset.days; changed(); } });
        refresh();
    };
    I.refreshExample = function (id) { const e = document.getElementById(id); if (e) e.dispatchEvent(new Event('input', { bubbles: true })); };
    I.fromProduct = function (p) { return { credit: !!p.inst_credit, layaway: !!p.inst_layaway, pct: Number(p.inst_min_pct) || 30, days: Number(p.inst_days) || 90, every: Number(p.inst_every) || 30, minOrder: Number(p.inst_min_order) > 0 ? Number(p.inst_min_order) : null }; };
    I.sellerNote = function (p) {
        if (!(p.inst_credit || p.inst_layaway)) return '';
        const modes = [p.inst_credit ? 'le client prend d\'abord' : '', p.inst_layaway ? 'payé avant livraison' : ''].filter(Boolean).join(' · ');
        return '<div class="mk-note" style="margin:6px 0 0"><i class="fas fa-calendar-check"></i> Paiement échelonné : ' + h(modes) + ' — acompte ' + Number(p.inst_min_pct) + ' % minimum, ' + Number(p.inst_days) + ' jours, ' + h(EVERY_SHORT[p.inst_every] || '') + (Number(p.inst_min_order) > 0 ? ', dès ' + h(M.money(p.inst_min_order, p.currency)) + ' de commande' : '') + '.</div>';
    };

    // ----- Fenêtre vendeur : régler un article déjà créé (sans le renvoyer en validation) -----
    let tgt = null, after = null;
    I.openSeller = async function (p, cb) {
        if (!p) return;
        const L = await I.loadLimits();
        if (!L.enabled) return toast('Le paiement échelonné est momentanément indisponible.', 'warning');
        tgt = p; after = cb || null;
        const old = document.getElementById('modalInst'); if (old) old.remove();
        document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalInst"><div class="mk-sheet"><h3><i class="fas fa-calendar-check"></i> Paiement échelonné</h3><p class="mk-muted" style="margin-bottom:10px">' + h(p.title) + '</p>' +
            I.formHtml('smI', I.fromProduct(p), L) +
            '<div class="mk-note" style="margin:10px 0">Ce réglage s\'applique tout de suite, sans renvoyer l\'article en validation. L\'acheteur choisit le mode au moment de payer ; les commandes déjà passées ne changent pas.</div>' +
            '<div class="mk-note err" id="smIErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="smINo" type="button">Annuler</button><button class="mk-btn primary" id="smIYes" type="button"><i class="fas fa-check"></i> Enregistrer</button></div></div></div>');
        document.getElementById('smINo').onclick = () => closeModal('modalInst');
        document.getElementById('smIYes').onclick = saveSeller;
        I.formBind('smI', () => ({ price: tgt.price, cur: tgt.currency }));
        openModal('modalInst');
    };
    async function saveSeller() {
        const err = document.getElementById('smIErr'); err.hidden = true;
        const v = I.formRead('smI'), L = await I.loadLimits(), bad = I.formCheck(v, L);
        if (bad) { err.hidden = false; err.textContent = bad; return; }
        const b = document.getElementById('smIYes'); b.disabled = true;
        const { error } = await sb.rpc('mk_product_set_installments', { p_id: tgt.id, p_credit: v.credit, p_layaway: v.layaway, p_min_pct: v.pct, p_days: v.days, p_every: v.every, p_min_order: v.minOrder });
        b.disabled = false;
        if (error) { err.hidden = false; err.textContent = M.errMsg(error); return; }
        closeModal('modalInst'); toast(v.credit || v.layaway ? 'Paiement échelonné enregistré.' : 'Paiement échelonné désactivé pour cet article.', 'success');
        if (after) after();
    }
    I.saveFor = async function (productId, v) {
        return sb.rpc('mk_product_set_installments', { p_id: productId, p_credit: v.credit, p_layaway: v.layaway, p_min_pct: v.pct, p_days: v.days, p_every: v.every, p_min_order: v.minOrder });
    };

    // ----- Fiche article : ce que propose le vendeur -----
    I.productBlock = function (inst, price, cur) {
        if (!inst) return '';
        const v = { pct: Number(inst.min_pct), days: Number(inst.days), every: Number(inst.every) };
        const rows = [];
        if (inst.credit) rows.push('<li><i class="fas fa-box-open"></i><span><b>Prenez l\'article d\'abord</b> : un acompte de <b>' + v.pct + ' %</b> minimum, le reste en plusieurs paiements.</span></li>');
        if (inst.layaway) rows.push('<li><i class="fas fa-piggy-bank"></i><span><b>Payez petit à petit</b> puis recevez l\'article quand tout est payé (premier versement : <b>' + v.pct + ' %</b>).</span></li>');
        return '<div class="mk-card mk-inst-box"><h2><i class="fas fa-calendar-check"></i> Payez en plusieurs fois</h2><ul>' + rows.join('') + '</ul>' +
            '<div class="mk-hint">Reste à payer en <b>' + v.days + ' jours</b> au plus, ' + h(EVERY_SHORT[v.every] || '') + ', prélevé automatiquement sur votre compte HubIS. ' + exampleHtml(v, price, cur) + '</div>' +
            '<div class="mk-hint" style="margin-top:6px">Vous choisissez le mode au moment de payer.</div>' +
            (Number(inst.min_order) > 0 ? '<div class="mk-hint" style="margin-top:6px"><i class="fas fa-basket-shopping"></i> Proposé à partir de <b>' + h(M.money(inst.min_order, cur)) + '</b> de commande.</div>' : '') + '</div>';
    };

    // ----- Calendrier (paiement) -----
    I.scheduleHtml = function (deposit, schedule, cur, depositLabel) {
        let html = '<div class="mk-sched"><div class="mk-sched-row now"><span><i class="fas fa-circle-check"></i> ' + h(depositLabel || 'Aujourd\'hui') + '</span><b>' + h(M.money(deposit, cur)) + '</b></div>';
        (schedule || []).forEach(s => { html += '<div class="mk-sched-row"><span><i class="far fa-calendar"></i> ' + h(M.dateFr(s.due_at)) + '</span><b>' + h(M.money(s.amount, cur)) + '</b></div>'; });
        return html + '</div>';
    };

    // ----- Suivi d'un plan (détail d'une commande) -----
    I.planHtml = function (d) {
        const pl = d.plan; if (!pl) return '';
        const o = d.order, p = d.perspective, cur = pl.currency || o.currency;
        const paid = Number(o.paid_total), total = Number(o.total), pct = total > 0 ? Math.max(0, Math.min(100, Math.round(paid / total * 100))) : 0;
        let html = '<section class="mk-card mk-inst-plan"><h2><i class="fas fa-calendar-check"></i> Paiement échelonné ' + I.chipPlan(pl.status) + '</h2>' +
            '<div class="mk-hint" style="margin-bottom:8px">' + h(I.MODES[pl.mode] || '') + ' · acompte ' + Number(pl.pct) + ' % · ' + Number(pl.days) + ' jours</div>' +
            '<div class="mk-inst-bar"><i style="width:' + pct + '%"></i></div>' +
            '<div class="mk-inst-sum"><span>Payé <b>' + h(M.money(paid, cur)) + '</b> sur ' + h(M.money(total, cur)) + '</span><span>Reste <b>' + h(M.money(pl.remaining, cur)) + '</b></span></div>';
        if (pl.mode === 'layaway' && o.inst_hold) html += '<div class="mk-note warn" style="margin-top:10px"><i class="fas fa-hourglass-half"></i> ' + (p === 'buyer' ? 'Votre commande sera préparée et livrée dès que le paiement sera complet.' : 'La préparation commencera quand l\'acheteur aura tout payé : vous serez prévenu.') + '</div>';
        if (pl.status === 'defaulted') html += '<div class="mk-note err" style="margin-top:10px"><i class="fas fa-triangle-exclamation"></i> ' + (p === 'buyer' ? 'Vous avez du retard. Tant qu\'il n\'est pas réglé, vous ne pouvez plus commander sur HubiMarket.' : 'L\'acheteur est en retard de paiement. Vous gardez les montants déjà payés.') + '</div>';
        if (p === 'seller' && pl.mode === 'credit' && pl.status === 'active') html += '<div class="mk-hint" style="margin-top:8px">Vous êtes payé au fil des paiements de l\'acheteur (net de commission).</div>';
        html += '<div class="mk-sched" style="margin-top:10px"><div class="mk-sched-row now"><span><i class="fas fa-circle-check"></i> Acompte payé</span><b>' + h(M.money(pl.deposit, cur)) + '</b></div>' +
            (pl.installments || []).map(i => '<div class="mk-sched-row ' + a(i.status) + '"><span><i class="far fa-calendar' + (i.status === 'paid' ? '-check' : '') + '"></i> Échéance ' + i.seq + '/' + pl.n + ' · ' + h(M.dateFr(i.due_at)) + ' ' + I.chipInst(i.status) + '</span><b>' + h(M.money(i.amount, cur)) + '</b></div>').join('') + '</div>';
        if (d.perms && d.perms.can_pay_installment) {
            html += '<div class="mk-row" style="margin-top:12px"><button class="mk-btn primary" data-act="instNext"><i class="fas fa-coins"></i> Payer la prochaine échéance</button>' +
                ((pl.installments || []).filter(i => i.status === 'pending' || i.status === 'late').length > 1 ? '<button class="mk-btn line" data-act="instAll"><i class="fas fa-circle-check"></i> Tout payer maintenant</button>' : '') + '</div>' +
                '<div class="mk-hint" style="margin-top:8px">Chaque échéance est aussi prélevée automatiquement sur votre ' + (pl.pay_source === 'card' ? 'carte' : 'compte') + ' HubIS à sa date : gardez le solde nécessaire.</div>';
        }
        return html + '</section>';
    };

    // ----- Payer une échéance (code PIN) -----
    I.openPay = function (o) {
        // o = { orderId, plan, all, order, onDone }
        const old = document.getElementById('modalInstPay'); if (old) old.remove();
        const next = (o.plan.installments || []).find(i => i.status === 'pending' || i.status === 'late');
        const left = (o.plan.installments || []).filter(i => i.status === 'pending' || i.status === 'late');
        const amount = o.all ? left.reduce((s, i) => s + Number(i.amount), 0) : (next ? Number(next.amount) : 0);
        const cur = o.plan.currency || o.order.currency;
        let src = o.plan.pay_source || 'wallet', busy = false;
        document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalInstPay"><div class="mk-sheet"><h3><i class="fas fa-lock"></i> ' + (o.all ? 'Payer tout le reste' : 'Payer l\'échéance') + '</h3>' +
            '<p class="mk-muted" style="margin-bottom:10px">Montant : <b>' + h(M.money(amount, cur)) + '</b>' + (o.all ? ' (' + left.length + ' échéances)' : '') + '</p>' +
            '<div class="mk-field"><label>Payer avec</label><div class="mk-radio"><label class="' + (src === 'wallet' ? 'on' : '') + '"><input type="radio" name="ipSrc" value="wallet"' + (src === 'wallet' ? ' checked' : '') + ' hidden><span>Compte HubIS</span></label> <label class="' + (src === 'card' ? 'on' : '') + '"><input type="radio" name="ipSrc" value="card"' + (src === 'card' ? ' checked' : '') + ' hidden><span>Carte HubIS</span></label></div></div>' +
            '<div class="mk-field"><label for="ipPin">Votre code PIN HubIS (6 chiffres)</label><input class="mk-input mk-pin" id="ipPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="••••••"></div>' +
            '<div class="mk-note err" id="ipErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="ipNo" type="button">Annuler</button><button class="mk-btn primary" id="ipYes" type="button"><i class="fas fa-check"></i> Payer</button></div></div></div>');
        const err = m => { const e = document.getElementById('ipErr'); e.hidden = !m; e.textContent = m || ''; };
        document.getElementById('ipNo').onclick = () => closeModal('modalInstPay');
        document.getElementById('modalInstPay').addEventListener('change', e => { if (e.target.name === 'ipSrc') { src = e.target.value; document.querySelectorAll('#modalInstPay .mk-radio label').forEach(l => l.classList.toggle('on', l.querySelector('input').value === src)); } });
        const go = async () => {
            if (busy) return; err('');
            const pin = document.getElementById('ipPin').value.trim();
            if (!/^[0-9]{6}$/.test(pin)) return err('Saisissez votre code PIN à 6 chiffres.');
            busy = true; const b = document.getElementById('ipYes'); b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Paiement…';
            const { data, error } = await sb.rpc('mk_installment_pay', { p_order_id: o.orderId, p_pin: pin, p_all: !!o.all, p_source: src });
            busy = false; b.disabled = false; b.innerHTML = '<i class="fas fa-check"></i> Payer';
            if (error) return err(M.errMsg(error));
            if (!data || data.ok === false) return err((data && data.message) || 'Paiement refusé.');
            closeModal('modalInstPay');
            toast(data.left > 0 ? 'Échéance payée. Il reste ' + data.left + ' échéance(s).' : 'Tout est payé. Merci !', 'success');
            if (o.onDone) o.onDone(data);
        };
        document.getElementById('ipYes').onclick = go;
        document.getElementById('ipPin').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
        openModal('modalInstPay');
        setTimeout(() => { const i = document.getElementById('ipPin'); if (i) i.focus(); }, 80);
    };
})();

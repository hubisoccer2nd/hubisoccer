// ============================================================
//  HUBISOCCER — HUBIMARKET · PROMOTIONS (promos.js)
//  Coupons de la boutique et ventes flash en cours. ?plateforme=1 : coupons de la plateforme (administration).
//  Une vente flash se lance depuis la fiche d'un article de « Espace vendeur ».
// ============================================================
'use strict';

const PR = { tab: 'coupons', platform: false, coupons: [], flash: [], currencies: [], edit: null };
const h = escapeHtml, at = escapeAttr;

async function init() {
    setLoader(true, 'Chargement des promotions...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    PR.platform = new URLSearchParams(location.search).get('plateforme') === '1';
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'vendre.html' + (PR.platform ? '?plateforme=1' : ''); });
    if (PR.platform) document.getElementById('topTitle').textContent = 'Promotions — plateforme';
    try { PR.currencies = (await MK.loadRefs()).currencies; } catch (e) { PR.currencies = []; }
    document.getElementById('app').innerHTML = '<div class="mk-tabs" id="prTabs"></div><div id="prBody"></div>';
    document.getElementById('prTabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { PR.tab = t.dataset.tab; paint(); } });
    document.getElementById('prBody').addEventListener('click', onClick);
    await load(); setLoader(false); paint();
}

async function load() {
    const [c, f] = await Promise.all([sb.rpc('mk_coupons_list', { p_platform: PR.platform }), sb.rpc('mk_my_flash', { p_platform: PR.platform })]);
    PR.err = c.error ? MK.errMsg(c.error) : null;
    PR.coupons = c.error ? [] : (c.data || []); PR.flash = f.error ? [] : (f.data || []);
}
function paint() {
    document.getElementById('prTabs').innerHTML = '<button class="mk-tab' + (PR.tab === 'coupons' ? ' active' : '') + '" data-tab="coupons">Coupons<span class="n">' + PR.coupons.length + '</span></button><button class="mk-tab' + (PR.tab === 'flash' ? ' active' : '') + '" data-tab="flash">Ventes flash<span class="n">' + PR.flash.length + '</span></button>';
    const b = document.getElementById('prBody');
    if (PR.err) return void (b.innerHTML = '<div class="mk-note err">' + h(PR.err) + '</div>');
    b.innerHTML = PR.tab === 'coupons' ? couponsHtml() : flashHtml();
}

const fd = iso => { try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
function remise(c) { return c.kind === 'percent' ? '−' + Number(c.value) + ' %' : '−' + MK.money(c.value, c.currency); }
function etat(c) {
    const now = Date.now();
    if (c.status === 'paused') return ['paused', 'En pause'];
    if (new Date(c.starts_at) > now) return ['pending', 'À venir'];
    if (c.ends_at && new Date(c.ends_at) <= now) return ['removed', 'Expiré'];
    return ['active', 'En cours'];
}
function couponsHtml() {
    let html = '<button class="mk-btn primary block" data-act="new" style="margin-bottom:12px"><i class="fas fa-plus"></i> Nouveau coupon</button>';
    if (!PR.coupons.length) return html + '<div class="mk-card mk-vide"><i class="fas fa-ticket"></i><h2>Aucun coupon</h2><p class="mk-muted" style="margin-top:6px">' + (PR.platform ? 'Créez un code promo valable sur toute la boutique officielle et chez tous les vendeurs.' : 'Créez un code promo pour attirer des acheteurs : la remise est financée par votre boutique.') + '</p></div>';
    return html + PR.coupons.map(c => {
        const e = etat(c);
        return '<div class="mk-card mk-cpn" data-id="' + c.id + '"><div class="mk-cpn-head"><span class="mk-cpn-code">' + h(c.code) + '</span><span class="mk-chip ' + e[0] + '">' + e[1] + '</span></div>' +
            '<div class="mk-cpn-val">' + h(remise(c)) + (c.title ? ' <span class="mk-muted">· ' + h(c.title) + '</span>' : '') + '</div>' +
            '<div class="mk-prod-meta">' + (Number(c.min_order) > 0 ? '<span><i class="fas fa-basket-shopping"></i> dès ' + h(MK.money(c.min_order, c.currency)) + '</span>' : '') + (c.max_discount ? '<span><i class="fas fa-arrow-down-up-across-line"></i> plafond ' + h(MK.money(c.max_discount, c.currency)) + '</span>' : '') +
            '<span><i class="far fa-calendar"></i> ' + (c.ends_at ? 'jusqu\'au ' + h(fd(c.ends_at)) : 'sans date de fin') + '</span><span><i class="fas fa-user"></i> ' + c.per_user_limit + ' par acheteur</span>' + (c.usage_limit ? '<span><i class="fas fa-hashtag"></i> ' + c.used + ' / ' + c.usage_limit + ' utilisations</span>' : '<span><i class="fas fa-hashtag"></i> ' + c.used + ' utilisation(s)</span>') + '<span><i class="fas fa-coins"></i> ' + h(MK.money(c.discounted, c.currency)) + ' offerts</span></div>' +
            '<div class="mk-prod-actions"><button class="mk-btn small ghost" data-act="edit" data-id="' + c.id + '"><i class="fas fa-pen"></i> Modifier</button>' +
            (c.status === 'paused' ? '<button class="mk-btn small ok" data-act="resume" data-id="' + c.id + '"><i class="fas fa-play"></i> Reprendre</button>' : '<button class="mk-btn small line" data-act="pause" data-id="' + c.id + '"><i class="fas fa-pause"></i> Mettre en pause</button>') + '</div></div>';
    }).join('');
}
function flashHtml() {
    let html = '<div class="mk-note"><i class="fas fa-bolt"></i> Pour lancer une vente flash, ouvrez la fiche d\'un article en ligne dans « Espace vendeur » puis touchez « Vente flash ».</div>';
    if (!PR.flash.length) return html + '<div class="mk-card mk-vide"><i class="fas fa-bolt"></i><h2>Aucune vente flash en cours</h2></div>';
    return html + PR.flash.map(f => '<div class="mk-card"><div class="mk-cpn-head"><b>' + h(f.title) + '</b><span class="mk-chip ' + (f.live ? 'active' : 'pending') + '">' + (f.live ? 'En cours' : 'Programmée') + '</span></div><div class="mk-cpn-val">−' + Number(f.pct) + ' %</div>' +
        '<div class="mk-prod-meta"><span><i class="far fa-calendar"></i> du ' + h(fd(f.starts_at)) + ' au ' + h(fd(f.ends_at)) + '</span></div><div class="mk-prod-actions"><button class="mk-btn small danger" data-act="flashStop" data-id="' + f.id + '">Arrêter</button></div></div>').join('');
}

// ----- Formulaire de coupon -----
function openForm(c) {
    PR.edit = c || null;
    let m = document.getElementById('modalCoupon');
    if (!m) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalCoupon"><div class="mk-sheet"><h3><i class="fas fa-ticket"></i> <span id="cpTitle">Nouveau coupon</span></h3>' +
            '<div class="mk-field"><label for="cpCode">Code (4 à 20 caractères : lettres, chiffres, tirets)</label><input class="mk-input" id="cpCode" maxlength="20" autocapitalize="characters" autocomplete="off" style="text-transform:uppercase"></div>' +
            '<div class="mk-field"><label for="cpLabel">Intitulé (facultatif)</label><input class="mk-input" id="cpLabel" maxlength="80" placeholder="Ex. : Bienvenue"></div>' +
            '<div class="mk-field"><label>Type de remise</label><div class="mk-radio" id="cpKind"><label data-k="percent" class="on"><span>Pourcentage</span></label><label data-k="fixed"><span>Montant fixe</span></label></div></div>' +
            '<div class="mk-grid2"><div class="mk-field"><label for="cpVal" id="cpValLbl">Remise (%)</label><input class="mk-input" id="cpVal" type="number" min="1" step="any" inputmode="decimal"></div><div class="mk-field"><label for="cpCur">Devise</label><select class="mk-select" id="cpCur"></select></div></div>' +
            '<div class="mk-grid2"><div class="mk-field"><label for="cpMin">Commande minimale</label><input class="mk-input" id="cpMin" type="number" min="0" step="any" inputmode="decimal" placeholder="0"></div><div class="mk-field" id="cpMaxBox"><label for="cpMax">Remise maximale</label><input class="mk-input" id="cpMax" type="number" min="0" step="any" inputmode="decimal" placeholder="Sans plafond"></div></div>' +
            '<div class="mk-grid2"><div class="mk-field"><label for="cpStart">Début (facultatif)</label><input class="mk-input" id="cpStart" type="datetime-local"></div><div class="mk-field"><label for="cpEnd">Fin (facultatif)</label><input class="mk-input" id="cpEnd" type="datetime-local"></div></div>' +
            '<div class="mk-grid2"><div class="mk-field"><label for="cpLim">Utilisations au total</label><input class="mk-input" id="cpLim" type="number" min="1" inputmode="numeric" placeholder="Illimité"></div><div class="mk-field"><label for="cpPer">Par acheteur</label><input class="mk-input" id="cpPer" type="number" min="1" max="100" inputmode="numeric" value="1"></div></div>' +
            '<div class="mk-note" id="cpWho"></div><div class="mk-note err" id="cpErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="cpNo" type="button">Annuler</button><button class="mk-btn primary" id="cpYes" type="button"><i class="fas fa-check"></i> Enregistrer</button></div></div></div>');
        document.getElementById('cpNo').onclick = () => closeModal('modalCoupon');
        document.getElementById('cpYes').onclick = save;
        document.getElementById('cpKind').addEventListener('click', e => { const l = e.target.closest('[data-k]'); if (l) setKind(l.dataset.k); });
        document.getElementById('cpCur').innerHTML = PR.currencies.map(x => '<option value="' + at(x.code) + '">' + h(x.code) + '</option>').join('');
    }
    const e = c || {};
    document.getElementById('cpTitle').textContent = c ? 'Modifier le coupon' : 'Nouveau coupon';
    const code = document.getElementById('cpCode'); code.value = e.code || ''; code.disabled = !!c;
    document.getElementById('cpLabel').value = e.title || ''; setKind(e.kind || 'percent');
    document.getElementById('cpVal').value = e.value != null ? Number(e.value) : ''; document.getElementById('cpCur').value = e.currency || (PR.currencies[0] && PR.currencies[0].code) || 'XOF';
    document.getElementById('cpMin').value = e.min_order ? Number(e.min_order) : ''; document.getElementById('cpMax').value = e.max_discount ? Number(e.max_discount) : '';
    document.getElementById('cpStart').value = e.starts_at ? toLocal(e.starts_at) : ''; document.getElementById('cpEnd').value = e.ends_at ? toLocal(e.ends_at) : '';
    document.getElementById('cpLim').value = e.usage_limit || ''; document.getElementById('cpPer').value = e.per_user_limit || 1;
    document.getElementById('cpWho').innerHTML = PR.platform ? '<i class="fas fa-shield-halved"></i> Coupon de la plateforme : valable sur tous les articles, la remise est financée par HubISoccer (les vendeurs ne perdent rien).' : '<i class="fas fa-store"></i> Coupon de votre boutique : valable sur vos articles, la remise est prise sur votre vente (la commission porte sur le prix après remise).';
    document.getElementById('cpErr').hidden = true; openModal('modalCoupon');
}
let kind = 'percent';
function setKind(k) { kind = k; document.querySelectorAll('#cpKind label').forEach(l => l.classList.toggle('on', l.dataset.k === k)); document.getElementById('cpValLbl').textContent = k === 'percent' ? 'Remise (%)' : 'Montant de la remise'; document.getElementById('cpMaxBox').style.display = k === 'percent' ? '' : 'none'; }
function toLocal(iso) { const d = new Date(iso); if (isNaN(d)) return ''; const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); }
function iso(v) { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d.toISOString(); }
async function save() {
    const err = document.getElementById('cpErr'); err.hidden = true;
    const val = Number(document.getElementById('cpVal').value);
    if (!(val > 0)) { err.hidden = false; err.textContent = 'Indiquez la valeur de la remise.'; return; }
    if (kind === 'percent' && val > 90) { err.hidden = false; err.textContent = 'Une remise en pourcentage ne peut pas dépasser 90 %.'; return; }
    const p = { code: document.getElementById('cpCode').value.trim(), title: document.getElementById('cpLabel').value.trim(), kind, value: val, currency: document.getElementById('cpCur').value,
        min_order: document.getElementById('cpMin').value || 0, max_discount: kind === 'percent' ? (document.getElementById('cpMax').value || null) : null, starts_at: iso(document.getElementById('cpStart').value), ends_at: iso(document.getElementById('cpEnd').value),
        usage_limit: document.getElementById('cpLim').value || null, per_user_limit: document.getElementById('cpPer').value || 1, as_platform: PR.platform };
    if (PR.edit) { p.id = PR.edit.id; p.status = PR.edit.status; }
    const b = document.getElementById('cpYes'); b.disabled = true;
    const { error } = await sb.rpc('mk_coupon_save', { p });
    b.disabled = false;
    if (error) { err.hidden = false; err.textContent = MK.errMsg(error); return; }
    closeModal('modalCoupon'); toast('Coupon enregistré.', 'success'); await load(); paint();
}

async function onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, id = Number(b.dataset.id);
    if (act === 'new') return openForm(null);
    if (act === 'edit') return openForm(PR.coupons.find(c => c.id === id));
    if (act === 'pause' || act === 'resume') { const { error } = await sb.rpc('mk_coupon_set_status', { p_id: id, p_status: act === 'pause' ? 'paused' : 'active' }); if (error) return toast(MK.errMsg(error), 'error'); toast(act === 'pause' ? 'Coupon mis en pause.' : 'Coupon réactivé.', 'success'); await load(); return paint(); }
    if (act === 'flashStop') { if (!confirm('Arrêter cette vente flash ?')) return; const { error } = await sb.rpc('mk_flash_cancel', { p_id: id }); if (error) return toast(MK.errMsg(error), 'error'); toast('Vente flash arrêtée.', 'success'); await load(); paint(); }
}
document.addEventListener('DOMContentLoaded', init);

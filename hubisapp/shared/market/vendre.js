// ============================================================
//  HUBISOCCER — HUBIMARKET · ESPACE VENDEUR (vendre.js)
//  Demande de boutique · mes articles · éditeur (photos/vidéos, options, variantes, livraison).
//  Mode administration : vendre.html?plateforme=1 (articles de la boutique officielle).
//  Toutes les écritures passent par des fonctions serveur (mk_*) : le serveur applique
//  le quota, valide les champs et fixe l'état de validation.
// ============================================================
'use strict';

const S = {
    platform: false, seller: null, products: [], refs: { categories: [], currencies: [] },
    filter: 'all', editor: null, dirty: false, uploaded: [], removed: [], busy: false
};
const h = (v) => escapeHtml(v), a = (v) => escapeAttr(v);
const $app = () => document.getElementById('app');
const MAX_MEDIA = 12, MAX_OPTIONS = 3;

// ───────────────────────── Démarrage ─────────────────────────
async function init() {
    setLoader(true, 'Vérification de votre session...', 20);
    const auth = await requireAuth();
    if (!auth) return;
    S.platform = new URLSearchParams(location.search).get('plateforme') === '1';
    document.getElementById('backBtn').addEventListener('click', onBack);
    document.getElementById('app').addEventListener('click', onClick);
    document.getElementById('app').addEventListener('input', onInput);
    document.getElementById('app').addEventListener('change', onInput);
    document.getElementById('app').addEventListener('keydown', onKey);
    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeModal(b.dataset.close)));
    wireShopModal();
    try {
        setLoader(true, 'Chargement de la boutique...', 55);
        S.refs = await MK.loadRefs();
        if (S.platform) {
            const t = await sb.rpc('mk_admin_stats');
            if (t.error) { toast('Cette page est réservée à l\'administration.', 'error'); setTimeout(() => location.href = 'vendre.html', 1500); return; }
            document.getElementById('topTitle').textContent = 'Boutique officielle';
            const act = document.getElementById('topAction'); act.hidden = false; act.href = 'vendre.html'; act.innerHTML = '<i class="fas fa-store"></i> Ma boutique';
        } else {
            await loadSeller();
        }
        await loadProducts();
    } catch (err) {
        console.error(err);
        $app().innerHTML = '<div class="mk-note err">Impossible de charger HubiMarket : ' + h(MK.errMsg(err)) + '</div>';
    }
    setLoader(false);
    render();
}

async function loadSeller() {
    const { data, error } = await sb.rpc('mk_my_seller');
    if (error) throw error;
    S.seller = data;
}
async function loadProducts() {
    if (!S.platform && (!S.seller || !S.seller.exists || S.seller.status !== 'active')) { S.products = []; return; }
    const { data, error } = await sb.rpc('mk_my_products', { p_platform: S.platform });
    if (error) throw error;
    S.products = data || [];
    try { const f = await sb.rpc('mk_my_flash', { p_platform: S.platform }); S.flash = f.error ? [] : (f.data || []); } catch (e) { S.flash = []; }
    try { const b = await sb.rpc('mk_my_boosts', { p_platform: S.platform }); S.boosts = b.error ? {} : (b.data || {}); } catch (e) { S.boosts = {}; }
}

// ───────────────────────── Rendu général ─────────────────────────
function render() {
    window.scrollTo(0, 0);
    if (S.editor) return renderEditor();
    document.getElementById('topTitle').textContent = S.platform ? 'Boutique officielle' : 'Espace vendeur';
    if (S.platform) return renderDashboard();
    const s = S.seller;
    if (!s || !s.exists) return renderApply();
    if (s.status === 'pending') return renderState('hourglass-half', 'Demande en cours d\'examen',
        'L\'administration étudie votre demande d\'ouverture de boutique « ' + h(s.shop_name) + ' ». Vous serez prévenu dès sa décision.');
    if (s.status === 'rejected') return renderApply(s.note);
    if (s.status === 'suspended') return renderState('ban', 'Boutique suspendue',
        'Votre boutique est suspendue' + (s.note ? ' — ' + h(s.note) : '') + '. Contactez le support pour la rétablir.', true);
    renderDashboard();
}

function renderState(icon, title, text, danger) {
    $app().innerHTML = '<div class="mk-card mk-vide"><i class="fas fa-' + icon + '"' + (danger ? ' style="color:var(--mk-danger)"' : '') + '></i><h2>' + title + '</h2><p class="mk-muted" style="margin-top:6px">' + text + '</p></div>';
}

// ───────────────────────── Demande de boutique ─────────────────────────
function renderApply(refusNote) {
    $app().innerHTML =
        '<div class="mk-hero"><h2><i class="fas fa-store"></i> Vendez sur HubiMarket</h2><p>Ouvrez votre boutique et présentez vos articles aux membres de HubISoccer.</p><ul>' +
        '<li><i class="fas fa-check"></i> Jusqu\'à 3 articles pour commencer</li>' +
        '<li><i class="fas fa-check"></i> Le statut HubISeller supprime la limite</li>' +
        '<li><i class="fas fa-check"></i> La plateforme assure la livraison</li>' +
        '<li><i class="fas fa-check"></i> Commission convenue avec la plateforme à la mise en ligne de chaque article</li></ul></div>' +
        (refusNote ? '<div class="mk-note err"><b>Votre précédente demande n\'a pas été retenue.</b> ' + h(refusNote) + '</div>' : '') +
        '<div class="mk-card"><h2>Votre demande</h2><p class="mk-muted" style="margin-bottom:12px">L\'administration donne son accord avant l\'ouverture de la boutique.</p>' +
        '<div class="mk-field"><label for="apName">Nom de la boutique *</label><input class="mk-input" id="apName" maxlength="60" placeholder="Ex. Awa Mode"></div>' +
        '<div class="mk-field"><label for="apDesc">Ce que vous vendez</label><textarea class="mk-textarea" id="apDesc" maxlength="1000" placeholder="Décrivez vos articles, votre activité…"></textarea></div>' +
        '<div class="mk-field"><label for="apCountry">Pays</label><input class="mk-input" id="apCountry" maxlength="60" placeholder="Ex. Bénin"></div>' +
        '<button class="mk-btn primary block" id="apSend"><i class="fas fa-paper-plane"></i> Envoyer ma demande</button></div>';
}
async function sendApply() {
    const name = document.getElementById('apName').value.trim();
    if (name.length < 3) { document.getElementById('apName').classList.add('bad'); return toast('Le nom de la boutique doit faire au moins 3 caractères.', 'warning'); }
    const btn = document.getElementById('apSend'); btn.disabled = true;
    const { error } = await sb.rpc('mk_seller_apply', { p_shop_name: name, p_description: document.getElementById('apDesc').value.trim() || null, p_country: document.getElementById('apCountry').value.trim() || null });
    if (error) { btn.disabled = false; return toast('Demande non envoyée — ' + error.message, 'error'); }
    toast('Demande envoyée. L\'administration vous répondra bientôt.', 'success');
    await loadSeller(); render();
}

// ───────────────────────── Tableau de bord vendeur ─────────────────────────
const FILTRES = [['all', 'Tous'], ['draft', 'Brouillons'], ['pending', 'En validation'], ['active', 'En ligne'], ['paused', 'En pause'], ['rejected', 'Refusés']];

function renderDashboard() {
    const s = S.seller || {};
    const limit = !S.platform && s.quota != null;
    const used = s.used || 0;
    const full = limit && used >= s.quota;
    let head = '';
    if (S.platform) {
        head = '<div class="mk-card"><div class="mk-shop-head"><div class="mk-shop-ini"><i class="fas fa-shield-halved"></i></div><div class="mk-grow"><h2>HubiMarket Officiel</h2><div class="mk-row">' + MK.chipNiveau('platform') + '<span class="mk-muted">Publié par l\'administration, sans commission ni limite d\'articles.</span></div></div></div></div>';
    } else {
        const ini = (s.shop_name || '?').trim().slice(0, 2).toUpperCase();
        head = '<div class="mk-card"><div class="mk-shop-head">' +
            (MK.img(s.logo_url) ? '<img class="mk-shop-logo" src="' + a(MK.img(s.logo_url)) + '" alt="">' : '<div class="mk-shop-ini">' + h(ini) + '</div>') +
            '<div class="mk-grow"><h2>' + h(s.shop_name) + '</h2><div class="mk-row">' + MK.chipNiveau(s.kind) + '<span class="mk-muted">' + (s.kind === 'hubiseller' ? 'Articles illimités' : used + ' / ' + s.quota + ' articles') + '</span></div></div>' +
            '<button class="mk-btn ghost small" data-act="shop"><i class="fas fa-pen"></i> Boutique</button></div>' +
            (limit ? '<div class="mk-meter"><i style="width:' + Math.min(100, Math.round(used / Math.max(1, s.quota) * 100)) + '%"></i></div>' : '') +
            '<div class="mk-stats"><div><b>' + (s.sales || 0) + '</b><span>Ventes</span></div><div><b>' + Number(s.rating || 0).toFixed(1) + '</b><span>Note (' + (s.rating_count || 0) + ')</span></div><div><b>' + (s.followers || 0) + '</b><span>Abonnés</span></div><div><b>' + S.products.filter(p => p.status === 'active').length + '</b><span>En ligne</span></div></div></div>';
    }
    const counts = {}; S.products.forEach(p => { counts[p.status] = (counts[p.status] || 0) + 1; });
    const tabs = FILTRES.map(f => '<button class="mk-tab' + (S.filter === f[0] ? ' active' : '') + '" data-act="filter" data-v="' + f[0] + '">' + f[1] + ' <span class="n">' + (f[0] === 'all' ? S.products.length : (counts[f[0]] || 0)) + '</span></button>').join('');
    const list = S.products.filter(p => S.filter === 'all' || p.status === S.filter);
    let body;
    if (!S.products.length) body = '<div class="mk-card mk-vide"><i class="fas fa-box-open"></i><h2>Aucun article pour l\'instant</h2><p class="mk-muted" style="margin:6px 0 14px">Publiez votre premier article : photos, prix, variantes et livraison.</p><button class="mk-btn primary" data-act="new"' + (full ? ' disabled' : '') + '><i class="fas fa-plus"></i> Ajouter un article</button></div>';
    else if (!list.length) body = '<div class="mk-card mk-vide"><p>Aucun article dans cette catégorie.</p></div>';
    else body = list.map(productCard).join('');
    $app().innerHTML = head +
        (full ? '<div class="mk-note warn"><b>Limite atteinte.</b> Un vendeur non certifié peut publier ' + s.quota + ' articles. <button class="mk-btn small gold" data-act="upgrade" style="margin-left:6px"><i class="fas fa-medal"></i> Demander le statut HubISeller</button></div>' : '') +
        '<a class="mk-btn line block" href="ventes.html' + (S.platform ? '?plateforme=1' : '') + '" style="margin-bottom:8px"><i class="fas fa-truck-ramp-box"></i> Commandes reçues <span class="mk-chip pending" id="ordBadge" hidden></span></a>' +
        '<a class="mk-btn line block" href="avis.html?tab=received' + (S.platform ? '&plateforme=1' : '') + '" style="margin-bottom:8px"><i class="fas fa-star"></i> Avis reçus</a>' +
        '<a class="mk-btn line block" href="promos.html' + (S.platform ? '?plateforme=1' : '') + '" style="margin-bottom:8px"><i class="fas fa-ticket"></i> Promotions (coupons, ventes flash)</a>' +
        '<button class="mk-btn primary block" data-act="new" style="margin-bottom:12px"' + (full ? ' disabled' : '') + '><i class="fas fa-plus"></i> Nouvel article</button>' +
        '<div class="mk-tabs">' + tabs + '</div>' + body;
    loadOrderBadge();
}
async function loadOrderBadge() {
    try {
        const r = await sb.rpc('mk_seller_orders', { p_platform: !!S.platform, p_group: 'all', p_limit: 1, p_offset: 0 });
        const n = r.data && r.data.counts ? Number(r.data.counts.todo) : 0;
        const b = document.getElementById('ordBadge'); if (b && n) { b.hidden = false; b.textContent = n + ' à accepter'; }
    } catch (e) { /* facultatif */ }
}

function fdate(iso) { try { return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
function productCard(p) {
    const cover = (p.media || []).find(m => m.kind === 'image') || (p.media || [])[0];
    const thumb = cover && cover.kind === 'image' && MK.img(cover.url) ? '<img class="mk-prod-img" src="' + a(MK.img(cover.url)) + '" alt="" loading="lazy">' : '<div class="mk-prod-ph"><i class="fas fa-' + (cover ? 'video' : 'image') + '"></i></div>';
    const cat = S.refs.categories.find(c => c.id === p.category_id);
    const st = p.status;
    const acts = [];
    acts.push('<button class="mk-btn small ghost" data-act="edit" data-id="' + p.id + '"><i class="fas fa-pen"></i> Modifier</button>');
    if (st === 'draft' || st === 'rejected') acts.push(S.platform
        ? '<button class="mk-btn small ok" data-act="publish" data-id="' + p.id + '"><i class="fas fa-rocket"></i> Publier</button>'
        : '<button class="mk-btn small primary" data-act="submit" data-id="' + p.id + '"><i class="fas fa-paper-plane"></i> Envoyer en validation</button>');
    if (st === 'pending' && S.platform) acts.push('<button class="mk-btn small ok" data-act="publish" data-id="' + p.id + '"><i class="fas fa-rocket"></i> Publier</button>');
    if (st === 'active' || st === 'paused') acts.push('<button class="mk-btn small line" data-act="stock" data-id="' + p.id + '"><i class="fas fa-boxes-stacked"></i> Stock</button>');
    if (st === 'active') acts.push('<button class="mk-btn small gold" data-act="flash" data-id="' + p.id + '"><i class="fas fa-bolt"></i> Vente flash</button>');
    if (st === 'active') acts.push('<button class="mk-btn small line" data-act="feed" data-id="' + p.id + '"><i class="fas fa-share-nodes"></i> Publier dans le fil</button>');
    if (st === 'active') acts.push('<button class="mk-btn small primary" data-act="boost" data-id="' + p.id + '"><i class="fas fa-bullhorn"></i> ' + (S.boosts && S.boosts[p.id] ? 'Prolonger la mise en avant' : 'Mettre en avant') + '</button>');
    if (st === 'active') acts.push('<button class="mk-btn small line" data-act="pause" data-id="' + p.id + '"><i class="fas fa-pause"></i> Pause</button>');
    if (st === 'paused') acts.push('<button class="mk-btn small ok" data-act="resume" data-id="' + p.id + '"><i class="fas fa-play"></i> Remettre en ligne</button>');
    acts.push('<button class="mk-btn small line" data-act="inst" data-id="' + p.id + '"><i class="fas fa-calendar-check"></i> Paiement échelonné</button>');
    acts.push('<button class="mk-btn small danger" data-act="del" data-id="' + p.id + '"><i class="fas fa-trash"></i></button>');
    return '<div class="mk-card"><div class="mk-prod">' + thumb + '<div class="mk-grow"><h3>' + h(p.title) + '</h3>' +
        '<div class="mk-row" style="gap:8px">' + MK.chipArticle(st) + '<span class="mk-price">' + h(MK.money(p.price, p.currency)) + (p.compare_at_price ? '<s>' + h(MK.money(p.compare_at_price, p.currency)) + '</s>' : '') + '</span></div>' +
        '<div class="mk-prod-meta"><span><i class="fas fa-boxes-stacked"></i> Stock : ' + p.stock + '</span><span><i class="fas fa-truck"></i> ' + (Number(p.shipping_fee) > 0 ? 'Livraison ' + h(MK.money(p.shipping_fee, p.currency)) : 'Livraison gratuite') + '</span>' +
        (cat ? '<span><i class="fas fa-tag"></i> ' + h(cat.name) + '</span>' : '') + (p.commission_rate != null ? '<span><i class="fas fa-percent"></i> Commission ' + Number(p.commission_rate) + ' %</span>' : '') +
        (st === 'active' ? '<span><i class="fas fa-bag-shopping"></i> ' + (p.sales || 0) + ' vente(s)</span>' : '') + '</div>' +
        (p.admin_note && (st === 'rejected' || st === 'removed') ? '<div class="mk-note err" style="margin:6px 0 0"><b>Motif :</b> ' + h(p.admin_note) + '</div>' : '') +
        (st === 'pending' && !S.platform ? '<div class="mk-note" style="margin:6px 0 0">En attente de l\'accord de l\'administration et de la commission convenue.</div>' : '') +
        MK.inst.sellerNote(p) +
        (S.boosts && S.boosts[p.id] ? '<div class="mk-note" style="margin:6px 0 0"><i class="fas fa-bullhorn"></i> Mis en avant (badge « Sponsorisé ») jusqu\'au ' + fdate(S.boosts[p.id]) + '</div>' : '') +
        (S.flash || []).filter(f => f.product_id === p.id).map(f => '<div class="mk-note" style="margin:6px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span><i class="fas fa-bolt"></i> −' + Number(f.pct) + ' % ' + (f.live ? 'en cours, jusqu\'au ' : 'programmée du ' + fdate(f.starts_at) + ' au ') + fdate(f.ends_at) + '</span><button class="mk-btn small danger" data-act="flashStop" data-id="' + f.id + '">Arrêter</button></div>').join('') +
        '<div class="mk-prod-actions">' + acts.join('') + '</div></div></div></div>';
}

// ───────────────────────── Actions de la liste ─────────────────────────
function findProduct(id) { return S.products.find(p => String(p.id) === String(id)); }

async function onClick(e) {
    const t = e.target.closest('[data-act]');
    if (!t) { if (e.target.id === 'apSend' || e.target.closest('#apSend')) return sendApply(); return; }
    if (S.busy) return;
    const act = t.dataset.act, id = t.dataset.id;
    switch (act) {
        case 'filter': S.filter = t.dataset.v; return renderDashboard();
        case 'new': return openEditor(null);
        case 'edit': return openEditor(findProduct(id));
        case 'shop': return openShopModal();
        case 'stock': return openStock(findProduct(id));
        case 'upgrade': return requestUpgrade();
        case 'flash': return openFlash(findProduct(id));
        case 'boost': return openBoost(findProduct(id));
        case 'feed': return MK.shareToFeed(findProduct(id));
        case 'inst': return MK.inst.openSeller(findProduct(id), async () => { await loadProducts(); render(); });
        case 'flashStop':
            if (!confirm('Arrêter cette vente flash ? Le prix normal revient immédiatement.')) return;
            { const { error } = await sb.rpc('mk_flash_cancel', { p_id: Number(id) }); if (error) return toast(MK.errMsg(error), 'error'); toast('Vente flash arrêtée.', 'success'); await loadProducts(); return render(); }
        case 'submit': return doProductCall('mk_product_submit', { p_id: Number(id) }, 'Article envoyé : l\'administration va l\'examiner.');
        case 'pause': return doProductCall('mk_product_set_paused', { p_id: Number(id), p_paused: true }, 'Article mis en pause.');
        case 'resume': return doProductCall('mk_product_set_paused', { p_id: Number(id), p_paused: false }, 'Article de nouveau en ligne.');
        case 'del':
            if (!confirm('Supprimer cet article ? Cette action est définitive.')) return;
            return doProductCall('mk_product_delete', { p_id: Number(id) }, 'Article supprimé.');
        case 'publish': return publishPlatform(Number(id));
        // éditeur
        case 'save': return saveEditor(false);
        case 'saveSubmit': return saveEditor(true);
        case 'cancel': return leaveEditor();
        case 'addMedia': return document.getElementById('mediaFile').click();
        case 'mUp': return moveMedia(Number(t.dataset.i), -1);
        case 'mDown': return moveMedia(Number(t.dataset.i), 1);
        case 'mDel': return deleteMedia(Number(t.dataset.i));
        case 'addOpt': return addOption();
        case 'delOpt': return delOption(Number(t.dataset.i));
        case 'delVal': return delOptionValue(Number(t.dataset.i), Number(t.dataset.j));
        case 'addSpec': S.editor.specs.push({ k: '', v: '' }); markDirty(); return renderSpecs();
        case 'delSpec': S.editor.specs.splice(Number(t.dataset.i), 1); markDirty(); return renderSpecs();
        case 'shipMode': S.editor.shipMode = t.dataset.v; markDirty(); return renderShipping();
    }
}

async function doProductCall(fn, args, okMsg) {
    S.busy = true; setLoader(true, 'Un instant...', 60);
    const { error } = await sb.rpc(fn, args);
    setLoader(false); S.busy = false;
    if (error) return toast(MK.errMsg(error), 'error');
    toast(okMsg, 'success');
    await refreshAfterChange();
}
async function refreshAfterChange() {
    if (!S.platform) await loadSeller();
    await loadProducts(); render();
}
async function publishPlatform(id) {
    S.busy = true; setLoader(true, 'Publication...', 60);
    try {
        const p = findProduct(id);
        if (p && (p.status === 'draft' || p.status === 'rejected')) { const r = await sb.rpc('mk_product_submit', { p_id: id }); if (r.error) throw r.error; }
        const d = await sb.rpc('mk_admin_product_decide', { p_id: id, p_decision: 'approve', p_commission: 0, p_note: null });
        if (d.error) throw d.error;
        toast('Article publié au nom de HubiMarket.', 'success');
    } catch (err) { toast(MK.errMsg(err), 'error'); }
    setLoader(false); S.busy = false;
    await refreshAfterChange();
}
async function requestUpgrade() {
    S.busy = true;
    const { error } = await sb.rpc('mk_request_hubiseller', { p_message: null });
    S.busy = false;
    if (error) return toast(MK.errMsg(error), 'error');
    toast('Demande envoyée : l\'administration étudiera votre passage au statut HubISeller.', 'success');
}

// ───────────────────────── Stock ─────────────────────────
let stockProduct = null;
function openStock(p) {
    if (!p) return;
    stockProduct = p;
    const hasVar = (p.variants || []).length > 0;
    document.getElementById('stockBody').innerHTML = hasVar
        ? '<div class="mk-scroll-x"><table class="mk-table"><thead><tr><th>Variante</th><th>Stock</th></tr></thead><tbody>' +
          p.variants.map(v => '<tr><td>' + h(Object.keys(v.options || {}).map(k => v.options[k]).join(' · ')) + '</td><td><input class="mk-input" type="number" min="0" max="999999" data-vstock="' + v.id + '" value="' + v.stock + '" style="width:110px"></td></tr>').join('') + '</tbody></table></div>'
        : '<div class="mk-field"><label for="stockOne">Quantité disponible</label><input class="mk-input" id="stockOne" type="number" min="0" max="999999" value="' + p.stock + '"></div>';
    openModal('modalStock');
}
async function saveStock() {
    const p = stockProduct; if (!p) return;
    const hasVar = (p.variants || []).length > 0;
    let args = { p_id: p.id };
    if (hasVar) args.p_variants = Array.from(document.querySelectorAll('[data-vstock]')).map(i => ({ id: i.dataset.vstock, stock: String(parseInt(i.value, 10) || 0) }));
    else args.p_stock = parseInt(document.getElementById('stockOne').value, 10);
    if (!hasVar && !(args.p_stock >= 0)) return toast('Quantité invalide.', 'warning');
    const { error } = await sb.rpc('mk_product_update_stock', args);
    if (error) return toast(MK.errMsg(error), 'error');
    closeModal('modalStock'); toast('Stock mis à jour.', 'success');
    await loadProducts(); render();
}
document.getElementById('stockSave').addEventListener('click', saveStock);

// ───────────────────────── Ma boutique (logo, bannière, présentation) ─────────────────────────
const shopDraft = { logo: null, banner: null };
function wireShopModal() {
    document.getElementById('shopLogoBtn').addEventListener('click', () => document.getElementById('shopLogoFile').click());
    document.getElementById('shopBannerBtn').addEventListener('click', () => document.getElementById('shopBannerFile').click());
    document.getElementById('shopLogoFile').addEventListener('change', e => pickShopImage(e.target, 'logo'));
    document.getElementById('shopBannerFile').addEventListener('change', e => pickShopImage(e.target, 'banner'));
    document.getElementById('shopSave').addEventListener('click', saveShop);
}
function shopPreview() {
    [['logo', 'shopLogoBox'], ['banner', 'shopBannerBox']].forEach(([k, box]) => {
        const url = shopDraft[k] || (S.seller && S.seller[k + '_url']);
        document.getElementById(box).innerHTML = MK.img(url) ? '<img src="' + a(MK.img(url)) + '" alt="" style="width:100%;max-height:110px;object-fit:cover;border-radius:10px;margin-bottom:6px">' : '<div class="mk-muted" style="margin-bottom:6px">Aucune image</div>';
    });
}
function openShopModal() {
    shopDraft.logo = null; shopDraft.banner = null;
    document.getElementById('shopDesc').value = (S.seller && S.seller.description) || '';
    shopPreview(); openModal('modalShop');
}
async function pickShopImage(input, key) {
    const f = input.files && input.files[0]; input.value = '';
    if (!f) return;
    if (MK.kindOf(f) !== 'image') return toast('Choisissez une image (JPG, PNG, WebP).', 'warning');
    try { setLoader(true, 'Envoi de l\'image...', 50); const up = await MK.upload(f); shopDraft[key] = up.url; shopPreview(); }
    catch (err) { toast(MK.errMsg(err), 'error'); }
    setLoader(false);
}
async function saveShop() {
    const { error } = await sb.rpc('mk_seller_update_shop', { p_description: document.getElementById('shopDesc').value.trim() || null, p_logo_url: shopDraft.logo, p_banner_url: shopDraft.banner });
    if (error) return toast(MK.errMsg(error), 'error');
    closeModal('modalShop'); toast('Boutique mise à jour.', 'success');
    await loadSeller(); render();
}

// ───────────────────────── Éditeur d'article ─────────────────────────
function variantKey(vals) { return vals.join('\u0001'); }

function editorFromProduct(p) {
    const E = {
        id: p ? p.id : null, status: p ? p.status : 'draft',
        title: p ? p.title : '', category_id: p && p.category_id ? String(p.category_id) : '', brand: p && p.brand || '', description: p && p.description || '',
        currency: p ? p.currency : ((S.refs.currencies[0] || {}).code || 'XOF'), price: p ? String(p.price) : '', compare_at_price: p && p.compare_at_price ? String(p.compare_at_price) : '',
        shipMode: p && Number(p.shipping_fee) > 0 ? 'paid' : 'free', shipping_fee: p && Number(p.shipping_fee) > 0 ? String(p.shipping_fee) : '', shipping_note: p && p.shipping_note || '', weight_kg: p && p.weight_kg ? String(p.weight_kg) : '',
        stock: p ? String(p.stock) : '', media: p ? (p.media || []).map(m => ({ url: m.url, kind: m.kind })) : [],
        options: p ? (p.options || []).map(o => ({ name: o.name, values: (o.values || []).map(v => typeof v === 'string' ? v : v.value) })) : [],
        variants: [], specs: p ? (p.specs || []).map(s => ({ k: s.k || '', v: s.v || '' })) : [],
        guide: p && p.size_guide ? guideToText(p.size_guide) : '', hadVariants: !!(p && (p.variants || []).length), original: p ? (p.media || []).map(m => m.url) : [],
        inst: p ? MK.inst.fromProduct(p) : { credit: false, layaway: false, pct: 30, days: 90, every: 30, minOrder: null }
    };
    E.instOrig = JSON.stringify(E.inst);
    if (p && (p.variants || []).length) {
        const named = E.options.filter(o => o.values.length);
        E.variants = p.variants.map(v => {
            const vals = named.map(o => String((v.options || {})[o.name] != null ? v.options[o.name] : ''));
            return { key: variantKey(vals), vals: vals, id: v.id, sku: v.sku || '', price: v.price != null ? String(v.price) : '', stock: String(v.stock) };
        });
    }
    return E;
}
function guideToText(g) { return [(g.columns || []).join(' ; ')].concat((g.rows || []).map(r => r.join(' ; '))).join('\n'); }
function guideFromText(t) {
    const lines = String(t || '').split('\n').map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return null;
    const cut = l => l.split(/[;\t]/).map(c => c.trim());
    return { columns: cut(lines[0]), rows: lines.slice(1).map(cut) };
}

function openEditor(p) {
    S.editor = editorFromProduct(p); S.dirty = false; S.uploaded = []; S.removed = [];
    renderEditor();
}
function markDirty() { S.dirty = true; }
function leaveEditor() {
    if (S.dirty && !confirm('Quitter sans enregistrer ? Les modifications seront perdues.')) return;
    const orphans = S.uploaded.filter(u => S.editor.original.indexOf(u) === -1);
    if (orphans.length) MK.removeFiles(orphans);
    S.editor = null; render();
}
function onBack() { if (S.editor) return leaveEditor(); if (history.length > 1) history.back(); else location.href = '../community/feed.html'; }

function renderEditor() {
    const E = S.editor;
    document.getElementById('topTitle').textContent = E.id ? 'Modifier l\'article' : 'Nouvel article';
    const cur = S.refs.currencies.map(c => '<option value="' + a(c.code) + '"' + (c.code === E.currency ? ' selected' : '') + '>' + h(c.code + ' — ' + c.name) + '</option>').join('');
    $app().innerHTML =
        ((E.status === 'active' || E.status === 'paused') && !S.platform ? '<div class="mk-note warn"><i class="fas fa-triangle-exclamation"></i> Cet article est en ligne : toute modification le renverra en validation. Pour ne changer que le stock, utilisez le bouton « Stock » de la liste.</div>' : '') +
        (E.status === 'rejected' ? '<div class="mk-note err">Cet article a été refusé. Corrigez-le puis renvoyez-le.</div>' : '') +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-images"></i> Photos et vidéos <span class="mk-muted" style="font-weight:400">(la première est la photo de couverture)</span></div>' +
        '<div class="mk-media" id="secMedia"></div><input type="file" id="mediaFile" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime" multiple hidden>' +
        '<div class="mk-hint mk-muted" style="margin-top:8px">Depuis votre téléphone ou ordinateur : jusqu\'à ' + MAX_MEDIA + ' fichiers. Photos 12 Mo au plus, vidéos 50 Mo au plus.</div></div>' +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-pen"></i> Informations</div>' +
        '<div class="mk-field"><label for="fTitle">Titre *</label><input class="mk-input" id="fTitle" data-bind="title" maxlength="200" value="' + a(E.title) + '" placeholder="Ex. Robe d\'été à fleurs, manches courtes"></div>' +
        '<div class="mk-grid2"><div class="mk-field"><label for="fCat">Catégorie *</label><select class="mk-select" id="fCat" data-bind="category_id">' + MK.categoryOptions(S.refs.categories, E.category_id) + '</select></div>' +
        '<div class="mk-field"><label for="fBrand">Marque</label><input class="mk-input" id="fBrand" data-bind="brand" maxlength="80" value="' + a(E.brand) + '"></div></div>' +
        '<div class="mk-field"><label for="fDesc">Description</label><textarea class="mk-textarea" id="fDesc" data-bind="description" maxlength="5000" placeholder="Matière, usage, ce qui est inclus…">' + h(E.description) + '</textarea></div></div>' +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-coins"></i> Prix</div>' +
        '<div class="mk-grid3"><div class="mk-field"><label for="fCur">Devise</label><select class="mk-select" id="fCur" data-bind="currency">' + cur + '</select></div>' +
        '<div class="mk-field"><label for="fPrice">Prix de vente *</label><input class="mk-input" id="fPrice" data-bind="price" inputmode="decimal" value="' + a(E.price) + '" placeholder="Ex. 12500"></div>' +
        '<div class="mk-field"><label for="fCmp">Prix barré <span class="mk-muted">(facultatif)</span></label><input class="mk-input" id="fCmp" data-bind="compare_at_price" inputmode="decimal" value="' + a(E.compare_at_price) + '" placeholder="Ex. 18000"></div></div>' +
        (S.platform ? '' : '<div class="mk-hint mk-muted">La commission de la plateforme est convenue avec l\'administration quand l\'article est accepté.</div>') + '</div>' +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-calendar-check"></i> Paiement échelonné <span class="mk-muted" style="font-weight:400">(facultatif)</span></div><div id="secInst"><div class="mk-hint mk-muted">Chargement…</div></div></div>' +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-truck"></i> Livraison</div><div id="secShip"></div></div>' +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-layer-group"></i> Options et stock</div><div id="secOpts"></div></div>' +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-list"></i> Détails du produit <span class="mk-muted" style="font-weight:400">(facultatif)</span></div><div id="secSpecs"></div></div>' +
        '<div class="mk-card"><div class="mk-section-title"><i class="fas fa-ruler"></i> Guide des tailles <span class="mk-muted" style="font-weight:400">(facultatif)</span></div>' +
        '<div class="mk-field"><textarea class="mk-textarea" id="fGuide" data-bind="guide" placeholder="Taille ; Tour de poitrine ; Tour de taille&#10;S ; 92-96 ; 78-82&#10;M ; 96-100 ; 82-86"></textarea><div class="mk-hint">Première ligne : les colonnes. Une ligne par taille. Séparez avec « ; ».</div></div></div>' +
        '<div class="mk-savebar"><button class="mk-btn ghost" data-act="cancel"><i class="fas fa-arrow-left"></i> Retour</button>' +
        '<button class="mk-btn line" data-act="save"><i class="fas fa-floppy-disk"></i> Enregistrer</button>' +
        (S.platform ? '<button class="mk-btn ok" data-act="saveSubmit"><i class="fas fa-rocket"></i> Enregistrer et publier</button>' : '<button class="mk-btn primary" data-act="saveSubmit"><i class="fas fa-paper-plane"></i> Enregistrer et envoyer</button>') + '</div>';
    document.getElementById('mediaFile').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
    document.getElementById('fGuide').value = E.guide;
    renderMedia(); renderShipping(); renderOptions(); renderSpecs(); renderInst();
}

function renderInst() {
    const E = S.editor;
    MK.inst.loadLimits().then(L => {
        const host = document.getElementById('secInst'); if (!host || S.editor !== E) return;
        if (!L.enabled) { host.innerHTML = '<div class="mk-hint mk-muted">Le paiement échelonné n\'est pas disponible pour le moment.</div>'; return; }
        host.innerHTML = '<div class="mk-hint mk-muted" style="margin-bottom:8px">Laissez vos clients payer en plusieurs fois. Rien n\'est activé tant que vous ne cochez pas une option.</div>' + MK.inst.formHtml('edI', E.inst, L);
        MK.inst.formBind('edI', () => ({ price: normNum(E.price), cur: E.currency }), () => { E.inst = MK.inst.formRead('edI'); markDirty(); });
    });
}

function onInput(e) {
    const t = e.target;
    if (!S.editor) return;
    const k = t.dataset && t.dataset.bind;
    if (k) { S.editor[k] = t.value; t.classList.remove('bad'); markDirty(); if (k === 'price' || k === 'currency') MK.inst.refreshExample('edI'); return; }
    if (t.dataset.vf) { const v = S.editor.variants[Number(t.dataset.i)]; if (v) { v[t.dataset.vf] = t.value; markDirty(); } return; }
    if (t.dataset.spec) { const s = S.editor.specs[Number(t.dataset.i)]; if (s) { s[t.dataset.spec] = t.value; markDirty(); } return; }
    if (t.dataset.optname !== undefined) { S.editor.options[Number(t.dataset.i)].name = t.value; markDirty(); return; }
}
function onKey(e) {
    const t = e.target;
    if (t.dataset && t.dataset.optval !== undefined && (e.key === 'Enter' || e.key === ',')) {
        e.preventDefault(); const v = t.value.replace(/,/g, '').trim();
        if (v) addOptionValue(Number(t.dataset.i), v);
        t.value = '';
    }
}

// ----- Photos et vidéos -----
function renderMedia() {
    const E = S.editor;
    const items = E.media.map((m, i) => {
        if (m._up) return '<div class="mk-media-item"><div class="prog"><div class="c-spinner" style="width:26px;height:26px;border-width:3px"></div>Envoi…</div></div>';
        if (m._err) return '<div class="mk-media-item"><div class="prog err"><i class="fas fa-triangle-exclamation"></i>' + h(m._err) + '<button class="mk-btn small danger" data-act="mDel" data-i="' + i + '">Retirer</button></div></div>';
        const body = m.kind === 'video' ? '<video src="' + a(MK.img(m.url)) + '#t=0.1" preload="metadata" muted playsinline></video><span class="vid"><i class="fas fa-play"></i></span>' : '<img src="' + a(MK.img(m.url)) + '" alt="" loading="lazy">';
        return '<div class="mk-media-item' + (i === 0 ? ' cover' : '') + '">' + body + (i === 0 ? '<span class="tag">Couverture</span>' : '') +
            '<div class="ctl"><span>' + (i > 0 ? '<button data-act="mUp" data-i="' + i + '" aria-label="Avancer"><i class="fas fa-arrow-left"></i></button>' : '') + '</span>' +
            '<span><button data-act="mDel" data-i="' + i + '" aria-label="Retirer"><i class="fas fa-trash"></i></button>' + (i < E.media.length - 1 ? '<button data-act="mDown" data-i="' + i + '" aria-label="Reculer"><i class="fas fa-arrow-right"></i></button>' : '') + '</span></div></div>';
    }).join('');
    document.getElementById('secMedia').innerHTML = items + (E.media.length < MAX_MEDIA ? '<div class="mk-add-media" data-act="addMedia" role="button" tabindex="0"><i class="fas fa-cloud-arrow-up"></i>Ajouter<br>photos / vidéos</div>' : '');
}
async function addFiles(fileList) {
    const E = S.editor; const files = Array.from(fileList || []);
    for (const f of files) {
        if (E.media.length >= MAX_MEDIA) { toast('Au plus ' + MAX_MEDIA + ' fichiers par article.', 'warning'); break; }
        const bad = MK.checkFile(f);
        if (bad) { toast(f.name + ' : ' + bad, 'warning'); continue; }
        const ph = { _up: true, kind: MK.kindOf(f) }; E.media.push(ph); renderMedia();
        try {
            const up = await MK.upload(f);
            const i = E.media.indexOf(ph);
            if (i === -1) { MK.removeFiles([up.url]); continue; }
            E.media[i] = { url: up.url, kind: up.kind }; S.uploaded.push(up.url); markDirty();
        } catch (err) {
            const i = E.media.indexOf(ph);
            if (i !== -1) E.media[i] = { _err: MK.errMsg(err).slice(0, 80), kind: ph.kind };
            toast(f.name + ' : ' + MK.errMsg(err), 'error');
        }
        renderMedia();
    }
}
function moveMedia(i, d) { const m = S.editor.media; const j = i + d; if (j < 0 || j >= m.length) return; [m[i], m[j]] = [m[j], m[i]]; markDirty(); renderMedia(); }
function deleteMedia(i) { const m = S.editor.media.splice(i, 1)[0]; if (m && m.url) S.removed.push(m.url); markDirty(); renderMedia(); }

// ----- Livraison -----
function renderShipping() {
    const E = S.editor;
    document.getElementById('secShip').innerHTML =
        '<div class="mk-radio"><label class="' + (E.shipMode === 'free' ? 'on' : '') + '" data-act="shipMode" data-v="free"><i class="fas fa-gift"></i> Livraison gratuite</label>' +
        '<label class="' + (E.shipMode === 'paid' ? 'on' : '') + '" data-act="shipMode" data-v="paid"><i class="fas fa-truck"></i> Livraison payante</label></div>' +
        (E.shipMode === 'paid' ? '<div class="mk-field" style="margin-top:12px"><label for="fFee">Frais de livraison (' + h(E.currency) + ')</label><input class="mk-input" id="fFee" data-bind="shipping_fee" inputmode="decimal" value="' + a(E.shipping_fee) + '" placeholder="Ex. 1500"><div class="mk-hint">Compté une fois par article commandé, quelle que soit la quantité. La plateforme assure la livraison.</div></div>' : '<div class="mk-hint mk-muted" style="margin-top:8px">Les frais sont offerts à l\'acheteur. La plateforme assure la livraison.</div>') +
        '<div class="mk-grid2" style="margin-top:12px"><div class="mk-field"><label for="fWeight">Poids (kg) <span class="mk-muted">(facultatif)</span></label><input class="mk-input" id="fWeight" data-bind="weight_kg" inputmode="decimal" value="' + a(E.weight_kg) + '" placeholder="Ex. 0.4"></div>' +
        '<div class="mk-field"><label for="fShipNote">Précision <span class="mk-muted">(facultatif)</span></label><input class="mk-input" id="fShipNote" data-bind="shipping_note" maxlength="500" value="' + a(E.shipping_note) + '" placeholder="Ex. Préparé sous 48 h"></div></div>';
}

// ----- Options (couleur, taille…) et variantes -----
function renderOptions() {
    const E = S.editor;
    const opts = E.options.map((o, i) =>
        '<div class="mk-opt"><div class="mk-row" style="margin-bottom:8px"><input class="mk-input mk-grow" data-optname data-i="' + i + '" value="' + a(o.name) + '" placeholder="Nom de l\'option (ex. Couleur, Taille)" maxlength="30"><button class="mk-btn small danger" data-act="delOpt" data-i="' + i + '" aria-label="Supprimer l\'option"><i class="fas fa-trash"></i></button></div>' +
        '<div class="mk-chips-in">' + o.values.map((v, j) => '<span class="mk-tagv">' + h(v) + '<button data-act="delVal" data-i="' + i + '" data-j="' + j + '" aria-label="Retirer">✕</button></span>').join('') +
        '<input data-optval data-i="' + i + '" placeholder="Ajouter une valeur puis Entrée" maxlength="40"></div></div>').join('');
    const hasOpts = E.options.some(o => o.values.length);
    let variants = '';
    if (hasOpts && E.variants.length) {
        variants = '<div class="mk-section-title" style="margin-top:12px"><i class="fas fa-table"></i> Variantes <span class="mk-muted" style="font-weight:400">(stock obligatoire, prix facultatif)</span></div><div class="mk-scroll-x"><table class="mk-table"><thead><tr><th>Variante</th><th>Référence</th><th>Prix (' + h(E.currency) + ')</th><th>Stock</th></tr></thead><tbody>' +
            E.variants.map((v, i) => '<tr><td>' + h(v.vals.join(' · ')) + '</td><td><input class="mk-input" data-vf="sku" data-i="' + i + '" maxlength="60" value="' + a(v.sku) + '"></td><td><input class="mk-input" data-vf="price" data-i="' + i + '" inputmode="decimal" value="' + a(v.price) + '" placeholder="comme l\'article"></td><td><input class="mk-input" data-vf="stock" data-i="' + i + '" type="number" min="0" max="999999" value="' + a(v.stock) + '" style="width:92px"></td></tr>').join('') + '</tbody></table></div>';
    } else if (!hasOpts) {
        variants = '<div class="mk-field" style="margin-top:6px"><label for="fStock">Quantité en stock *</label><input class="mk-input" id="fStock" data-bind="stock" type="number" min="0" max="999999" value="' + a(E.stock) + '" style="max-width:200px"></div>';
    }
    document.getElementById('secOpts').innerHTML = '<p class="mk-muted" style="margin-bottom:10px">Ajoutez des options si l\'article existe en plusieurs couleurs, tailles… Sans option, indiquez simplement le stock.</p>' + opts +
        (E.options.length < MAX_OPTIONS ? '<button class="mk-btn ghost small" data-act="addOpt"><i class="fas fa-plus"></i> Ajouter une option</button>' : '') + variants;
}
function addOption() { S.editor.options.push({ name: '', values: [] }); markDirty(); renderOptions(); }
function delOption(i) { S.editor.options.splice(i, 1); rebuildVariants(); markDirty(); renderOptions(); }
function addOptionValue(i, v) {
    const o = S.editor.options[i];
    if (o.values.some(x => x.toLowerCase() === v.toLowerCase())) return toast('Cette valeur existe déjà.', 'warning');
    if (o.values.length >= 30) return toast('30 valeurs au plus par option.', 'warning');
    o.values.push(v); rebuildVariants(); markDirty(); renderOptions();
    const inp = document.querySelector('[data-optval][data-i="' + i + '"]'); if (inp) inp.focus();
}
function delOptionValue(i, j) { S.editor.options[i].values.splice(j, 1); rebuildVariants(); markDirty(); renderOptions(); }
// Toutes les combinaisons de valeurs, en gardant stock/prix déjà saisis (repérées par l'ordre des valeurs)
function rebuildVariants() {
    const E = S.editor;
    const named = E.options.filter(o => o.values.length);
    const old = {}; E.variants.forEach(v => { old[v.key] = v; });
    if (!named.length) { E.variants = []; return; }
    let combos = [[]];
    named.forEach(o => { const next = []; combos.forEach(c => o.values.forEach(v => next.push(c.concat([v])))); combos = next; });
    if (combos.length > 100) toast('Trop de combinaisons (100 au plus) : réduisez les valeurs.', 'warning');
    E.variants = combos.slice(0, 100).map(c => { const key = variantKey(c); return old[key] || { key: key, vals: c, id: null, sku: '', price: '', stock: '0' }; });
}

// ----- Détails du produit -----
function renderSpecs() {
    const E = S.editor;
    document.getElementById('secSpecs').innerHTML = E.specs.map((s, i) =>
        '<div class="mk-spec-row"><input class="mk-input" data-spec="k" data-i="' + i + '" value="' + a(s.k) + '" placeholder="Ex. Matière" maxlength="80"><input class="mk-input" data-spec="v" data-i="' + i + '" value="' + a(s.v) + '" placeholder="Ex. 95 % polyester" maxlength="200"><button class="mk-btn small danger" data-act="delSpec" data-i="' + i + '" aria-label="Retirer"><i class="fas fa-xmark"></i></button></div>').join('') +
        (E.specs.length < 30 ? '<button class="mk-btn ghost small" data-act="addSpec"><i class="fas fa-plus"></i> Ajouter une ligne</button>' : '');
}

// ───────────────────────── Enregistrement ─────────────────────────
const NUM = /^[0-9]{1,12}(\.[0-9]{1,2})?$/;
function normNum(v) { return String(v == null ? '' : v).trim().replace(',', '.'); }

function validate(forSubmit) {
    const E = S.editor; const errs = [];
    const bad = (id) => { const el = document.getElementById(id); if (el) el.classList.add('bad'); };
    if (E.title.trim().length < 3) { errs.push('Le titre doit faire au moins 3 caractères.'); bad('fTitle'); }
    if (!NUM.test(normNum(E.price)) || Number(normNum(E.price)) <= 0) { errs.push('Indiquez un prix supérieur à zéro.'); bad('fPrice'); }
    if (E.compare_at_price.trim() && (!NUM.test(normNum(E.compare_at_price)) || Number(normNum(E.compare_at_price)) <= Number(normNum(E.price)))) { errs.push('Le prix barré doit être supérieur au prix de vente.'); bad('fCmp'); }
    if (E.shipMode === 'paid' && (!NUM.test(normNum(E.shipping_fee)) || Number(normNum(E.shipping_fee)) <= 0)) { errs.push('Indiquez les frais de livraison, ou choisissez « Livraison gratuite ».'); bad('fFee'); }
    if (E.media.some(m => m._up)) errs.push('Patientez : des fichiers sont encore en cours d\'envoi.');
    { const L = MK.inst.limits; if (L && L.enabled && E.inst) { const bad = MK.inst.formCheck(E.inst, L); if (bad) errs.push(bad); } }
    if (E.options.some(o => o.values.length && !o.name.trim())) errs.push('Donnez un nom à chaque option (ex. Couleur).');
    const names = E.options.filter(o => o.values.length).map(o => o.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) errs.push('Deux options portent le même nom.');
    if (E.variants.some(v => !/^[0-9]{1,6}$/.test(String(v.stock).trim() || '0'))) errs.push('Le stock de chaque variante doit être un nombre entier.');
    if (E.variants.some(v => v.price.trim() && !NUM.test(normNum(v.price)))) errs.push('Un prix de variante est invalide.');
    if (forSubmit) {
        if (!E.category_id) { errs.push('Choisissez une catégorie.'); bad('fCat'); }
        if (!E.media.some(m => m.url && m.kind === 'image')) errs.push('Ajoutez au moins une photo.');
        const total = E.variants.length ? E.variants.reduce((s, v) => s + (parseInt(v.stock, 10) || 0), 0) : (parseInt(E.stock, 10) || 0);
        if (total < 1) { errs.push('Indiquez un stock d\'au moins 1.'); bad('fStock'); }
    }
    return errs;
}

function buildPayload() {
    const E = S.editor;
    const d = {
        title: E.title.trim(), description: E.description.trim(), brand: E.brand.trim(), category_id: E.category_id || null, currency: E.currency,
        price: normNum(E.price), compare_at_price: normNum(E.compare_at_price), shipping_fee: E.shipMode === 'paid' ? normNum(E.shipping_fee) : '0',
        shipping_note: E.shipping_note.trim(), weight_kg: normNum(E.weight_kg),
        specs: E.specs.filter(s => s.k.trim() && s.v.trim()).map(s => ({ k: s.k.trim(), v: s.v.trim() })),
        size_guide: guideFromText(E.guide),
        options: E.options.filter(o => o.values.length).map(o => ({ name: o.name.trim(), values: o.values.map(v => ({ value: v })) })),
        media: E.media.filter(m => m.url).map(m => ({ url: m.url, kind: m.kind }))
    };
    const names = E.options.filter(o => o.values.length).map(o => o.name.trim());
    if (E.variants.length) d.variants = E.variants.map(v => { const o = {}; names.forEach((n, i) => { o[n] = v.vals[i]; }); return { options: o, sku: v.sku.trim() || null, price: normNum(v.price) || null, stock: String(parseInt(v.stock, 10) || 0), is_active: true }; });
    else if (E.hadVariants) d.variants = [];
    else d.stock = String(parseInt(E.stock, 10) || 0);
    if (S.platform) d.as_platform = true;
    return d;
}

async function saveEditor(submit) {
    if (S.busy) return;
    const E = S.editor;
    const errs = validate(submit);
    if (errs.length) { toast(errs[0], 'warning'); if (errs.length > 1) toast(errs.length - 1 + ' autre(s) point(s) à corriger.', 'info'); return; }
    if ((E.status === 'active' || E.status === 'paused') && !S.platform && !confirm('Cet article est en ligne : après modification il repassera en validation et ne sera plus visible jusqu\'à l\'accord de l\'administration. Continuer ?')) return;
    S.busy = true; setLoader(true, 'Enregistrement...', 50);
    try {
        const r = await sb.rpc('mk_product_save', { p_id: E.id, p_data: buildPayload() });
        if (r.error) throw r.error;
        const id = r.data.id;
        if (!E.variants.length && E.hadVariants) { const s = await sb.rpc('mk_product_update_stock', { p_id: id, p_stock: parseInt(E.stock, 10) || 0, p_variants: null }); if (s.error) throw s.error; }
        if (MK.inst.limits && MK.inst.limits.enabled && E.inst && JSON.stringify(E.inst) !== E.instOrig) { const si = await MK.inst.saveFor(id, E.inst); if (si.error) throw si.error; }
        let msg = 'Article enregistré.';
        if (submit) {
            const st = r.data.status;
            if (st === 'draft') {
                const sb2 = await sb.rpc('mk_product_submit', { p_id: id }); if (sb2.error) throw sb2.error;
                msg = 'Article envoyé : l\'administration va l\'examiner et fixer la commission.';
            } else if (st === 'pending') msg = 'Article enregistré et en attente de validation.';
            if (S.platform) { const d = await sb.rpc('mk_admin_product_decide', { p_id: id, p_decision: 'approve', p_commission: 0, p_note: null }); if (d.error) throw d.error; msg = 'Article publié au nom de HubiMarket.'; }
        }
        if (S.removed.length) MK.removeFiles(S.removed);
        S.editor = null; S.dirty = false;
        toast(msg, 'success');
        await refreshAfterChange();
    } catch (err) {
        toast(MK.errMsg(err), 'error');
    }
    setLoader(false); S.busy = false;
}

window.addEventListener('beforeunload', (e) => { if (S.editor && S.dirty) { e.preventDefault(); e.returnValue = ''; } });

// ───────────────────────── Vente flash ─────────────────────────
const DUREES = [[1, '1 heure'], [3, '3 heures'], [6, '6 heures'], [12, '12 heures'], [24, '24 heures'], [48, '2 jours'], [72, '3 jours'], [168, '7 jours']];
let flashTarget = null;
function openFlash(p) {
    if (!p) return; flashTarget = p;
    let m = document.getElementById('modalFlash');
    if (!m) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalFlash"><div class="mk-sheet"><h3><i class="fas fa-bolt"></i> Vente flash</h3><p class="mk-muted" id="flTitle" style="margin-bottom:10px"></p>' +
            '<div class="mk-field"><label for="flPct">Remise (de 5 à 90 %)</label><input class="mk-input" id="flPct" type="number" min="5" max="90" step="1" value="20" inputmode="numeric"><div class="mk-row" style="margin-top:6px">' + [10, 20, 30, 50].map(n => '<button type="button" class="mk-pill" data-fl="' + n + '">' + n + ' %</button>').join('') + '</div><div class="mk-hint" id="flPrev"></div></div>' +
            '<div class="mk-field"><label for="flDur">Durée</label><select class="mk-select" id="flDur">' + DUREES.map(d => '<option value="' + d[0] + '"' + (d[0] === 24 ? ' selected' : '') + '>' + d[1] + '</option>').join('') + '</select></div>' +
            '<div class="mk-field"><label for="flStart">Début (laisser vide pour commencer maintenant)</label><input class="mk-input" id="flStart" type="datetime-local"></div>' +
            '<div class="mk-note" style="margin-bottom:10px">Le prix barré affiché aux acheteurs est votre prix normal. La commission s\'applique sur le prix flash.</div>' +
            '<div class="mk-note err" id="flErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="flNo" type="button">Annuler</button><button class="mk-btn gold" id="flYes" type="button"><i class="fas fa-bolt"></i> Lancer</button></div></div></div>');
        document.getElementById('flNo').onclick = () => closeModal('modalFlash');
        document.getElementById('flYes').onclick = sendFlash;
        document.getElementById('flPct').addEventListener('input', paintFlashPreview);
        document.getElementById('modalFlash').addEventListener('click', e => { const b = e.target.closest('[data-fl]'); if (b) { document.getElementById('flPct').value = b.dataset.fl; paintFlashPreview(); } });
    }
    document.getElementById('flTitle').textContent = p.title; document.getElementById('flErr').hidden = true; document.getElementById('flStart').value = '';
    paintFlashPreview(); openModal('modalFlash');
}
function paintFlashPreview() {
    const pct = Number(document.getElementById('flPct').value), p = flashTarget; if (!p) return;
    const ok = pct >= 5 && pct <= 90;
    const eff = ok ? (['XOF', 'XAF'].includes(String(p.currency).toUpperCase()) ? Math.round(p.price * (1 - pct / 100)) : Math.round(p.price * (1 - pct / 100) * 100) / 100) : null;
    document.getElementById('flPrev').innerHTML = ok ? 'Prix flash : <b>' + h(MK.money(eff, p.currency)) + '</b> au lieu de ' + h(MK.money(p.price, p.currency)) : 'Choisissez une remise entre 5 et 90 %.';
}
async function sendFlash() {
    const e = document.getElementById('flErr'); e.hidden = true;
    const pct = Number(document.getElementById('flPct').value), hrs = Number(document.getElementById('flDur').value), st = document.getElementById('flStart').value;
    if (!(pct >= 5 && pct <= 90)) { e.hidden = false; e.textContent = 'La remise doit être comprise entre 5 et 90 %.'; return; }
    const start = st ? new Date(st) : null;
    if (st && isNaN(start)) { e.hidden = false; e.textContent = 'Date de début invalide.'; return; }
    const begin = start || new Date();
    const end = new Date(begin.getTime() + hrs * 3600 * 1000);
    const b = document.getElementById('flYes'); b.disabled = true;
    const { error } = await sb.rpc('mk_flash_create', { p_product_id: flashTarget.id, p_pct: pct, p_starts_at: start ? start.toISOString() : null, p_ends_at: end.toISOString() });
    b.disabled = false;
    if (error) { e.hidden = false; e.textContent = MK.errMsg(error); return; }
    closeModal('modalFlash'); toast('Vente flash lancée !', 'success'); await loadProducts(); render();
}

// ───────────────────────── Mise en avant payante ─────────────────────────
const BOOST_DAYS = [1, 3, 7, 14, 30];
const B = { p: null, days: 7, src: 'wallet', q: null, gen: 0, busy: false };
function openBoost(p) {
    if (!p) return; B.p = p; B.q = null; B.busy = false;
    if (!document.getElementById('modalBoost')) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalBoost"><div class="mk-sheet"><h3><i class="fas fa-bullhorn"></i> Mettre en avant</h3><p class="mk-muted" id="bsTitle" style="margin-bottom:10px"></p>' +
            '<div class="mk-field"><label>Durée</label><div class="mk-row" id="bsDays">' + BOOST_DAYS.map(d => '<button type="button" class="mk-pill" data-bd="' + d + '">' + d + ' jour' + (d > 1 ? 's' : '') + '</button>').join('') + '</div></div>' +
            '<div id="bsQuote" class="mk-field"></div>' +
            '<div class="mk-note" style="margin-bottom:10px">Votre article remonte en tête des résultats et affiche le badge « Sponsorisé » pendant toute la durée choisie. Une mise en avant payée n\'est pas remboursable.</div>' +
            '<div class="mk-note err" id="bsErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="bsNo" type="button">Annuler</button><button class="mk-btn primary" id="bsYes" type="button"><i class="fas fa-bullhorn"></i> Mettre en avant</button></div></div></div>');
        document.getElementById('bsNo').onclick = () => closeModal('modalBoost');
        document.getElementById('bsYes').onclick = sendBoost;
        document.getElementById('modalBoost').addEventListener('click', e => {
            const d = e.target.closest('[data-bd]'); if (d) { B.days = Number(d.dataset.bd); return loadBoostQuote(); }
            const r = e.target.closest('input[name="bsSrc"]'); if (r) { B.src = r.value; paintBoost(); }
        });
        document.getElementById('modalBoost').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'bsPin') sendBoost(); });
    }
    document.getElementById('bsTitle').textContent = p.title; document.getElementById('bsErr').hidden = true;
    openModal('modalBoost'); loadBoostQuote();
}
async function loadBoostQuote() {
    const gen = ++B.gen; B.q = null; paintBoost();
    const { data, error } = await sb.rpc('mk_boost_quote', { p_product_id: B.p.id, p_days: B.days });
    if (gen !== B.gen) return;
    if (error) { B.q = { error: MK.errMsg(error) }; return paintBoost(); }
    B.q = data;
    const w = data.wallet || {}, amt = Number(data.amount);
    if (!(B.src === 'card' ? Number(w.card_balance) >= amt : Number(w.balance) >= amt)) B.src = Number(w.balance) >= amt ? 'wallet' : Number(w.card_balance) >= amt ? 'card' : 'wallet';
    paintBoost();
}
function paintBoost() {
    const box = document.getElementById('bsQuote'), yes = document.getElementById('bsYes'); if (!box) return;
    document.querySelectorAll('#bsDays [data-bd]').forEach(b => b.classList.toggle('on', Number(b.dataset.bd) === B.days));
    const q = B.q;
    if (!q) { box.innerHTML = '<span class="mk-muted"><i class="fas fa-spinner fa-spin"></i> Calcul du tarif…</span>'; yes.disabled = true; return; }
    if (q.error) { box.innerHTML = '<div class="mk-note err">' + h(q.error) + '</div>'; yes.disabled = true; return; }
    const w = q.wallet || {}, amt = Number(q.amount);
    let html = '<div class="mk-co-sum"><span>Jusqu\'au</span><b>' + fdate(q.until) + '</b></div>';
    if (q.free) {
        html += '<div class="mk-co-sum"><span>Prix</span><b class="free">Gratuit (boutique officielle)</b></div>';
        yes.disabled = false; box.innerHTML = html; return;
    }
    html += '<div class="mk-co-sum"><span>Prix</span><b>' + h(MK.money(q.price, q.price_currency)) + (q.currency !== q.price_currency ? ' <small>(≈ ' + h(MK.money(amt, q.currency)) + ')</small>' : '') + '</b></div>';
    if (!w.exists) { html += '<div class="mk-note warn" style="margin-top:8px">Vous n\'avez pas encore de compte HubIS : ouvrez-le depuis « Mes revenus », puis revenez ici.</div>'; yes.disabled = true; box.innerHTML = html; return; }
    if (w.status !== 'active') { html += '<div class="mk-note err" style="margin-top:8px">Votre compte HubIS est suspendu. Contactez le support.</div>'; yes.disabled = true; box.innerHTML = html; return; }
    const okW = Number(w.balance) >= amt, okC = Number(w.card_balance) >= amt;
    const opt = (k, ic, label, bal, ok) => '<label class="mk-pay' + (B.src === k ? ' on' : '') + (ok ? '' : ' off') + '"><input type="radio" name="bsSrc" value="' + k + '"' + (B.src === k ? ' checked' : '') + '><i class="fas ' + ic + '"></i><div><b>' + label + '</b><span>Solde : ' + h(MK.money(bal, q.currency)) + '</span>' + (ok ? '' : '<em>Solde insuffisant.</em>') + '</div></label>';
    html += '<div style="margin-top:8px">' + opt('wallet', 'fa-wallet', 'Compte HubIS', w.balance, okW) + opt('card', 'fa-credit-card', 'Carte HubIS', w.card_balance, okC) + '</div>' +
        (!okW ? '<a class="mk-btn small gold" href="recharge.html" target="_blank" rel="noopener" style="margin-top:2px"><i class="fas fa-mobile-screen"></i> Recharger mon compte</a>' : '') +
        '<div class="mk-field" style="margin:10px 0 0"><label for="bsPin">Votre code PIN HubIS (6 chiffres)</label><input class="mk-input mk-pin" id="bsPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" placeholder="••••••"></div>';
    const keep = (document.getElementById('bsPin') || {}).value || '';
    box.innerHTML = html; const pi = document.getElementById('bsPin'); if (pi && keep) pi.value = keep;
    yes.disabled = !(B.src === 'card' ? okC : okW);
}
async function sendBoost() {
    if (B.busy || !B.q || B.q.error) return;
    const e = document.getElementById('bsErr'); e.hidden = true;
    let pin = '';
    if (!B.q.free) { pin = (document.getElementById('bsPin').value || '').trim(); if (!/^[0-9]{6}$/.test(pin)) { e.hidden = false; e.textContent = 'Saisissez votre code PIN à 6 chiffres.'; return; } }
    B.busy = true; const b = document.getElementById('bsYes'); b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Paiement…';
    const { data, error } = await sb.rpc('mk_boost_buy', { p_product_id: B.p.id, p_days: B.days, p_source: B.src, p_pin: pin });
    B.busy = false; b.disabled = false; b.innerHTML = '<i class="fas fa-bullhorn"></i> Mettre en avant';
    if (error) { e.hidden = false; e.textContent = MK.errMsg(error); return; }
    if (!data || data.ok === false) { e.hidden = false; e.textContent = (data && data.message) || 'Paiement refusé.'; return; }
    closeModal('modalBoost'); toast('Article mis en avant jusqu\'au ' + fdate(data.until) + '.', 'success'); await loadProducts(); render();
}
document.addEventListener('DOMContentLoaded', init);

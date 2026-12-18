// ============================================================
//  HUBISOCCER — HUBIMARKET · FICHE ARTICLE (article.js)
//  Galerie (photos/vidéos) · options (couleur, taille…) avec disponibilité · quantité · livraison ·
//  boutique · détails · avis (étape suivante) · articles recommandés.
// ============================================================
'use strict';

const A = { id: null, d: null, sel: {}, qty: 1 };
const h = (v) => escapeHtml(v), at = (v) => escapeAttr(v);
const $ = (id) => document.getElementById(id);

async function init() {
    A.id = Number(new URLSearchParams(location.search).get('id'));
    setLoader(true, 'Chargement de l\'article...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    if (!A.id) return gone();
    await MK.loadMarks();
    const { data, error } = await sb.rpc('mk_product_detail', { p_id: A.id });
    setLoader(false);
    if (error || !data) return gone(error);
    A.d = data;
    render();
    MK.mountTabs('home');
    document.getElementById('mkNav').style.display = 'none'; // la barre d'achat remplace les onglets
    trackView();
}

function gone(err) {
    $('app').innerHTML = '<div class="mk-wrap"><div class="mk-card mk-vide"><i class="fas fa-box-open"></i><h2>Cet article n\'est plus disponible</h2><p class="mk-muted" style="margin:6px 0 14px">' + h(err ? MK.errMsg(err) : 'Il a peut-être été retiré par le vendeur.') + '</p><a class="mk-btn primary" href="index.html"><i class="fas fa-house"></i> Retour à HubiMarket</a></div></div>';
}
function trackView() { try { const k = 'mkv_' + A.id; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); sb.rpc('mk_product_view', { p_id: A.id }).then(() => {}, () => {}); } } catch (e) { /* facultatif */ } }

// ───────────── Options et variantes ─────────────
const opts = () => (A.d.product.options || []).map(o => ({ name: o.name, values: (o.values || []).map(v => typeof v === 'string' ? v : v.value) })).filter(o => o.values.length);
const variants = () => A.d.variants || [];
function matches(v, sel, skip) { return Object.keys(sel).every(k => k === skip || String((v.options || {})[k]) === String(sel[k])); }
function valueAvailable(name, val) {
    if (!variants().length) return true;
    const sel = Object.assign({}, A.sel); sel[name] = val;
    return variants().some(v => matches(v, sel, null) && v.stock > 0);
}
function currentVariant() {
    const o = opts(); if (!o.length || !variants().length) return null;
    if (!o.every(x => A.sel[x.name] != null)) return null;
    return variants().find(v => o.every(x => String((v.options || {})[x.name]) === String(A.sel[x.name]))) || null;
}
const priceNow = () => { const v = currentVariant(); return v && v.price != null ? Number(v.price) : Number(A.d.product.price); };
function stockNow() { const v = currentVariant(); if (v) return v.stock; if (opts().length) return null; return A.d.product.stock; }
const maxQty = () => { const s = stockNow(); return s == null ? 99 : Math.max(0, Math.min(99, s)); };

// ───────────── Rendu ─────────────
function render() {
    const d = A.d, p = d.product, s = d.seller, me = d.me;
    const own = me.own, offline = p.status !== 'active';
    const media = d.media || [];
    const slides = media.length ? media.map((m, i) => '<div class="mk-gal-slide" data-i="' + i + '">' + (m.kind === 'video' ? '<video src="' + at(MK.img(m.url)) + '" controls preload="metadata" playsinline></video>' : '<img src="' + at(MK.img(m.url)) + '" alt="' + at(p.title) + '"' + (i ? ' loading="lazy"' : '') + '>') + '</div>').join('')
        : '<div class="mk-gal-slide"><i class="fas fa-image" style="font-size:3rem;color:var(--mk-violet-light)"></i></div>';
    const thumbs = media.length > 1 ? '<div class="mk-thumbs" id="thumbs">' + media.map((m, i) => '<button data-i="' + i + '" class="' + (i === 0 ? 'on' : '') + '" aria-label="Média ' + (i + 1) + '">' + (m.kind === 'video' ? '<video src="' + at(MK.img(m.url)) + '#t=0.1" preload="metadata" muted></video>' : '<img src="' + at(MK.img(m.url)) + '" alt="" loading="lazy">') + '</button>').join('') + '</div>' : '';
    const kindBadge = s.kind === 'platform' ? MK.chipNiveau('platform') : s.kind === 'hubiseller' ? MK.chipNiveau('hubiseller') : '<span class="mk-chip">Vendeur non certifié</span>';
    $('app').innerHTML =
        '<div class="mk-pp-top"><button class="mk-iconbtn" id="ppBack" aria-label="Retour"><i class="fas fa-arrow-left"></i></button>' +
        '<div class="mk-pp-tabs" id="ppTabs"><button class="on" data-t="secTop">Aperçu</button><button data-t="secReviews">Avis</button><button data-t="secRecs">Recommandé</button></div>' +
        '<button class="mk-iconbtn" id="ppShare" aria-label="Partager"><i class="fas fa-share-nodes"></i></button><a class="mk-iconbtn" href="panier.html" data-tab="cart" aria-label="Panier" style="position:relative"><i class="fas fa-cart-shopping"></i><span class="mk-dot" data-cartdot hidden>0</span></a></div>' +
        (own || offline ? '<div class="mk-note warn" style="margin:0;border-radius:0">' + (offline ? 'Aperçu : cet article n\'est pas encore en ligne (' + h(MK.ETATS_ARTICLE[p.status] ? MK.ETATS_ARTICLE[p.status][0] : p.status) + ').' : 'Vous consultez votre propre article.') + ' <a href="vendre.html' + (s.kind === 'platform' ? '?plateforme=1' : '') + '">Modifier</a></div>' : '') +
        '<div id="secTop" class="mk-gal"><div class="mk-gal-track" id="galTrack">' + slides + '</div>' + (media.length > 1 ? '<div class="mk-gal-count" id="galCount">1/' + media.length + '</div>' : '') + '</div>' + thumbs +
        '<div class="mk-pp-ship" id="ppShipStrip"></div>' +
        '<div class="mk-pp-block"><div class="mk-pp-price" id="ppPrice"></div><div id="ppFlash"></div><div class="mk-pp-title">' + h(p.title) + '</div>' +
        '<div class="mk-pp-meta">' + (p.brand ? '<span><i class="fas fa-tag"></i> ' + h(p.brand) + '</span>' : '') + '<span>' + h(MK.sales(p.sales)) + '</span>' + (p.rating_count > 0 ? '<span>' + MK.stars(p.rating) + ' ' + Number(p.rating).toFixed(1) + ' (' + p.rating_count + ')</span>' : '<span class="mk-muted">Pas encore d\'avis</span>') + '<span id="favCount"><i class="far fa-heart"></i> ' + p.favorites + '</span></div></div>' +
        (offline ? '' : '<div class="mk-pp-block" style="padding-top:0"><button type="button" class="mk-btn small ghost" id="ppFeed"><i class="fas fa-share-nodes"></i> Publier dans mon fil</button></div>') +
        '<div class="mk-pp-block" id="ppOptions"></div>' +
        '<div class="mk-pp-block" id="ppInst"></div>' +
        '<div class="mk-pp-block"><div class="mk-trust"><div><i class="fas fa-truck-fast"></i><span id="ppShipLine"></span></div>' +
        '<div><i class="fas fa-shield-halved"></i><span>Paiement sécurisé avec votre portefeuille HubIS<small>Vos données de paiement ne sont jamais communiquées au vendeur.</small></span></div>' +
        '<div><i class="fas fa-lock"></i><span>Argent bloqué jusqu\'à la livraison<small>Le vendeur n\'est payé qu\'une fois votre commande livrée.</small></span></div></div></div>' +
        '<div class="mk-pp-block"><div class="mk-shopcard">' + (MK.img(s.logo_url) ? '<img class="lg" src="' + at(MK.img(s.logo_url)) + '" alt="">' : '<div class="ini">' + h(MK.initials(s.name)) + '</div>') +
        '<div class="mk-grow"><div style="font-weight:700">' + h(s.name) + '</div><div class="mk-row" style="gap:6px;margin:2px 0">' + kindBadge + '</div><div class="mk-muted"><span id="folCount">' + s.followers + '</span> abonné(s) · ' + h(MK.sales(s.sales)) + (s.rating_count ? ' · ' + Number(s.rating).toFixed(1) + ' ★' : '') + '</div></div>' +
        (own ? '' : '<button class="mk-btn small ' + (me.following ? 'ghost' : 'primary') + '" id="ppFollow">' + (me.following ? 'Suivi' : 'Suivre') + '</button>') + '</div>' +
        '<a class="mk-btn ghost block" style="margin-top:10px" href="boutique.html?id=' + encodeURIComponent(s.hid) + '"><i class="fas fa-store"></i> Voir la boutique</a></div>' +
        '<div class="mk-pp-block" id="secDetails"><div class="mk-section-title"><i class="fas fa-list"></i> Détails du produit</div>' + specsHtml(p) + (own ? '' : '<div class="mk-report"><button type="button" class="mk-linkbtn" id="ppReport"><i class="far fa-flag"></i> Signaler cet article</button></div>') + '</div>' +
        '<div class="mk-pp-block" id="secReviews"><div class="mk-section-title"><i class="fas fa-star"></i> Avis des acheteurs</div><div id="rvBox"><i class="fas fa-spinner fa-spin"></i></div></div>' +
        '<div id="secRecs">' + (d.similar && d.similar.length ? '<div class="mk-sec"><h2><i class="fas fa-thumbs-up"></i> Vous aimerez aussi</h2></div><div class="mk-grid" id="simGrid">' + d.similar.map(MK.cardHtml).join('') + '</div>' : '') + '</div>' +
        '<div style="height:84px"></div>' +
        '<div class="mk-buybar"><button class="fav' + (me.favorited ? ' on' : '') + '" id="ppFav" aria-label="Favori" aria-pressed="' + (me.favorited ? 'true' : 'false') + '"><i class="' + (me.favorited ? 'fas' : 'far') + ' fa-heart"></i></button>' +
        '<button class="mk-btn line" id="ppAdd"' + (own || offline ? ' disabled' : '') + '><i class="fas fa-cart-plus"></i> Ajouter au panier</button><button class="mk-btn primary" id="ppBuy"' + (own || offline ? ' disabled' : '') + '>Acheter maintenant</button></div>' +
        '<div class="mk-modal" id="modalGuide"><div class="mk-sheet"><h3><i class="fas fa-ruler"></i> Guide des tailles</h3><div class="mk-scroll-x" id="guideBody"></div><div class="mk-row" style="justify-content:flex-end;margin-top:14px"><button class="mk-btn ghost" id="guideClose">Fermer</button></div></div></div>';
    paintPrice(); paintOptions(); wire(); if ($('ppReport')) $('ppReport').addEventListener('click', openReport);
    MK.loadRates().then(() => { const R = MK.ratesNow(); if (R && R.mine && A.d && String(A.d.product.currency).toUpperCase() !== R.mine) paintPrice(); });
    MK.setCartCount(MK.cartCount);
    loadReviews(true);
}

function specsHtml(p) {
    const rows = [];
    if (p.brand) rows.push(['Marque', p.brand]);
    if (p.category) rows.push(['Catégorie', p.category.name]);
    (p.specs || []).forEach(s => { if (s.k && s.v) rows.push([s.k, s.v]); });
    if (p.weight_kg) rows.push(['Poids', p.weight_kg + ' kg']);
    return (rows.length ? '<table class="mk-specs"><tbody>' + rows.map(r => '<tr><td>' + h(r[0]) + '</td><td>' + h(r[1]) + '</td></tr>').join('') + '</tbody></table>' : '') +
        (p.description ? '<div class="mk-desc" style="margin-top:10px">' + h(p.description) + '</div>' : (rows.length ? '' : '<div class="mk-muted">Le vendeur n\'a pas ajouté de détails.</div>'));
}

function paintPrice() {
    const p = A.d.product, v = currentVariant();
    const price = priceNow(); const cmp = !v || v.price == null ? p.compare_at_price : (p.flash && v.orig_price != null ? v.orig_price : null); const off = MK.discount(price, cmp);
    $('ppFlash').innerHTML = p.flash ? '<div class="mk-flash-bar"><span><i class="fas fa-bolt"></i> Vente flash −' + Number(p.flash.pct) + ' %</span><span>Se termine dans <b data-end="' + at(p.flash.ends_at) + '"></b></span></div>' : '';
    if (p.flash) MK.startCountdowns();
    $('ppPrice').innerHTML = '<b>' + h(MK.money(price, p.currency)) + '</b>' + (cmp ? '<s>' + h(MK.money(cmp, p.currency)) + '</s>' : '') + (off ? '<span class="off">-' + off + '%</span>' : '');
    const free = Number(p.shipping_fee) === 0;
    const R = MK.ratesNow(), mine = R && R.mine, curP = String(p.currency || '').toUpperCase();
    if (mine && mine !== curP) { const c = MK.convert(price, curP, mine); if (c != null) $('ppPrice').insertAdjacentHTML('beforeend', '<small class="mk-approx">≈ ' + h(MK.money(c, mine)) + ' dans la devise de votre compte HubIS (taux indicatif)</small>'); }
    $('ppInst').innerHTML = MK.inst.productBlock(p.installments, price, p.currency);
    $('ppShipStrip').innerHTML = '<span><i class="fas fa-truck-fast"></i> ' + (free ? 'Livraison gratuite' : 'Livraison ' + h(MK.money(p.shipping_fee, p.currency))) + '</span><span><i class="fas fa-box"></i> Livré par HubISoccer</span>';
    $('ppShipLine').innerHTML = (free ? '<b>Livraison gratuite</b>' : 'Frais de livraison : <b>' + h(MK.money(p.shipping_fee, p.currency)) + '</b>') + ' — livré par HubISoccer' + (p.shipping_note ? '<small>' + h(p.shipping_note) + '</small>' : '');
}

function paintOptions() {
    const p = A.d.product, o = opts();
    const stock = stockNow(); const max = maxQty(); if (A.qty > max) A.qty = Math.max(1, max);
    let html = o.map(g => '<div class="mk-opt-group" data-opt="' + at(g.name) + '"><div class="mk-label">' + h(g.name) + (A.sel[g.name] != null ? ' : <span>' + h(A.sel[g.name]) + '</span>' : '') +
        (/taille|pointure|size/i.test(g.name) && p.size_guide ? '<button class="mk-btn small ghost" data-guide style="float:right;min-height:28px"><i class="fas fa-ruler"></i> Guide des tailles</button>' : '') + '</div>' +
        '<div class="mk-opt-chips">' + g.values.map(v => '<button class="mk-opt-chip' + (A.sel[g.name] === v ? ' on' : '') + '" data-name="' + at(g.name) + '" data-val="' + at(v) + '"' + (valueAvailable(g.name, v) ? '' : ' disabled') + '>' + h(v) + '</button>').join('') + '</div></div>').join('');
    if (!o.length && p.size_guide) html += '<button class="mk-btn small ghost" data-guide><i class="fas fa-ruler"></i> Guide des tailles</button>';
    html += '<div class="mk-opt-group"><div class="mk-label">Quantité' + (stock != null && stock > 0 && stock <= 5 ? ' <span style="color:var(--mk-corps)">— plus que ' + stock + ' en stock</span>' : '') + '</div>' +
        '<div class="mk-row"><div class="mk-qty"><button id="qMinus" aria-label="Moins"' + (A.qty <= 1 ? ' disabled' : '') + '>−</button><span id="qVal">' + A.qty + '</span><button id="qPlus" aria-label="Plus"' + (A.qty >= max ? ' disabled' : '') + '>+</button></div>' +
        (stock === 0 ? '<span class="mk-chip rejected">Rupture de stock</span>' : '') + '</div></div>';
    $('ppOptions').innerHTML = html;
}

// ───────────── Actions ─────────────
function wire() {
    const A_ = $('app');
    $('ppBack').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'index.html'; });
    $('ppShare').addEventListener('click', share);
    if ($('ppFeed')) $('ppFeed').addEventListener('click', () => MK.shareToFeed({ id: A.d.product.id, title: A.d.product.title }));
    document.querySelectorAll('[data-tab="cart"]').forEach(a => a.addEventListener('click', e => { if (!MK.cartReady) { e.preventDefault(); toast('Le panier arrive très bientôt.', 'info'); } }));
    $('ppTabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; document.querySelectorAll('#ppTabs button').forEach(x => x.classList.toggle('on', x === b)); const t = $(b.dataset.t); if (t) { const y = t.getBoundingClientRect().top + window.scrollY - 56; window.scrollTo({ top: y, behavior: 'smooth' }); } });
    // galerie
    const tr = $('galTrack');
    tr.addEventListener('scroll', () => { const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); const c = $('galCount'); if (c) c.textContent = (i + 1) + '/' + A.d.media.length; document.querySelectorAll('#thumbs button').forEach((b, k) => b.classList.toggle('on', k === i)); }, { passive: true });
    const th = $('thumbs'); if (th) th.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) tr.scrollTo({ left: Number(b.dataset.i) * tr.clientWidth, behavior: 'smooth' }); });
    // options, quantité, guide
    $('ppOptions').addEventListener('click', e => {
        const chip = e.target.closest('.mk-opt-chip'); if (chip && !chip.disabled) { A.sel[chip.dataset.name] = chip.dataset.val; paintPrice(); paintOptions(); return; }
        if (e.target.closest('#qMinus')) { if (A.qty > 1) { A.qty--; paintOptions(); } return; }
        if (e.target.closest('#qPlus')) { if (A.qty < maxQty()) { A.qty++; paintOptions(); } return; }
        if (e.target.closest('[data-guide]')) openGuide();
    });
    $('guideClose').addEventListener('click', () => closeModal('modalGuide'));
    // favori, boutique
    $('ppFav').addEventListener('click', async () => { const r = await MK.toggleFav(A.id, $('ppFav')); if (r) $('favCount').innerHTML = '<i class="far fa-heart"></i> ' + r.count; });
    const f = $('ppFollow'); if (f) f.addEventListener('click', async () => { const r = await MK.toggleFollow(A.d.seller.hid); if (!r) return; f.textContent = r.following ? 'Suivi' : 'Suivre'; f.className = 'mk-btn small ' + (r.following ? 'ghost' : 'primary'); $('folCount').textContent = r.count; toast(r.following ? 'Vous suivez cette boutique.' : 'Boutique retirée de vos abonnements.', 'success'); });
    MK.wireFavClicks($('simGrid') || document.createElement('div'));
    $('ppAdd').addEventListener('click', () => buy(false));
    $('ppBuy').addEventListener('click', () => buy(true));
}

function openGuide() {
    const g = A.d.product.size_guide; if (!g) return;
    $('guideBody').innerHTML = '<table class="mk-table"><thead><tr>' + (g.columns || []).map(c => '<th>' + h(c) + '</th>').join('') + '</tr></thead><tbody>' + (g.rows || []).map(r => '<tr>' + r.map(c => '<td>' + h(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    openModal('modalGuide');
}

async function share() {
    const url = location.href, title = A.d.product.title;
    try { if (navigator.share) { await navigator.share({ title: title, url: url }); return; } } catch (e) { return; }
    try { await navigator.clipboard.writeText(url); toast('Lien copié.', 'success'); } catch (e) { toast('Copiez l\'adresse de la page pour la partager.', 'info'); }
}

function buy(now) {
    const o = opts();
    const missing = o.filter(g => A.sel[g.name] == null).map(g => g.name);
    if (missing.length) {
        toast('Choisissez : ' + missing.join(', ') + '.', 'warning');
        const first = document.querySelector('[data-opt="' + missing[0].replace(/"/g, '\\"') + '"]'); if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }
    if (maxQty() < 1) return toast('Cet article est en rupture de stock.', 'warning');
    const v = currentVariant();
    if (!MK.addToCart) return toast('Le panier arrive très bientôt.', 'info');
    MK.addToCart({ productId: A.id, variantId: v ? v.id : null, qty: A.qty, buyNow: !!now });
}


// ───────────── Avis des acheteurs ─────────────
const RV = { filter: 'all', offset: 0, total: 0, loading: false, wired: false };
function reviewSummary(sm) {
    if (!sm || !sm.count) return '<div class="mk-muted">Aucun avis pour l\'instant. Les avis des acheteurs dont la commande a été livrée apparaîtront ici.</div>';
    const bars = [5, 4, 3, 2, 1].map(n => { const c = Number((sm.dist || {})[n]) || 0, pc = Math.round(c / sm.count * 100);
        return '<button type="button" class="mk-rv-bar' + (RV.filter === String(n) ? ' on' : '') + '" data-rvf="' + n + '"><span>' + n + ' ★</span><i><b style="width:' + pc + '%"></b></i><em>' + c + '</em></button>'; }).join('');
    return '<div class="mk-rv-sum"><div class="mk-rv-big"><b>' + Number(sm.avg).toFixed(1).replace('.', ',') + '</b><small>/5</small>' + MK.stars(Number(sm.avg)) + '<span class="mk-muted">' + sm.count + ' avis</span></div><div class="mk-rv-bars">' + bars + '</div></div>' +
        '<div class="mk-tabs" style="margin-top:8px"><button type="button" class="mk-tab' + (RV.filter === 'all' ? ' active' : '') + '" data-rvf="all">Tous</button><button type="button" class="mk-tab' + (RV.filter === 'photo' ? ' active' : '') + '" data-rvf="photo">Avec photos <span class="n">' + (sm.with_photos || 0) + '</span></button></div>';
}
async function loadReviews(reset) {
    if (RV.loading) return; RV.loading = true;
    if (reset) RV.offset = 0;
    const { data, error } = await sb.rpc('mk_reviews_list', { p_product_id: A.id, p_filter: RV.filter, p_limit: 8, p_offset: RV.offset });
    RV.loading = false;
    const box = $('rvBox'); if (!box) return;
    if (error) { box.innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + ' <button class="mk-btn small ghost" data-rvretry>Réessayer</button></div>'; wireReviews(); return; }
    RV.total = data.total;
    if (reset) box.innerHTML = reviewSummary(data.summary) + '<div id="rvList"></div><div id="rvMore"></div>';
    const list = $('rvList');
    if (reset && !data.rows.length && data.summary && data.summary.count) list.innerHTML = '<div class="mk-muted" style="padding:10px 0">Aucun avis dans cette sélection.</div>';
    list.insertAdjacentHTML('beforeend', data.rows.map(r => MK.reviewCard(r)).join(''));
    RV.offset += data.rows.length;
    $('rvMore').innerHTML = RV.offset < RV.total ? '<button type="button" class="mk-btn ghost block" data-rvmore>Voir plus d\'avis</button>' : '';
    wireReviews();
}
function wireReviews() {
    if (RV.wired) return; RV.wired = true;
    $('secReviews').addEventListener('click', e => {
        const f = e.target.closest('[data-rvf]'); if (f) { RV.filter = RV.filter === f.dataset.rvf && f.dataset.rvf !== 'all' ? 'all' : f.dataset.rvf; return loadReviews(true); }
        if (e.target.closest('[data-rvmore]')) return loadReviews(false);
        if (e.target.closest('[data-rvretry]')) return loadReviews(true);
    });
}


// ───────────── Signaler l'article ─────────────
const MOTIFS = [['counterfeit', 'Contrefaçon', 'fa-copy'], ['prohibited', 'Article interdit', 'fa-ban'], ['misleading', 'Description trompeuse', 'fa-circle-exclamation'], ['wrong_price', 'Prix abusif ou erroné', 'fa-tag'], ['scam', 'Arnaque suspectée', 'fa-user-secret'], ['offensive', 'Contenu choquant', 'fa-eye-slash'], ['other', 'Autre', 'fa-ellipsis']];
let reportReason = null;
function openReport() {
    let m = $('modalReport');
    if (!m) {
        document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalReport"><div class="mk-sheet"><h3><i class="fas fa-flag"></i> Signaler cet article</h3><p class="mk-muted" style="margin-bottom:10px">Dites-nous ce qui ne va pas. L\'équipe HubiMarket examine chaque signalement.</p>' +
            '<div class="mk-radio" id="rpReasons" style="display:flex;flex-wrap:wrap;gap:8px">' + MOTIFS.map(x => '<label data-r="' + x[0] + '"><i class="fas ' + x[2] + '"></i> <span>' + x[1] + '</span></label>').join('') + '</div>' +
            '<div class="mk-field" style="margin-top:12px"><label for="rpDetails">Précisions (facultatif, obligatoire pour « Autre »)</label><textarea class="mk-textarea" id="rpDetails" maxlength="500" style="min-height:80px"></textarea></div>' +
            '<div class="mk-note err" id="rpErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="rpNo" type="button">Annuler</button><button class="mk-btn primary" id="rpYes" type="button"><i class="fas fa-paper-plane"></i> Envoyer</button></div></div></div>');
        $('rpReasons').addEventListener('click', e => { const l = e.target.closest('[data-r]'); if (!l) return; reportReason = l.dataset.r; document.querySelectorAll('#rpReasons label').forEach(x => x.classList.toggle('on', x === l)); });
        $('rpNo').addEventListener('click', () => closeModal('modalReport'));
        $('rpYes').addEventListener('click', sendReport);
    }
    reportReason = null; document.querySelectorAll('#rpReasons label').forEach(x => x.classList.remove('on')); $('rpDetails').value = ''; $('rpErr').hidden = true;
    openModal('modalReport');
}
async function sendReport() {
    const err = $('rpErr'); err.hidden = true;
    if (!reportReason) { err.hidden = false; err.textContent = 'Choisissez un motif.'; return; }
    const det = $('rpDetails').value.trim();
    if (reportReason === 'other' && det.length < 5) { err.hidden = false; err.textContent = 'Précisez le problème dans la description.'; return; }
    const b = $('rpYes'); b.disabled = true;
    const { error } = await sb.rpc('mk_report_product', { p_product_id: A.id, p_reason: reportReason, p_details: det || null });
    b.disabled = false;
    if (error) { err.hidden = false; err.textContent = MK.errMsg(error); return; }
    closeModal('modalReport'); toast('Merci, votre signalement a été transmis à l\'équipe HubiMarket.', 'success');
}

document.addEventListener('DOMContentLoaded', init);

// ============================================================
//  HUBISOCCER — HUBIMARKET · outils de la vitrine (cartes, favoris, boutiques suivies, onglets du bas)
//  Étend MK (market-common.js). Chargé après utils.js, session.js et market-common.js.
// ============================================================
'use strict';

(function () {
    const M = window.MK;
    M.marks = { fav: new Set(), follow: new Set(), loaded: false };
    M.cartReady = false;           // passe à true quand le panier est chargé (market-cart.js)
    M.cartCount = 0;

    M.loadMarks = async function () {
        const { data, error } = await sb.rpc('mk_my_marks');
        if (!error && data) { M.marks.fav = new Set((data.favorites || []).map(Number)); M.marks.follow = new Set(data.follows || []); }
        M.marks.loaded = true;
    };

    // ----- Affichage -----
    M.sales = function (n) {
        n = Number(n) || 0;
        if (n >= 1000) return (Math.floor(n / 100) * 100).toLocaleString('fr-FR') + '+ ventes';
        if (n >= 10) return n + ' ventes';
        if (n > 0) return n + ' vente' + (n > 1 ? 's' : '');
        return 'Nouveau';
    };
    M.stars = function (r) {
        r = Math.max(0, Math.min(5, Number(r) || 0));
        let s = '';
        for (let i = 1; i <= 5; i++) s += '<i class="fas fa-star' + (r >= i - 0.25 ? '' : ' off') + '"></i>';
        return '<span class="mk-stars" aria-label="' + r.toFixed(1) + ' sur 5">' + s + '</span>';
    };
    M.discount = function (price, cmp) { price = Number(price); cmp = Number(cmp); return cmp > price && price > 0 ? Math.round((1 - price / cmp) * 100) : 0; };
    M.initials = function (name) { return (String(name || '?').trim().slice(0, 2) || '?').toUpperCase(); };

    // ----- Carte d'article -----
    M.cardHtml = function (c) {
        const cover = M.img(c.cover);
        const off = M.discount(c.price, c.compare_at_price);
        const kind = c.seller && c.seller.kind;
        const badges = [];
        if (kind === 'platform') badges.push('<span class="mk-bdg cert">Officiel</span>');
        else if (kind === 'hubiseller') badges.push('<span class="mk-bdg cert">HubISeller</span>');
        if (c.featured) badges.push('<span class="mk-bdg sel">Sélection</span>');
        if (c.sales >= 20) badges.push('<span class="mk-bdg top">Meilleure vente</span>');
        if (c.flash) badges.unshift('<span class="mk-bdg flash"><i class="fas fa-bolt"></i> Flash</span>');
        if (c.sponsored) badges.push('<span class="mk-bdg spons">Sponsorisé</span>');
        if (c.inst) badges.push('<span class="mk-bdg inst"><i class="fas fa-calendar-check"></i> En plusieurs fois</span>');
        const fav = M.marks.fav.has(Number(c.id)) || c.favorited;
        const href = 'article.html?id=' + encodeURIComponent(c.id);
        return '<div class="mk-pc" data-id="' + escapeAttr(c.id) + '">' +
            '<a href="' + href + '">' + (cover ? '<img class="mk-pc-img" src="' + escapeAttr(cover) + '" alt="" loading="lazy">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>') +
            '<div class="mk-pc-body"><div class="mk-pc-title">' + escapeHtml(c.title) + '</div>' +
            '<div class="mk-pc-price"><b>' + escapeHtml(M.money(c.price, c.currency)) + '</b>' + (c.compare_at_price ? '<s>' + escapeHtml(M.money(c.compare_at_price, c.currency)) + '</s>' : '') + (off ? '<span class="off">-' + off + '%</span>' : '') + '</div>' +
            '<div class="mk-pc-meta"><span>' + escapeHtml(M.sales(c.sales)) + '</span>' + (c.rating_count > 0 ? M.stars(c.rating) + '<span>(' + c.rating_count + ')</span>' : '') + '</div>' +
            (Number(c.shipping_fee) > 0 ? '' : '<div class="mk-pc-ship"><i class="fas fa-truck-fast"></i> Livraison gratuite</div>') + '</div></a>' +
            '<div class="mk-pc-badges">' + badges.join('') + '</div>' +
            '<button class="mk-pc-fav' + (fav ? ' on' : '') + '" data-fav="' + escapeAttr(c.id) + '" aria-label="Favori" aria-pressed="' + (fav ? 'true' : 'false') + '"><i class="' + (fav ? 'fas' : 'far') + ' fa-heart"></i></button></div>';
    };

    // ----- Favoris et boutiques suivies -----
    M.toggleFav = async function (id, btn) {
        id = Number(id);
        const was = M.marks.fav.has(id);
        const paint = (on) => { if (!btn) return; btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); const i = btn.querySelector('i'); if (i) i.className = (on ? 'fas' : 'far') + ' fa-heart'; };
        paint(!was);
        const { data, error } = await sb.rpc('mk_toggle_favorite', { p_product_id: id });
        if (error) { paint(was); toast(M.errMsg(error), 'error'); return null; }
        if (data.favorited) M.marks.fav.add(id); else M.marks.fav.delete(id);
        paint(data.favorited);
        return data;
    };
    M.toggleFollow = async function (hid) {
        const { data, error } = await sb.rpc('mk_toggle_follow', { p_seller_hid: hid });
        if (error) { toast(M.errMsg(error), 'error'); return null; }
        if (data.following) M.marks.follow.add(hid); else M.marks.follow.delete(hid);
        return data;
    };
    // Délégation : un clic sur un cœur de carte, où qu'il soit dans la page
    M.wireFavClicks = function (root, onRemoved) {
        root.addEventListener('click', async function (e) {
            const b = e.target.closest('[data-fav]');
            if (!b) return;
            e.preventDefault(); e.stopPropagation();
            const r = await M.toggleFav(b.dataset.fav, b);
            if (r && onRemoved && !r.favorited) onRemoved(b.dataset.fav);
        });
    };

    // ----- Barre d'onglets du bas -----
    M.tabsHtml = function (active) {
        const it = (k, href, ic, label, extra) => '<a href="' + href + '" class="' + (active === k ? 'on' : '') + '" data-tab="' + k + '"><i class="' + ic + '"></i><span>' + label + '</span>' + (extra || '') + '</a>';
        return it('home', 'index.html', 'fas fa-house', 'Accueil') + it('cats', 'categories.html', 'fas fa-table-cells-large', 'Catégories') +
            it('cart', 'panier.html', 'fas fa-cart-shopping', 'Panier', '<span class="mk-dot" id="mkCartDot"' + (M.cartCount > 0 ? '' : ' hidden') + '>' + M.cartCount + '</span>') + it('me', 'vous.html', 'far fa-user', 'Vous');
    };
    M.mountTabs = function (active) {
        let nav = document.getElementById('mkNav');
        if (!nav) { nav = document.createElement('nav'); nav.id = 'mkNav'; nav.className = 'mk-nav'; document.body.appendChild(nav); }
        nav.innerHTML = M.tabsHtml(active);
        nav.addEventListener('click', function (e) {
            const a = e.target.closest('[data-tab="cart"]');
            if (a && !M.cartReady) { e.preventDefault(); toast('Le panier arrive très bientôt.', 'info'); }
        });
    };
    M.setCartCount = function (n) {
        M.cartCount = n;
        const d = document.getElementById('mkCartDot'); if (d) { d.textContent = n; d.hidden = !(n > 0); }
        document.querySelectorAll('[data-cartdot]').forEach(x => { x.textContent = n; x.hidden = !(n > 0); });
    };

    // ----- Barre de recherche commune -----
    M.searchHeadHtml = function (opts) {
        opts = opts || {};
        return '<div class="mk-shophead"><div class="mk-line">' +
            (opts.back ? '<button class="mk-iconbtn" id="mkBack" aria-label="Retour"><i class="fas fa-arrow-left"></i></button>' : '') +
            '<form class="mk-search" id="mkSearchForm" role="search"><input type="search" id="mkSearchInput" placeholder="Rechercher sur HubiMarket" value="' + escapeAttr(opts.q || '') + '" enterkeyhint="search" autocomplete="off"><button type="submit" aria-label="Rechercher"><i class="fas fa-magnifying-glass"></i></button></form>' +
            '<a class="mk-iconbtn" href="panier.html" data-tab="cart" aria-label="Panier"><i class="fas fa-cart-shopping"></i><span class="mk-dot" data-cartdot hidden>0</span></a></div>' + (opts.inner || '') + '</div>';
    };
    M.wireSearch = function (onSubmit) {
        const f = document.getElementById('mkSearchForm'); if (!f) return;
        f.addEventListener('submit', function (e) { e.preventDefault(); onSubmit(document.getElementById('mkSearchInput').value.trim()); });
        document.querySelectorAll('.mk-shophead [data-tab="cart"]').forEach(a => a.addEventListener('click', function (e) { if (!M.cartReady) { e.preventDefault(); toast('Le panier arrive très bientôt.', 'info'); } }));
        const b = document.getElementById('mkBack'); if (b) b.addEventListener('click', function () { if (history.length > 1) history.back(); else location.href = 'index.html'; });
    };

    // ----- Compte à rebours (ventes flash) -----
    M.cd = function (iso) {
        const ms = new Date(iso) - Date.now(); if (isNaN(ms) || ms <= 0) return 'Terminé';
        const t = Math.floor(ms / 1000), d = Math.floor(t / 86400), hh = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60), x = t % 60, p2 = n => String(n).padStart(2, '0');
        return (d ? d + ' j ' : '') + p2(hh) + ':' + p2(m) + ':' + p2(x);
    };
    let tick = null;
    M.startCountdowns = function () {
        const paint = function () { document.querySelectorAll('[data-end]').forEach(function (el) { el.textContent = M.cd(el.dataset.end); }); };
        paint(); if (!tick) tick = setInterval(paint, 1000);
    };
    // Rangée « Ventes flash » de l'accueil : list = résultat de mk_flash_list
    M.flashRowHtml = function (list) {
        if (!list || !list.length) return '';
        const soonest = list.map(function (x) { return x.flash && x.flash.ends_at; }).filter(Boolean).sort()[0];
        return '<div class="mk-flash"><div class="mk-flash-head"><h2><i class="fas fa-bolt"></i> Ventes flash</h2><span class="mk-flash-cd"><i class="far fa-clock"></i> Fin dans <b data-end="' + escapeAttr(soonest || '') + '"></b></span></div>' +
            '<div class="mk-flash-row" id="mkFlashRow">' + list.map(function (x) { return M.cardHtml(x.card); }).join('') + '</div></div>';
    };

    // ----- Défilement infini -----
    M.infinite = function (sentinel, loadMore) {
        if (!('IntersectionObserver' in window)) { sentinel.innerHTML = '<button class="mk-btn ghost">Charger plus</button>'; sentinel.firstChild.addEventListener('click', loadMore); return { stop() {} }; }
        const io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) loadMore(); }, { rootMargin: '400px' });
        io.observe(sentinel);
        return { stop() { io.disconnect(); } };
    };
})();

// ============================================================
//  HUBISOCCER — CARTE « ARTICLE HUBIMARKET » DANS LES PUBLICATIONS (market-card.js)
//  Une publication qui porte market_product_id affiche une carte (photo, prix, boutique)
//  qui mène à la fiche de l'article. Les informations viennent du serveur (mk_feed_products) :
//  un article retiré de la vente n'affiche plus qu'un message.
// ============================================================
'use strict';

const MarketCards = (function () {
    const PUBLIC = 'https://niewavngipvowwxxguqu.supabase.co/storage/v1/object/public/market_media/';
    const SANS_DECIMALES = { XOF: 1, XAF: 1 };
    const cache = new Map();   // id -> carte | null (indisponible)
    const failed = new Set();  // id dont la lecture a échoué (on ne boucle pas)

    function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
    function money(amount, currency) {
        const n = Number(amount); if (!isFinite(n)) return '';
        const cur = String(currency || 'XOF').toUpperCase();
        try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur, maximumFractionDigits: SANS_DECIMALES[cur] ? 0 : 2, minimumFractionDigits: SANS_DECIMALES[cur] ? 0 : (n % 1 ? 2 : 0) }).format(n); }
        catch (e) { return n + ' ' + cur; }
    }

    function inner(id) {
        const href = '../market/article.html?id=' + encodeURIComponent(id);
        if (failed.has(id) && !cache.has(id)) return '<a class="mkc" href="' + href + '"><div class="mkc-body"><b class="mkc-title"><i class="fas fa-bag-shopping"></i> Article HubiMarket</b><span class="mkc-go">Voir l\'article <i class="fas fa-chevron-right"></i></span></div></a>';
        if (!cache.has(id)) return '<div class="mkc mkc-wait"><i class="fas fa-spinner fa-spin"></i> Chargement de l\'article…</div>';
        const c = cache.get(id);
        if (!c) return '<div class="mkc mkc-gone"><i class="fas fa-box-open"></i> Cet article n\'est plus disponible à la vente.</div>';
        const img = typeof c.cover === 'string' && c.cover.indexOf(PUBLIC) === 0 ? c.cover : '';
        const flash = c.flash && c.flash.pct ? '<span class="mkc-bdg flash"><i class="fas fa-bolt"></i> −' + Number(c.flash.pct) + ' %</span>' : '';
        const spons = c.sponsored ? '<span class="mkc-bdg spons">Sponsorisé</span>' : '';
        const cmp = c.compare_at_price ? '<s>' + esc(money(c.compare_at_price, c.currency)) + '</s>' : '';
        const rate = Number(c.rating_count) > 0 ? '<span class="mkc-rate"><i class="fas fa-star"></i> ' + Number(c.rating).toFixed(1) + ' (' + Number(c.rating_count) + ')</span>' : '';
        const seller = c.seller || {};
        return '<a class="mkc" href="' + href + '">' +
            '<div class="mkc-img">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<i class="fas fa-image"></i>') + '</div>' +
            '<div class="mkc-body">' + (flash || spons ? '<div class="mkc-bdgs">' + flash + spons + '</div>' : '') +
            '<b class="mkc-title">' + esc(c.title) + '</b>' +
            '<div class="mkc-price"><b>' + esc(money(c.price, c.currency)) + '</b>' + cmp + '</div>' +
            '<div class="mkc-meta"><span><i class="fas fa-store"></i> ' + esc(seller.name || 'Boutique') + '</span>' + rate + (Number(c.shipping_fee) === 0 ? '<span class="mkc-free"><i class="fas fa-truck-fast"></i> Livraison gratuite</span>' : '') + '</div>' +
            '<span class="mkc-go">Voir l\'article <i class="fas fa-chevron-right"></i></span></div></a>';
    }

    // Emplacement à glisser dans le gabarit d'une publication
    function html(post) {
        const id = post && Number(post.market_product_id);
        if (!id) return '';
        return '<div class="mkc-wrap" data-mkc="' + id + '">' + inner(id) + '</div>';
    }

    // Lit les articles manquants en une seule requête puis remplit les emplacements de la page
    async function hydrate(posts, root) {
        const scope = root || document;
        const ids = Array.from(new Set((posts || []).map(function (p) { return Number(p && p.market_product_id); }).filter(function (id) { return id > 0 && !cache.has(id) && !failed.has(id); })));
        if (ids.length && typeof sb !== 'undefined') {
            try {
                const r = await sb.rpc('mk_feed_products', { p_ids: ids });
                if (r.error) throw r.error;
                const data = r.data || {};
                ids.forEach(function (id) { cache.set(id, data[String(id)] || null); });
            } catch (e) { ids.forEach(function (id) { failed.add(id); }); }
        }
        scope.querySelectorAll('[data-mkc]').forEach(function (el) { el.innerHTML = inner(Number(el.dataset.mkc)); });
    }

    // Vignette d'article (grille « Boutique » d'un profil)
    function tile(c) {
        const img = typeof c.cover === 'string' && c.cover.indexOf(PUBLIC) === 0 ? c.cover : '';
        const flash = c.flash && c.flash.pct ? '<span class="mkc-bdg flash"><i class="fas fa-bolt"></i> −' + Number(c.flash.pct) + ' %</span>' : '';
        return '<a class="mkt" href="../market/article.html?id=' + encodeURIComponent(c.id) + '">' +
            '<div class="mkt-img">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<i class="fas fa-image"></i>') + flash + '</div>' +
            '<div class="mkt-title">' + esc(c.title) + '</div>' +
            '<div class="mkc-price"><b>' + esc(money(c.price, c.currency)) + '</b>' + (c.compare_at_price ? '<s>' + esc(money(c.compare_at_price, c.currency)) + '</s>' : '') + '</div></a>';
    }

    return { html: html, hydrate: hydrate, tile: tile };
})();
window.MarketCards = MarketCards;

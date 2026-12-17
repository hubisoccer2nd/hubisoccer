// ============================================================
//  HUBISOCCER — HUBIMARKET · panier (market-cart.js)
//  Étend MK : ajout au panier, compteur du panier, état des commandes.
//  Chargé après market-shop.js sur toutes les pages de la vitrine.
// ============================================================
'use strict';

(function () {
    const M = window.MK;
    M.cartReady = true;

    // Compteur du panier (pastille sur l'icône et sur l'onglet « Panier »)
    M.refreshCartCount = async function () {
        try {
            const { data: s } = await sb.auth.getSession();
            if (!s || !s.session) return;
            const { data, error } = await sb.rpc('mk_cart_count');
            if (!error) M.setCartCount(Number(data) || 0);
        } catch (e) { /* le compteur est facultatif */ }
    };

    // Ajoute un article au panier. buyNow : va directement au paiement de cette seule ligne.
    M.addToCart = async function (o) {
        o = o || {};
        const { data, error } = await sb.rpc('mk_cart_add', { p_product_id: Number(o.productId), p_variant_id: o.variantId ? Number(o.variantId) : null, p_qty: Number(o.qty) || 1 });
        if (error) { toast(M.errMsg(error), 'error'); return null; }
        M.setCartCount(Number(data.count) || 0);
        if (o.buyNow) { location.href = 'commande.html?items=' + encodeURIComponent(data.item_id); return data; }
        toast('Ajouté au panier', 'success');
        return data;
    };

    // Libellés et couleurs des états d'une commande
    M.ETATS_COMMANDE = {
        paid:      ['Payée', 'fa-circle-check', 'paid', 'En attente de la boutique'],
        preparing: ['En préparation', 'fa-box-open', 'preparing', 'La boutique prépare votre colis'],
        ready:     ['Prête', 'fa-box', 'preparing', 'Le colis attend la collecte par HubISoccer'],
        collected: ['Collectée', 'fa-warehouse', 'transit', 'HubISoccer a pris le colis en charge'],
        shipped:   ['En livraison', 'fa-truck-fast', 'transit', 'Le colis est en route'],
        delivered: ['Livrée', 'fa-house-circle-check', 'delivered', 'Livré : confirmez la réception'],
        completed: ['Terminée', 'fa-circle-check', 'done', 'Commande terminée'],
        cancelled: ['Annulée', 'fa-circle-xmark', 'cancelled', 'Commande annulée et remboursée'],
        return_requested: ['Retour en cours', 'fa-rotate-left', 'return', 'Un retour est en cours d\'examen'],
        returned: ['Retournée', 'fa-rotate-left', 'cancelled', 'Commande retournée et remboursée'],
        return_approved: ['Retour accepté', 'fa-thumbs-up', 'return', ''],
        return_received: ['Colis retour reçu', 'fa-warehouse', 'return', ''],
        return_rejected: ['Retour refusé', 'fa-ban', 'cancelled', '']
    };
    M.chipCommande = function (status) {
        const e = M.ETATS_COMMANDE[status] || [status, 'fa-circle', 'paid', ''];
        return '<span class="mk-st ' + escapeAttr(e[2]) + '"><i class="fas ' + e[1] + '"></i> ' + escapeHtml(e[0]) + '</span>';
    };
    M.dateFr = function (iso, withTime) {
        if (!iso) return '';
        const d = new Date(iso); if (isNaN(d)) return '';
        const o = { day: '2-digit', month: 'short', year: 'numeric' };
        if (withTime) { o.hour = '2-digit'; o.minute = '2-digit'; }
        try { return d.toLocaleDateString('fr-FR', o); } catch (e) { return d.toISOString().slice(0, 10); }
    };

    // Texte d'une adresse (liste et récapitulatif)
    M.addrLines = function (a) {
        a = a || {};
        return '<b>' + escapeHtml(a.full_name || '') + '</b> · ' + escapeHtml(a.phone || '') + '<br>' +
            escapeHtml([a.address_line, a.district, a.city, a.country].filter(Boolean).join(', ')) +
            (a.landmark ? '<br><span class="mk-muted">Repère : ' + escapeHtml(a.landmark) + '</span>' : '');
    };

    document.addEventListener('DOMContentLoaded', function () { M.refreshCartCount(); });
})();

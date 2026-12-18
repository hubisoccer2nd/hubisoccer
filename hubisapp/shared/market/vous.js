// ============================================================
//  HUBISOCCER — HUBIMARKET · MON ESPACE ACHETEUR / VENDEUR (vous.js)
// ============================================================
'use strict';

const h = escapeHtml;

async function init() {
    setLoader(true, 'Chargement...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    const profile = auth.profile;
    let seller = null;
    try { const r = await sb.rpc('mk_my_seller'); if (!r.error) seller = r.data; } catch (e) { /* facultatif */ }
    let oc = {}, sc = {}, nRev = 0;
    try { const r = await sb.rpc('mk_my_orders', { p_group: 'all', p_limit: 1, p_offset: 0 }); if (!r.error && r.data) oc = r.data.counts || {}; } catch (e) { /* facultatif */ }
    try { const r = await sb.rpc('mk_my_reviews'); if (!r.error && r.data) nRev = (r.data.to_review || []).length; } catch (e) { /* facultatif */ }
    if (seller && seller.exists && seller.status === 'active') { try { const r = await sb.rpc('mk_seller_orders', { p_platform: false, p_group: 'all', p_limit: 1, p_offset: 0 }); if (!r.error && r.data) sc = r.data.counts || {}; } catch (e) { /* facultatif */ } }
    const ordRight = Number(oc.to_confirm) ? '<span class="mk-chip pending">' + Number(oc.to_confirm) + ' à confirmer</span>' : (Number(oc.pending) + Number(oc.shipped) ? '<span class="mk-chip member">' + (Number(oc.pending) + Number(oc.shipped)) + ' en cours</span>' : '');
    setLoader(false);
    const name = profile.full_name || profile.display_name || 'Membre';
    const sellerLine = !seller || !seller.exists ? ['Vendre sur HubiMarket', 'Ouvrir ma boutique']
        : seller.status === 'active' ? ['Mon espace vendeur', seller.kind === 'hubiseller' ? 'HubISeller' : (seller.used + '/' + (seller.quota == null ? '∞' : seller.quota) + ' articles')]
        : seller.status === 'pending' ? ['Mon espace vendeur', 'Demande en cours'] : ['Mon espace vendeur', seller.status === 'suspended' ? 'Suspendue' : 'Demande refusée'];
    const row = (ic, label, href, right, soon) => '<li>' + (soon ? '<div class="it off"><i class="fas ' + ic + ' l"></i>' + label + '<span class="r"><span class="soon">Bientôt</span></span></div>' : '<a href="' + href + '"><i class="fas ' + ic + ' l"></i>' + label + '<span class="r">' + (right || '') + '<i class="fas fa-chevron-right"></i></span></a>') + '</li>';
    document.getElementById('app').innerHTML = '<div class="mk-shophead" style="padding-bottom:16px"><div class="mk-line"><button class="mk-iconbtn" id="mkBack" aria-label="Retour"><i class="fas fa-arrow-left"></i></button>' +
        '<div class="mk-grow" style="color:#fff"><div style="font-weight:700;font-size:1.05rem">' + h(name) + '</div><div style="font-size:.78rem;opacity:.85">' + h(profile.hubisoccer_id) + '</div></div></div></div>' +
        '<div style="margin-top:10px"><ul class="mk-acc">' +
        row('fa-box', 'Vos commandes', 'commandes.html', ordRight) +
        row('fa-heart', 'Favoris', 'favoris.html') +
        row('fa-store', 'Boutiques suivies', 'suivis.html') +
        row('fa-message', 'Messages', '../messagerie/discuss.html') +
        row('fa-star', 'Avis', 'avis.html', nRev ? '<span class="mk-chip pending">' + nRev + ' à donner</span>' : '') +
        row('fa-location-dot', 'Adresses', 'adresses.html') +
        row('fa-wallet', 'Recharger mon compte HubIS', 'recharge.html', '<span class="mk-chip member">Mobile Money</span>') + '</ul></div>' +
        '<div style="margin-top:10px"><ul class="mk-acc">' + row('fa-shop', sellerLine[0], 'vendre.html', '<span class="mk-chip ' + (seller && seller.kind === 'hubiseller' ? 'hubiseller' : 'member') + '">' + h(sellerLine[1]) + '</span>') +
        (seller && seller.exists && seller.status === 'active' ? row('fa-truck-ramp-box', 'Commandes reçues', 'ventes.html', Number(sc.todo) ? '<span class="mk-chip pending">' + Number(sc.todo) + ' à accepter</span>' : '') : '') + '</ul></div>' +
        '<div style="margin-top:10px"><ul class="mk-acc">' + row('fa-users', 'Retour à la communauté', '../community/feed.html') + '</ul></div>';
    document.getElementById('mkBack').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'index.html'; });
    MK.mountTabs('me');
}
document.addEventListener('DOMContentLoaded', init);

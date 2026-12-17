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
    setLoader(false);
    const name = profile.full_name || profile.display_name || 'Membre';
    const sellerLine = !seller || !seller.exists ? ['Vendre sur HubiMarket', 'Ouvrir ma boutique']
        : seller.status === 'active' ? ['Mon espace vendeur', seller.kind === 'hubiseller' ? 'HubISeller' : (seller.used + '/' + (seller.quota == null ? '∞' : seller.quota) + ' articles')]
        : seller.status === 'pending' ? ['Mon espace vendeur', 'Demande en cours'] : ['Mon espace vendeur', seller.status === 'suspended' ? 'Suspendue' : 'Demande refusée'];
    const row = (ic, label, href, right, soon) => '<li>' + (soon ? '<div class="it off"><i class="fas ' + ic + ' l"></i>' + label + '<span class="r"><span class="soon">Bientôt</span></span></div>' : '<a href="' + href + '"><i class="fas ' + ic + ' l"></i>' + label + '<span class="r">' + (right || '') + '<i class="fas fa-chevron-right"></i></span></a>') + '</li>';
    document.getElementById('app').innerHTML = '<div class="mk-shophead" style="padding-bottom:16px"><div class="mk-line"><button class="mk-iconbtn" id="mkBack" aria-label="Retour"><i class="fas fa-arrow-left"></i></button>' +
        '<div class="mk-grow" style="color:#fff"><div style="font-weight:700;font-size:1.05rem">' + h(name) + '</div><div style="font-size:.78rem;opacity:.85">' + h(profile.hubisoccer_id) + '</div></div></div></div>' +
        '<div style="margin-top:10px"><ul class="mk-acc">' +
        row('fa-box', 'Vos commandes', 'commandes.html', '', true) +
        row('fa-heart', 'Favoris', 'favoris.html') +
        row('fa-store', 'Boutiques suivies', 'suivis.html') +
        row('fa-message', 'Messages', '../messagerie/discuss.html') +
        row('fa-star', 'Avis', 'avis.html', '', true) +
        row('fa-location-dot', 'Adresses', 'adresses.html', '', true) +
        row('fa-wallet', 'Moyens de paiement', '#', '', true) + '</ul></div>' +
        '<div style="margin-top:10px"><ul class="mk-acc">' + row('fa-shop', sellerLine[0], 'vendre.html', '<span class="mk-chip ' + (seller && seller.kind === 'hubiseller' ? 'hubiseller' : 'member') + '">' + h(sellerLine[1]) + '</span>') + '</ul></div>';
    document.getElementById('mkBack').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'index.html'; });
    MK.mountTabs('me');
}
document.addEventListener('DOMContentLoaded', init);

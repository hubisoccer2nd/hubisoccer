// ============================================================
//  HUBISOCCER — HUBIMARKET · BOUTIQUES SUIVIES (suivis.js)
// ============================================================
'use strict';

const h = escapeHtml, at = escapeAttr;

async function init() {
    setLoader(true, 'Chargement...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    await MK.loadMarks();
    const { data, error } = await sb.rpc('mk_followed_shops');
    setLoader(false);
    document.getElementById('app').innerHTML = MK.searchHeadHtml({ back: true }) + '<div class="mk-sec"><h2><i class="fas fa-store"></i> Boutiques suivies</h2></div><div id="list"></div>';
    MK.setCartCount(MK.cartCount);
    MK.wireSearch(q => { location.href = 'index.html' + (q ? '?q=' + encodeURIComponent(q) : ''); });
    MK.mountTabs('me');
    const list = document.getElementById('list');
    if (error) { list.innerHTML = '<div class="mk-wrap"><div class="mk-note err">' + h(MK.errMsg(error)) + '</div></div>'; return; }
    render(data || []);
    list.addEventListener('click', async e => {
        const b = e.target.closest('[data-unfollow]'); if (!b) return;
        const r = await MK.toggleFollow(b.dataset.unfollow); if (!r) return;
        const row = b.closest('.mk-shoprow'); if (row) row.remove();
        toast('Boutique retirée de vos abonnements.', 'success');
        if (!list.querySelector('.mk-shoprow')) render([]);
    });
}

function render(shops) {
    const list = document.getElementById('list');
    if (!shops.length) { list.innerHTML = '<div class="mk-vide"><i class="fas fa-store"></i><h2>Vous ne suivez aucune boutique</h2><p class="mk-muted" style="margin:6px 0 12px">En suivant des boutiques, vous retrouvez leurs nouveautés ici.</p><a class="mk-btn primary" href="index.html">Découvrir HubiMarket</a></div>'; return; }
    list.innerHTML = shops.map(s =>
        '<div class="mk-shoprow"><div class="mk-shopcard">' + (MK.img(s.logo_url) ? '<img class="lg" src="' + at(MK.img(s.logo_url)) + '" alt="">' : '<div class="ini">' + h(MK.initials(s.name)) + '</div>') +
        '<div class="mk-grow"><a href="boutique.html?id=' + encodeURIComponent(s.hid) + '" style="font-weight:700;color:inherit;text-decoration:none">' + h(s.name) + '</a><div class="mk-row" style="gap:6px;margin:2px 0">' + MK.chipNiveau(s.kind) + '</div><div class="mk-muted">' + s.followers + ' abonné(s) · ' + h(MK.sales(s.sales)) + '</div></div>' +
        '<button class="mk-btn small ghost" data-unfollow="' + at(s.hid) + '">Suivi</button></div>' +
        '<a class="prev" href="boutique.html?id=' + encodeURIComponent(s.hid) + '">' + [0, 1, 2].map(i => (s.previews || [])[i] && MK.img(s.previews[i]) ? '<img src="' + at(MK.img(s.previews[i])) + '" alt="" loading="lazy">' : '<div></div>').join('') + '</a></div>').join('');
}
document.addEventListener('DOMContentLoaded', init);

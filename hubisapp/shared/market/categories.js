// ============================================================
//  HUBISOCCER — HUBIMARKET · CATÉGORIES (categories.js)
//  Colonne des grandes catégories à gauche, sous-catégories à droite.
// ============================================================
'use strict';

const C = { cats: [], current: null };

async function init() {
    setLoader(true, 'Chargement des catégories...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    try { C.cats = (await MK.loadRefs()).categories; await MK.loadMarks(); }
    catch (err) { setLoader(false); document.getElementById('app').innerHTML = '<div class="mk-wrap"><div class="mk-note err">Impossible de charger les catégories : ' + escapeHtml(MK.errMsg(err)) + '</div></div>'; return; }
    setLoader(false);
    const tops = C.cats.filter(c => !c.parent_id);
    const want = Number(new URLSearchParams(location.search).get('id'));
    C.current = (tops.find(c => c.id === want) || tops[0] || {}).id || null;
    render();
    MK.mountTabs('cats');
}

function render() {
    const tops = C.cats.filter(c => !c.parent_id);
    const cur = C.cats.find(c => c.id === C.current);
    const subs = C.cats.filter(c => c.parent_id === C.current);
    document.getElementById('app').innerHTML = MK.searchHeadHtml({ inner: '' }) +
        '<div class="mk-catpage"><div class="mk-catside" id="catSide">' + tops.map(c => '<button data-id="' + c.id + '" class="' + (c.id === C.current ? 'on' : '') + '">' + escapeHtml(c.name) + '</button>').join('') + '</div>' +
        '<div class="mk-catmain">' + (cur ? '<h2>' + escapeHtml(cur.name) + '<a href="index.html?cat=' + cur.id + '" class="mk-muted" style="font-weight:600;text-decoration:none;font-size:.82rem">Tout voir <i class="fas fa-chevron-right"></i></a></h2>' +
        '<div class="mk-cattiles">' + (subs.length ? subs : [cur]).map(s => '<a class="mk-cattile" href="index.html?cat=' + s.id + '"><div class="ic"><i class="fas ' + escapeAttr(s.icon || cur.icon || 'fa-tag') + '"></i></div>' + escapeHtml(s.name) + '</a>').join('') + '</div>'
        : '<div class="mk-vide"><i class="fas fa-table-cells-large"></i><p>Aucune catégorie pour l\'instant.</p></div>') + '</div></div>';
    MK.setCartCount(MK.cartCount);
    MK.wireSearch(q => { location.href = 'index.html' + (q ? '?q=' + encodeURIComponent(q) : ''); });
    document.getElementById('catSide').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; C.current = Number(b.dataset.id); render(); });
}
document.addEventListener('DOMContentLoaded', init);

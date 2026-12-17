// ============================================================
//  HUBISOCCER — HUBIMARKET · BOUTIQUE D'UN VENDEUR (boutique.js)
// ============================================================
'use strict';

const B = { hid: null, shop: null, sort: 'relevance', offset: 0, total: 0, loading: false, done: false, gen: 0 };
const PAGE = 20;
const h = escapeHtml, at = escapeAttr;
let io = null;

async function init() {
    B.hid = new URLSearchParams(location.search).get('id');
    setLoader(true, 'Chargement de la boutique...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    await MK.loadMarks();
    const { data, error } = B.hid ? await sb.rpc('mk_shop_detail', { p_hid: B.hid }) : { error: { message: 'Boutique introuvable' } };
    setLoader(false);
    if (error || !data) { document.getElementById('app').innerHTML = '<div class="mk-wrap"><div class="mk-card mk-vide"><i class="fas fa-store-slash"></i><h2>Boutique introuvable</h2><a class="mk-btn primary" href="index.html" style="margin-top:12px">Retour à HubiMarket</a></div></div>'; return; }
    B.shop = data;
    render();
    MK.mountTabs('home');
    reload();
}

function render() {
    const s = B.shop;
    const banner = MK.img(s.banner_url);
    document.getElementById('app').innerHTML = MK.searchHeadHtml({ back: true }) +
        '<div class="mk-shopbanner"' + (banner ? ' style="background-image:url(\'' + at(banner) + '\')"' : '') + '></div>' +
        '<div class="mk-shophero"><div class="row">' + (MK.img(s.logo_url) ? '<img class="lg" src="' + at(MK.img(s.logo_url)) + '" alt="">' : '<div class="ini">' + h(MK.initials(s.name)) + '</div>') +
        '<div class="mk-grow" style="padding-bottom:4px"><h2 style="font-size:1.1rem">' + h(s.name) + '</h2><div class="mk-row" style="gap:6px">' + MK.chipNiveau(s.kind) + (s.country ? '<span class="mk-muted"><i class="fas fa-location-dot"></i> ' + h(s.country) + '</span>' : '') + '</div></div>' +
        (s.own ? '<a class="mk-btn small ghost" href="vendre.html">Gérer</a>' : '<button class="mk-btn small ' + (s.following ? 'ghost' : 'primary') + '" id="shFollow">' + (s.following ? 'Suivi' : 'Suivre') + '</button>') + '</div>' +
        (s.description ? '<p class="mk-muted" style="margin-top:10px;white-space:pre-wrap">' + h(s.description) + '</p>' : '') +
        '<div class="mk-stats"><div><b id="shFol">' + s.followers + '</b><span>Abonnés</span></div><div><b>' + s.sales + '</b><span>Ventes</span></div><div><b>' + (s.rating_count ? Number(s.rating).toFixed(1) : '—') + '</b><span>Note</span></div><div><b>' + s.products + '</b><span>Articles</span></div></div></div>' +
        '<div class="mk-bar" id="shBar">' + [['relevance', 'Tous'], ['sales', 'Meilleures ventes'], ['new', 'Nouveautés'], ['price_asc', 'Prix ↑'], ['price_desc', 'Prix ↓']].map(x => '<button class="mk-pill' + (B.sort === x[0] ? ' on' : '') + '" data-sort="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
        '<div class="mk-grid" id="mkGrid"></div><div class="mk-sentinel" id="mkSentinel"></div>';
    MK.setCartCount(MK.cartCount);
    MK.wireSearch(q => { location.href = 'index.html' + (q ? '?q=' + encodeURIComponent(q) : ''); });
    MK.wireFavClicks(document.getElementById('mkGrid'));
    const f = document.getElementById('shFollow');
    if (f) f.addEventListener('click', async () => { const r = await MK.toggleFollow(B.hid); if (!r) return; f.textContent = r.following ? 'Suivi' : 'Suivre'; f.className = 'mk-btn small ' + (r.following ? 'ghost' : 'primary'); document.getElementById('shFol').textContent = r.count; });
    document.getElementById('shBar').addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if (!b) return; B.sort = b.dataset.sort; document.querySelectorAll('#shBar .mk-pill').forEach(x => x.classList.toggle('on', x === b)); reload(); });
    io = MK.infinite(document.getElementById('mkSentinel'), loadMore);
}

function reload() { B.offset = 0; B.total = 0; B.done = false; B.gen++; document.getElementById('mkGrid').innerHTML = ''; loadMore(); }

async function loadMore() {
    if (B.loading || B.done) return;
    B.loading = true; const gen = B.gen; const sen = document.getElementById('mkSentinel');
    sen.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    const { data, error } = await sb.rpc('mk_catalog', { p_q: null, p_cat: null, p_sort: B.sort, p_free_ship: false, p_certified: false, p_seller: B.hid, p_favorites: false, p_limit: PAGE, p_offset: B.offset });
    if (gen !== B.gen) { B.loading = false; return; }
    B.loading = false;
    if (error) { sen.innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + '</div>'; return; }
    const rows = data.rows || []; B.total = data.total; B.offset += rows.length;
    document.getElementById('mkGrid').insertAdjacentHTML('beforeend', rows.map(MK.cardHtml).join(''));
    if (B.offset >= B.total || !rows.length) { B.done = true; sen.innerHTML = B.total ? '<span>Vous avez tout vu</span>' : '<div class="mk-vide"><i class="fas fa-box-open"></i><p>Cette boutique n\'a pas encore d\'article en ligne.</p></div>'; }
    else { sen.innerHTML = ''; if (sen.getBoundingClientRect().top < window.innerHeight + 400) setTimeout(loadMore, 50); }
}
document.addEventListener('DOMContentLoaded', init);

// ============================================================
//  HUBISOCCER — HUBIMARKET · ACCUEIL ET RÉSULTATS (home.js)
//  Sans filtre : accueil (bannière, réassurance, « Meilleurs choix »).
//  Avec ?q= ou ?cat= : résultats avec tri et filtres. Défilement infini.
// ============================================================
'use strict';

const P = new URLSearchParams(location.search);
const ST = { q: P.get('q') || '', cat: P.get('cat') ? Number(P.get('cat')) : null, sort: P.get('sort') || 'relevance', free: P.get('free') === '1', cert: P.get('cert') === '1',
    offset: 0, total: 0, loading: false, done: false, cats: [], gen: 0 };
const PAGE = 20;
const SORTS = [['relevance', 'Pertinence'], ['sales', 'Meilleures ventes'], ['new', 'Nouveautés'], ['price_asc', 'Prix ↑'], ['price_desc', 'Prix ↓']];
const isList = () => !!(ST.q || ST.cat || ST.sort !== 'relevance' || ST.free || ST.cert);
let io = null;

async function init() {
    setLoader(true, 'Chargement de HubiMarket...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    try {
        const [refs] = await Promise.all([MK.loadRefs(), MK.loadMarks()]);
        ST.cats = refs.categories;
    } catch (err) { setLoader(false); document.getElementById('app').innerHTML = '<div class="mk-wrap"><div class="mk-note err">Impossible de charger HubiMarket : ' + escapeHtml(MK.errMsg(err)) + '</div></div>'; return; }
    setLoader(false);
    renderShell();
    MK.mountTabs('home');
    reload();
    window.addEventListener('popstate', () => { const p = new URLSearchParams(location.search); ST.q = p.get('q') || ''; ST.cat = p.get('cat') ? Number(p.get('cat')) : null; ST.sort = p.get('sort') || 'relevance'; ST.free = p.get('free') === '1'; ST.cert = p.get('cert') === '1'; renderShell(); reload(); });
}

function topOf(catId) { const c = ST.cats.find(x => x.id === catId); return c ? (c.parent_id || c.id) : null; }

function renderShell() {
    const tops = ST.cats.filter(c => !c.parent_id);
    const on = topOf(ST.cat);
    const tabs = '<div class="mk-cats" id="mkCats"><button data-cat="" class="' + (on == null ? 'on' : '') + '">Tout</button>' + tops.map(c => '<button data-cat="' + c.id + '" class="' + (on === c.id ? 'on' : '') + '">' + escapeHtml(c.name) + '</button>').join('') + '</div>';
    document.getElementById('app').innerHTML = MK.searchHeadHtml({ q: ST.q, inner: tabs, back: isList() }) +
        '<div id="mkTop"></div><div class="mk-grid" id="mkGrid"></div><div class="mk-sentinel" id="mkSentinel"></div>';
    MK.setCartCount(MK.cartCount);
    MK.wireSearch(q => { ST.q = q; sync(); renderShell(); reload(); });
    document.getElementById('mkCats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; ST.cat = b.dataset.cat ? Number(b.dataset.cat) : null; sync(); renderShell(); reload(); });
    renderTop();
    MK.wireFavClicks(document.getElementById('mkGrid'));
    if (io) io.stop();
    io = MK.infinite(document.getElementById('mkSentinel'), loadMore);
}

function renderTop() {
    const el = document.getElementById('mkTop');
    if (!isList()) {
        el.innerHTML = '<div class="mk-reas"><span><i class="fas fa-truck-fast"></i>Livraison par HubISoccer</span><span><i class="fas fa-shield-halved"></i>Paiement sécurisé HubIS</span><span><i class="fas fa-lock"></i>Argent bloqué jusqu\'à la livraison</span></div>' +
            '<div class="mk-banner"><h2>Bienvenue sur HubiMarket</h2><p>Le marché de la communauté HubISoccer : vendeurs certifiés, livraison assurée par la plateforme.</p><a class="mk-btn gold small" href="categories.html"><i class="fas fa-table-cells-large"></i> Parcourir les catégories</a></div>' +
            '<div id="mkFlash"></div><div class="mk-sec"><h2><i class="fas fa-fire"></i> Meilleurs choix</h2></div>';
        loadFlash();
        return;
    }
    const cat = ST.cat ? ST.cats.find(c => c.id === ST.cat) : null;
    el.innerHTML = '<div class="mk-bar" id="mkBar">' + SORTS.map(s => '<button class="mk-pill' + (ST.sort === s[0] ? ' on' : '') + '" data-sort="' + s[0] + '">' + s[1] + '</button>').join('') +
        '<button class="mk-pill green' + (ST.free ? ' on' : '') + '" data-flag="free"><i class="fas fa-truck-fast"></i> Livraison gratuite</button><button class="mk-pill' + (ST.cert ? ' on' : '') + '" data-flag="cert"><i class="fas fa-medal"></i> Vendeurs certifiés</button></div>' +
        '<div class="mk-count" id="mkCount">' + (ST.q ? 'Résultats pour « ' + escapeHtml(ST.q) + ' »' : '') + (cat ? (ST.q ? ' · ' : '') + escapeHtml(cat.name) : '') + '</div>';
    document.getElementById('mkBar').addEventListener('click', e => {
        const s = e.target.closest('[data-sort]'), f = e.target.closest('[data-flag]');
        if (s) ST.sort = s.dataset.sort; else if (f) ST[f.dataset.flag] = !ST[f.dataset.flag]; else return;
        sync(); renderTop(); reload();
    });
}

async function loadFlash() {
    const gen = ST.gen;
    const { data, error } = await sb.rpc('mk_flash_list', { p_limit: 12 });
    const box = document.getElementById('mkFlash');
    if (error || !box || isList() || !data || !data.length) return;
    box.innerHTML = MK.flashRowHtml(data);
    MK.wireFavClicks(document.getElementById('mkFlashRow'));
    MK.startCountdowns();
}

function sync() {
    const p = new URLSearchParams();
    if (ST.q) p.set('q', ST.q); if (ST.cat) p.set('cat', ST.cat); if (ST.sort !== 'relevance') p.set('sort', ST.sort); if (ST.free) p.set('free', '1'); if (ST.cert) p.set('cert', '1');
    history.replaceState(null, '', 'index.html' + (p.toString() ? '?' + p.toString() : ''));
}

function reload() {
    ST.offset = 0; ST.total = 0; ST.done = false; ST.gen++;
    document.getElementById('mkGrid').innerHTML = '';
    document.getElementById('mkSentinel').textContent = '';
    loadMore();
}

async function loadMore() {
    if (ST.loading || ST.done) return;
    ST.loading = true; const gen = ST.gen;
    const sentinel = document.getElementById('mkSentinel');
    sentinel.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    const { data, error } = await sb.rpc('mk_catalog', { p_q: ST.q || null, p_cat: ST.cat, p_sort: ST.sort, p_free_ship: ST.free, p_certified: ST.cert, p_seller: null, p_favorites: false, p_limit: PAGE, p_offset: ST.offset });
    if (gen !== ST.gen) { ST.loading = false; return; }
    ST.loading = false;
    if (error) { sentinel.innerHTML = '<div class="mk-note err">Impossible de charger les articles : ' + escapeHtml(MK.errMsg(error)) + ' <button class="mk-btn small ghost" id="mkRetry">Réessayer</button></div>'; document.getElementById('mkRetry').addEventListener('click', loadMore); return; }
    const rows = data.rows || [];
    ST.total = data.total; ST.offset += rows.length;
    document.getElementById('mkGrid').insertAdjacentHTML('beforeend', rows.map(MK.cardHtml).join(''));
    const cnt = document.getElementById('mkCount');
    if (cnt) cnt.textContent = (cnt.textContent.split(' — ')[0]) + (ST.total ? ' — ' + ST.total + ' article' + (ST.total > 1 ? 's' : '') : '');
    if (ST.offset >= ST.total || !rows.length) {
        ST.done = true;
        sentinel.innerHTML = ST.total ? '<span>Vous avez tout vu</span>' : '<div class="mk-vide"><i class="fas fa-box-open"></i><h2>Aucun article trouvé</h2><p class="mk-muted" style="margin-top:6px">' + (isList() ? 'Essayez d\'autres mots ou retirez des filtres.' : 'Les premiers articles arrivent bientôt.') + '</p>' + (isList() ? '<button class="mk-btn ghost" id="mkReset" style="margin-top:12px">Tout afficher</button>' : '') + '</div>';
        const r = document.getElementById('mkReset'); if (r) r.addEventListener('click', () => { ST.q = ''; ST.cat = null; ST.sort = 'relevance'; ST.free = false; ST.cert = false; sync(); renderShell(); reload(); });
    } else { sentinel.innerHTML = ''; if (sentinel.getBoundingClientRect().top < window.innerHeight + 400) setTimeout(loadMore, 50); }
}

document.addEventListener('DOMContentLoaded', init);

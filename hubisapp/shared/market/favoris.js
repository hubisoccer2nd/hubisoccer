// ============================================================
//  HUBISOCCER — HUBIMARKET · MES FAVORIS (favoris.js)
// ============================================================
'use strict';

const F = { offset: 0, total: 0, loading: false, done: false };
const PAGE = 20;
const h = escapeHtml;

async function init() {
    setLoader(true, 'Chargement de vos favoris...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    await MK.loadMarks();
    setLoader(false);
    document.getElementById('app').innerHTML = MK.searchHeadHtml({ back: true }) + '<div class="mk-sec"><h2><i class="fas fa-heart"></i> Mes favoris</h2><span class="mk-muted" id="favTotal"></span></div><div class="mk-grid" id="mkGrid"></div><div class="mk-sentinel" id="mkSentinel"></div>';
    MK.setCartCount(MK.cartCount);
    MK.wireSearch(q => { location.href = 'index.html' + (q ? '?q=' + encodeURIComponent(q) : ''); });
    MK.wireFavClicks(document.getElementById('mkGrid'), id => { // un cœur retiré fait disparaître la carte
        const c = document.querySelector('.mk-pc[data-id="' + id + '"]'); if (c) c.remove();
        F.total = Math.max(0, F.total - 1); paintTotal();
        if (!document.querySelector('#mkGrid .mk-pc')) empty();
    });
    MK.mountTabs('me');
    MK.infinite(document.getElementById('mkSentinel'), loadMore);
    loadMore();
}
function paintTotal() { const t = document.getElementById('favTotal'); if (t) t.textContent = F.total ? F.total + ' article' + (F.total > 1 ? 's' : '') : ''; }
function empty() { document.getElementById('mkSentinel').innerHTML = '<div class="mk-vide"><i class="far fa-heart"></i><h2>Aucun favori</h2><p class="mk-muted" style="margin:6px 0 12px">Touchez le cœur d\'un article pour le retrouver ici.</p><a class="mk-btn primary" href="index.html">Découvrir HubiMarket</a></div>'; }

async function loadMore() {
    if (F.loading || F.done) return;
    F.loading = true; const sen = document.getElementById('mkSentinel');
    sen.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    const { data, error } = await sb.rpc('mk_catalog', { p_q: null, p_cat: null, p_sort: 'new', p_free_ship: false, p_certified: false, p_seller: null, p_favorites: true, p_limit: PAGE, p_offset: F.offset });
    F.loading = false;
    if (error) { sen.innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + '</div>'; return; }
    const rows = data.rows || []; F.total = data.total; F.offset += rows.length; paintTotal();
    document.getElementById('mkGrid').insertAdjacentHTML('beforeend', rows.map(MK.cardHtml).join(''));
    if (F.offset >= F.total || !rows.length) { F.done = true; if (!F.total) empty(); else sen.innerHTML = ''; }
    else { sen.innerHTML = ''; if (sen.getBoundingClientRect().top < window.innerHeight + 400) setTimeout(loadMore, 50); }
}
document.addEventListener('DOMContentLoaded', init);

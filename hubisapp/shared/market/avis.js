// ============================================================
//  HUBISOCCER — HUBIMARKET · AVIS (avis.js)
//  Acheteur : « À évaluer » (commandes livrées) et « Mes avis ».
//  Vendeur  : « Avis reçus » avec réponse publique (?plateforme=1 : boutique officielle, administration).
// ============================================================
'use strict';

const V = { tab: 'todo', seller: false, platform: false, data: null, recv: { filter: 'all', rows: [], offset: 0, total: 0, counts: {}, loading: false, done: false } };
const h = escapeHtml, at = escapeAttr;

async function init() {
    setLoader(true, 'Chargement des avis...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    const q = new URLSearchParams(location.search);
    V.platform = q.get('plateforme') === '1';
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'vous.html'; });
    try { const r = await sb.rpc('mk_my_seller'); V.seller = V.platform || !!(r.data && r.data.exists && r.data.status === 'active'); } catch (e) { V.seller = V.platform; }
    V.tab = V.platform ? 'received' : (q.get('tab') === 'received' && V.seller ? 'received' : (q.get('tab') === 'done' ? 'done' : 'todo'));
    MK.mountTabs('me');
    document.getElementById('app').innerHTML = '<div class="mk-tabs" id="rvTabs"></div><div id="rvBody"></div>';
    document.getElementById('rvTabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t && t.dataset.tab !== V.tab) { V.tab = t.dataset.tab; paintTabs(); show(); } });
    document.getElementById('rvBody').addEventListener('click', onClick);
    if (!V.platform) await loadMine();
    setLoader(false);
    paintTabs(); show();
}

async function loadMine() {
    const { data, error } = await sb.rpc('mk_my_reviews');
    V.data = error ? { to_review: [], done: [], error: MK.errMsg(error) } : data;
}
function paintTabs() {
    const d = V.data || { to_review: [], done: [] };
    document.getElementById('rvTabs').innerHTML = (V.platform ? '' : '<button class="mk-tab' + (V.tab === 'todo' ? ' active' : '') + '" data-tab="todo">À évaluer' + (d.to_review.length ? '<span class="n">' + d.to_review.length + '</span>' : '') + '</button>' +
        '<button class="mk-tab' + (V.tab === 'done' ? ' active' : '') + '" data-tab="done">Mes avis' + (d.done.length ? '<span class="n">' + d.done.length + '</span>' : '') + '</button>') +
        (V.seller ? '<button class="mk-tab' + (V.tab === 'received' ? ' active' : '') + '" data-tab="received">Avis reçus' + (V.recv.counts.noreply ? '<span class="n">' + V.recv.counts.noreply + '</span>' : '') + '</button>' : '');
}
function show() {
    const b = document.getElementById('rvBody');
    if (V.data && V.data.error && V.tab !== 'received') return void (b.innerHTML = '<div class="mk-note err">' + h(V.data.error) + '</div>');
    if (V.tab === 'todo') return void (b.innerHTML = todoHtml());
    if (V.tab === 'done') return void (b.innerHTML = doneHtml());
    V.recv.rows = []; V.recv.offset = 0; V.recv.done = false; b.innerHTML = '<div id="rcHead"></div><div id="rcList"></div><div id="rcMore"></div>'; loadReceived();
}

function todoHtml() {
    const l = V.data.to_review;
    if (!l.length) return '<div class="mk-card mk-vide"><i class="fas fa-star"></i><h2>Rien à évaluer pour le moment</h2><p class="mk-muted" style="margin:6px 0 14px">Vous pourrez noter vos articles dès que vos commandes seront livrées.</p><a class="mk-btn primary" href="commandes.html"><i class="fas fa-box"></i> Mes commandes</a></div>';
    return l.map(i => '<div class="mk-card mk-rv-todo"><div class="mk-rv-prod big">' + (MK.img(i.image) ? '<img src="' + at(MK.img(i.image)) + '" alt="">' : '<div class="mk-pc-ph"><i class="fas fa-image"></i></div>') + '<div><b>' + h(i.title) + '</b>' + (i.option_label ? '<div class="mk-cl-opt">' + h(i.option_label) + '</div>' : '') + '<div class="mk-muted">Commande ' + h(i.number) + (i.delivered_at ? ' · livrée le ' + h(MK.dateCourte(i.delivered_at)) : '') + '</div></div></div>' +
        '<button class="mk-btn gold block" data-review="' + i.order_item_id + '"><i class="fas fa-star"></i> Donner mon avis</button></div>').join('');
}
function doneHtml() {
    const l = V.data.done;
    if (!l.length) return '<div class="mk-card mk-vide"><i class="far fa-star"></i><h2>Vous n\'avez pas encore donné d\'avis</h2><p class="mk-muted" style="margin-top:6px">Vos avis aideront les autres acheteurs.</p></div>';
    return l.map(r => '<div class="mk-card">' + MK.reviewCard(Object.assign({ author: 'Vous' }, r), { title: r.title, image: r.image,
        extra: (r.status === 'hidden' ? '<div class="mk-note warn" style="margin-top:8px">Cet avis a été masqué par HubISoccer.</div>' : '') + (r.editable ? '<div class="mk-row" style="margin-top:8px"><button class="mk-btn small ghost" data-edit="' + r.order_item_id + '"><i class="fas fa-pen"></i> Modifier</button>' + (r.product_id ? '<a class="mk-btn small line" href="article.html?id=' + encodeURIComponent(r.product_id) + '">Voir l\'article</a>' : '') + '</div>' : '') }) + '</div>').join('');
}

// ----- Avis reçus (vendeur) -----
async function loadReceived() {
    const R = V.recv; if (R.loading || R.done) return; R.loading = true;
    const { data, error } = await sb.rpc('mk_seller_reviews', { p_platform: V.platform, p_filter: R.filter, p_limit: 15, p_offset: R.offset });
    R.loading = false;
    if (error) { document.getElementById('rcList').innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + '</div>'; return; }
    R.counts = data.counts || {}; R.total = data.total; R.rows = R.rows.concat(data.rows); R.offset += data.rows.length; R.done = R.offset >= R.total;
    paintTabs();
    document.getElementById('rcHead').innerHTML = '<div class="mk-money"><div><span>Note moyenne</span><b>' + Number(R.counts.avg || 0).toFixed(1).replace('.', ',') + ' / 5</b></div><div><span>Avis reçus · sans réponse</span><b>' + (R.counts.all || 0) + ' · ' + (R.counts.noreply || 0) + '</b></div></div>' +
        '<div class="mk-tabs"><button class="mk-tab' + (R.filter === 'all' ? ' active' : '') + '" data-rf="all">Tous</button><button class="mk-tab' + (R.filter === 'noreply' ? ' active' : '') + '" data-rf="noreply">Sans réponse</button><button class="mk-tab' + (R.filter === 'low' ? ' active' : '') + '" data-rf="low">3 étoiles et moins</button></div>';
    document.getElementById('rcList').innerHTML = R.rows.length ? R.rows.map(r => '<div class="mk-card">' + MK.reviewCard(r, { title: r.title, image: r.image, extra: '<div class="mk-row" style="margin-top:8px"><button class="mk-btn small ghost" data-reply="' + r.id + '"><i class="fas fa-reply"></i> ' + (r.seller_reply ? 'Modifier ma réponse' : 'Répondre') + '</button></div>' }) + '</div>').join('')
        : '<div class="mk-card mk-vide"><i class="far fa-comments"></i><h2>Aucun avis ici</h2><p class="mk-muted" style="margin-top:6px">Les avis de vos clients apparaîtront ici.</p></div>';
    document.getElementById('rcMore').innerHTML = R.done ? '' : '<button class="mk-btn ghost block" data-more>Voir plus</button>';
}

function replyModal(r) {
    document.getElementById('rpHost') && document.getElementById('rpHost').remove();
    const host = document.createElement('div'); host.id = 'rpHost';
    host.innerHTML = '<div class="mk-modal" id="modalReply"><div class="mk-sheet"><h3><i class="fas fa-reply"></i> Répondre à l\'avis</h3><div class="mk-rv-stars">' + MK.stars(r.rating) + '</div><p class="mk-muted" style="margin:6px 0 10px">' + h(r.comment || 'Sans commentaire') + '</p>' +
        '<div class="mk-field"><label for="rpText">Votre réponse (publique)</label><textarea class="mk-textarea" id="rpText" maxlength="500" style="min-height:90px"></textarea><div class="mk-hint">Soyez courtois : la réponse est visible de tous les acheteurs. Laissez vide pour la retirer.</div></div>' +
        '<div class="mk-note err" id="rpErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="rpNo">Annuler</button><button class="mk-btn primary" id="rpYes">Publier</button></div></div></div>';
    document.body.appendChild(host);
    document.getElementById('rpText').value = r.seller_reply || '';
    document.getElementById('rpNo').onclick = () => { closeModal('modalReply'); host.remove(); };
    document.getElementById('rpYes').onclick = async () => {
        const { error } = await sb.rpc('mk_review_reply', { p_review_id: r.id, p_text: document.getElementById('rpText').value.trim() || null });
        if (error) { const e = document.getElementById('rpErr'); e.hidden = false; e.textContent = MK.errMsg(error); return; }
        closeModal('modalReply'); host.remove(); toast('Réponse enregistrée.', 'success'); V.recv.rows = []; V.recv.offset = 0; V.recv.done = false; loadReceived();
    };
    openModal('modalReply');
}

async function onClick(e) {
    const rv = e.target.closest('[data-review]'), ed = e.target.closest('[data-edit]'), rp = e.target.closest('[data-reply]'), rf = e.target.closest('[data-rf]'), mo = e.target.closest('[data-more]');
    if (rv) { const i = V.data.to_review.find(x => x.order_item_id === Number(rv.dataset.review)); if (i) MK.reviewModal.open({ orderItemId: i.order_item_id, title: i.title, image: i.image, existing: null, onSaved: async () => { await loadMine(); paintTabs(); show(); } }); }
    else if (ed) { const r = V.data.done.find(x => x.order_item_id === Number(ed.dataset.edit)); if (r) MK.reviewModal.open({ orderItemId: r.order_item_id, title: r.title, image: r.image, existing: r, onSaved: async () => { await loadMine(); paintTabs(); show(); } }); }
    else if (rp) { const r = V.recv.rows.find(x => x.id === Number(rp.dataset.reply)); if (r) replyModal(r); }
    else if (rf) { V.recv.filter = rf.dataset.rf; V.recv.rows = []; V.recv.offset = 0; V.recv.done = false; loadReceived(); }
    else if (mo) loadReceived();
}
document.addEventListener('DOMContentLoaded', init);

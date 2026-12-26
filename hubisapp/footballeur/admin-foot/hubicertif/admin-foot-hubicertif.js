/* ============================================================
   HubISoccer — admin-foot-hubicertif.js
   Administration Footballeur · HubiCertif (certification des comptes)
   Réservé aux rôles ADMIN et FOOT_ADMIN : tout est aussi vérifié côté serveur.
   ============================================================ */

'use strict';

// Début configuration Supabase
const SUPABASE_URL = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;
// Fin configuration Supabase

// Début état global
let currentAdmin = null;
let rows = [];
let total = 0;
const PAGE = 50;
let decision = null;   // { id, kind }
// Fin état global

// Début fonctions utilitaires
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function urlSure(u) {
    const s = String(u === null || u === undefined ? '' : u).trim();
    return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
}
function showLoader(show) { document.getElementById('globalLoader').style.display = show ? 'flex' : 'none'; }
function showToast(message, type = 'info', duration = 8000) {
    let c = document.getElementById('toastContainer');
    if (!c) { c = document.createElement('div'); c.id = 'toastContainer'; c.className = 'toast-container'; document.body.appendChild(c); }
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    const t = document.createElement('div'); t.className = 'toast ' + type;
    t.innerHTML = '<div class="toast-icon"><i class="fas ' + (icons[type] || icons.info) + '"></i></div><div class="toast-content">' + escapeHtml(message) + '</div><div class="toast-close"><i class="fas fa-times"></i></div>';
    c.appendChild(t);
    t.querySelector('.toast-close').addEventListener('click', () => t.remove());
    setTimeout(() => t.remove(), duration);
}
function getInitials(name) { if (!name) return 'A'; const p = String(name).trim().split(/\s+/); return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : String(name)[0]).toUpperCase(); }
function updateAvatarUI() {
    const img = document.getElementById('userAvatar'), init = document.getElementById('userAvatarInitials');
    const url = urlSure(currentAdmin && currentAdmin.avatar_url);
    if (url) { if (img) { img.src = url; img.style.display = 'block'; } if (init) init.style.display = 'none'; }
    else { if (init) { init.textContent = getInitials((currentAdmin && (currentAdmin.full_name || currentAdmin.display_name)) || 'A'); init.style.display = 'flex'; } if (img) img.style.display = 'none'; }
}
const fcfa = n => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(n) || 0).replace(/\u202f/g, '\u00a0') + '\u00a0F\u00a0CFA';
function dateTime(d) { try { return new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
function dateDay(d) { try { return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
// Fin fonctions utilitaires

// Début vérification admin
async function checkAdmin() {
    showLoader(true);
    const { data: { user }, error } = await supabaseClient.auth.getUser();
    if (error || !user) { window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN'; return false; }
    const { data: profile, error: profileError } = await supabaseClient
        .from('supabaseAuthPrive_profiles').select('role_code, full_name, display_name, avatar_url').eq('auth_uuid', user.id).single();
    if (profileError || !profile) { window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN'; return false; }
    if (profile.role_code !== 'ADMIN' && profile.role_code !== 'FOOT_ADMIN') { showToast('Accès réservé aux administrateurs', 'error'); setTimeout(() => window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN', 2000); return false; }
    currentAdmin = profile;
    document.getElementById('userName').textContent = profile.full_name || profile.display_name || 'Admin Foot';
    updateAvatarUI();
    showLoader(false);
    return true;
}
// Fin vérification admin

// Début chargement
const STATUTS = { pending: 'À examiner', approved: 'Active', rejected: 'Refusée', revoked: 'Retirée', expired: 'Expirée', cancelled: 'Annulée' };
async function loadStats() {
    try {
        const { data, error } = await supabaseClient.rpc('admin_certif_stats');
        if (error) throw error;
        document.getElementById('stPending').textContent = data.pending;
        document.getElementById('stActive').textContent = data.active;
        document.getElementById('stRevenue').textContent = new Intl.NumberFormat('fr-FR').format(Number(data.revenue_xof) || 0).replace(/\u202f/g, '\u00a0');
        document.getElementById('stRefused').textContent = Number(data.rejected) + Number(data.revoked);
    } catch (e) { /* facultatif */ }
}
async function load(more) {
    const st = document.getElementById('statusFilter').value;
    if (!more) { rows = []; total = 0; }
    showLoader(true);
    try {
        const { data, error } = await supabaseClient.rpc('admin_certif_list', { p_status: st, p_limit: PAGE, p_offset: rows.length });
        if (error) throw error;
        rows = rows.concat(data.rows || []);
        total = data.total;
        render();
    } catch (err) { console.error(err); showToast('Erreur de chargement : ' + (err.message || err), 'error'); }
    finally { showLoader(false); }
}
// Fin chargement

// Début rendu
function render() {
    const q = (document.getElementById('searchInput').value || '').trim().toLowerCase();
    const list = rows.filter(r => !q || String((r.member || {}).name || '').toLowerCase().includes(q) || String((r.member || {}).hubisoccer_id || '').toLowerCase().includes(q));
    const box = document.getElementById('certsList');
    // L'ordre vient de la base : « À examiner » du plus ancien au plus récent, le reste du plus récent au plus ancien
    HubiTri.note('certsList', HubiTri.mode(document.getElementById('statusFilter').value, 'pending'));
    if (!list.length) { box.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:40px;">Aucune demande dans cette catégorie.</p>'; }
    else box.innerHTML = list.map(card).join('');
    const more = document.getElementById('moreBtn');
    more.style.display = rows.length < total ? 'inline-flex' : 'none';
    box.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => openDecision(Number(b.closest('.cert-card').dataset.id), b.dataset.act)));
}
function card(r) {
    const m = r.member || {}, c = r.community || {}, pl = r.plan || {};
    const avatar = urlSure(m.avatar_url) || '../../../img/user-default.jpg';
    const tags = [];
    if (pl.label) tags.push('<span class="hc-tag">' + escapeHtml(pl.label) + ' · ' + escapeHtml(pl.days) + ' j</span>');
    if (pl.price_xof != null) tags.push('<span class="hc-tag ok">' + escapeHtml(fcfa(pl.price_xof)) + (pl.paid_currency && pl.paid_currency !== 'XOF' && pl.paid_amount != null ? ' (' + escapeHtml(pl.paid_amount) + ' ' + escapeHtml(pl.paid_currency) + ')' : '') + '</span>');
    if (r.kind === 'renewal') tags.push('<span class="hc-tag">Renouvellement</span>');
    if (pl.refunded) tags.push('<span class="hc-tag warn">Remboursé</span>');
    if (Number(r.open_reports) > 0) tags.push('<span class="hc-tag warn">' + escapeHtml(r.open_reports) + ' signalement(s) ouvert(s)</span>');
    if (m.certified) tags.push('<span class="hc-tag ok">Déjà certifié</span>');
    const meta = [escapeHtml(m.role_code || '—'), c.feed_id ? '@' + escapeHtml(c.feed_id) : '', escapeHtml(c.followers) + ' abonnés', escapeHtml(c.posts) + ' publications', m.member_since ? 'Membre depuis ' + escapeHtml(dateDay(m.member_since)) : ''].filter(Boolean).join(' · ');
    const periode = r.starts_at && r.ends_at ? 'Du ' + dateDay(r.starts_at) + ' au ' + dateDay(r.ends_at) : '';
    let actions = '';
    if (r.status === 'pending') actions = '<button class="btn-action approve" data-act="approve"><i class="fas fa-check"></i> Accorder</button><button class="btn-action reject" data-act="reject"><i class="fas fa-times"></i> Refuser</button>';
    else if (r.status === 'approved') actions = '<button class="btn-action reject" data-act="revoke"><i class="fas fa-ban"></i> Retirer le badge</button>';
    return '<div class="cert-card ' + escapeHtml(r.status) + '" data-id="' + escapeHtml(r.id) + '">' +
        '<img src="' + escapeHtml(avatar) + '" class="cert-avatar" alt="" onerror="this.src=\'../../../img/user-default.jpg\'">' +
        '<div class="cert-info"><div class="cert-player">' + escapeHtml(m.name || m.hubisoccer_id) + '</div>' +
        '<div class="cert-title">' + escapeHtml(m.hubisoccer_id) + '</div>' +
        '<div class="cert-meta">' + meta + '</div>' +
        '<div class="hc-tags">' + tags.join('') + '</div>' +
        '<div class="cert-meta" style="margin-top:6px">Demandée le ' + escapeHtml(dateTime(r.requested_at)) + (periode ? ' · ' + escapeHtml(periode) : '') + '</div>' +
        (r.admin_note ? '<div class="hc-note"><b>Note :</b> ' + escapeHtml(r.admin_note) + '</div>' : '') + '</div>' +
        '<div class="cert-status ' + escapeHtml(r.status) + '">' + escapeHtml(STATUTS[r.status] || r.status) + '</div>' +
        '<div class="cert-actions">' + actions + '</div></div>';
}
// Fin rendu

// Début décisions
function openDecision(id, kind) {
    decision = { id, kind };
    const T = {
        approve: ['Accorder la certification', 'Le badge sera activé tout de suite pour la durée du forfait payé.', 'Message au membre (facultatif)', false, 'Accorder'],
        reject: ['Refuser la demande', 'Le forfait payé sera remboursé automatiquement sur le compte HubIS du membre.', 'Motif du refus (obligatoire — le membre le lira)', true, 'Refuser et rembourser'],
        revoke: ['Retirer le badge', 'Le badge disparaît immédiatement. Le forfait payé n\'est pas remboursé.', 'Motif du retrait (obligatoire — le membre le lira)', true, 'Retirer']
    }[kind];
    document.getElementById('decisionTitle').textContent = T[0];
    document.getElementById('decisionIntro').textContent = T[1];
    document.getElementById('decisionLabel').textContent = T[2];
    document.getElementById('decisionNote').value = '';
    document.getElementById('decisionNote').dataset.required = T[3] ? '1' : '';
    document.getElementById('decisionOk').textContent = T[4];
    document.getElementById('decisionErr').hidden = true;
    document.getElementById('decisionModal').style.display = 'flex';
    setTimeout(() => document.getElementById('decisionNote').focus(), 50);
}
function closeDecision() { document.getElementById('decisionModal').style.display = 'none'; decision = null; }
async function confirmDecision() {
    if (!decision) return;
    const note = document.getElementById('decisionNote').value.trim();
    const err = document.getElementById('decisionErr');
    if (document.getElementById('decisionNote').dataset.required && !note) { err.hidden = false; err.textContent = 'Le motif est obligatoire : le membre le lira.'; return; }
    const btn = document.getElementById('decisionOk'); btn.disabled = true;
    const { data, error } = await supabaseClient.rpc('admin_certif_decide', { p_id: decision.id, p_decision: decision.kind, p_note: note || null });
    btn.disabled = false;
    if (error) { err.hidden = false; err.textContent = error.message || 'Action impossible'; return; }
    const kind = decision.kind;
    closeDecision();
    showToast(kind === 'approve' ? 'Certification accordée — le membre est prévenu' : kind === 'reject' ? 'Demande refusée' + (data && data.refunded ? ' — forfait remboursé' : '') : 'Badge retiré', 'success');
    await Promise.all([load(false), loadStats()]);
}
// Fin décisions

// Début tarifs
async function loadPlans() {
    const box = document.getElementById('plansList');
    try {
        const { data, error } = await supabaseClient.rpc('admin_hubicertif_plans');
        if (error) throw error;
        box.innerHTML = (data || []).map(p => '<div class="hc-plan-row" data-code="' + escapeHtml(p.code) + '"><div class="n">' + escapeHtml(p.label) + '<small>' + escapeHtml(p.days) + ' jour' + (p.days > 1 ? 's' : '') + '</small></div>' +
            '<input type="number" min="0" step="1" value="' + escapeHtml(Number(p.price_xof)) + '" aria-label="Prix du forfait ' + escapeHtml(p.label) + '"> <span>F CFA</span>' +
            '<label><input type="checkbox"' + (p.is_active ? ' checked' : '') + '> Proposé</label>' +
            '<button class="btn-action approve" data-save><i class="fas fa-check"></i> Enregistrer</button></div>').join('');
        box.querySelectorAll('[data-save]').forEach(b => b.addEventListener('click', () => savePlan(b.closest('.hc-plan-row'))));
    } catch (e) { box.innerHTML = '<p style="color:var(--danger)">Tarifs indisponibles : ' + escapeHtml(e.message || e) + '</p>'; }
}
async function savePlan(row) {
    const price = row.querySelector('input[type="number"]').value;
    if (price === '' || !(Number(price) >= 0) || Number(price) !== Math.floor(Number(price))) return showToast('Indiquez un prix entier en francs CFA.', 'warning');
    const { error } = await supabaseClient.rpc('admin_hubicertif_plan_save', { p_code: row.dataset.code, p_price: Number(price), p_active: row.querySelector('input[type="checkbox"]').checked });
    if (error) return showToast('Enregistrement impossible : ' + error.message, 'error');
    showToast('Tarif enregistré', 'success');
    loadPlans();
}
// Fin tarifs

// Début UI
function initSidebar() {
    const sb = document.getElementById('leftSidebar'), ov = document.getElementById('sidebarOverlay');
    const mb = document.getElementById('menuToggle'), cb = document.getElementById('closeSidebar');
    const open = () => { sb?.classList.add('active'); ov?.classList.add('active'); document.body.style.overflow = 'hidden'; };
    const close = () => { sb?.classList.remove('active'); ov?.classList.remove('active'); document.body.style.overflow = ''; };
    if (mb) mb.addEventListener('click', open);
    if (cb) cb.addEventListener('click', close);
    if (ov) ov.addEventListener('click', close);
}
function initUserMenu() {
    const m = document.getElementById('userMenu'), d = document.getElementById('userDropdown');
    if (!m || !d) return;
    m.addEventListener('click', e => { e.stopPropagation(); d.classList.toggle('show'); });
    document.addEventListener('click', () => d.classList.remove('show'));
}
function initLogout() {
    document.querySelectorAll('#logoutLink, #logoutLinkSidebar').forEach(link => link.addEventListener('click', async e => {
        e.preventDefault(); await supabaseClient.auth.signOut(); window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN';
    }));
}
document.getElementById('searchInput')?.addEventListener('input', render);
document.getElementById('statusFilter')?.addEventListener('change', () => load(false));
document.getElementById('refreshBtn')?.addEventListener('click', () => { load(false); loadStats(); loadPlans(); });
document.getElementById('moreBtn')?.addEventListener('click', () => load(true));
document.getElementById('decisionOk')?.addEventListener('click', confirmDecision);
document.getElementById('langSelect')?.addEventListener('change', e => showToast('Langue : ' + e.target.options[e.target.selectedIndex].text, 'info'));
window.closeDecision = closeDecision;

document.addEventListener('DOMContentLoaded', async () => {
    if (!await checkAdmin()) return;
    initSidebar(); initUserMenu(); initLogout();
    await Promise.all([load(false), loadStats(), loadPlans()]);
});
// Fin UI

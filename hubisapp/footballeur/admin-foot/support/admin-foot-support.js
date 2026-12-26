/* ============================================================
   HubISoccer — admin-foot-support.js
   Administration Footballeur · Support (demandes d'aide des membres)
   Réservé aux rôles ADMIN et FOOT_ADMIN : tout est aussi vérifié côté serveur
   (fonctions admin_foot_support_liste et admin_foot_support_repondre).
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
let reply = null;          // demande en cours de réponse
let chargement = 0;        // numéro de chargement : ignore les réponses périmées
let minuteur = null;       // délai de la recherche
const PAGE = 50;
const STATUTS = { ouvert: 'À traiter', en_cours: 'En cours', resolu: 'Résolue' };
const ICONES = { ouvert: 'fa-clock', en_cours: 'fa-spinner', resolu: 'fa-check-circle' };
// Fin état global

// Début fonctions utilitaires
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function urlSure(u) {
    const s = String(u === null || u === undefined ? '' : u).trim();
    return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
}
function showLoader(show) { const l = document.getElementById('globalLoader'); if (l) l.style.display = show ? 'flex' : 'none'; }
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
function getInitials(name) {
    const mots = (String(name || '').match(/[\p{L}\p{N}]+/gu) || []);
    if (!mots.length) return '?';
    return (mots.length >= 2 ? mots[0][0] + mots[mots.length - 1][0] : mots[0].slice(0, 2)).toUpperCase();
}
function updateAvatarUI() {
    const img = document.getElementById('userAvatar'), init = document.getElementById('userAvatarInitials');
    const url = urlSure(currentAdmin && currentAdmin.avatar_url);
    if (url) { if (img) { img.src = url; img.style.display = 'block'; } if (init) init.style.display = 'none'; }
    else { if (init) { init.textContent = getInitials((currentAdmin && (currentAdmin.full_name || currentAdmin.display_name)) || 'A'); init.style.display = 'flex'; } if (img) img.style.display = 'none'; }
}
function dateTime(d) { try { return new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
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
function majCompteurs(d) {
    const v = x => String(Number(x) || 0);
    document.getElementById('stOuvert').textContent = v(d.ouverts);
    document.getElementById('stEnCours').textContent = v(d.en_cours);
    document.getElementById('stResolu').textContent = v(d.resolus);
    document.getElementById('stTotal').textContent = v(d.tous);
}
function majFiltreActif() {
    const f = document.getElementById('statusFilter').value;
    document.querySelectorAll('.stat-card.clicable').forEach(b => b.classList.toggle('actif', b.dataset.filtre === f));
}
async function load(more) {
    const numero = ++chargement;
    const st = document.getElementById('statusFilter').value;
    const q = (document.getElementById('searchInput').value || '').trim();
    if (!more) { rows = []; total = 0; }
    majFiltreActif();
    showLoader(true);
    try {
        const { data, error } = await supabaseClient.rpc('admin_foot_support_liste', { p_statut: st, p_recherche: q || null, p_limit: PAGE, p_offset: rows.length });
        if (numero !== chargement) return;   // une recherche plus récente est partie entre-temps
        if (error) throw error;
        const d = data || {};
        rows = rows.concat(d.rows || []);
        total = Number(d.total) || 0;
        majCompteurs(d);
        render();
    } catch (err) {
        if (numero !== chargement) return;
        console.error(err);
        showToast('Erreur de chargement : ' + (err.message || err), 'error');
    } finally { if (numero === chargement) showLoader(false); }
}
// Fin chargement

// Début rendu
function render() {
    const box = document.getElementById('ticketsList');
    // L'ordre vient de la base : à traiter et en cours, du plus ancien au plus récent ; résolues, du plus récent au plus ancien
    HubiTri.note('ticketsList', HubiTri.mode(document.getElementById('statusFilter').value, ['ouvert', 'en_cours']));
    if (!rows.length) {
        const filtre = document.getElementById('statusFilter').value !== 'all' || (document.getElementById('searchInput').value || '').trim();
        box.innerHTML = '<p class="sp-vide"><i class="fas fa-inbox" style="font-size:2rem;display:block;margin-bottom:10px"></i>' + (filtre ? 'Aucune demande ne correspond à ce filtre.' : 'Aucune demande de support pour le moment.') + '</p>';
    } else box.innerHTML = rows.map(card).join('');
    document.getElementById('moreBtn').style.display = rows.length < total ? 'inline-flex' : 'none';
    box.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => agir(Number(b.closest('.tk-card').dataset.id), b.dataset.act, b)));
}
function pastille(r) {
    const nom = r.nom || r.footballeur_id;
    const url = urlSure(r.avatar_url);
    const ini = '<div class="tk-initials">' + escapeHtml(getInitials(nom)) + '</div>';
    if (!url) return ini;
    return '<img src="' + escapeHtml(url) + '" class="tk-avatar" alt="" loading="lazy" data-ini="' + escapeHtml(getInitials(nom)) + '">';
}
function card(r) {
    const st = STATUTS[r.statut] ? r.statut : 'ouvert';
    const modifie = r.updated_at && r.created_at && new Date(r.updated_at) - new Date(r.created_at) > 60000;
    let actions = '<button class="btn-action reply" data-act="reply"><i class="fas fa-reply"></i> ' + (r.reponse_admin ? 'Modifier la réponse' : 'Répondre') + '</button>';
    if (st !== 'resolu') actions += '<button class="btn-action done" data-act="resolu"><i class="fas fa-check"></i> Marquer résolue</button>';
    else actions += '<button class="btn-action reopen" data-act="reopen"><i class="fas fa-undo"></i> Rouvrir</button>';
    return '<div class="tk-card ' + st + '" data-id="' + escapeHtml(r.id) + '">' + pastille(r) +
        '<div class="tk-main">' +
        '<div class="tk-top"><div><div class="tk-who">' + escapeHtml(r.nom || r.footballeur_id) + '</div><div class="tk-id">' + escapeHtml(r.footballeur_id) + '</div></div>' +
        '<span class="tk-status ' + st + '"><i class="fas ' + ICONES[st] + '"></i> ' + escapeHtml(STATUTS[st]) + '</span></div>' +
        '<div class="tk-sujet">' + escapeHtml(r.sujet) + '</div>' +
        '<div class="tk-tags"><span class="tk-tag"><i class="fas fa-tag"></i> ' + escapeHtml(r.categorie) + '</span></div>' +
        '<div class="tk-message">' + escapeHtml(r.message) + '</div>' +
        (r.reponse_admin ? '<div class="tk-reponse"><b>Réponse envoyée</b>' + escapeHtml(r.reponse_admin) + '</div>' : '') +
        '<div class="tk-date">Envoyée le ' + escapeHtml(dateTime(r.created_at)) + (modifie ? ' · mise à jour le ' + escapeHtml(dateTime(r.updated_at)) : '') + '</div>' +
        '<div class="tk-actions">' + actions + '</div></div></div>';
}
// Fin rendu

// Début actions
async function agir(id, act, bouton) {
    if (act === 'reply') return ouvrirReponse(id);
    const statut = act === 'resolu' ? 'resolu' : 'ouvert';
    if (bouton) bouton.disabled = true;
    const { data, error } = await supabaseClient.rpc('admin_foot_support_repondre', { p_id: id, p_reponse: null, p_statut: statut });
    if (error) { if (bouton) bouton.disabled = false; return showToast('Action impossible : ' + (error.message || error), 'error'); }
    showToast(statut === 'resolu' ? 'Demande marquée comme résolue — le membre est prévenu' : 'Demande rouverte', 'success');
    await load(false);
}
function ouvrirReponse(id) {
    const r = rows.find(x => Number(x.id) === Number(id));
    if (!r) return;
    reply = r;
    document.getElementById('replyTitle').textContent = r.reponse_admin ? 'Modifier la réponse' : 'Répondre au membre';
    document.getElementById('replyTicket').innerHTML = '<b>' + escapeHtml(r.nom || r.footballeur_id) + '</b> · ' + escapeHtml(r.categorie) +
        '<br><b>' + escapeHtml(r.sujet) + '</b><div class="tk-message">' + escapeHtml(r.message) + '</div>';
    const t = document.getElementById('replyText');
    t.value = r.reponse_admin || '';
    majCompteReponse();
    // une demande « à traiter » à laquelle on répond passe « en cours » par défaut
    document.getElementById('replyStatus').value = r.statut === 'ouvert' ? 'en_cours' : r.statut;
    document.getElementById('replyErr').hidden = true;
    document.getElementById('replyOk').disabled = false;
    document.getElementById('replyModal').style.display = 'flex';
    setTimeout(() => t.focus(), 50);
}
function fermerReponse() { document.getElementById('replyModal').style.display = 'none'; reply = null; }
function majCompteReponse() { document.getElementById('replyCount').textContent = String(document.getElementById('replyText').value.length); }
async function envoyerReponse() {
    if (!reply) return;
    const err = document.getElementById('replyErr');
    const texte = document.getElementById('replyText').value.trim();
    const statut = document.getElementById('replyStatus').value;
    const memeTexte = texte === String(reply.reponse_admin || '').trim();
    if ((!texte || memeTexte) && statut === reply.statut) { err.hidden = false; err.textContent = texte ? 'Rien n\'a changé : modifiez la réponse ou le statut.' : 'Écrivez une réponse ou changez le statut.'; return; }
    const btn = document.getElementById('replyOk'); btn.disabled = true; err.hidden = true;
    const { data, error } = await supabaseClient.rpc('admin_foot_support_repondre', { p_id: reply.id, p_reponse: texte && !memeTexte ? texte : null, p_statut: statut });
    if (error) { btn.disabled = false; err.hidden = false; err.textContent = error.message || 'Envoi impossible'; return; }
    fermerReponse();
    showToast(data && data.reponse_envoyee ? 'Réponse envoyée — le membre est prévenu' : 'Statut mis à jour', 'success');
    await load(false);
}
// Fin actions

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
// une photo de profil introuvable est remplacée par les initiales (pas d'image cassée)
document.addEventListener('error', e => {
    const im = e.target;
    if (!im || im.tagName !== 'IMG' || !im.classList.contains('tk-avatar')) return;
    const d = document.createElement('div'); d.className = 'tk-initials'; d.textContent = im.dataset.ini || '?';
    im.replaceWith(d);
}, true);
document.getElementById('searchInput')?.addEventListener('input', () => { clearTimeout(minuteur); minuteur = setTimeout(() => load(false), 350); });
document.getElementById('statusFilter')?.addEventListener('change', () => load(false));
document.querySelectorAll('.stat-card.clicable').forEach(b => b.addEventListener('click', () => { document.getElementById('statusFilter').value = b.dataset.filtre; load(false); }));
document.getElementById('refreshBtn')?.addEventListener('click', () => load(false));
document.getElementById('moreBtn')?.addEventListener('click', () => load(true));
document.getElementById('replyOk')?.addEventListener('click', envoyerReponse);
document.getElementById('replyCancel')?.addEventListener('click', fermerReponse);
document.getElementById('replyClose')?.addEventListener('click', fermerReponse);
document.getElementById('replyClose')?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fermerReponse(); } });
document.getElementById('replyText')?.addEventListener('input', majCompteReponse);
document.getElementById('replyModal')?.addEventListener('click', e => { if (e.target.id === 'replyModal') fermerReponse(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && reply) fermerReponse(); });
document.getElementById('langSelect')?.addEventListener('change', e => showToast('Langue : ' + e.target.options[e.target.selectedIndex].text, 'info'));

document.addEventListener('DOMContentLoaded', async () => {
    if (!await checkAdmin()) return;
    initSidebar(); initUserMenu(); initLogout();
    await load(false);
});
// Fin UI

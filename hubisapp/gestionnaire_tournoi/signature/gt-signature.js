/* ============================================================
   HubISoccer -- gt-signature.js
   Ma signature - Espace Gestionnaire de Tournoi
   ------------------------------------------------------------
   L'organisateur dessine sa signature UNE fois. Elle est
   enregistree par la fonction serveur gt_organisateur_signer et
   reprise sur toutes les cartes de tournoi de ses tournois.
   L'administration peut l'effacer (avec un motif) : l'organisateur
   est alors prevenu et doit la refaire.
   ============================================================ */
'use strict';

/* ---------- 1. CONFIGURATION SUPABASE ---------- */
const SUPABASE_URL = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;

/* ---------- 2. TABLES ---------- */
const SIGNATURES_TABLE = 'supabaseAuthPrive_gt_organisateur_signatures';
const GESTIONNAIRE_ROLE_CODES = ['TOURN'];

/* ---------- 3. ETAT GLOBAL ---------- */
let currentUser = null;
let userProfile = null;
let etatSignature = null;

/* ---------- 4. LOADER ---------- */
function showLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'flex'; }
function hideLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'none'; }

/* ---------- 5. TOAST (duree 30 secondes) ---------- */
function showToast(message, type, duration) {
    if (!type) type = 'info';
    if (!duration) duration = 30000;
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML = '<div class="toast-icon"><i class="fas ' + (icons[type] || icons.info) + '"></i></div>' +
                      '<div class="toast-content">' + message + '</div>' +
                      '<button class="toast-close"><i class="fas fa-times"></i></button>';
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', function() {
        toast.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 300);
    });
    setTimeout(function() {
        if (toast.parentNode) {
            toast.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(function() { if (toast.parentNode) toast.remove(); }, 300);
        }
    }, duration);
}

/* ---------- 6. UTILITAIRES ---------- */
function getInitials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name[0].toUpperCase();
}
function formatMoney(n) { return Number(n || 0).toLocaleString('fr-FR'); }
function formatDateShort(d) { if (!d) return '—'; return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); }
function escapeHtml(str) {
    // Convertit AVANT d'echapper. Sans cela, un nombre
    // — un prix, une quantite, un identifiant — fait lever
    // « str.replace is not a function », et l'exception
    // remonte dans le try qui entoure le chargement : la page
    // annonce une erreur de chargement alors que les donnees
    // sont bien arrivees.
    str = (str === null || str === undefined) ? '' : String(str);
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]; });
}

/* ---------- 7. SESSION ---------- */
async function checkSession() {
    showLoader();
    const { data } = await supabaseClient.auth.getSession();
    const session = data.session;
    hideLoader();
    if (!session) {
        window.location.href = '../../authprive/users/login.html?role=TOURN';
        return null;
    }
    currentUser = session.user;
    return currentUser;
}

/* ---------- 8. CHARGEMENT PROFIL + VERROU DE ROLE ---------- */
async function loadProfile() {
    showLoader();
    const { data, error } = await supabaseClient
        .from('supabaseAuthPrive_profiles')
        .select('*')
        .eq('auth_uuid', currentUser.id)
        .single();
    hideLoader();
    if (error || !data) {
        showToast('Erreur chargement du profil', 'error');
        return null;
    }
    userProfile = data;

    if (GESTIONNAIRE_ROLE_CODES.indexOf(userProfile.role_code) === -1) {
        showToast('Cette page est réservée au Gestionnaire de Tournoi.', 'warning');
        window.location.href = '../../shared/gestion-tournoi/acceuil.html';
        return null;
    }

    updateNavbarUI();
    return userProfile;
}

function updateNavbarUI() {
    const userName = document.getElementById('userName');
    const userAvatar = document.getElementById('userAvatar');
    const userInitials = document.getElementById('userAvatarInitials');

    if (userName) userName.textContent = userProfile.full_name || userProfile.display_name || 'Gestionnaire';

    const avatarUrl = userProfile.avatar_url;
    if (avatarUrl && avatarUrl !== '') {
        if (userAvatar) { userAvatar.src = avatarUrl; userAvatar.style.display = 'block'; }
        if (userInitials) userInitials.style.display = 'none';
    } else {
        const initials = getInitials(userProfile.full_name || userProfile.display_name || 'G');
        if (userInitials) { userInitials.textContent = initials; userInitials.style.display = 'flex'; }
        if (userAvatar) userAvatar.style.display = 'none';
    }
}


/* ---------- 9. ZONE DE SIGNATURE ---------- */
// Grand cadre, dessin calé sur l'affichage (1 point de dessin = 1 pixel réel de l'écran) : le trait tombe exactement sous le doigt,
// le stylet ou la souris, et reste net sur un écran fin. Tous les points du geste sont gardés et reliés en courbe lisse.
const pad = (function () {
    const cv = document.getElementById('sigPad');
    if (!cv) return null;
    const ctx = cv.getContext('2d');
    const LARGEUR_MAX_IMAGE = 1000;
    let dessine = false, vide = true, dernier = null, milieu = null, densite = 0;
    cv.style.touchAction = 'none';
    function regler() { ctx.strokeStyle = '#1a237e'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
    function caler() {
        const r = cv.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) return;
        const d = Math.min(3, Math.max(1, window.devicePixelRatio || 1)), w = Math.round(r.width * d), h = Math.round(r.height * d);
        if (cv.width === w && cv.height === h && densite === d) return;
        let ancien = null;
        if (!vide) { ancien = document.createElement('canvas'); ancien.width = cv.width; ancien.height = cv.height; ancien.getContext('2d').drawImage(cv, 0, 0); }
        cv.width = w; cv.height = h; densite = d;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.scale(d, d); regler();
        if (ancien) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ancien, 0, 0, ancien.width, ancien.height, 0, 0, w, h); ctx.restore(); }
    }
    caler();
    if (window.ResizeObserver) new ResizeObserver(caler).observe(cv); else window.addEventListener('resize', caler);
    function pos(ev) { const r = cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
    function points(ev) { const l = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; return (l && l.length ? l : [ev]).map(pos); }
    cv.addEventListener('pointerdown', function (ev) {
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        ev.preventDefault(); caler(); dessine = true; dernier = pos(ev); milieu = dernier;
        try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* sans consequence */ }
        ctx.beginPath(); ctx.moveTo(dernier.x, dernier.y); ctx.lineTo(dernier.x + .01, dernier.y + .01); ctx.stroke(); vide = false;
    });
    cv.addEventListener('pointermove', function (ev) {
        if (!dessine) return; ev.preventDefault();
        points(ev).forEach(function (p) {
            const m = { x: (dernier.x + p.x) / 2, y: (dernier.y + p.y) / 2 };
            ctx.beginPath(); ctx.moveTo(milieu.x, milieu.y); ctx.quadraticCurveTo(dernier.x, dernier.y, m.x, m.y); ctx.stroke();
            milieu = m; dernier = p;
        });
        vide = false;
    });
    function fin() {
        if (dessine && dernier && milieu) { ctx.beginPath(); ctx.moveTo(milieu.x, milieu.y); ctx.lineTo(dernier.x, dernier.y); ctx.stroke(); }
        dessine = false;
    }
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    function image() {
        if (cv.width <= LARGEUR_MAX_IMAGE) return cv.toDataURL('image/png');
        const t = document.createElement('canvas'); t.width = LARGEUR_MAX_IMAGE; t.height = Math.max(1, Math.round(cv.height * LARGEUR_MAX_IMAGE / cv.width));
        const c = t.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cv, 0, 0, t.width, t.height);
        return t.toDataURL('image/png');
    }
    return {
        effacer: function () { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore(); vide = true; },
        estVide: function () { return vide; },
        donnees: function () { return vide ? null : image(); }
    };
})();

function dire(txt, ok) {
    const z = document.getElementById('sigMsg');
    z.textContent = txt || ''; z.className = 'sig-msg' + (txt ? (ok ? ' ok' : ' err') : '');
}

/* ---------- 10. ETAT DE LA SIGNATURE ---------- */
async function chargerEtat() {
    const { data } = await supabaseClient.from(SIGNATURES_TABLE)
        .select('signature, signe_le, efface_le, efface_motif').eq('auth_uuid', currentUser.id).maybeSingle();
    etatSignature = data || null;
    afficherEtat();
}

function afficherEtat() {
    const e = etatSignature, etat = document.getElementById('sigEtat'), actuelle = document.getElementById('sigBlocActuelle');
    const signee = !!(e && e.signature);
    document.getElementById('sigTitreSigner').textContent = signee ? 'Refaire ma signature' : 'Signer';
    if (signee) {
        etat.className = 'sig-etat sig-ok';
        etat.innerHTML = '<i class="fas fa-circle-check"></i><div><strong>Votre signature est enregistrée</strong><small>Elle sera apposée sur les cartes de vos participants.</small></div>';
        actuelle.hidden = false;
        document.getElementById('sigImg').src = e.signature;
        document.getElementById('sigDate').textContent = 'Signée le ' + new Date(e.signe_le).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    } else if (e && e.efface_motif) {
        etat.className = 'sig-etat sig-refaire';
        etat.innerHTML = '<i class="fas fa-triangle-exclamation"></i><div><strong>L\'administration vous demande de signer à nouveau</strong><small></small></div>';
        etat.querySelector('small').textContent = 'Motif : ' + e.efface_motif;
        actuelle.hidden = true;
    } else {
        etat.className = 'sig-etat sig-afaire';
        etat.innerHTML = '<i class="fas fa-pen-nib"></i><div><strong>Vous n\'avez pas encore signé</strong><small>Tant que vous n\'avez pas signé, les cartes de vos participants ne peuvent pas être validées.</small></div>';
        actuelle.hidden = true;
    }
}

async function enregistrer() {
    dire('');
    const d = pad && pad.donnees();
    if (!d) { dire('Dessinez d\'abord votre signature dans le cadre.'); return; }
    const b = document.getElementById('sigEnregistrer'); b.disabled = true;
    const { error } = await supabaseClient.rpc('gt_organisateur_signer', { p_signature: d });
    b.disabled = false;
    if (error) { dire(error.message || 'Enregistrement impossible.'); return; }
    pad.effacer();
    dire('Signature enregistrée.', true);
    showToast('Votre signature est enregistrée.', 'success');
    await chargerEtat();
}

/* ---------- 14. MENU UTILISATEUR ---------- */
function initUserMenu() {
    const userMenu = document.getElementById('userMenu');
    const dropdown = document.getElementById('userDropdown');
    if (!userMenu || !dropdown) return;
    userMenu.addEventListener('click', function(e) { e.stopPropagation(); dropdown.classList.toggle('show'); });
    document.addEventListener('click', function() { dropdown.classList.remove('show'); });
}

/* ---------- 15. SIDEBAR + SWIPE ---------- */
function initSidebar() {
    const sidebar = document.getElementById('leftSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const menuBtn = document.getElementById('menuToggle');
    const closeBtn = document.getElementById('closeLeftSidebar');

    function openSidebar() { if (sidebar) sidebar.classList.add('active'); if (overlay) overlay.classList.add('active'); document.body.style.overflow = 'hidden'; }
    function closeSidebar() { if (sidebar) sidebar.classList.remove('active'); if (overlay) overlay.classList.remove('active'); document.body.style.overflow = ''; }

    if (menuBtn) menuBtn.addEventListener('click', openSidebar);
    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
    if (overlay) overlay.addEventListener('click', closeSidebar);

    let sx = 0, sy = 0;
    document.addEventListener('touchstart', function(e) { sx = e.changedTouches[0].screenX; sy = e.changedTouches[0].screenY; }, { passive: true });
    document.addEventListener('touchend', function(e) {
        const dx = e.changedTouches[0].screenX - sx, dy = e.changedTouches[0].screenY - sy;
        if (Math.abs(dx) <= Math.abs(dy) || Math.abs(dx) < 55) return;
        if (e.cancelable) e.preventDefault();
        if (dx > 0 && sx < 40) openSidebar();
        else if (dx < 0) closeSidebar();
    }, { passive: false });
}

/* ---------- 16. DECONNEXION ---------- */
function initLogout() {
    document.querySelectorAll('#logoutLink, #logoutLinkSidebar').forEach(function(link) {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            supabaseClient.auth.signOut().then(function() {
                window.location.href = '../../../index.html';
            });
        });
    });
}

/* ---------- 17. INITIALISATION ---------- */

/* ---------- 17. INITIALISATION ---------- */
document.addEventListener('DOMContentLoaded', async function() {
    const user = await checkSession();
    if (!user) return;

    const profile = await loadProfile();
    if (!profile) return;

    initUserMenu();
    initSidebar();
    initLogout();

    document.getElementById('langSelect')?.addEventListener('change', function(e) {
        showToast('Langue : ' + e.target.options[e.target.selectedIndex].text, 'info');
    });
    document.getElementById('sigEffacer')?.addEventListener('click', function () { pad.effacer(); dire(''); });
    document.getElementById('sigEnregistrer')?.addEventListener('click', enregistrer);

    await chargerEtat();
});

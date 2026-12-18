/* ============================================================
   HubISoccer — admin-parrain-scout.js
   Scouting · Administration Parrain

   Page de CONSULTATION. Aucune action d'ecriture : decider ce
   qu'un administrateur peut faire d'une fiche de scouting est une
   decision de produit, pas une deduction a partir du code.

   Les tables et colonnes sont celles que parrain-scouting.js
   utilise deja. Le projet prive n'etant pas connecte, je ne peux
   pas verifier son schema : inventer un nom de colonne donnerait
   une erreur 42703, et PostgREST rejette la requete ENTIERE sur
   une seule colonne inconnue.
   ============================================================ */

'use strict';

/* DEBUT : CONFIGURATION SUPABASE */
const SUPABASE_URL = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;
/* FIN : CONFIGURATION SUPABASE */


/* DEBUT : ÉTAT GLOBAL */
let currentAdmin = null;
const TABLE_PARRAINS = 'supabaseAuthPrive_profiles';
const TABLE_SCOUTING = 'supabaseAuthPrive_footballeur_scouting';
let sportifs = [];
let fiches = {};          // hubisoccer_id -> ligne de scouting

/* Les competences : on ne liste pas des colonnes precises, on
   cherche parmi plusieurs noms possibles. C'est la facon de faire
   de parrain-scouting.js, et elle est deliberee : le schema de
   cette table n'est pas certain, meme pour ses auteurs. Nommer une
   colonne au hasard donnerait une page vide sans explication. */
const SKILLS_PROBABLES = [
    { label: 'Technique', cles: ['comp_technique', 'skill_technique', 'technique'] },
    { label: 'Physique',  cles: ['comp_physique',  'skill_physique',  'physique'] },
    { label: 'Mental',    cles: ['comp_mental',    'skill_mental',    'mental'] },
    { label: 'Tactique',  cles: ['comp_tactique',  'skill_tactique',  'tactique'] },
    { label: 'Vitesse',   cles: ['comp_vitesse',   'skill_vitesse',   'vitesse'] },
    { label: 'Endurance', cles: ['comp_endurance', 'skill_endurance', 'endurance'] }
];
/* FIN : ÉTAT GLOBAL */



/* DEBUT : FONCTIONS UTILITAIRES */
function showLoader(show) {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = show ? 'flex' : 'none';
}

function showToast(message, type, duration) {
    type = type || 'info';
    duration = duration || 30000;
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML = '<div class="toast-icon"><i class="fas ' + (icons[type] || icons.info) + '"></i></div>' +
                      '<div class="toast-content">' + message + '</div>' +
                      '<button class="toast-close"><i class="fas fa-times"></i></button>';
    container.appendChild(toast);
    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', function() {
        toast.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(function() { toast.remove(); }, 300);
    });
    setTimeout(function() {
        if (toast.parentNode) {
            toast.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(function() { toast.remove(); }, 300);
        }
    }, duration);
}

function getInitials(name) {
    if (!name) return 'A';
    const parts = name.trim().split(/\s+/);
    return (parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : name[0]).toUpperCase();
}

function updateAvatarUI() {
    const img = document.getElementById('userAvatar');
    const init = document.getElementById('userAvatarInitials');
    const url = currentAdmin && currentAdmin.avatar_url;
    if (url) {
        if (img) { img.src = url; img.style.display = 'block'; }
        if (init) init.style.display = 'none';
    } else {
        const initials = getInitials(currentAdmin && (currentAdmin.full_name || currentAdmin.display_name) || 'A');
        if (init) { init.textContent = initials; init.style.display = 'flex'; }
        if (img) img.style.display = 'none';
    }
}
/* FIN : FONCTIONS UTILITAIRES */

/* DEBUT : VÉRIFICATION ADMIN */
async function checkAdmin() {
    showLoader(true);
    try {
        const { data: { user }, error } = await supabaseClient.auth.getUser();
        if (error || !user) {
            window.location.href = '../../../authprive/portail/connexion.html?espace=PARRAIN_ADMIN';
            return false;
        }
        const { data: profile, error: profileError } = await supabaseClient
            .from(TABLE_PARRAINS)
            .select('role_code, full_name, display_name, avatar_url')
            .eq('auth_uuid', user.id)
            .single();
        if (profileError || !profile) {
            window.location.href = '../../../authprive/portail/connexion.html?espace=PARRAIN_ADMIN';
            return false;
        }
        if (profile.role_code !== 'ADMIN' && profile.role_code !== 'FOOT_ADMIN' && profile.role_code !== 'PARRAIN_ADMIN') {
            showToast('Accès réservé aux administrateurs', 'error');
            setTimeout(function() {
                window.location.href = '../../../authprive/portail/connexion.html?espace=PARRAIN_ADMIN';
            }, 2000);
            return false;
        }
        currentAdmin = profile;
        document.getElementById('userName').textContent = profile.full_name || profile.display_name || 'Admin';
        updateAvatarUI();
        return true;
    } catch (err) {
        console.error(err);
        showToast('Erreur de vérification', 'error');
        return false;
    } finally {
        showLoader(false);
    }
}
/* FIN : VÉRIFICATION ADMIN */


/* DEBUT : CHARGEMENT */
function calculerAge(d) {
    if (!d) return null;
    const n = new Date(d);
    if (isNaN(n.getTime())) return null;
    const a = new Date();
    let age = a.getFullYear() - n.getFullYear();
    const m = a.getMonth() - n.getMonth();
    if (m < 0 || (m === 0 && a.getDate() < n.getDate())) age--;
    return age;
}

async function loadScouting() {
    showLoader(true);
    try {
        // role_code 'FOOT' : c'est la requete que parrain-scouting.js
        // utilise deja, et la table de scouting s'appelle
        // footballeur_scouting. On s'y tient plutot que d'elargir a
        // des codes de role que je ne peux pas verifier d'ici.
        const { data: profils, error: e1 } = await supabaseClient
            .from(TABLE_PARRAINS)
            .select('*')
            .eq('role_code', 'FOOT');
        if (e1) throw e1;
        sportifs = profils || [];

        // Une seule requete pour toutes les fiches, pas une par
        // sportif : la page resterait bloquee sur une liste longue.
        const { data: lignes, error: e2 } = await supabaseClient
            .from(TABLE_SCOUTING)
            .select('*');
        if (e2) {
            // Une fiche manquante n'empeche pas d'afficher la liste.
            console.warn('Fiches de scouting illisibles :', e2.message);
            fiches = {};
        } else {
            fiches = {};
            (lignes || []).forEach(function (l) {
                const cle = l.footballeur_id || l.hubisoccer_id;
                if (cle) fiches[cle] = l;
            });
        }
        renderScouting();
    } catch (err) {
        console.error(err);
        showToast('Erreur chargement du scouting', 'error');
        document.getElementById('scoutList').innerHTML =
            '<p class="empty-message">Impossible de charger les profils.</p>';
    } finally {
        showLoader(false);
    }
}

function filtrer() {
    const q = (document.getElementById('searchInput')?.value || '').toLowerCase().trim();
    const f = document.getElementById('filterFiche')?.value || '';
    return sportifs.filter(function (p) {
        const aFiche = !!fiches[p.hubisoccer_id];
        if (f === 'avec' && !aFiche) return false;
        if (f === 'sans' && aFiche) return false;
        if (!q) return true;
        return [p.full_name, p.position, p.city, p.country]
            .some(function (v) { return String(v || '').toLowerCase().includes(q); });
    });
}

function renderScouting() {
    const liste = filtrer();
    const box = document.getElementById('scoutList');

    const avec = sportifs.filter(function (p) { return !!fiches[p.hubisoccer_id]; }).length;
    const ages = sportifs.map(function (p) { return calculerAge(p.date_of_birth); })
                         .filter(function (a) { return a !== null; });
    document.getElementById('totalCount').textContent = sportifs.length;
    document.getElementById('avecFicheCount').textContent = avec;
    document.getElementById('sansFicheCount').textContent = sportifs.length - avec;
    document.getElementById('ageMoyen').textContent = ages.length
        ? Math.round(ages.reduce(function (s, a) { return s + a; }, 0) / ages.length) : '—';

    if (!liste.length) {
        box.innerHTML = '<p class="empty-message">Aucun profil ne correspond.</p>';
        return;
    }

    box.innerHTML = liste.map(function (p) {
        const age = calculerAge(p.date_of_birth);
        const aFiche = !!fiches[p.hubisoccer_id];
        return '<div class="item-card">'
            + '<h3>' + escapeHtml(p.full_name || p.hubisoccer_id || '—') + '</h3>'
            + '<p><strong>Poste :</strong> ' + escapeHtml(p.position || '—') + '</p>'
            + '<p><strong>Âge :</strong> ' + escapeHtml(age === null ? '—' : age) + '</p>'
            + '<p><strong>Ville :</strong> ' + escapeHtml(p.city || '—') + '</p>'
            + '<p><strong>Fiche de scouting :</strong> <span class="badge '
            + (aFiche ? 'approved' : 'pending') + '">'
            + (aFiche ? 'renseignée' : 'absente') + '</span></p>'
            + '<div class="item-actions">'
            + '<button class="btn-view" data-id="' + escapeHtml(p.hubisoccer_id) + '">Voir la fiche</button>'
            + '</div></div>';
    }).join('');

    box.querySelectorAll('.btn-view').forEach(function (b) {
        b.addEventListener('click', function () { ouvrirFiche(b.getAttribute('data-id')); });
    });
}

function ouvrirFiche(id) {
    const p = sportifs.find(function (x) { return String(x.hubisoccer_id) === String(id); });
    if (!p) return;
    const f = fiches[p.hubisoccer_id];
    const age = calculerAge(p.date_of_birth);

    let html = '<p><strong>Identifiant :</strong> ' + escapeHtml(p.hubisoccer_id) + '</p>'
        + '<p><strong>Poste :</strong> ' + escapeHtml(p.position || '—') + '</p>'
        + '<p><strong>Âge :</strong> ' + escapeHtml(age === null ? '—' : age) + '</p>'
        + '<p><strong>Ville :</strong> ' + escapeHtml(p.city || '—') + '</p>'
        + '<p><strong>Pays :</strong> ' + escapeHtml(p.country || '—') + '</p>';

    if (!f) {
        html += '<p class="empty-message">Aucune fiche de scouting pour ce sportif.</p>';
    } else {
        const trouves = SKILLS_PROBABLES.map(function (s) {
            const cle = s.cles.find(function (c) { return f[c] !== undefined && f[c] !== null; });
            return cle ? { label: s.label, valeur: f[cle] } : null;
        }).filter(Boolean);
        if (!trouves.length) {
            html += '<p class="empty-message">Fiche présente, mais aucune compétence renseignée.</p>';
        } else {
            html += trouves.map(function (s) {
                return '<p><strong>' + escapeHtml(s.label) + ' :</strong> ' + escapeHtml(s.valeur) + '</p>';
            }).join('');
        }
    }

    document.getElementById('detailTitle').textContent = p.full_name || 'Fiche';
    document.getElementById('detailBody').innerHTML = html;
    document.getElementById('detailModal').classList.add('active');
}
/* FIN : CHARGEMENT */


/* DEBUT : UI SIDEBAR, MENU, LOGOUT */
function initSidebar() {
    const sb = document.getElementById('leftSidebar');
    const ov = document.getElementById('sidebarOverlay');
    const mb = document.getElementById('menuToggle');
    const cb = document.getElementById('closeSidebar');

    function open() {
        if (sb) sb.classList.add('active');
        if (ov) ov.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
    function close() {
        if (sb) sb.classList.remove('active');
        if (ov) ov.classList.remove('active');
        document.body.style.overflow = '';
    }

    if (mb) mb.addEventListener('click', open);
    if (cb) cb.addEventListener('click', close);
    if (ov) ov.addEventListener('click', close);

    let sx = 0, sy = 0;
    document.addEventListener('touchstart', function(e) {
        sx = e.changedTouches[0].screenX;
        sy = e.changedTouches[0].screenY;
    }, { passive: true });
    document.addEventListener('touchend', function(e) {
        const dx = e.changedTouches[0].screenX - sx;
        const dy = e.changedTouches[0].screenY - sy;
        if (Math.abs(dx) <= Math.abs(dy) || Math.abs(dx) < 55) return;
        if (e.cancelable) e.preventDefault();
        if (dx > 0 && sx < 50) open();
        else if (dx < 0) close();
    }, { passive: false });
}

function initUserMenu() {
    const menu = document.getElementById('userMenu');
    const dropdown = document.getElementById('userDropdown');
    if (!menu || !dropdown) return;
    menu.addEventListener('click', function(e) {
        e.stopPropagation();
        dropdown.classList.toggle('show');
    });
    document.addEventListener('click', function() { dropdown.classList.remove('show'); });
}

function initLogout() {
    document.querySelectorAll('#logoutLink, #logoutLinkSidebar').forEach(function(link) {
        link.addEventListener('click', async function(e) {
            e.preventDefault();
            await supabaseClient.auth.signOut();
            window.location.href = '../../../authprive/portail/connexion.html?espace=PARRAIN_ADMIN';
        });
    });
}
/* FIN : UI SIDEBAR, MENU, LOGOUT */

/* DEBUT : ÉVÉNEMENTS */
document.getElementById('searchInput')?.addEventListener('input', renderScouting);
document.getElementById('filterFiche')?.addEventListener('change', renderScouting);
document.getElementById('refreshBtn')?.addEventListener('click', loadScouting);
document.getElementById('refreshBtn2')?.addEventListener('click', loadScouting);
document.getElementById('detailClose')?.addEventListener('click', function () {
    document.getElementById('detailModal').classList.remove('active');
});
/* FIN : ÉVÉNEMENTS */

/* DEBUT : INITIALISATION */
document.addEventListener('DOMContentLoaded', async function () {
    if (!await checkAdmin()) return;
    initSidebar();
    initUserMenu();
    initLogout();
    await loadScouting();
});
/* FIN : INITIALISATION */



/* DEBUT : ÉCHAPPEMENT */
// Convertit avant d'echapper : un nombre — un montant, un age — n'a
// pas de methode .replace, et l'exception remonterait dans le try du
// chargement, qui annoncerait alors une erreur de donnees.
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// Une adresse dans un href demande plus que l'echappement des
// guillemets : « javascript:… » s'execute sans sortir de l'attribut.
function urlSure(u) {
    const s = String(u === null || u === undefined ? '' : u).trim();
    const accepte =
        /^https?:\/\/[^\s"'<>]+$/i.test(s)
        || /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+\/=]+$/i.test(s)
        || (s.slice(0, 2) !== '//' && /^[A-Za-z0-9_\-.\/]+$/.test(s));
    return accepte ? s.replace(/"/g, '&quot;') : '';
}
/* FIN : ÉCHAPPEMENT */

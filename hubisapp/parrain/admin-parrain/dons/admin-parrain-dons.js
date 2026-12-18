/* ============================================================
   HubISoccer — admin-parrain-dons.js
   Dons & Bourses · Administration Parrain

   Page de CONSULTATION. Aucun bouton valider, refuser ou
   supprimer : decider ce qu'un administrateur peut faire de
   l'argent des autres est une decision de produit. Cette page
   montre, elle ne tranche pas.

   Les tables et colonnes sont celles que parrain-dons.js utilise
   deja. Le projet prive n'etant pas connecte, je ne peux pas
   verifier son schema.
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
const TABLE_DONS = 'supabaseAuthPrive_parrain_data';
const DON_FK = 'parrain_id';        // vaut le hubisoccer_id du parrain
let dons = [];
let nomsParrains = {};              // hubisoccer_id -> nom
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
function montant(v) {
    const n = Number(v);
    return isNaN(n) ? 0 : n;
}
function formaterMontant(v) {
    return montant(v).toLocaleString('fr-FR');
}
function formaterDate(d) {
    if (!d) return '—';
    const n = new Date(d);
    return isNaN(n.getTime()) ? '—' : n.toLocaleDateString('fr-FR');
}

async function loadDons() {
    showLoader(true);
    try {
        const { data: lignes, error } = await supabaseClient
            .from(TABLE_DONS)
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        dons = lignes || [];

        // Le nom du parrain vit dans une AUTRE table. On le cherche
        // par une requete separee, jamais par une jointure imbriquee :
        // une relation non declaree renverrait un resultat vide sans
        // la moindre erreur, et la page afficherait « — » partout
        // sans que personne sache pourquoi.
        const { data: profils, error: e2 } = await supabaseClient
            .from(TABLE_PARRAINS)
            .select('hubisoccer_id, full_name')
            .eq('role_code', 'PARRAIN');
        nomsParrains = {};
        if (e2) {
            console.warn('Noms des parrains illisibles :', e2.message);
        } else {
            (profils || []).forEach(function (p) { nomsParrains[p.hubisoccer_id] = p.full_name; });
        }

        remplirFiltreStatut();
        renderDons();
    } catch (err) {
        console.error(err);
        showToast('Erreur chargement des dons', 'error');
        document.getElementById('donsList').innerHTML =
            '<p class="empty-message">Impossible de charger les dons.</p>';
    } finally {
        showLoader(false);
    }
}

function remplirFiltreStatut() {
    const sel = document.getElementById('filterStatut');
    if (!sel) return;
    const courant = sel.value;
    // Les statuts ne sont pas devines : on prend ceux qui existent
    // reellement dans les donnees.
    const statuts = [...new Set(dons.map(function (d) { return d.statut_don; })
                                   .filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Tous statuts</option>'
        + statuts.map(function (s) {
            return '<option value="' + escapeHtml(s) + '">' + escapeHtml(s) + '</option>';
        }).join('');
    sel.value = courant;
}

function filtrer() {
    const q = (document.getElementById('searchInput')?.value || '').toLowerCase().trim();
    const st = document.getElementById('filterStatut')?.value || '';
    return dons.filter(function (d) {
        if (st && d.statut_don !== st) return false;
        if (!q) return true;
        return [d.nom_beneficiaire, d.objet_don, d.type_don, nomsParrains[d[DON_FK]], d[DON_FK]]
            .some(function (v) { return String(v || '').toLowerCase().includes(q); });
    });
}

function renderDons() {
    const liste = filtrer();
    const box = document.getElementById('donsList');

    document.getElementById('totalCount').textContent = dons.length;
    document.getElementById('montantTotal').textContent = formaterMontant(
        dons.reduce(function (s, d) { return s + montant(d.montant_don); }, 0));
    document.getElementById('parrainsCount').textContent =
        new Set(dons.map(function (d) { return d[DON_FK]; }).filter(Boolean)).size;
    document.getElementById('beneficiairesCount').textContent =
        new Set(dons.map(function (d) { return d.nom_beneficiaire; }).filter(Boolean)).size;

    if (!liste.length) {
        box.innerHTML = '<p class="empty-message">Aucun don ne correspond.</p>';
        return;
    }

    box.innerHTML = liste.map(function (d, i) {
        return '<div class="item-card">'
            + '<h3>' + escapeHtml(d.nom_beneficiaire || 'Bénéficiaire non renseigné') + '</h3>'
            + '<p><strong>Parrain :</strong> ' + escapeHtml(nomsParrains[d[DON_FK]] || d[DON_FK] || '—') + '</p>'
            + '<p><strong>Montant :</strong> ' + escapeHtml(formaterMontant(d.montant_don)) + ' FCFA</p>'
            + '<p><strong>Type :</strong> ' + escapeHtml(d.type_don || '—') + '</p>'
            + '<p><strong>Date :</strong> ' + escapeHtml(formaterDate(d.date_don || d.created_at)) + '</p>'
            + (d.statut_don ? '<p><strong>Statut :</strong> <span class="badge">'
                            + escapeHtml(d.statut_don) + '</span></p>' : '')
            + '<div class="item-actions">'
            + '<button class="btn-view" data-rang="' + i + '">Voir le détail</button>'
            + '</div></div>';
    }).join('');

    box.querySelectorAll('.btn-view').forEach(function (b) {
        b.addEventListener('click', function () {
            ouvrirDon(liste[parseInt(b.getAttribute('data-rang'), 10)]);
        });
    });
}

function ouvrirDon(d) {
    if (!d) return;
    let html = '<p><strong>Bénéficiaire :</strong> ' + escapeHtml(d.nom_beneficiaire || '—') + '</p>'
        + '<p><strong>Parrain :</strong> ' + escapeHtml(nomsParrains[d[DON_FK]] || d[DON_FK] || '—') + '</p>'
        + '<p><strong>Montant :</strong> ' + escapeHtml(formaterMontant(d.montant_don)) + ' FCFA</p>'
        + '<p><strong>Type :</strong> ' + escapeHtml(d.type_don || '—') + '</p>'
        + '<p><strong>Objet :</strong> ' + escapeHtml(d.objet_don || '—') + '</p>'
        + '<p><strong>Date :</strong> ' + escapeHtml(formaterDate(d.date_don || d.created_at)) + '</p>'
        + '<p><strong>Statut :</strong> ' + escapeHtml(d.statut_don || '—') + '</p>'
        + '<p><strong>Notes :</strong> ' + escapeHtml(d.notes_don || '—') + '</p>';

    // La preuve est une adresse venue de la base : on la valide avant
    // d'en faire un lien. « javascript:… » dans un href s'execute au
    // clic, sans avoir a sortir de l'attribut.
    const preuve = urlSure(d.preuve_don);
    html += preuve
        ? '<p><strong>Preuve :</strong> <a href="' + preuve + '" target="_blank" rel="noopener noreferrer">ouvrir</a></p>'
        : '<p><strong>Preuve :</strong> —</p>';

    document.getElementById('detailTitle').textContent = d.nom_beneficiaire || 'Don';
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
document.getElementById('searchInput')?.addEventListener('input', renderDons);
document.getElementById('filterStatut')?.addEventListener('change', renderDons);
document.getElementById('refreshBtn')?.addEventListener('click', loadDons);
document.getElementById('refreshBtn2')?.addEventListener('click', loadDons);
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
    await loadDons();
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

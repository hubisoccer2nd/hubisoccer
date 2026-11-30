/* DEBUT : hubisoccer-designer/dashboard-designer.js */
/* ============================================================
   MON ESPACE CREATEUR

   La connexion createur redirigeait vers dashboard-designer.html,
   une page qui n'existait pas : on se connectait avec succes pour
   tomber sur une page introuvable.

   C'est aussi le chainon qui manquait au site : rien ne renvoyait
   vers createur_logo ni vers createur_affiche, et une creation ne
   peut de toute facon pas etre soumise sans compte, puisque
   user_id est obligatoire dans demandes_logos comme dans
   demandes_affiches.
   ============================================================ */

/* ========== DEBUT : CONFIGURATION SUPABASE ========== */
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
/* ========== FIN : CONFIGURATION SUPABASE ========== */

/* ========== DEBUT : UTILITAIRES ========== */
function escapeHtml(str) {
    // Converti AVANT d'echapper : un nombre ferait lever
    // « .replace is not a function ».
    str = (str === null || str === undefined) ? '' : String(str);
    if (!str) return '';
    // Le guillemet et l'apostrophe sont indispensables : sans eux,
    // une valeur venue de la base SORT de l'attribut.
    return str.replace(/[&<>"']/g, function (c) {
        if (c === '&') return '&amp;';
        if (c === '<') return '&lt;';
        if (c === '>') return '&gt;';
        if (c === '"') return '&quot;';
        return '&#39;';
    });
}

function showToast(message, type = 'info', duration = 20000) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML = '<div class="toast-content">' + escapeHtml(message)
                    + '</div><button class="toast-close">×</button>';
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', function () { toast.remove(); });
    setTimeout(function () { toast.remove(); }, duration);
}

function showLoader() { const e = document.getElementById('globalLoader'); if (e) e.style.display = 'flex'; }
function hideLoader() { const e = document.getElementById('globalLoader'); if (e) e.style.display = 'none'; }

function dateFr(v) {
    if (!v) return '';
    const d = new Date(v);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR');
}

function sessionCreateur() {
    try {
        const brut = sessionStorage.getItem('designer_user');
        if (!brut) return null;
        const u = JSON.parse(brut);
        return (u && u.id) ? u : null;
    } catch (e) {
        return null;    // sessionStorage indisponible ou contenu illisible
    }
}
/* ========== FIN : UTILITAIRES ========== */

/* ========== DEBUT : ETAT ========== */
let creations = [];
let filtre = 'tout';

const ETATS = {
    en_attente: { libelle: 'En attente',  classe: 'etat-attente' },
    approuve:   { libelle: 'Validée',     classe: 'etat-approuve' },
    rejete:     { libelle: 'Refusée',     classe: 'etat-refuse' },
    bloque:     { libelle: 'Bloquée',     classe: 'etat-bloque' }
};
/* ========== FIN : ETAT ========== */

/* ========== DEBUT : CHARGEMENT ========== */
async function chargerCreations(createur) {
    showLoader();
    try {
        // Deux requetes separees : ce sont deux tables, et une
        // jointure n'apporterait rien. select('*') plutot qu'une
        // liste de colonnes : avec PostgREST, une seule colonne
        // inconnue fait echouer TOUTE la requete.
        const [logos, affiches] = await Promise.all([
            supabasePublic.from('demandes_logos').select('*')
                .eq('user_id', createur.id).order('created_at', { ascending: false }),
            supabasePublic.from('demandes_affiches').select('*')
                .eq('user_id', createur.id).order('created_at', { ascending: false })
        ]);

        // Un echec d'un seul cote ne doit pas vider toute la liste.
        const soucis = [];
        if (logos.error) soucis.push('logos');
        if (affiches.error) soucis.push('affiches');

        creations = []
            .concat((logos.data || []).map(function (x) { return Object.assign({ genre: 'logo' }, x); }))
            .concat((affiches.data || []).map(function (x) { return Object.assign({ genre: 'affiche' }, x); }))
            .sort(function (a, b) {
                return new Date(b.created_at || 0) - new Date(a.created_at || 0);
            });

        afficher();
        if (soucis.length) {
            showToast('Les ' + soucis.join(' et les ') + ' n\'ont pas pu être chargés. '
                + 'Le reste est affiché.', 'warning');
        }
    } catch (err) {
        console.error(err);
        showToast('Vos créations n\'ont pas pu être chargées. Réessayez dans un instant.', 'error');
        const l = document.getElementById('listeCreations');
        if (l) l.innerHTML = '<p class="vide">Chargement impossible.</p>';
    } finally {
        hideLoader();
    }
}

function lienFichier(c) {
    if (!c.file_url) return '';
    const compartiment = c.genre === 'logo' ? 'creation_de_logo' : 'creation_de_affiche';
    return SUPABASE_URL + '/storage/v1/object/public/' + compartiment
         + '/' + encodeURIComponent(c.file_url);
}

function afficher() {
    const liste = document.getElementById('listeCreations');
    if (!liste) return;

    const vues = creations.filter(function (c) {
        return filtre === 'tout' || c.genre === filtre;
    });

    if (!vues.length) {
        liste.innerHTML = '<p class="vide">'
            + (creations.length
                ? 'Aucune création de ce type pour le moment.'
                : 'Vous n\'avez encore soumis aucune création. Ouvrez un studio ci-dessus pour commencer.')
            + '</p>';
        return;
    }

    liste.innerHTML = vues.map(function (c) {
        const e = ETATS[String(c.statut || 'en_attente')] || ETATS.en_attente;
        const valide = String(c.statut) === 'approuve';
        const url = lienFichier(c);
        return '<article class="creation">'
          + '<div class="creation-tete">'
          +   '<span class="creation-genre">'
          +     '<i class="fas ' + (c.genre === 'logo' ? 'fa-shapes' : 'fa-image') + '"></i> '
          +     (c.genre === 'logo' ? 'Logo' : 'Affiche')
          +   '</span>'
          +   '<span class="etat-creation ' + e.classe + '">' + escapeHtml(e.libelle) + '</span>'
          + '</div>'
          + '<h3>' + escapeHtml(c.club_nom || 'Sans nom') + '</h3>'
          + '<p class="creation-meta">'
          +   escapeHtml(c.quartier || '—') + ' · soumise le ' + escapeHtml(dateFr(c.created_at) || '—')
          + '</p>'
          + (c.commentaire_admin
                ? '<p class="creation-note"><strong>Note de l\'administration :</strong> '
                  + escapeHtml(c.commentaire_admin) + '</p>'
                : '')
          + (valide && url
                // urlSure n'est pas necessaire ici : l'adresse est
                // CONSTRUITE a partir de notre propre domaine de
                // stockage, et le nom de fichier est encode.
                ? '<a class="btn-submit" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">'
                  + '<i class="fas fa-download"></i> Télécharger</a>'
                : '<span class="creation-verrou"><i class="fas fa-lock"></i> '
                  + (String(c.statut) === 'rejete'
                        ? 'Refusée : corrigez et soumettez à nouveau.'
                        : 'Téléchargement disponible une fois la création validée.')
                  + '</span>')
          + '</article>';
    }).join('');
}
/* ========== FIN : CHARGEMENT ========== */

/* ========== DEBUT : DEMARRAGE ========== */
function demarrer() {
    // Le portier. Sans compte, cette page n'a rien a montrer, et
    // aucune creation ne pourrait etre soumise de toute facon.
    const createur = sessionCreateur();
    if (!createur) {
        window.location.replace('./index.html');
        // location.replace n'ARRETE PAS le script : sans ce throw,
        // la suite s'executerait sur un document en cours de
        // demolition.
        throw new Error('Session créateur absente : redirection vers la connexion.');
    }

    const prenom = document.getElementById('prenomCreateur');
    if (prenom) prenom.textContent = createur.prenom || 'créateur';

    document.querySelectorAll('[data-filtre]').forEach(function (b) {
        b.addEventListener('click', function () {
            document.querySelectorAll('[data-filtre]').forEach(function (x) { x.classList.remove('active'); });
            b.classList.add('active');
            filtre = b.getAttribute('data-filtre');
            afficher();
        });
    });

    const bascule = document.getElementById('menuToggle');
    const liens = document.getElementById('navLinks');
    if (bascule && liens) {
        bascule.addEventListener('click', function () { liens.classList.toggle('active'); });
    }

    const sortie = document.getElementById('logoutBtn');
    if (sortie) {
        sortie.addEventListener('click', function (e) {
            e.preventDefault();
            try { sessionStorage.removeItem('designer_user'); } catch (x) {}
            window.location.href = './index.html';
        });
    }

    chargerCreations(createur);
}

// Un ecouteur pose APRES que DOMContentLoaded soit passe ne se
// declenche jamais : la page resterait sur « Chargement… ».
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', demarrer);
} else {
    demarrer();
}
/* ========== FIN : DEMARRAGE ========== */
/* FIN : hubisoccer-designer/dashboard-designer.js */

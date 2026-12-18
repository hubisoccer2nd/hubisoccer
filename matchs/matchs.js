// ========== DEBUT : matchs/matchs.js ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ============================================================
   TRADUCTIONS
   ============================================================ */
const translations = {
    fr: {
        'loader.message': 'Chargement...',
        'matchs.logout': 'Déconnexion',
        'matchs.dashboard': 'Tableau de bord',
        'matchs.equipe': 'Mon équipe',
        'matchs.composer': "Composer l'équipe",
        'matchs.title': 'Matchs',
        'matchs.classement': 'Classement',
        'matchs.messagerie': 'Messages',
        'matchs.portefeuille': 'Portefeuille',
        'matchs.filtre.all': 'Tous',
        'matchs.filtre.a_venir': 'À venir',
        'matchs.filtre.termine': 'Terminés',
        'matchs.filtre.en_cours': 'En direct',
        'matchs.statut.a_venir': 'À venir',
        'matchs.statut.en_cours': 'En direct',
        'matchs.statut.termine': 'Terminé',
        'matchs.regarder': 'Regarder le direct',
        'matchs.aucun_match': 'Aucun match trouvé.',
        'matchs.aucun_match_filtre': 'Aucun match pour ce filtre.',
        'matchs.details': 'Détails',
        'footer.badge1': 'Conformité APDP Bénin',
        'footer.badge2': 'Règlementation FIFA',
        'footer.badge3': 'Triple Projet Sport-Études-Carrière',
        'footer.tel': '📞 +229 01 95 97 31 57',
        'footer.email': '📧 contacthubisoccer@gmail.com',
        'footer.rccm': 'RCCM : RB/ABC/24 A 111814 | IFU : 0201910800236',
        'footer.copyright': '© 2026 HubISoccer - Ozawa. Tous droits réservés.',
        'toast.chargement_erreur': 'Erreur chargement des matchs',
        'toast.non_connecte': 'Vous devez être connecté'
    },
    en: {
        'loader.message': 'Loading...',
        'matchs.logout': 'Logout',
        'matchs.dashboard': 'Dashboard',
        'matchs.equipe': 'My team',
        'matchs.composer': 'Compose team',
        'matchs.title': 'Matches',
        'matchs.classement': 'Ranking',
        'matchs.messagerie': 'Messages',
        'matchs.portefeuille': 'Wallet',
        'matchs.filtre.all': 'All',
        'matchs.filtre.a_venir': 'Upcoming',
        'matchs.filtre.termine': 'Finished',
        'matchs.filtre.en_cours': 'Live',
        'matchs.statut.a_venir': 'Upcoming',
        'matchs.statut.en_cours': 'Live',
        'matchs.statut.termine': 'Finished',
        'matchs.regarder': 'Watch live',
        'matchs.aucun_match': 'No matches found.',
        'matchs.aucun_match_filtre': 'No matches for this filter.',
        'matchs.details': 'Details',
        'footer.badge1': 'APDP Benin Compliance',
        'footer.badge2': 'FIFA Regulations',
        'footer.badge3': 'Triple Project Sport-Studies-Career',
        'footer.tel': '📞 +229 01 95 97 31 57',
        'footer.email': '📧 contacthubisoccer@gmail.com',
        'footer.rccm': 'RCCM : RB/ABC/24 A 111814 | IFU : 0201910800236',
        'footer.copyright': '© 2026 HubISoccer - Ozawa. All rights reserved.',
        'toast.chargement_erreur': 'Error loading matches',
        'toast.non_connecte': 'You must be logged in'
    }
};

let currentLang = localStorage.getItem('matchs_lang') || navigator.language.split('-')[0];
if (!translations[currentLang]) currentLang = 'fr';

function t(key, params = {}) {
    let text = translations[currentLang]?.[key] || translations.fr[key] || key;
    for (const [k, v] of Object.entries(params)) text = text.replace(`{${k}}`, v);
    return text;
}

function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key) {
            if (el.tagName === 'INPUT' && el.getAttribute('data-i18n-placeholder')) el.placeholder = t(key);
            else el.innerHTML = t(key);
        }
    });
    document.querySelectorAll('select option').forEach(opt => {
        const key = opt.getAttribute('data-i18n');
        if (key) opt.textContent = t(key);
    });
}

function changeLanguage(lang) {
    if (translations[lang]) {
        currentLang = lang;
        localStorage.setItem('matchs_lang', lang);
        applyTranslations();
        chargerMatchs();
    }
}
/* FIN TRADUCTIONS */

/* ============================================================
   SESSION
   ============================================================ */
const userId = sessionStorage.getItem('tournoi_user_id');
const userNom = sessionStorage.getItem('tournoi_nom');
const tournoiId = sessionStorage.getItem('tournoi_tournoi_id');
const userRole = sessionStorage.getItem('tournoi_role');

if (!userId) {
    window.location.href = '../tournoi/connexion-tournoi.html';
}
document.getElementById('userName').textContent = userNom || sessionStorage.getItem('tournoi_login');
/* FIN SESSION */

/* ============================================================
   VARIABLES GLOBALES
   ============================================================ */
let typeTournoi = sessionStorage.getItem('tournoi_type') || null;
/* FIN VARIABLES */

/* ============================================================
   DÉTERMINER LE TYPE DE TOURNOI
   ============================================================ */
async function getTypeTournoi() {
    if (typeTournoi) {
        afficherOuMasquerLienEquipe();
        return typeTournoi;
    }

    const { data, error } = await supabasePublic
        .from('public_tournois')
        .select('type_tournoi')
        .eq('id', tournoiId)
        .single();
    if (error) { console.error(error); return null; }
    typeTournoi = data.type_tournoi;
    sessionStorage.setItem('tournoi_type', typeTournoi);
    afficherOuMasquerLienEquipe();
    return typeTournoi;
}

function afficherOuMasquerLienEquipe() {
    const equipeLink = document.getElementById('gererEquipeLink');
    if (equipeLink) {
        equipeLink.style.display = (typeTournoi === 'collectif') ? 'inline-block' : 'none';
    }
}
/* FIN DÉTERMINATION */

/* ============================================================
   CHARGEMENT DES MATCHS
   ============================================================ */
async function chargerMatchs() {
    if (!tournoiId) return;
    showLoader();
    try {
        const filtre = document.getElementById('filtreStatut').value;

        if (typeTournoi === 'collectif') {
            await chargerMatchsCollectif(filtre);
        } else if (typeTournoi === 'individuel') {
            await chargerMatchsIndividuel(filtre);
        } else {
            // Type non défini, on recharge
            await getTypeTournoi();
            await chargerMatchs();
        }
    } catch (err) {
        console.error(err);
        showToast(t('toast.chargement_erreur'), 'error');
    } finally {
        hideLoader();
    }
}

async function chargerMatchsCollectif(filtre) {
    let query = supabasePublic
        .from('public_matchs')
        .select('*, equipe_domicile:equipe_domicile_id (nom_equipe), equipe_exterieur:equipe_exterieur_id (nom_equipe)')
        .eq('tournoi_id', tournoiId)
        .order('date_match', { ascending: true });
    if (filtre !== 'all') query = query.eq('statut', filtre);
    const { data, error } = await query;
    if (error) throw error;
    renderMatchsCollectif(data || [], filtre);
}

async function chargerMatchsIndividuel(filtre) {
    let query = supabasePublic
        .from('public_matchs_individuels')
        .select('*, participant_domicile:participant_domicile_id (nom_complet), participant_exterieur:participant_exterieur_id (nom_complet)')
        .eq('tournoi_id', tournoiId)
        .order('date_match', { ascending: true });
    if (filtre !== 'all') query = query.eq('statut', filtre);
    const { data, error } = await query;
    if (error) throw error;
    renderMatchsIndividuel(data || [], filtre);
}
/* FIN CHARGEMENT */

/* ============================================================
   RENDU DES MATCHS
   ============================================================ */
// Un match en cours n'était pas reconnu : tout ce qui n'était pas « à venir » s'affichait « Terminés ».
const STATUTS_MATCH = ['a_venir', 'en_cours', 'termine'];

function quandJoue(m) {
    if (!m.date_match) return '';
    // « 2026-07-02 » seul est lu comme minuit UTC : on le lit comme une date locale.
    const d = new Date(String(m.date_match).slice(0, 10) + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    let texte;
    try {
        texte = d.toLocaleDateString(currentLang || 'fr', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        texte = d.toLocaleDateString();
    }
    if (m.heure) texte += ' · ' + String(m.heure).slice(0, 5);
    return texte;
}

function carteMatch(m, nom1, nom2) {
    const statut = STATUTS_MATCH.indexOf(m.statut) !== -1 ? m.statut : 'termine';
    const aUnScore = m.score_domicile !== null && m.score_domicile !== undefined &&
                     m.score_exterieur !== null && m.score_exterieur !== undefined;
    const centre = aUnScore
        ? '<span class="match-centre match-score">' + escapeHtml(m.score_domicile) + ' – ' + escapeHtml(m.score_exterieur) + '</span>'
        : '<span class="match-centre"><span class="match-vs">VS</span></span>';
    const direct = (statut === 'en_cours' && m.live_url)
        ? '<a href="' + urlSure(m.live_url) + '" class="btn-live" target="_blank" rel="noopener noreferrer"><i class="fas fa-circle"></i> ' + t('matchs.regarder') + '</a>'
        : '';
    return `
        <div class="match-card statut-${statut}">
            <div class="match-info">
                <div class="match-top">
                    <span class="match-status status-${statut}">${statut === 'en_cours' ? '<i class="fas fa-circle"></i> ' : ''}${t('matchs.statut.' + statut)}</span>
                    <span class="match-date">${escapeHtml(quandJoue(m))}</span>
                </div>
                <div class="match-teams">
                    <span class="match-equipe">${escapeHtml(nom1)}</span>
                    ${centre}
                    <span class="match-equipe">${escapeHtml(nom2)}</span>
                </div>
            </div>
            <div class="match-actions">
                ${direct}
                <a href="../match-details/index.html?id=${urlSure(m.id)}" class="btn-details">${t('matchs.details')}</a>
            </div>
        </div>
    `;
}

function renderMatchsCollectif(matchs, filtre) {
    const container = document.getElementById('matchsList');
    if (!matchs.length) {
        container.innerHTML = `<div class="empty-message">${filtre === 'all' ? t('matchs.aucun_match') : t('matchs.aucun_match_filtre')}</div>`;
        return;
    }
    container.innerHTML = matchs.map(function(m) {
        return carteMatch(m, m.equipe_domicile?.nom_equipe || '?', m.equipe_exterieur?.nom_equipe || '?');
    }).join('');
}

function renderMatchsIndividuel(matchs, filtre) {
    const container = document.getElementById('matchsList');
    if (!matchs.length) {
        container.innerHTML = `<div class="empty-message">${filtre === 'all' ? t('matchs.aucun_match') : t('matchs.aucun_match_filtre')}</div>`;
        return;
    }
    container.innerHTML = matchs.map(function(m) {
        return carteMatch(m, m.participant_domicile?.nom_complet || '?', m.participant_exterieur?.nom_complet || '?');
    }).join('');
}
/* FIN RENDU */

/* ============================================================
   FILTRES
   ============================================================ */
document.getElementById('filtreStatut').addEventListener('change', () => {
    chargerMatchs();
});
/* FIN FILTRES */

/* ============================================================
   DÉCONNEXION
   ============================================================ */
document.getElementById('logoutBtn').addEventListener('click', () => {
    sessionStorage.clear();
    window.location.href = '../tournoi/connexion-tournoi.html';
});
/* FIN DÉCONNEXION */

/* ============================================================
   MENU MOBILE ET LANGUE
   ============================================================ */
function initMenuMobile() {
    const menuToggle = document.getElementById('menuToggle');
    const navLinks = document.getElementById('navLinks');
    if (menuToggle && navLinks) {
        menuToggle.addEventListener('click', () => {
            navLinks.classList.toggle('active');
            menuToggle.classList.toggle('open');
        });
        document.addEventListener('click', (e) => {
            if (!navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
                navLinks.classList.remove('active');
                menuToggle.classList.remove('open');
            }
        });
    }
}
function initLangSelector() {
    const langSelect = document.getElementById('langSelect');
    if (langSelect) {
        langSelect.value = currentLang;
        langSelect.addEventListener('change', (e) => changeLanguage(e.target.value));
    }
}
/* FIN MENU ET LANGUE */

/* ============================================================
   UTILITAIRES
   ============================================================ */
function showToast(message, type = 'info', duration = 20000) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<div class="toast-content">${escapeHtml(message)}</div><button class="toast-close">×</button>`;
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    setTimeout(() => toast.remove(), duration);
}

function escapeHtml(str) {
    // Converti AVANT d'echapper : un nombre — un prix, une
    // quantite, un identifiant — ferait lever
    // « .replace is not a function », et l'exception remonte
    // dans le try qui entoure le chargement : la page annonce
    // une erreur alors que les donnees sont bien arrivees.
    str = (str === null || str === undefined) ? '' : String(str);
    if (!str) return '';
    // Le guillemet et l'apostrophe sont indispensables : sans
    // eux, une valeur venue de la base SORT de l'attribut.
    // Mesure du 30/11 : « " onerror="..." » injectait un vrai
    // attribut onerror, et le code s'executait.
    return str.replace(/[&<>"']/g, function (c) {
        if (c === '&') return '&amp;';
        if (c === '<') return '&lt;';
        if (c === '>') return '&gt;';
        if (c === '"') return '&quot;';
        return '&#39;';
    });
}

function showLoader() {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = 'flex';
}
function hideLoader() {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = 'none';
}
/* FIN UTILITAIRES */

/* ============================================================
   INITIALISATION
   ============================================================ */
document.addEventListener('DOMContentLoaded', async () => {
    applyTranslations();
    initLangSelector();
    initMenuMobile();
    await getTypeTournoi();
    await chargerMatchs();
});
/* FIN INITIALISATION */
// ========== FIN : matchs/matchs.js ==========

// ========== DEBUT : ADRESSE SURE ==========
// Dans un href= ou un src=, echapper les guillemets ne suffit pas :
// « javascript:alert(1) » s'execute SANS sortir de l'attribut. On
// n'accepte donc que http(s), une image en data:, ou un chemin
// relatif sans deux-points — donc sans schema possible.
function urlSure(u) {
    const s = String(u === null || u === undefined ? '' : u).trim();
    const accepte =
        /^https?:\/\/[^\s"'<>]+$/i.test(s)
        || /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+\/=]+$/i.test(s)
        // « //evil.example.com » n'a pas de schema et passait ce
        // filtre : c'est une adresse RELATIVE AU PROTOCOLE, le
        // navigateur y ajoute https: et part sur un autre domaine.
        || (s.slice(0, 2) !== '//' && /^[A-Za-z0-9_\-.\/]+$/.test(s));
    return accepte ? s.replace(/"/g, '&quot;') : '';
}
// ========== FIN : ADRESSE SURE ==========
// ========== DEBUT : match-details/match-details.js ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ============================================================
   TRADUCTIONS
   ============================================================ */
const translations = {
    fr: {
        'loader.message': 'Chargement...',
        'match.logout': 'Déconnexion',
        'match.dashboard': 'Tableau de bord',
        'match.equipe': 'Mon équipe',
        'match.composer': "Composer l'équipe",
        'match.matchs': 'Matchs',
        'match.classement': 'Classement',
        'match.messagerie': 'Messages',
        'match.portefeuille': 'Portefeuille',
        'match.composition': 'Composition',
        'match.actions': 'Actions du match',
        'match.aucun_sportif': 'Aucun sportif enregistré',
        'match.aucune_action': 'Aucune action enregistrée pour ce match.',
        'match.erreur_chargement': 'Erreur chargement des données',
        'match.match_introuvable': 'Match introuvable',
        'match.statut.a_venir': 'À venir',
        'match.statut.en_cours': 'En direct',
        'match.statut.termine': 'Terminé',
        'match.regarder': 'Regarder le direct',
        'footer.badge1': 'Conformité APDP Bénin',
        'footer.badge2': 'Règlementation FIFA',
        'footer.badge3': 'Triple Projet Sport-Études-Carrière',
        'footer.tel': '📞 +229 01 95 97 31 57',
        'footer.email': '📧 contacthubisoccer@gmail.com',
        'footer.rccm': 'RCCM : RB/ABC/24 A 111814 | IFU : 0201910800236',
        'footer.copyright': '© 2026 HubISoccer - Ozawa. Tous droits réservés.',
        'toast.chargement_erreur': 'Erreur chargement des données',
        'toast.non_connecte': 'Vous devez être connecté'
    },
    en: {
        'loader.message': 'Loading...',
        'match.logout': 'Logout',
        'match.dashboard': 'Dashboard',
        'match.equipe': 'My team',
        'match.composer': 'Compose team',
        'match.matchs': 'Matches',
        'match.classement': 'Ranking',
        'match.messagerie': 'Messages',
        'match.portefeuille': 'Wallet',
        'match.composition': 'Lineup',
        'match.actions': 'Match actions',
        'match.aucun_sportif': 'No players registered',
        'match.aucune_action': 'No actions recorded for this match.',
        'match.erreur_chargement': 'Error loading data',
        'match.match_introuvable': 'Match not found',
        'footer.badge1': 'APDP Benin Compliance',
        'footer.badge2': 'FIFA Regulations',
        'footer.badge3': 'Triple Project Sport-Studies-Career',
        'footer.tel': '📞 +229 01 95 97 31 57',
        'footer.email': '📧 contacthubisoccer@gmail.com',
        'footer.rccm': 'RCCM : RB/ABC/24 A 111814 | IFU : 0201910800236',
        'footer.copyright': '© 2026 HubISoccer - Ozawa. All rights reserved.',
        'match.statut.a_venir': 'Upcoming',
        'match.statut.en_cours': 'Live',
        'match.statut.termine': 'Finished',
        'match.regarder': 'Watch live',
        'toast.chargement_erreur': 'Error loading data',
        'toast.non_connecte': 'You must be logged in'
    }
};

let currentLang = localStorage.getItem('match_details_lang') || navigator.language.split('-')[0];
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
}

function changeLanguage(lang) {
    if (translations[lang]) {
        currentLang = lang;
        localStorage.setItem('match_details_lang', lang);
        applyTranslations();
        chargerDetails();
    }
}
/* FIN TRADUCTIONS */

/* ============================================================
   SESSION
   ============================================================ */
const userId = sessionStorage.getItem('tournoi_user_id');
const userNom = sessionStorage.getItem('tournoi_nom');
const userLogin = sessionStorage.getItem('tournoi_login');
const typeTournoi = sessionStorage.getItem('tournoi_type');

if (!userId) {
    window.location.href = '../tournoi/connexion-tournoi.html';
}
document.getElementById('userName').textContent = userNom || userLogin;

// Gérer le lien "Mon équipe" selon le type de tournoi
const gererEquipeLink = document.getElementById('gererEquipeLink');
if (gererEquipeLink) {
    gererEquipeLink.style.display = (typeTournoi === 'collectif') ? 'inline-block' : 'none';
}
/* FIN SESSION */

/* ============================================================
   RÉCUPÉRATION ID MATCH
   ============================================================ */
const urlParams = new URLSearchParams(window.location.search);
const matchId = urlParams.get('id');
if (!matchId) {
    window.location.href = '../matchs/index.html';
}
/* FIN ID MATCH */

/* ============================================================
   VARIABLES GLOBALES
   ============================================================ */
let matchData = null;
let isCollectif = false;
/* FIN VARIABLES */

/* ============================================================
   CHARGEMENT DES DÉTAILS
   ============================================================ */
async function chargerDetails() {
    showLoader();
    try {
        if (typeTournoi === 'collectif') {
            await chargerMatchCollectif();
        } else {
            await chargerMatchIndividuel();
        }
    } catch (err) {
        console.error(err);
        showToast(t('match.erreur_chargement'), 'error');
        document.getElementById('matchHeader').innerHTML = '<div class="error-message">' + t('match.match_introuvable') + '</div>';
    } finally {
        hideLoader();
    }
}

async function chargerMatchCollectif() {
    const { data, error } = await supabasePublic
        .from('public_matchs')
        .select('*, equipe_domicile:equipe_domicile_id (id, nom_equipe), equipe_exterieur:equipe_exterieur_id (id, nom_equipe)')
        .eq('id', matchId)
        .single();
    if (error) throw error;
    if (!data) throw new Error('Match introuvable');
    isCollectif = true;
    matchData = data;
    afficherHeader();
    await afficherComposition();
    await chargerActions();
}

async function chargerMatchIndividuel() {
    const { data, error } = await supabasePublic
        .from('public_matchs_individuels')
        .select('*, participant_domicile:participant_domicile_id (id, nom_complet), participant_exterieur:participant_exterieur_id (id, nom_complet)')
        .eq('id', matchId)
        .single();
    if (error) throw error;
    if (!data) throw new Error('Match introuvable');
    isCollectif = false;
    matchData = data;
    afficherHeader();
    await afficherComposition();
    await chargerActions();
}
/* FIN CHARGEMENT */

/* ============================================================
   AFFICHAGE EN-TÊTE
   ============================================================ */
function afficherHeader() {
    const headerDiv = document.getElementById('matchHeader');
    if (!matchData) return;
    let nom1, nom2, score1, score2, dateMatch;
    if (isCollectif) {
        nom1 = matchData.equipe_domicile?.nom_equipe || '?';
        nom2 = matchData.equipe_exterieur?.nom_equipe || '?';
        score1 = matchData.score_domicile;
        score2 = matchData.score_exterieur;
    } else {
        nom1 = matchData.participant_domicile?.nom_complet || '?';
        nom2 = matchData.participant_exterieur?.nom_complet || '?';
        score1 = matchData.score_domicile;
        score2 = matchData.score_exterieur;
    }
    const aUnScore = score1 !== null && score1 !== undefined && score2 !== null && score2 !== undefined;
    const score = aUnScore ? `${score1} - ${score2}` : 'VS';
    // « 2026-07-02 » seul est lu comme minuit UTC : on le lit comme une date locale.
    const d = new Date(String(matchData.date_match || '').slice(0, 10) + 'T00:00:00');
    try {
        dateMatch = isNaN(d.getTime()) ? '' : d.toLocaleDateString(currentLang || 'fr', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    } catch (e) {
        dateMatch = isNaN(d.getTime()) ? '' : d.toLocaleDateString();
    }
    if (matchData.heure) dateMatch += ' · ' + String(matchData.heure).slice(0, 5);

    // Un match en cours n'apparaissait nulle part : ni état, ni lien vers le direct.
    const statut = ['a_venir', 'en_cours', 'termine'].indexOf(matchData.statut) !== -1 ? matchData.statut : 'termine';
    const direct = (statut === 'en_cours' && matchData.live_url)
        ? `<a class="mh-direct" href="${urlSure(matchData.live_url)}" target="_blank" rel="noopener noreferrer"><i class="fas fa-circle"></i> ${t('match.regarder')}</a>` : '';

    headerDiv.innerHTML = `
        <div class="mh-tournoi" id="mhTournoi"></div>
        <h2>${escapeHtml(nom1)} vs ${escapeHtml(nom2)}</h2>
        <div class="score">${score}</div>
        <div class="mh-ligne"><span class="mh-statut mh-${statut}">${statut === 'en_cours' ? '<i class="fas fa-circle"></i> ' : ''}${t('match.statut.' + statut)}</span></div>
        <div class="date">${escapeHtml(dateMatch)}</div>
        ${direct}
    `;

    // Le nom du tournoi, en texte simple (le titre peut contenir du HTML de mise en forme).
    if (matchData.tournoi_id) {
        supabasePublic.from('public_tournois').select('titre').eq('id', matchData.tournoi_id).maybeSingle().then(function(r) {
            const zone = document.getElementById('mhTournoi');
            if (!zone || !r || !r.data) return;
            const doc = new DOMParser().parseFromString(String(r.data.titre || ''), 'text/html');
            doc.querySelectorAll('script,style').forEach(function(n) { n.remove(); });
            zone.textContent = (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
        });
    }
}
/* FIN EN-TÊTE */

/* ============================================================
   AFFICHAGE COMPOSITION
   ============================================================ */
async function afficherComposition() {
    const compDiv = document.getElementById('composition');
    if (!matchData) return;
    if (isCollectif) {
        const equipeDomicileId = matchData.equipe_domicile_id;
        const equipeExterieurId = matchData.equipe_exterieur_id;
        if (!equipeDomicileId || !equipeExterieurId) {
            compDiv.innerHTML = '<div class="empty-message">Données incomplètes</div>';
            return;
        }
        const { data: sportifs, error } = await supabasePublic
            .from('public_sportifs_equipe')
            .select('*')
            .in('equipe_id', [equipeDomicileId, equipeExterieurId])
            .order('numero_maillot', { ascending: true });
        if (error) {
            compDiv.innerHTML = '<div class="empty-message">Erreur chargement</div>';
            return;
        }
        const domicileNom = matchData.equipe_domicile?.nom_equipe || '?';
        const exterieurNom = matchData.equipe_exterieur?.nom_equipe || '?';
        const domList = sportifs.filter(s => s.equipe_id === equipeDomicileId);
        const extList = sportifs.filter(s => s.equipe_id === equipeExterieurId);
        let html = `
            <div class="team-composition">
                <h3>${escapeHtml(domicileNom)}</h3>
                ${domList.length > 0 ?
                    domList.map(s => `<div class="joueur-item"><span>${s.numero_maillot ? `#${escapeHtml(s.numero_maillot)} ` : ''}${escapeHtml(s.prenom)} ${escapeHtml(s.nom)}</span>${s.role_sportif ? `<span class="joueur-numero">${escapeHtml(s.role_sportif)}</span>` : ''}</div>`).join('')
                    : '<div class="empty-message">' + t('match.aucun_sportif') + '</div>'}
            </div>
            <div class="team-composition">
                <h3>${escapeHtml(exterieurNom)}</h3>
                ${extList.length > 0 ?
                    extList.map(s => `<div class="joueur-item"><span>${s.numero_maillot ? `#${escapeHtml(s.numero_maillot)} ` : ''}${escapeHtml(s.prenom)} ${escapeHtml(s.nom)}</span>${s.role_sportif ? `<span class="joueur-numero">${escapeHtml(s.role_sportif)}</span>` : ''}</div>`).join('')
                    : '<div class="empty-message">' + t('match.aucun_sportif') + '</div>'}
            </div>
        `;
        compDiv.innerHTML = html;
    } else {
        compDiv.innerHTML = `
            <div class="team-composition">
                <h3>Participants</h3>
                <div class="joueur-item">${escapeHtml(matchData.participant_domicile?.nom_complet || '?')}</div>
                <div class="joueur-item">${escapeHtml(matchData.participant_exterieur?.nom_complet || '?')}</div>
            </div>
        `;
    }
}
/* FIN COMPOSITION */

/* ============================================================
   AFFICHAGE ACTIONS
   ============================================================ */
async function chargerActions() {
    const actionsDiv = document.getElementById('actions');
    if (!matchData) return;
    try {
        const { data, error } = await supabasePublic
            .from('public_actions_match')
            .select('*')
            .eq('match_id', matchId)
            .order('minute', { ascending: true });
        if (error) throw error;
        if (!data || data.length === 0) {
            actionsDiv.innerHTML = '<div class="empty-message">' + t('match.aucune_action') + '</div>';
            return;
        }
        // Les noms sont cherches a part : public_actions_match n'a aucune cle
        // etrangere, donc l'imbrication PostgREST (joueur:joueur_id(...)) echouait
        // avec PGRST200 et la liste affichait toujours « Erreur chargement ».
        const joueurIds = [...new Set(data.map(a => a.joueur_id).filter(Boolean))];
        const equipeIds = [...new Set(data.map(a => a.equipe_id).filter(Boolean))];
        const [rJoueurs, rEquipes] = await Promise.all([
            joueurIds.length
                ? supabasePublic.from('public_sportifs_equipe').select('id, nom, prenom').in('id', joueurIds)
                : Promise.resolve({ data: [] }),
            (isCollectif && equipeIds.length)
                ? supabasePublic.from('public_equipes').select('id, nom_equipe').in('id', equipeIds)
                : Promise.resolve({ data: [] })
        ]);
        const joueursParId = new Map((rJoueurs.data || []).map(j => [String(j.id), j]));
        const equipesParId = new Map((rEquipes.data || []).map(e => [String(e.id), e]));
        let html = '';
        for (const a of data) {
            const j = joueursParId.get(String(a.joueur_id));
            const joueurNom = j ? `${escapeHtml(j.prenom)} ${escapeHtml(j.nom)}` : '?';
            let equipeNom = equipesParId.get(String(a.equipe_id))?.nom_equipe || '?';
            // Si le match est individuel, l'équipe peut ne pas avoir de nom, on essaie de résoudre via les participants
            if (!isCollectif && a.equipe_id) {
                if (a.equipe_id === matchData.participant_domicile_id) {
                    equipeNom = matchData.participant_domicile?.nom_complet || '?';
                } else if (a.equipe_id === matchData.participant_exterieur_id) {
                    equipeNom = matchData.participant_exterieur?.nom_complet || '?';
                }
            }
            html += `
                <div class="action-item">
                    <span class="action-minute">${escapeHtml(a.minute)}'</span>
                    <span>${joueurNom} (${escapeHtml(equipeNom)})</span>
                    <span class="action-type">${escapeHtml(a.type_action)}</span>
                </div>
            `;
        }
        actionsDiv.innerHTML = html;
    } catch (err) {
        console.error(err);
        actionsDiv.innerHTML = '<div class="empty-message">Erreur chargement des actions.</div>';
    }
}
/* FIN ACTIONS */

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
document.addEventListener('DOMContentLoaded', () => {
    applyTranslations();
    initLangSelector();
    initMenuMobile();
    chargerDetails();
});
/* FIN INITIALISATION */
// ========== FIN : match-details/match-details.js ==========
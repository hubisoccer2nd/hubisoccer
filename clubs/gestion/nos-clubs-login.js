/* DEBUT : clubs/gestion/nos-clubs-login.js */
// ========== NOS-CLUBS-LOGIN.JS – VERSION AVEC RÔLES ==========
// ========== DÉBUT : CONFIGURATION SUPABASE ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// ========== FIN : CONFIGURATION SUPABASE ==========

// ========== TRADUCTIONS MINIMALES (FR/EN) ==========
const messages = {
    fr: {
        fill_fields: 'Veuillez remplir tous les champs.',
        id_or_password_incorrect: 'Identifiant ou mot de passe incorrect.',
        not_validated: 'Votre compte n\'est pas encore validé. Patientez ou contactez l\'administration.',
        error_verification: 'Erreur lors de la vérification. Réessayez.',
        error_network: 'Erreur réseau. Vérifiez votre connexion.'
    },
    en: {
        fill_fields: 'Please fill in all fields.',
        id_or_password_incorrect: 'Incorrect identifier or password.',
        not_validated: 'Your account has not been validated yet. Please wait or contact the administration.',
        error_verification: 'Error during verification. Please try again.',
        error_network: 'Network error. Please check your connection.'
    }
};

function getCurrentLang() {
    let lang = localStorage.getItem('hubiLang');
    if (!lang || !messages[lang]) {
        const select = document.getElementById('langSelect');
        if (select) lang = select.value;
        if (!lang || !messages[lang]) lang = 'fr';
    }
    return lang;
}

function t(key) {
    const lang = getCurrentLang();
    return messages[lang]?.[key] || messages.fr[key] || key;
}

// ========== GESTION DE LA LANGUE ==========
document.getElementById('langSelect').addEventListener('change', function() {
    localStorage.setItem('hubiLang', this.value);
});

// ========== FONCTIONS UTILITAIRES ==========
function showToast(message, type = 'info') {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<div class="toast-content">${message}</div><button class="toast-close">×</button>`;
    container.appendChild(toast);
    toast.querySelector('.toast-close').onclick = () => toast.remove();
    setTimeout(() => toast.remove(), 20000);
}

function showLoader() {
    const btn = document.querySelector('.btn-login');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connexion...';
        btn.disabled = true;
    }
}

function hideLoader() {
    const btn = document.querySelector('.btn-login');
    if (btn) {
        btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Se connecter';
        btn.disabled = false;
    }
}

// ========== DÉBUT : GESTION DE LA CONNEXION ==========
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const role = document.getElementById('loginRole').value;
    const identifiant = document.getElementById('loginIdentifiant').value.trim();
    const password = document.getElementById('loginPassword').value.trim();

    if (!identifiant || !password) {
        showToast(t('fill_fields'), 'error');
        return;
    }

    showLoader();

    try {
        // ── La verification est passee cote serveur ──
        // Avant : .eq('login', x).eq('mot_de_passe_hash', btoa(mdp))
        // Trois defauts corriges d'un coup :
        //   · btoa() n'est pas un hachage — atob() rendait le mot de
        //     passe en une etape, et la cle anonyme est publique ;
        //   · le mot de passe partait dans l'URL de la requete, donc
        //     dans les journaux serveur et l'historique du navigateur ;
        //   · la colonne du mot de passe etait lisible par tous.
        // Maintenant le mot de passe voyage dans le CORPS de l'appel
        // et la comparaison a lieu dans la base. La colonne ne sort
        // plus jamais.
        const { data: res, error } = await supabasePublic.rpc('verifier_connexion', {
            p_espace: role,              // 'talent' | 'coach' | 'parrain'
            p_login: identifiant,
            p_mot_de_passe: password
        });

        hideLoader();

        if (error) {
            console.error('[HubISoccer] verifier_connexion', error);
            showToast(t('error_verification'), 'error');
            return;
        }

        if (!res || !res.ok) {
            // La fonction repond pareil pour « identifiant inconnu »
            // et « mauvais mot de passe » : on ne revele pas quels
            // comptes existent.
            showToast(
                res && res.motif === 'identifiants_manquants'
                    ? t('fill_fields')
                    : t('id_or_password_incorrect'),
                'error'
            );
            return;
        }

        // Le statut ne concerne que les talents. Pour coach et parrain
        // la fonction renvoie null, et on n'en tient pas compte.
        if (role === 'talent' && res.statut !== 'valide') {
            showToast(t('not_validated'), 'warning');
            return;
        }

        const pages = {
            talent:  'talent-dash.html',
            coach:   'coach-dash.html',
            parrain: 'parrain-dash.html'
        };
        const page = pages[role];
        if (!page) {
            showToast(t('error_verification'), 'error');
            return;
        }
        // L'identifiant ne va plus dans l'adresse : il reste dans la session de l'onglet,
        // liée à CET espace (voir nos-clubs-session.js).
        NosClubsSession.ouvrir(role, res.id);
        window.location.href = page;
        return;

    } catch (err) {
        console.error(err);
        hideLoader();
        showToast(t('error_network'), 'error');
    }
});
// ========== FIN : GESTION DE LA CONNEXION ==========
// ========== FIN DE NOS-CLUBS-LOGIN.JS ==========
/* FIN : clubs/gestion/nos-clubs-login.js */
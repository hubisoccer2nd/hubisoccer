// ========== PREMIER-PAS-LOGIN.JS ==========
// ========== DÉBUT : CONFIGURATION SUPABASE ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// ========== FIN : CONFIGURATION SUPABASE ==========

// ========== DÉBUT : FONCTIONS UTILITAIRES ==========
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
    toast.innerHTML = `<div class="toast-content">${escapeHtml(message)}</div><button class="toast-close">×</button>`;
    container.appendChild(toast);
    toast.querySelector('.toast-close').onclick = () => toast.remove();
    setTimeout(() => toast.remove(), 20000);
}
// ========== FIN : FONCTIONS UTILITAIRES ==========

// ========== DÉBUT : GESTION DE LA CONNEXION ==========
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const identifiant = document.getElementById('loginIdentifiant').value.trim();
    const password = document.getElementById('loginPassword').value.trim();
    const btn = document.querySelector('.btn-login');

    if (!identifiant || !password) {
        showToast('Veuillez remplir tous les champs.', 'error');
        return;
    }

    // Désactiver le bouton pendant la requête
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connexion...';

    try {
        // Verification cote serveur : le mot de passe voyage dans le
        // corps de la requete, plus dans l'URL, et la colonne du mot
        // de passe ne sort plus jamais de la base.
        const { data, error } = await supabasePublic.rpc('verifier_connexion', {
            p_espace: 'premierpas',
            p_login: identifiant,
            p_mot_de_passe: password
        });

        if (error) {
            console.error('[HubISoccer] verifier_connexion', error);
            showToast('Identifiant ou mot de passe incorrect.', 'error');
            return;
        }

        if (!data || !data.ok) {
            showToast('Identifiant ou mot de passe incorrect.', 'error');
            return;
        }

        // Redirection vers l'espace de suivi avec le PP_ID
        window.location.href = '../suivi/?id=' + data.pp_id;
    } catch (err) {
        showToast('Erreur lors de la connexion.', 'error');
    } finally {
        // Réactiver le bouton dans tous les cas (sauf redirection)
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Se connecter';
    }
});
// ========== FIN : GESTION DE LA CONNEXION ==========
// ========== FIN DE PREMIER-PAS-LOGIN.JS ==========
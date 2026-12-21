/* ============================================================
   HubISoccer -- gt-settings.js
   Page Paramètres - Espace Gestionnaire de Tournoi
   Section Paiements et Suppression du compte absentes
   (la suppression vit deja dans Mon Profil, pas de doublon).
   ============================================================ */
'use strict';

/* ---------- 1. SUPABASE ---------- */
const SUPABASE_URL      = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;

const PROFILES_TABLE = 'supabaseAuthPrive_profiles';

/* ---------- 2. ETAT GLOBAL ---------- */
let currentUser  = null;
let userProfile  = null;

/* ---------- 3. LOADER ---------- */
function showLoader() { const l = document.getElementById('globalLoader'); if (l) { l.style.display = 'flex'; } }
function hideLoader() { const l = document.getElementById('globalLoader'); if (l) { l.style.display = 'none'; } }

/* ---------- 4. TOAST (duree 30 secondes) ---------- */
function showToast(message, type, duration) {
    if (!type) { type = 'info'; }
    if (!duration) { duration = 30000; }
    let c = document.getElementById('toastContainer');
    if (!c) {
        c = document.createElement('div');
        c.id = 'toastContainer';
        c.className = 'toast-container';
        document.body.appendChild(c);
    }
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.innerHTML = '<div class="toast-icon"><i class="fas ' + (icons[type] || icons.info) + '"></i></div>' +
                  '<div class="toast-content">' + message + '</div>' +
                  '<button class="toast-close"><i class="fas fa-times"></i></button>';
    c.appendChild(t);
    t.querySelector('.toast-close').addEventListener('click', function() {
        t.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(function() { if (t.parentNode) { t.remove(); } }, 320);
    });
    setTimeout(function() {
        if (t.parentNode) {
            t.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(function() { if (t.parentNode) { t.remove(); } }, 320);
        }
    }, duration);
}

/* ---------- 5. SESSION ---------- */
async function checkSession() {
    showLoader();
    const { data } = await supabaseClient.auth.getSession();
    const session = data.session;
    hideLoader();
    if (!session) {
        window.location.href = '../../authprive/users/login.html';
        return null;
    }
    currentUser = session.user;
    return currentUser;
}

/* ---------- 6. CHARGEMENT PROFIL ---------- */
async function loadProfile() {
    showLoader();
    const { data, error } = await supabaseClient
        .from(PROFILES_TABLE)
        .select('*')
        .eq('auth_uuid', currentUser.id)
        .single();
    hideLoader();
    if (error) {
        showToast('Erreur chargement du profil', 'error');
        return null;
    }
    userProfile = data;
    if (window.HubPrive && userProfile) await HubPrive.complete(supabaseClient, userProfile);
    populateSettings();
    return userProfile;
}

function populateSettings() {
    const p = userProfile;
    setChecked('notif_email_talents', p.notif_email_talents);
    setChecked('notif_email_contrats', p.notif_email_contrats);
    setChecked('notif_email_messages', p.notif_email_messages);
    setChecked('notif_push', p.notif_push);
    setVal('summary_frequency', p.summary_frequency || 'instant');
    setVal('profile_visibility', p.profile_visibility || 'public');
    setChecked('show_age', p.show_age !== false);
    setChecked('show_location', p.show_location !== false);
    setChecked('allow_cv_download', p.allow_cv_download !== false);
    setVal('blocked_users', p.blocked_users || '');
    setVal('interface_language', p.interface_language || 'fr');
    setChecked('high_contrast', p.high_contrast === true);
    setVal('font_size', p.font_size || 'normal');
    setVal('secondary_phone', p.secondary_phone || '');
    afficherSessions();
}

/* ---------- 6 bis. APPAREIL ACTUEL ET DERNIERE CONNEXION ---------- */
function decrireAppareil() {
    const ua = navigator.userAgent || '';
    const systeme = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS X|Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Appareil inconnu';
    const navigateur = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur';
    return navigateur + ' sur ' + systeme;
}
function dateLongue(v) {
    const d = v ? new Date(v) : null;
    return d && !isNaN(d.getTime()) ? d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : 'inconnue';
}
function afficherSessions() {
    const zone = document.getElementById('sessionsList');
    if (zone) {
        zone.textContent = '';
        const ligne = document.createElement('div');
        ligne.className = 'session-item';
        const t = document.createElement('strong'); t.textContent = 'Cet appareil — ' + decrireAppareil();
        const s = document.createElement('span'); s.textContent = ' · connecté depuis le ' + dateLongue(currentUser && currentUser.last_sign_in_at);
        ligne.appendChild(t); ligne.appendChild(s);
        const note = document.createElement('p');
        note.className = 'info-note';
        note.textContent = 'Les autres appareils connectés ne sont pas listés individuellement : le bouton ci-dessous les déconnecte tous, en gardant celui-ci.';
        zone.appendChild(ligne); zone.appendChild(note);
    }
    const logs = document.getElementById('loginLogs');
    if (logs && currentUser) {
        logs.textContent = '';
        [['Dernière connexion', currentUser.last_sign_in_at], ['Compte créé le', currentUser.created_at]].forEach(function(x) {
            const p = document.createElement('p'); p.className = 'info-note'; p.textContent = x[0] + ' : ' + dateLongue(x[1]); logs.appendChild(p);
        });
    }
}

function setVal(id, value) { const el = document.getElementById(id); if (el) { el.value = value; } }
function setChecked(id, value) { const el = document.getElementById(id); if (el) { el.checked = value === true; } }

/* ---------- 7. SAUVEGARDE DES PARAMETRES ---------- */
async function saveSettings(e) {
    e.preventDefault();
    const updates = {
        notif_email_talents   : document.getElementById('notif_email_talents')?.checked === true,
        notif_email_contrats    : document.getElementById('notif_email_contrats')?.checked === true,
        notif_email_messages     : document.getElementById('notif_email_messages')?.checked === true,
        notif_push                 : document.getElementById('notif_push')?.checked === true,
        summary_frequency           : document.getElementById('summary_frequency')?.value || 'instant',
        profile_visibility            : document.getElementById('profile_visibility')?.value || 'public',
        show_age                        : document.getElementById('show_age')?.checked === true,
        show_location                     : document.getElementById('show_location')?.checked === true,
        allow_cv_download                   : document.getElementById('allow_cv_download')?.checked === true,
        blocked_users                         : (document.getElementById('blocked_users')?.value || '').trim() || null,
        interface_language                      : document.getElementById('interface_language')?.value || 'fr',
        high_contrast                             : document.getElementById('high_contrast')?.checked === true,
        font_size                                   : document.getElementById('font_size')?.value || 'normal'
    };

    showLoader();
    const { error } = await supabaseClient
        .from(PROFILES_TABLE)
        .update(updates)
        .eq('hubisoccer_id', userProfile.hubisoccer_id);
    hideLoader();

    if (error) { showToast('Erreur sauvegarde : ' + error.message, 'error'); }
    else { showToast('Paramètres enregistrés. ✅', 'success'); Object.assign(userProfile, updates); }
}

/* ---------- 8. MISE A JOUR EMAIL ---------- */
async function verifierMotDePasseActuel(motDePasse) {
    if (!currentUser || !currentUser.email) { return { ok: false, message: 'Session invalide : reconnectez-vous.' }; }
    const { error } = await supabaseClient.auth.signInWithPassword({ email: currentUser.email, password: motDePasse });
    return error ? { ok: false, message: 'Mot de passe actuel incorrect.' } : { ok: true };
}

async function updateEmail() {
    const newEmail = (document.getElementById('new_email')?.value || '').trim().toLowerCase();
    const password = document.getElementById('email_password')?.value || '';
    if (!newEmail || !password) { showToast('Veuillez remplir tous les champs.', 'warning'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(newEmail)) { showToast('Adresse e-mail invalide.', 'warning'); return; }
    if (currentUser && newEmail === String(currentUser.email || '').toLowerCase()) { showToast('C\'est déjà votre adresse actuelle.', 'info'); return; }

    showLoader();
    const verif = await verifierMotDePasseActuel(password);
    if (!verif.ok) { hideLoader(); showToast(verif.message, 'error'); return; }
    const { data, error } = await supabaseClient.auth.updateUser({ email: newEmail });
    hideLoader();

    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    document.getElementById('new_email').value = '';
    document.getElementById('email_password').value = '';
    // si le changement est déjà effectif (pas de confirmation exigée), on met aussi à jour la fiche
    if (data && data.user && String(data.user.email || '').toLowerCase() === newEmail) {
        currentUser = data.user;
        await supabaseClient.from(PROFILES_TABLE).update({ email: newEmail }).eq('hubisoccer_id', userProfile.hubisoccer_id);
        showToast('Adresse e-mail mise à jour. ✅', 'success');
    } else {
        showToast('Un lien de confirmation a été envoyé à ' + newEmail + '. Votre adresse changera après confirmation.', 'success');
    }
}

/* ---------- 9. MISE A JOUR MOT DE PASSE ---------- */
async function updatePassword() {
    const current = document.getElementById('current_password')?.value || '';
    const newPass = document.getElementById('new_password')?.value || '';
    const confirmPass = document.getElementById('confirm_password')?.value || '';

    if (!current || !newPass || !confirmPass) { showToast('Tous les champs sont requis.', 'warning'); return; }
    if (newPass.length < 8) { showToast('Le nouveau mot de passe doit contenir au moins 8 caractères.', 'warning'); return; }
    if (newPass !== confirmPass) { showToast('Les mots de passe ne correspondent pas.', 'error'); return; }
    if (newPass === current) { showToast('Le nouveau mot de passe doit être différent de l\'actuel.', 'warning'); return; }

    showLoader();
    const verif = await verifierMotDePasseActuel(current);
    if (!verif.ok) { hideLoader(); showToast(verif.message, 'error'); return; }
    const { error } = await supabaseClient.auth.updateUser({ password: newPass });
    hideLoader();

    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    ['current_password', 'new_password', 'confirm_password'].forEach(function(id) { const el = document.getElementById(id); if (el) { el.value = ''; } });
    showToast('Mot de passe mis à jour. ✅', 'success');
}

/* ---------- 9 bis. TELEPHONE SECONDAIRE ---------- */
async function updateSecondaryPhone() {
    const numero = (document.getElementById('secondary_phone')?.value || '').trim();
    if (!numero) { showToast('Saisissez un numéro de téléphone.', 'warning'); return; }
    if (!/^\+?[0-9\s\-]{8,20}$/.test(numero)) { showToast('Numéro invalide : 8 à 20 chiffres, avec l\'indicatif (ex : +229 01 23 45 67).', 'warning'); return; }

    showLoader();
    const { error } = await supabaseClient
        .from(PROFILES_TABLE)
        .update({ secondary_phone: numero })
        .eq('hubisoccer_id', userProfile.hubisoccer_id);
    hideLoader();

    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    userProfile.secondary_phone = numero;
    showToast('Téléphone secondaire enregistré. ✅', 'success');
}

/* ---------- 9 ter. DECONNEXION DES AUTRES APPAREILS ---------- */
async function logoutOtherDevices() {
    showLoader();
    const { error } = await supabaseClient.auth.signOut({ scope: 'others' });
    hideLoader();
    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    showToast('Les autres appareils ont été déconnectés. Celui-ci reste connecté. ✅', 'success');
}

/* ---------- 10. EXPORT DES DONNEES ---------- */
function exportData() {
    const dataStr = JSON.stringify(userProfile, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hubisoccer_' + (userProfile.hubisoccer_id || 'export') + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Export généré.', 'success');
}

/* ---------- 11. INIT ---------- */
document.addEventListener('DOMContentLoaded', async function() {
    const user = await checkSession();
    if (!user) { return; }
    await loadProfile();
    if (!userProfile) { return; }

    document.getElementById('settingsForm')?.addEventListener('submit', saveSettings);
    document.getElementById('updateEmailBtn')?.addEventListener('click', updateEmail);
    document.getElementById('updatePasswordBtn')?.addEventListener('click', updatePassword);
    document.getElementById('updatePhoneBtn')?.addEventListener('click', updateSecondaryPhone);
    document.getElementById('logoutAllDevicesBtn')?.addEventListener('click', logoutOtherDevices);
    document.getElementById('exportDataBtn')?.addEventListener('click', exportData);
});

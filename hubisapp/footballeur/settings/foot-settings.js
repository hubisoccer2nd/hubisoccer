/* ============================================================
   HubISoccer — foot-settings.js
   Paramètres Footballeur
   ============================================================ */

'use strict';

// Début configuration Supabase
const SUPABASE_URL = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;
// Fin configuration Supabase

// Début état global
let currentUser = null;
let footballeurProfile = null;
// Fin état global

// Début fonctions utilitaires
function showLoader() { document.getElementById('globalLoader').style.display = 'flex'; }
function hideLoader() { document.getElementById('globalLoader').style.display = 'none'; }

function showToast(message, type = 'info', duration = 8000) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <div class="toast-icon"><i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'}"></i></div>
        <div class="toast-content">${message}</div>
        <div class="toast-close" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></div>
    `;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), duration);
}
// Fin fonctions utilitaires

// Début vérification session
async function checkSession() {
    showLoader();
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    hideLoader();
    if (error || !session) { window.location.href = '../../authprive/users/login.html'; return null; }
    currentUser = session.user;
    return currentUser;
}
// Fin vérification session

// Début chargement profil
async function loadProfile() {
    showLoader();
    const { data, error } = await supabaseClient
        .from('supabaseAuthPrive_profiles')
        .select('*')
        .eq('auth_uuid', currentUser.id)
        .single();
    hideLoader();
    if (error) { showToast('Erreur chargement profil', 'error'); return null; }
    footballeurProfile = data;
    if (window.HubPrive && footballeurProfile) await HubPrive.complete(supabaseClient, footballeurProfile);
    if (footballeurProfile.role_code !== 'FOOT') {
        showToast('Accès réservé aux footballeurs', 'error');
        setTimeout(() => window.location.href = '../../authprive/users/login.html', 2000);
        return null;
    }
    populateSettings();
    updateDeletionUI();
    return footballeurProfile;
}
// Fin chargement profil

// Début note de visibilité
function afficherNoteVisibilite() {
    const textes = {
        public: 'Tous les membres connectés voient votre profil et vous apparaissez dans la liste des recruteurs.',
        recruiters: 'Les recruteurs (agents, académies, coachs, parrains, staff médical) voient votre profil complet. Sur votre profil, les autres membres ne voient que votre nom et votre photo.',
        private: 'Vous n\'apparaissez plus dans la liste des recruteurs et, sur votre profil, les autres membres ne voient que votre nom et votre photo.'
    };
    const note = document.getElementById('noteVisibilite');
    if (note) note.textContent = textes[document.getElementById('profile_visibility').value] || '';
}
// Fin note de visibilité

// Début note des notifications
// Tant que le service d'e-mail n'est pas ouvert par l'administration, la note annonce « bientôt » ; ensuite elle décrit ce qui part par e-mail.
async function afficherNoteNotifications() {
    const note = document.getElementById('noteNotifications');
    if (!note) return;
    let actif = false;
    try {
        const r = await supabaseClient.rpc('email_service_actif');
        actif = !r.error && r.data === true;
    } catch (e) { actif = false; }
    if (!actif) return; // le texte déjà présent dans la page annonce « bientôt »
    const icone = document.createElement('i');
    icone.className = 'fas fa-info-circle';
    while (note.firstChild) note.removeChild(note.firstChild);
    note.appendChild(icone);
    note.appendChild(document.createTextNode(' Vos notifications sont toujours visibles dans l\'application. Les e-mails partent au fil de l\'eau, à l\'adresse de votre compte, selon vos choix ci-dessus ; pour l\'instant ils concernent les notifications de tournoi. Les résumés quotidiens et hebdomadaires arrivent bientôt : tant qu\'ils ne sont pas disponibles, gardez « Instantané » pour recevoir des e-mails. Cochez « Notifications push navigateur » pour les recevoir aussi hors de l\'application.'));
}
// Fin note des notifications

// Début peuplement paramètres
function populateSettings() {
    const p = footballeurProfile;
    // Notifications (stocker dans user metadata ou table séparée - pour l'exemple, on utilise des champs fictifs)
    document.getElementById('notif_email_scouting').checked = p.notif_email_talents !== false;
    document.getElementById('notif_email_messages').checked = p.notif_email_messages !== false;
    document.getElementById('notif_email_tournois').checked = p.notif_email_tournois !== false;
    document.getElementById('notif_push').checked = p.notif_push === true;
    document.getElementById('summary_frequency').value = p.summary_frequency || 'instant';
    afficherNoteNotifications();
    document.getElementById('profile_visibility').value = p.profile_visibility || 'public';
    afficherNoteVisibilite();
    document.getElementById('profile_visibility').addEventListener('change', afficherNoteVisibilite);
    document.getElementById('show_age').checked = p.show_age !== false;
    document.getElementById('show_location').checked = p.show_location !== false;
    document.getElementById('show_club').checked = p.show_club !== false;
    document.getElementById('allow_cv_download').checked = p.allow_cv_download !== false;
    document.getElementById('interface_language').value = p.interface_language || 'fr';
    document.getElementById('high_contrast').checked = p.high_contrast || false;
    document.getElementById('font_size').value = p.font_size || 'normal';
}
// Fin peuplement paramètres

// Début sauvegarde paramètres
async function saveSettings(e) {
    e.preventDefault();
    // Case « Notifications push navigateur » cochée : le navigateur demande son autorisation. Cette demande doit partir
    // dans le geste de la personne (le clic sur Enregistrer), donc avant toute attente.
    const veutPush = document.getElementById('notif_push').checked;
    let autorisationPush = null;
    if (veutPush && window.HubPush && HubPush.status() !== 'granted') {
        autorisationPush = Promise.resolve(HubPush.enable()).catch(function () { return 'error'; });
    }
    showLoader();
    const updates = {
        notif_email_talents: document.getElementById('notif_email_scouting').checked,
        notif_email_messages: document.getElementById('notif_email_messages').checked,
        notif_email_tournois: document.getElementById('notif_email_tournois').checked,
        notif_push: document.getElementById('notif_push').checked,
        summary_frequency: document.getElementById('summary_frequency').value,
        profile_visibility: document.getElementById('profile_visibility').value,
        show_age: document.getElementById('show_age').checked,
        show_location: document.getElementById('show_location').checked,
        show_club: document.getElementById('show_club').checked,
        allow_cv_download: document.getElementById('allow_cv_download').checked,
        interface_language: document.getElementById('interface_language').value,
        high_contrast: document.getElementById('high_contrast').checked,
        font_size: document.getElementById('font_size').value,
    };
    const { error } = await supabaseClient
        .from('supabaseAuthPrive_profiles')
        .update(updates)
        .eq('hubisoccer_id', footballeurProfile.hubisoccer_id);
    hideLoader();
    if (error) { showToast('Erreur sauvegarde: ' + error.message, 'error'); } 
    else {
        showToast('Paramètres enregistrés ✅', 'success');
        if (autorisationPush) {
            const etat = await autorisationPush;
            const raison = messagePushImpossible(etat);
            if (raison) showToast(raison, 'warning');
        } else if (veutPush && !window.HubPush) {
            showToast('Les notifications push ne sont pas disponibles sur cette page.', 'warning');
        }
    }
}

// Ce que l'on dit à la personne quand l'autorisation n'a pas pu être obtenue (null = tout va bien)
function messagePushImpossible(etat) {
    if (etat === 'granted') return null;
    if (etat === 'denied') return 'Les notifications sont bloquées dans ce navigateur. Autorisez-les dans les réglages du navigateur, puis enregistrez de nouveau.';
    if (etat === 'ios-install') return 'Sur iPhone ou iPad, ajoutez d\'abord l\'application à l\'écran d\'accueil (Partager, puis « Sur l\'écran d\'accueil »).';
    if (etat === 'unsupported') return 'Ce navigateur ne permet pas les notifications push.';
    return 'Autorisation non donnée : aucune notification ne sera reçue sur cet appareil.';
}
// Fin sauvegarde paramètres

// Début vérification du mot de passe actuel (ré-authentification avant un changement sensible)
async function verifierMotDePasse(motDePasse) {
    if (!currentUser || !currentUser.email) return true; // compte sans e-mail : rien à revérifier ici
    const { error } = await supabaseClient.auth.signInWithPassword({ email: currentUser.email, password: motDePasse });
    return !error;
}
// Fin vérification du mot de passe actuel

// Début mise à jour email
async function updateEmail() {
    const newEmail = document.getElementById('new_email').value;
    const password = document.getElementById('email_password').value;
    if (!newEmail || !password) { showToast('Veuillez remplir tous les champs', 'warning'); return; }
    showLoader();
    if (!(await verifierMotDePasse(password))) { hideLoader(); showToast('Mot de passe actuel incorrect', 'error'); return; }
    const { error } = await supabaseClient.auth.updateUser({ email: newEmail });
    hideLoader();
    if (error) { showToast('Erreur: ' + error.message, 'error'); }
    else { showToast('Email mis à jour. Vérifiez votre boîte de réception.', 'success'); }
}
// Fin mise à jour email

// Début mise à jour mot de passe
async function updatePassword() {
    const current = document.getElementById('current_password').value;
    const newPass = document.getElementById('new_password').value;
    const confirm = document.getElementById('confirm_password').value;
    if (!current || !newPass || !confirm) { showToast('Tous les champs sont requis', 'warning'); return; }
    if (newPass !== confirm) { showToast('Les mots de passe ne correspondent pas', 'error'); return; }
    if (newPass.length < 8) { showToast('Le nouveau mot de passe doit contenir au moins 8 caractères', 'warning'); return; }
    showLoader();
    if (!(await verifierMotDePasse(current))) { hideLoader(); showToast('Mot de passe actuel incorrect', 'error'); return; }
    const { error } = await supabaseClient.auth.updateUser({ password: newPass });
    hideLoader();
    if (error) { showToast('Erreur: ' + error.message, 'error'); }
    else { showToast('Mot de passe mis à jour ✅', 'success'); }
}
// Fin mise à jour mot de passe

// Début suppression compte (identique à foot-profile)
async function requestDeletion() {
    // Utilisation de la modale de confirmation ou redirection vers foot-profile ?
    // Pour simplifier, rediriger vers foot-profile.html qui gère déjà la suppression.
    window.location.href = '../profile-edit/foot-profile.html';
}
// Fin suppression compte

// Début raison d'attente de la suppression (portefeuille non vide, retrait en cours, tournoi organisé…)
async function afficherBlocageSuppression(status) {
    if (!status) return;
    try {
        const { data } = await supabaseClient.rpc('suppression_compte_etat');
        if (data && data.etat === 'bloque' && data.message && footballeurProfile.deletion_requested && !footballeurProfile.deletion_revoked
            && !status.textContent.includes(data.message)) {
            status.textContent = status.textContent + ' ' + data.message;
        }
    } catch (e) { /* le message de base suffit */ }
}
// Fin raison d'attente de la suppression

// Début UI suppression
function updateDeletionUI() {
    const delBtn = document.getElementById('deleteAccountBtn');
    const revokeBtn = document.getElementById('revokeDeletionBtn');
    const status = document.getElementById('deletionStatus');
    if (footballeurProfile.deletion_requested && !footballeurProfile.deletion_revoked) {
        if(delBtn) delBtn.style.display = 'none';
        if(revokeBtn) revokeBtn.style.display = 'inline-flex';
        const reqDate = new Date(footballeurProfile.deletion_requested_at);
        const limitDate = new Date(reqDate.getTime() + 48*60*60*1000);
        if(status) status.textContent = `Demande en cours. Vous avez jusqu'au ${limitDate.toLocaleString()} pour révoquer.`;
        afficherBlocageSuppression(status);
    } else {
        if(delBtn) delBtn.style.display = 'inline-flex';
        if(revokeBtn) revokeBtn.style.display = 'none';
        if(status) status.textContent = '';
    }
}
// Fin UI suppression

// Début révocation suppression
async function revokeDeletion() {
    showLoader();
    const { error } = await supabaseClient
        .from('supabaseAuthPrive_profiles')
        .update({ deletion_revoked: true, deletion_requested: false })
        .eq('hubisoccer_id', footballeurProfile.hubisoccer_id);
    hideLoader();
    if (error) { showToast('Erreur: ' + error.message, 'error'); }
    else {
        showToast('Suppression annulée', 'success');
        footballeurProfile.deletion_requested = false;
        updateDeletionUI();
    }
}
// Fin révocation suppression

// Début téléphone secondaire (enregistré dans la zone privée du profil, visible de vous et de l'administration)
async function chargerSecondaryPhone() {
    try {
        const { data } = await supabaseClient.from('supabaseAuthPrive_profile_private').select('secondary_phone')
            .eq('hubisoccer_id', footballeurProfile.hubisoccer_id).maybeSingle();
        const champ = document.getElementById('secondary_phone');
        if (data && data.secondary_phone && champ && !champ.value) champ.value = data.secondary_phone;
    } catch (e) { /* le champ reste vide */ }
}
async function updateSecondaryPhone() {
    const champ = document.getElementById('secondary_phone');
    const tel = (champ.value || '').trim();
    const chiffres = tel.replace(/\D/g, '');
    if (!tel) { showToast('Saisissez un numéro de téléphone.', 'warning'); return; }
    if (!/^[+0-9 ().-]+$/.test(tel) || chiffres.length < 8 || chiffres.length > 15) {
        showToast('Numéro invalide : saisissez 8 à 15 chiffres, par exemple +229 01 23 45 67.', 'warning'); return;
    }
    showLoader();
    const { error } = await supabaseClient.from('supabaseAuthPrive_profiles')
        .update({ secondary_phone: tel }).eq('hubisoccer_id', footballeurProfile.hubisoccer_id);
    hideLoader();
    if (error) { showToast('Erreur : ' + error.message, 'error'); }
    else { showToast('Téléphone secondaire enregistré ✅', 'success'); }
}
// Fin téléphone secondaire

// Début appareils et historique des connexions
let toutesLesSessions = [];
let historiqueComplet = false;

function libelleAppareil(ua) {
    const u = String(ua || '');
    if (!u) return 'Appareil inconnu';
    const systeme = /iPhone|iPad|iPod/i.test(u) ? 'iPhone / iPad' : /Android/i.test(u) ? 'Android' : /Windows/i.test(u) ? 'Windows'
        : /Mac OS X|Macintosh/i.test(u) ? 'Mac' : /Linux/i.test(u) ? 'Linux' : 'Appareil';
    const nav = /Edg\//.test(u) ? 'Edge' : /OPR\/|Opera/i.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox'
        : /Chrome\/|CriOS/.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : '';
    return nav ? systeme + ' · ' + nav : systeme;
}
function formaterDate(d) {
    try { return new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return String(d || ''); }
}
function ligneSession(s, avecEtat) {
    const li = document.createElement('div');
    li.className = 'session-item' + (s.courante ? ' current' : '');
    const t = document.createElement('div');
    t.className = 'session-main';
    const nom = document.createElement('strong');
    nom.textContent = libelleAppareil(s.appareil);
    t.appendChild(nom);
    if (avecEtat && s.courante) {
        const b = document.createElement('span');
        b.className = 'session-badge';
        b.textContent = 'Cet appareil';
        t.appendChild(b);
    }
    const d = document.createElement('div');
    d.className = 'session-meta';
    d.textContent = (avecEtat ? 'Dernière activité : ' + formaterDate(s.actif_le) : 'Connexion : ' + formaterDate(s.cree_le)) + (s.ip ? ' · ' + s.ip : '');
    li.appendChild(t);
    li.appendChild(d);
    return li;
}
function dessinerSessions() {
    const zone = document.getElementById('sessionsList');
    const logs = document.getElementById('loginLogs');
    if (zone) {
        zone.textContent = '';
        if (!toutesLesSessions.length) {
            const p = document.createElement('p'); p.textContent = 'Aucune session active trouvée.'; zone.appendChild(p);
        } else {
            toutesLesSessions.slice().sort((a, b) => (b.courante ? 1 : 0) - (a.courante ? 1 : 0)).forEach(s => zone.appendChild(ligneSession(s, true)));
        }
    }
    if (logs) {
        logs.textContent = '';
        const titre = document.createElement('p'); titre.textContent = 'Dernières connexions :'; logs.appendChild(titre);
        const liste = historiqueComplet ? toutesLesSessions : toutesLesSessions.slice(0, 5);
        liste.forEach(s => logs.appendChild(ligneSession(s, false)));
        const note = document.createElement('p');
        note.className = 'info-note';
        note.textContent = 'Seules les connexions encore valides sont conservées.';
        logs.appendChild(note);
    }
    const btn = document.getElementById('viewAllLogsBtn');
    if (btn) {
        btn.textContent = historiqueComplet ? 'Réduire l\'historique' : 'Voir tout l\'historique';
        btn.style.display = toutesLesSessions.length > 5 ? '' : 'none';
    }
}
async function chargerSessions() {
    const zone = document.getElementById('sessionsList');
    try {
        const { data, error } = await supabaseClient.rpc('mes_sessions');
        if (error) throw error;
        toutesLesSessions = Array.isArray(data) ? data : [];
        dessinerSessions();
    } catch (e) {
        if (zone) { zone.textContent = ''; const p = document.createElement('p'); p.textContent = 'Impossible de charger vos sessions pour le moment.'; zone.appendChild(p); }
    }
}
function toggleAllLogs() { historiqueComplet = !historiqueComplet; dessinerSessions(); }
async function logoutOtherDevices() {
    if (!(await hubiConfirmer('Déconnecter tous vos autres appareils ? Vous resterez connecté sur celui-ci.', { titre: 'Déconnecter les autres appareils', ok: 'Déconnecter', danger: true }))) return;
    showLoader();
    const { error } = await supabaseClient.auth.signOut({ scope: 'others' });
    hideLoader();
    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    showToast('Les autres appareils ont été déconnectés ✅', 'success');
    chargerSessions();
}
// Fin appareils et historique des connexions

// Début demande d'effacement des données (traitée par le support)
async function requestDataErasure() {
    const sujet = 'Demande de suppression de données personnelles';
    const precision = await hubiDemander('Quelles données souhaitez-vous faire supprimer ? (facultatif)\nLe support vous répond après vérification. Pour tout supprimer d\'un coup, utilisez « Supprimer mon compte » plus bas.', { titre: 'Suppression de mes données', ok: 'Envoyer la demande', multiligne: true });
    if (precision === null) return;
    showLoader();
    const { data: existantes } = await supabaseClient.from('supabaseAuthPrive_footballeur_support').select('id')
        .eq('footballeur_id', footballeurProfile.hubisoccer_id).eq('sujet', sujet).neq('statut', 'resolu').limit(1);
    if (existantes && existantes.length) { hideLoader(); showToast('Une demande est déjà en cours de traitement par le support.', 'info'); return; }
    const { error } = await supabaseClient.from('supabaseAuthPrive_footballeur_support').insert([{
        footballeur_id: footballeurProfile.hubisoccer_id, sujet: sujet, categorie: 'Compte & Profil',
        message: 'Je demande la suppression de mes données personnelles.' + (precision.trim() ? '\n\nPrécisions : ' + precision.trim() : ''), statut: 'ouvert'
    }]);
    hideLoader();
    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    showToast('Demande envoyée au support. Vous recevrez une réponse dans la page Support.', 'success');
}
// Fin demande d'effacement des données

// Début initialisation
async function init() {
    const user = await checkSession(); if (!user) return;
    await loadProfile(); if (!footballeurProfile) return;

    document.getElementById('settingsForm').addEventListener('submit', saveSettings);
    document.getElementById('updateEmailBtn')?.addEventListener('click', updateEmail);
    document.getElementById('updatePasswordBtn')?.addEventListener('click', updatePassword);
    document.getElementById('updatePhoneBtn')?.addEventListener('click', updateSecondaryPhone);
    document.getElementById('logoutAllDevicesBtn')?.addEventListener('click', logoutOtherDevices);
    document.getElementById('viewAllLogsBtn')?.addEventListener('click', toggleAllLogs);
    document.getElementById('requestDataDeletionBtn')?.addEventListener('click', requestDataErasure);
    chargerSecondaryPhone();
    chargerSessions();
    document.getElementById('deleteAccountBtn')?.addEventListener('click', requestDeletion);
    document.getElementById('revokeDeletionBtn')?.addEventListener('click', revokeDeletion);
    document.getElementById('exportDataBtn')?.addEventListener('click', () => {
        const dataStr = JSON.stringify(footballeurProfile, null, 2);
        const blob = new Blob([dataStr], {type: 'application/json'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = `hubisoccer_${footballeurProfile.hubisoccer_id}.json`; a.click();
        URL.revokeObjectURL(url);
        showToast('Export généré', 'success');
    });
}
// Fin initialisation

document.addEventListener('DOMContentLoaded', init);

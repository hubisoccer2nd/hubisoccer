/* ============================================================
   HubISoccer -- gt-profile.js
   Page Mon Profil - Espace Gestionnaire de Tournoi
   Le profil commun (nom, ville, téléphone, date de naissance…) est dans
   supabaseAuthPrive_profiles ; ce qui est propre à l'organisateur
   (organisation, tournois, contacts, réseaux) est dans
   supabaseAuthPrive_gt_organizer_profiles.
   Sections "Etudes & Formations" et "Carriere & Metier" absentes
   (redondantes avec Mon CV Pro), pas de bouton "Certifier"
   (redondant avec Verification du Statut).
   ============================================================ */
'use strict';

/* ---------- 1. SUPABASE ---------- */
const SUPABASE_URL      = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;

const PROFILES_TABLE = 'supabaseAuthPrive_profiles';
const ORGANIZER_TABLE = 'supabaseAuthPrive_gt_organizer_profiles';

/* ---------- 2. ETAT GLOBAL ---------- */
let currentUser  = null;
let userProfile  = null;
let organizerProfile = null;

/* Champs texte / nombre de la fiche organisateur (id du champ = nom de la colonne) */
const ORG_TEXT   = ['organisation_name', 'organisation_type', 'function_title', 'legal_registration', 'venue_address', 'regions', 'public_email', 'whatsapp', 'website', 'facebook', 'instagram', 'tiktok', 'youtube'];
const ORG_NUMBER = ['years_experience', 'tournaments_organized', 'max_teams'];
const ORG_CHIPS  = ['disciplines', 'age_categories', 'game_formats'];
const ORG_URLS   = ['website', 'facebook', 'instagram', 'tiktok', 'youtube'];

/* ---------- 3. LISTE DE PAYS ---------- */
const PAYS_LISTE = [
    'Bénin','Togo','Ghana','Nigeria','Côte d\'Ivoire','Sénégal','Burkina Faso','Mali','Niger',
    'Guinée','Cameroun','Gabon','Congo','RD Congo','Maroc','Algérie','Tunisie','Égypte',
    'Afrique du Sud','Kenya','Éthiopie','France','Belgique','Suisse','Portugal','Espagne',
    'Italie','Allemagne','Royaume-Uni','États-Unis','Canada','Brésil','Qatar','Émirats Arabes Unis',
    'Arabie Saoudite','Turquie','Autre'
];

/* ---------- 4. LOADER ---------- */
function showLoader() { const l = document.getElementById('globalLoader'); if (l) { l.style.display = 'flex'; } }
function hideLoader() { const l = document.getElementById('globalLoader'); if (l) { l.style.display = 'none'; } }

/* ---------- 5. TOAST (duree 30 secondes) ---------- */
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

/* ---------- 6. SESSION ---------- */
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

/* ---------- 7. LISTES DEROULANTES ---------- */
function populerListesPays() {
    ['nationality', 'country'].forEach(function(id) {
        const select = document.getElementById(id);
        if (!select) { return; }
        PAYS_LISTE.forEach(function(pays) {
            const opt = document.createElement('option');
            opt.value = pays;
            opt.textContent = pays;
            select.appendChild(opt);
        });
    });
}

/* ---------- 8. CHARGEMENT PROFIL ---------- */
async function loadProfile() {
    showLoader();
    const { data, error } = await supabaseClient
        .from(PROFILES_TABLE)
        .select('*')
        .eq('auth_uuid', currentUser.id)
        .single();
    if (window.HubPrive && data) await HubPrive.complete(supabaseClient, data);
    if (!error && data) {
        const org = await supabaseClient.from(ORGANIZER_TABLE).select('*').eq('auth_uuid', currentUser.id).maybeSingle();
        organizerProfile = org.data || null;
    }
    hideLoader();
    if (error) {
        showToast('Erreur chargement du profil', 'error');
        return null;
    }
    userProfile = data;
    populateForm();
    updateDeletionUI();
    return userProfile;
}

function setField(id, valeur) { const el = document.getElementById(id); if (el) { el.value = (valeur === null || valeur === undefined) ? '' : valeur; } }
function getField(id) { const el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }

/* Choix multiples : la valeur est une liste séparée par des virgules */
function setChips(id, liste) {
    const valeurs = String(liste || '').split(',').map(function(v) { return v.trim(); }).filter(Boolean);
    document.querySelectorAll('#' + id + ' input').forEach(function(c) { c.checked = valeurs.indexOf(c.value) !== -1; });
}
function getChips(id) {
    return Array.prototype.map.call(document.querySelectorAll('#' + id + ' input:checked'), function(c) { return c.value; }).join(', ');
}

function populateForm() {
    const p = userProfile || {};
    const o = organizerProfile || {};
    setField('full_name', p.full_name);
    setField('pseudo', p.pseudo);
    setField('bio', p.bio);
    setField('city', p.city);
    setField('langues', p.langues);
    setField('phone', p.phone);
    setField('birth_date', p.birth_date);
    setField('nationality', p.nationality);
    setField('country', p.country);
    ORG_TEXT.forEach(function(id) { setField(id, o[id]); });
    ORG_NUMBER.forEach(function(id) { setField(id, o[id]); });
    ORG_CHIPS.forEach(function(id) { setChips(id, o[id]); });
    updateCompletion();
}

/* ---------- 8 bis. AVANCEMENT DU PROFIL ---------- */
const CHAMPS_SUIVIS = ['full_name', 'pseudo', 'bio', 'function_title', 'organisation_name', 'organisation_type', 'years_experience', 'tournaments_organized',
    'regions', 'max_teams', 'city', 'country', 'venue_address', 'phone', 'whatsapp', 'public_email', 'birth_date', 'nationality', 'langues'];
function calculerAvancement() {
    let remplis = CHAMPS_SUIVIS.filter(function(id) { return getField(id) !== ''; }).length;
    ORG_CHIPS.forEach(function(id) { if (getChips(id)) { remplis += 1; } });
    const total = CHAMPS_SUIVIS.length + ORG_CHIPS.length;
    const reseaux = ORG_URLS.some(function(id) { return getField(id) !== ''; }) ? 1 : 0;
    return Math.min(100, Math.round(((remplis + reseaux) / (total + 1)) * 100));
}
function updateCompletion() {
    const pct = calculerAvancement();
    const fill = document.getElementById('completionFill');
    const txt = document.getElementById('completionText');
    if (fill) { fill.style.width = pct + '%'; }
    if (txt) { txt.textContent = 'Profil complété à ' + pct + ' %'; }
    return pct;
}

/* ---------- 9. SAUVEGARDE ---------- */
function nombreOuNull(id, min, max, libelle) {
    const brut = getField(id);
    if (brut === '') { return { ok: true, valeur: null }; }
    const n = Number(brut);
    if (!Number.isInteger(n) || n < min || n > max) { return { ok: false, message: libelle + ' : entrez un nombre entier entre ' + min + ' et ' + max + '.' }; }
    return { ok: true, valeur: n };
}

async function saveProfile(e) {
    e.preventDefault();

    const fullName = getField('full_name');
    const phone = getField('phone');
    const birthDate = getField('birth_date');
    const country = getField('country');

    if (!fullName || !phone || !birthDate || !country) {
        showToast('Merci de remplir tous les champs obligatoires (nom, téléphone, date de naissance, pays).', 'warning');
        return;
    }

    // liens : adresses complètes en http(s) uniquement
    for (const id of ORG_URLS) {
        const v = getField(id);
        if (v && !/^https?:\/\/\S+$/i.test(v)) {
            showToast('Le lien « ' + (document.querySelector('label[for="' + id + '"]')?.textContent || id).trim() + ' » doit commencer par https://', 'warning');
            return;
        }
    }
    const mail = getField('public_email');
    if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
        showToast('L\'e-mail de contact n\'est pas valide.', 'warning');
        return;
    }
    const exp = nombreOuNull('years_experience', 0, 80, 'Années d\'expérience');
    const nb = nombreOuNull('tournaments_organized', 0, 100000, 'Nombre de tournois organisés');
    const eq = nombreOuNull('max_teams', 2, 1000, 'Nombre maximum d\'équipes');
    for (const r of [exp, nb, eq]) { if (!r.ok) { showToast(r.message, 'warning'); return; } }

    const updates = {
        full_name          : fullName,
        pseudo              : getField('pseudo') || null,
        bio                  : getField('bio') || null,
        city                  : getField('city') || null,
        langues                : getField('langues') || null,
        phone                    : phone,
        birth_date                 : birthDate,
        nationality                  : getField('nationality') || null,
        country                        : country,
        profile_completion               : calculerAvancement()
    };

    const organisateur = {
        hubisoccer_id : userProfile.hubisoccer_id,
        auth_uuid     : currentUser.id,
        years_experience      : exp.valeur,
        tournaments_organized  : nb.valeur,
        max_teams               : eq.valeur
    };
    ORG_TEXT.forEach(function(id) { organisateur[id] = getField(id) || null; });
    ORG_CHIPS.forEach(function(id) { organisateur[id] = getChips(id) || null; });

    const bouton = document.getElementById('saveBtn');
    if (bouton) { bouton.disabled = true; }
    showLoader();
    const r1 = await supabaseClient
        .from(PROFILES_TABLE)
        .update(updates)
        .eq('hubisoccer_id', userProfile.hubisoccer_id);
    let r2 = { error: null };
    if (!r1.error) {
        r2 = await supabaseClient.from(ORGANIZER_TABLE).upsert(organisateur, { onConflict: 'hubisoccer_id' });
    }
    hideLoader();
    if (bouton) { bouton.disabled = false; }

    if (r1.error) { showToast('Erreur : ' + r1.error.message, 'error'); return; }
    if (r2.error) { showToast('Profil enregistré, mais les informations d\'organisation n\'ont pas pu l\'être : ' + r2.error.message, 'error'); return; }
    showToast('Profil mis à jour. ✅', 'success');
    Object.assign(userProfile, updates);
    organizerProfile = organisateur;
    updateCompletion();
}

/* ---------- 10. SUPPRESSION DE COMPTE ---------- */
function updateDeletionUI() {
    const delBtn = document.getElementById('deleteAccountBtn');
    const revokeBtn = document.getElementById('revokeDeletionBtn');
    const status = document.getElementById('deletionStatus');
    if (!userProfile) { return; }

    if (userProfile.deletion_requested && !userProfile.deletion_revoked) {
        if (delBtn) { delBtn.style.display = 'none'; }
        if (revokeBtn) { revokeBtn.style.display = 'inline-flex'; }
        if (status && userProfile.deletion_requested_at) {
            const reqDate = new Date(userProfile.deletion_requested_at);
            const limitDate = new Date(reqDate.getTime() + 48 * 60 * 60 * 1000);
            status.textContent = 'Demande en cours. Vous avez jusqu\'au ' + limitDate.toLocaleString('fr-FR') + ' pour révoquer.';
        }
    } else {
        if (delBtn) { delBtn.style.display = 'inline-flex'; }
        if (revokeBtn) { revokeBtn.style.display = 'none'; }
        if (status) { status.textContent = ''; }
    }
}

function ouvrirModaleSuppression() {
    const modal = document.getElementById('deleteModal');
    if (modal) { modal.style.display = 'flex'; }
}
function fermerModaleSuppression() {
    const modal = document.getElementById('deleteModal');
    if (modal) { modal.style.display = 'none'; }
}

async function confirmerSuppression() {
    const raison = (document.getElementById('deletionReason')?.value || '').trim();
    showLoader();
    const { error } = await supabaseClient
        .from(PROFILES_TABLE)
        .update({
            deletion_requested     : true,
            deletion_requested_at   : new Date().toISOString(),
            deletion_revoked         : false,
            deletion_reason           : raison || null
        })
        .eq('hubisoccer_id', userProfile.hubisoccer_id);
    hideLoader();

    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    userProfile.deletion_requested = true;
    userProfile.deletion_requested_at = new Date().toISOString();
    userProfile.deletion_revoked = false;
    fermerModaleSuppression();
    updateDeletionUI();
    showToast('Suppression demandée. Vous avez 48h pour l\'annuler.', 'warning');
}

async function revokeDeletion() {
    showLoader();
    const { error } = await supabaseClient
        .from(PROFILES_TABLE)
        .update({ deletion_revoked: true, deletion_requested: false })
        .eq('hubisoccer_id', userProfile.hubisoccer_id);
    hideLoader();

    if (error) { showToast('Erreur : ' + error.message, 'error'); return; }
    userProfile.deletion_requested = false;
    userProfile.deletion_revoked = true;
    updateDeletionUI();
    showToast('Suppression annulée.', 'success');
}

/* ---------- 11. INIT ---------- */
document.addEventListener('DOMContentLoaded', async function() {
    const user = await checkSession();
    if (!user) { return; }

    populerListesPays();
    await loadProfile();
    if (!userProfile) { return; }

    document.getElementById('profileForm')?.addEventListener('submit', saveProfile);
    document.getElementById('profileForm')?.addEventListener('input', updateCompletion);
    document.getElementById('profileForm')?.addEventListener('change', updateCompletion);
    document.getElementById('deleteAccountBtn')?.addEventListener('click', ouvrirModaleSuppression);
    document.getElementById('closeDeleteModal')?.addEventListener('click', fermerModaleSuppression);
    document.getElementById('cancelDeleteBtn')?.addEventListener('click', fermerModaleSuppression);
    document.getElementById('confirmDeleteBtn')?.addEventListener('click', confirmerSuppression);
    document.getElementById('revokeDeletionBtn')?.addEventListener('click', revokeDeletion);
});

/* ============================================================
   HubISoccer — demande-carte.js
   Système Gestion Tournois — Ma carte de tournoi
   ------------------------------------------------------------
   Corrections appliquees :
   - Tables migrees vers supabaseAuthPrive_gt_*.
   - La carte n'etait JAMAIS enregistree cote serveur -- seulement
     dans le localStorage du navigateur. Aucun organisateur
     n'aurait jamais pu voir une demande. Ajoutee une vraie
     insertion dans supabaseAuthPrive_gt_cartes (table dediee,
     voir demande-carte-table.sql), le localStorage reste comme
     cache local pratique mais n'est plus la seule source.
   - Photo et logo du club etaient stockes en base64 en memoire,
     jamais vraiment televerses. Convertis en vrais televersements
     Supabase Storage (bucket gt-cartes-photos), coherent avec
     le reste de la plateforme.
   - Routage dynamique profil/parametres + niveaux de sidebar.
   ============================================================ */
'use strict';

// ═══════════════════════════════════════════════════════════
// 1. CONFIGURATION SUPABASE
// ═══════════════════════════════════════════════════════════
const SUPABASE_URL = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;

// ═══════════════════════════════════════════════════════════
// 2. TABLES
// ═══════════════════════════════════════════════════════════
const TBL_CARTES     = 'supabaseAuthPrive_gt_cartes';
const TBL_PROFILES     = 'supabaseAuthPrive_profiles';
const PHOTO_BUCKET        = 'gt-cartes-photos';

// ═══════════════════════════════════════════════════════════
// 3. TABLE DE ROUTAGE PROFIL / PARAMETRES PAR ROLE
// ═══════════════════════════════════════════════════════════
const ROLE_PROFILE_ROUTES = {
    FOOT:   { profile: '../../footballeur/profile-edit/foot-profile.html',       settings: '../../footballeur/settings/foot-settings.html' },
    COACH:  { profile: '../../coach/profile-edit/coach-profile.html',            settings: '../../coach/settings/coach-settings.html' },
    ACAD:   { profile: '../../academie/profile-edit/academie-profile.html',      settings: '../../academie/settings/academie-settings.html' },
    AGENT:  { profile: '../../agent/profile-edit/agent-profile.html',            settings: '../../agent/settings/agent-settings.html' },
    PARRAIN:{ profile: '../../parrain/profile-edit/parrain-profile.html',        settings: '../../parrain/settings/parrain-settings.html' },
    MEDIC:  { profile: '../../staff_medical/profile-edit/staff-profile.html',    settings: '../../staff_medical/settings/staff-settings.html' },
    ARBIT:  { profile: '../../corps_arbitral/profile-edit/arbitre-profile.html', settings: '../../corps_arbitral/settings/arbitre-settings.html' },
    TOURN:  { profile: '../../gestionnaire_tournoi/profile-edit/gt-profile.html', settings: '../../gestionnaire_tournoi/settings/gt-settings.html' }
};
const GESTIONNAIRE_ROLE_CODES = ['TOURN'];
const CATEGORY_LABELS = {
    public_show: 'Public Show You',
    public_detection: 'Détection HubISoccer',
    private_hubisoccer: 'Privé HubISoccer',
    private_simple: 'Privé Simple'
};

// ═══════════════════════════════════════════════════════════
// 4. ÉTAT GLOBAL
// ═══════════════════════════════════════════════════════════
let currentUser = null;
let userProfile = null;
let ownerSignatureData = null;
let signaturePad = null;
let clubLogoFile = null;
let photoFile = null;
let clubLogoPreviewUrl = null;
let photoPreviewUrl = null;

// ═══════════════════════════════════════════════════════════
// 5. LOADER
// ═══════════════════════════════════════════════════════════
function showLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'flex'; }
function hideLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'none'; }

// ═══════════════════════════════════════════════════════════
// 6. TOAST (30 secondes)
// ═══════════════════════════════════════════════════════════
function showToast(message, type, duration) {
    if (!type) type = 'info';
    if (!duration) duration = 20000;
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    const toast = document.createElement('div');
    toast.className = 'toast ' + type;
    toast.innerHTML = '<div class="toast-icon"><i class="fas ' + (icons[type] || icons.info) + '"></i></div>' +
                      '<div class="toast-content">' + message + '</div>' +
                      '<button class="toast-close"><i class="fas fa-times"></i></button>';
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', function() {
        toast.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(function() { if (toast.parentNode) toast.remove(); }, 300);
    });
    setTimeout(function() {
        if (toast.parentNode) {
            toast.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(function() { if (toast.parentNode) toast.remove(); }, 300);
        }
    }, duration);
}

// ═══════════════════════════════════════════════════════════
// 7. UTILITAIRES
// ═══════════════════════════════════════════════════════════
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>]/g, function(m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[m]; });
}
function getInitials(name) {
    if (!name) return '?';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name[0].toUpperCase();
}

// ═══════════════════════════════════════════════════════════
// 8. SESSION
// ═══════════════════════════════════════════════════════════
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

// ═══════════════════════════════════════════════════════════
// 9. CHARGEMENT DU PROFIL
// ═══════════════════════════════════════════════════════════
async function loadProfile() {
    showLoader();
    const { data, error } = await supabaseClient
        .from(TBL_PROFILES)
        .select('*')
        .eq('auth_uuid', currentUser.id)
        .single();
    hideLoader();
    if (error || !data) {
        showToast('Erreur chargement du profil', 'error');
        return null;
    }
    userProfile = data;
    updateNavbarUI();
    applyRoleTier();
    return userProfile;
}

function applyRoleTier() {
    const isGestionnaire = GESTIONNAIRE_ROLE_CODES.indexOf(userProfile.role_code) !== -1;
    if (!isGestionnaire) {
        document.querySelectorAll('[data-tier="gestionnaire"]').forEach(function(el) { el.style.display = 'none'; });
    }
}

function applyProfileRouting() {
    const routes = ROLE_PROFILE_ROUTES[userProfile.role_code];
    const profileLink = document.getElementById('profileLink');
    const settingsLink = document.getElementById('settingsLink');
    if (routes) {
        if (profileLink) profileLink.href = routes.profile;
        if (settingsLink) settingsLink.href = routes.settings;
    } else {
        if (profileLink) profileLink.style.display = 'none';
        if (settingsLink) settingsLink.style.display = 'none';
    }
}

// ═══════════════════════════════════════════════════════════
// 10. MISE À JOUR DE LA NAVBAR
// ═══════════════════════════════════════════════════════════
function updateNavbarUI() {
    if (!userProfile) return;
    const userName = document.getElementById('userName');
    const userAvatar = document.getElementById('userAvatar');
    const userInitials = document.getElementById('userAvatarInitials');
    if (userName) userName.textContent = userProfile.full_name || userProfile.display_name || 'Utilisateur';
    const avatarUrl = userProfile.avatar_url;
    if (avatarUrl && avatarUrl !== '') {
        if (userAvatar) { userAvatar.src = avatarUrl; userAvatar.style.display = 'block'; }
        if (userInitials) userInitials.style.display = 'none';
    } else {
        const initials = getInitials(userProfile.full_name || userProfile.display_name || 'U');
        if (userInitials) { userInitials.textContent = initials; userInitials.style.display = 'flex'; }
        if (userAvatar) userAvatar.style.display = 'none';
    }
    applyProfileRouting();
}

// ═══════════════════════════════════════════════════════════
// 11. GESTION DES FICHIERS (aperçu local + fichier réel conservé)
// ═══════════════════════════════════════════════════════════
function handleFileSelect(fileInput, previewDiv, onSelected) {
    const file = fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        previewDiv.innerHTML = '<img src="' + e.target.result + '" style="max-width:100px;">';
    };
    reader.readAsDataURL(file);
    if (onSelected) onSelected(file);
}

// ═══════════════════════════════════════════════════════════
// 12. SIGNATURE
// ═══════════════════════════════════════════════════════════
function openSignatureModal() {
    document.getElementById('signatureModalTitle').innerHTML = '<i class="fas fa-pen"></i> Signature du titulaire';
    document.getElementById('signatureModal').style.display = 'flex';
    const canvas = document.getElementById('signatureCanvas');
    // Le cadre est agrandi et calé sur l'affichage par assets/signature-confort.js ; sans lui, on retombe sur la taille affichée.
    if (!window.HubiSignature) {
        canvas.width = canvas.offsetWidth || 400;
        canvas.height = canvas.offsetHeight || 200;
    }
    if (signaturePad) signaturePad.clear();
    else signaturePad = new SignaturePad(canvas, { backgroundColor: 'white', penColor: '#551B8C' });
}
function closeSignatureModal() { document.getElementById('signatureModal').style.display = 'none'; }

// ═══════════════════════════════════════════════════════════
// 13. TÉLÉVERSEMENT RÉEL (photo + logo)
// ═══════════════════════════════════════════════════════════
async function uploadCardImage(file, label) {
    const ext = file.name.split('.').pop();
    const path = currentUser.id + '/' + label + '_' + Date.now() + '.' + ext;
    const { error } = await supabaseClient.storage.from(PHOTO_BUCKET).upload(path, file, { upsert: true });
    if (error) throw error;
    const { data } = supabaseClient.storage.from(PHOTO_BUCKET).getPublicUrl(path);
    return data.publicUrl;
}

// ═══════════════════════════════════════════════════════════
// 14. GÉNÉRATION DE LA CARTE
// ═══════════════════════════════════════════════════════════
function generateTrackingCode() {
    return 'HUB-' + Math.random().toString(36).substring(2, 10).toUpperCase();
}

async function generateCard() {
    const fullName = document.getElementById('fullName').value.trim();
    const birthDate = document.getElementById('birthDate').value;
    const nationality = document.getElementById('nationality').value.trim();
    const country = document.getElementById('country').value.trim();
    const club = document.getElementById('club').value.trim();
    const tournamentName = document.getElementById('tournamentName').value.trim();
    const countryCode = document.getElementById('countryCode').value.trim().toUpperCase();
    const acceptRules = document.getElementById('acceptRules').checked;

    if (tournoiAChoisir && !selectedTournamentId) {
        showToast('Choisissez le tournoi pour lequel vous demandez cette carte (ou « Autre tournoi hors plateforme »).', 'error');
        const st = document.getElementById('tournamentSelect'); if (st) { st.focus(); st.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return;
    }
    if (!fullName || !birthDate || !nationality || !country || !acceptRules || !photoFile) {
        showToast('Veuillez remplir tous les champs obligatoires, accepter le règlement et charger une photo.', 'error');
        return;
    }
    if (!ownerSignatureData) {
        showToast('Veuillez signer la carte.', 'error');
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const category = urlParams.get('type');
    const categoryLabel = CATEGORY_LABELS[category] || category;

    const trackingCode = generateTrackingCode();
    const issueDate = new Date();
    const expiryDate = new Date();
    expiryDate.setFullYear(expiryDate.getFullYear() + 1);
    const deliveryPlace = 'Cotonou, Bénin';

    showLoader();

    // Televersement reel des images (remplace le base64-seulement du fichier source)
    let photoUrl = null, clubLogoUrl = null;
    try {
        photoUrl = await uploadCardImage(photoFile, 'photo');
        if (clubLogoFile) clubLogoUrl = await uploadCardImage(clubLogoFile, 'logo');
    } catch (err) {
        hideLoader();
        showToast('Erreur envoi des images : ' + err.message, 'error');
        return;
    }

    // Enregistrement reel en base -- absent du fichier source, qui ne
    // stockait la carte que dans le localStorage du navigateur
    const { data: carteCreee, error: insertError } = await supabaseClient.from(TBL_CARTES).insert([{
        user_id: currentUser.id,
        tracking_code: trackingCode,
        category: category,
        full_name: fullName,
        birth_date: birthDate,
        nationality: nationality,
        country: country,
        country_code: countryCode || 'bj',
        club: club || null,
        tournament_name: tournamentName || null,
        photo_url: photoUrl,
        club_logo_url: clubLogoUrl,
        tournament_id: selectedTournamentId || null,
        owner_signature: ownerSignatureData,
        issue_date: issueDate.toISOString().split('T')[0],
        expiry_date: expiryDate.toISOString().split('T')[0],
        delivery_place: deliveryPlace
    }]).select('*').single();

    hideLoader();

    if (insertError) {
        showToast('Erreur lors de l\'enregistrement : ' + insertError.message, 'error');
        return;
    }

    // Cache local pratique (facultatif, la base est desormais la source de verite)
    try {
        localStorage.setItem('pendingCard_' + trackingCode, JSON.stringify({ trackingCode, fullName, category }));
    } catch (e) { /* localStorage indisponible : sans consequence, la carte est deja en base */ }

    renderCardPreview(carteCreee || {
        tracking_code: trackingCode, category: category, full_name: fullName, birth_date: birthDate, nationality: nationality, country: country,
        country_code: countryCode || 'bj', club: club, tournament_name: tournamentName, photo_url: photoUrl, club_logo_url: clubLogoUrl,
        owner_signature: ownerSignatureData, issue_date: issueDate.toISOString().split('T')[0], expiry_date: expiryDate.toISOString().split('T')[0],
        delivery_place: deliveryPlace, statut: 'en_attente'
    });
    chargerMesCartes();

    showToast('Demande envoyée : l\'administration va vérifier et signer votre carte avant que vous puissiez l\'imprimer.', 'success');
}

function renderCardPreview(row) {
    derniereCarte = HubiCartes.cfgCarte(row);
    const et = HubiCartes.etatValidation('carte', row.statut, row.motif_refus);
    const label = CATEGORY_LABELS[row.category] || row.category || '';
    derniereCarteInfo = { titre: 'Carte de tournoi — ' + label, sous: row.full_name + (row.tournament_name ? ' · ' + row.tournament_name : ''), fichier: HubiCartes.nomFichier('carte', row.full_name), message: et.message };
    HubiCartes.apercu(document.getElementById('cardPreview'), derniereCarte, derniereCarteInfo);
    const titre = document.getElementById('cardPreviewTitre');
    if (titre) titre.innerHTML = row.statut === 'validee' ? '<i class="fas fa-check-circle"></i> Votre carte est validée' : '<i class="fas fa-hourglass-half"></i> Votre demande de carte';
    document.getElementById('cardPreviewSection').style.display = 'block';
    document.getElementById('formSection').style.display = 'none';
    try { document.getElementById('cardPreviewSection').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* sans conséquence */ }
}

let derniereCarte = null, derniereCarteInfo = null;
let selectedTournamentId = null;   // tournoi de la plateforme choisi dans la liste (sinon : nom libre)
let tournoiAChoisir = false;       // le membre est inscrit à plusieurs tournois : il doit en choisir un (ou « autre »)
function separerNomComplet(t) { return HubiCartes.separerNom(t); }

// ═══════════════════════════════════════════════════════════
// 14 bis. MES DEMANDES DE CARTE (état de validation)
// ═══════════════════════════════════════════════════════════
let mesCartes = [];
function badgeStatut(statut) {
    const t = { en_attente: ['En attente de validation', 'att'], president: ['Attend la signature du président', 'att'], validee: ['Validée — imprimable', 'ok'], refusee: ['Refusée', 'bad'] }[statut] || ['En attente', 'att'];
    return '<span class="mc-badge mc-' + t[1] + '">' + t[0] + '</span>';
}
async function chargerMesCartes() {
    const zone = document.getElementById('mesCartes'), section = document.getElementById('mesCartesSection');
    if (!zone || !currentUser) return;
    const { data, error } = await supabaseClient.from(TBL_CARTES).select('*').eq('user_id', currentUser.id).order('created_at', { ascending: false });
    if (error || !data || !data.length) { if (section) section.style.display = 'none'; mesCartes = []; return; }
    mesCartes = data;
    section.style.display = 'block';
    zone.innerHTML = data.map(function(c) {
        return '<div class="mc-ligne"><div class="mc-info"><strong>' + escapeHtml(CATEGORY_LABELS[c.category] || c.category || '') + '</strong>' +
            '<small>' + escapeHtml(c.tournament_name || 'Sans nom de tournoi') + ' · ' + escapeHtml(HubiCartes.dateFr(String(c.created_at).slice(0, 10))) + ' · ' + escapeHtml(c.tracking_code || '') + '</small>' +
            (c.statut === 'refusee' && c.motif_refus ? '<small class="mc-motif">Motif : ' + escapeHtml(c.motif_refus) + '</small>' : '') + '</div>' +
            badgeStatut(c.statut) + '<button type="button" class="btn-secondary mc-voir" data-id="' + escapeHtml(c.id) + '"><i class="fas fa-eye"></i> ' + (c.statut === 'validee' ? 'Ma carte' : 'Voir') + '</button></div>';
    }).join('');
}
// ═══════════════════════════════════════════════════════════
// MES TOURNOIS : la carte est liée au tournoi choisi ; elle porte alors la signature de son organisateur
// ═══════════════════════════════════════════════════════════
async function chargerMesTournois() {
    const sel = document.getElementById('tournamentSelect'), nom = document.getElementById('tournamentName'), aide = document.getElementById('tournamentHelp');
    if (!sel || !currentUser) return;
    function libre(texte) {
        selectedTournamentId = null;
        if (nom) { nom.readOnly = false; nom.style.opacity = ''; }
        if (aide) aide.textContent = texte || 'Tournoi hors plateforme : l\'administration signera pour l\'organisateur.';
    }
    // Les tournois où le membre est inscrit (une inscription refusée ne compte pas).
    let tournois = [];
    try {
        const r1 = await supabaseClient.from('supabaseAuthPrive_gt_participants').select('tournament_id, status').eq('user_id', currentUser.id);
        const ids = [...new Set(((r1 && r1.data) || []).filter(function(x) { return x.status !== 'rejected'; }).map(function(x) { return x.tournament_id; }).filter(Boolean))];
        if (ids.length) {
            const r2 = await supabaseClient.from('supabaseAuthPrive_gt_tournaments').select('id, name').in('id', ids).order('name');
            tournois = ((r2 && r2.data) || []).filter(function(t) { return ids.indexOf(t.id) !== -1; });
        }
    } catch (e) { tournois = []; }
    // Un seul tournoi : il est choisi d'office. Plusieurs : le membre doit choisir (sinon la carte ne saurait pas quel organisateur signe).
    tournoiAChoisir = tournois.length > 1;
    sel.innerHTML = tournois.length === 0
        ? '<option value="autre">Aucun tournoi inscrit : saisissez le nom ci-dessous</option>'
        : (tournois.length > 1 ? '<option value="">— Choisissez votre tournoi —</option>' : '') +
          tournois.map(function(t) { return '<option value="' + Number(t.id) + '">' + escapeHtml(t.name) + '</option>'; }).join('') +
          '<option value="autre">Autre tournoi hors plateforme (saisir le nom ci-dessous)</option>';
    sel.onchange = function() {
        const id = Number(sel.value) || 0, t = tournois.filter(function(x) { return x.id === id; })[0];
        if (!t) {
            if (sel.value === '') { tournoiAChoisir = tournois.length > 1; libre('Choisissez le tournoi pour lequel vous demandez cette carte.'); if (nom) nom.value = ''; }
            else { tournoiAChoisir = false; libre(); }
            return;
        }
        tournoiAChoisir = false;
        selectedTournamentId = t.id;
        if (nom) { nom.value = t.name; nom.readOnly = true; nom.style.opacity = '.75'; }
        if (aide) aide.textContent = 'Votre carte portera la signature de l\'organisateur de ce tournoi, puis celle de la plateforme.';
    };
    const voulu = Number(new URLSearchParams(window.location.search).get('tournament_id')) || 0;
    if (voulu && tournois.some(function(x) { return x.id === voulu; })) { sel.value = String(voulu); sel.onchange(); }
    else if (tournois.length === 1) { sel.value = String(tournois[0].id); sel.onchange(); }
    else sel.onchange();
}

// Le club d'origine (et son logo) sont connus depuis l'inscription ; sans club, c'est le logo de la plateforme.
function preremplirOrigine() {
    if (!userProfile) return;
    const club = document.getElementById('club');
    const nomClub = userProfile.origine_club_nom || '';
    if (club && !club.value && nomClub) club.value = nomClub;
    const zone = document.getElementById('clubLogoPreview');
    if (!zone) return;
    const logo = /^https:\/\//i.test(userProfile.origine_club_logo_url || '') ? userProfile.origine_club_logo_url : '';
    zone.innerHTML = '';
    const img = document.createElement('img');
    img.style.cssText = 'max-width:64px;max-height:64px;border-radius:50%;background:#fff;padding:3px;box-shadow:0 0 0 2px #FFCC00';
    img.alt = logo ? 'Logo du club' : 'HubISoccer';
    img.src = logo || '../../../img/logo-carte.webp';
    const note = document.createElement('small');
    note.style.cssText = 'display:block;margin-top:4px;opacity:.8';
    note.textContent = logo ? 'Logo de votre club d\'origine, ajouté automatiquement. Vous pouvez le remplacer.' : 'Pas de club d\'origine : le logo HubISoccer sera utilisé. Vous pouvez en choisir un autre.';
    zone.appendChild(img); zone.appendChild(note);
}
function formatDateCarte(v) {
    // « 2006-03-14 » (champ date) → « 14/03/2006 » ; une valeur déjà mise en forme est conservée
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v || '');
}

// ═══════════════════════════════════════════════════════════
// 15. UI : SIDEBAR, MENU, DÉCONNEXION
// ═══════════════════════════════════════════════════════════
function initUserMenu() {
    const userMenu = document.getElementById('userMenu');
    const dropdown = document.getElementById('userDropdown');
    if (!userMenu || !dropdown) return;
    userMenu.addEventListener('click', function(e) { e.stopPropagation(); dropdown.classList.toggle('show'); });
    document.addEventListener('click', function() { dropdown.classList.remove('show'); });
}

function initSidebar() {
    const sidebar = document.getElementById('leftSidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const menuBtn = document.getElementById('menuToggle');
    const closeBtn = document.getElementById('closeLeftSidebar');
    function openSidebar() { if (sidebar) sidebar.classList.add('active'); if (overlay) overlay.classList.add('active'); document.body.style.overflow = 'hidden'; }
    function closeSidebar() { if (sidebar) sidebar.classList.remove('active'); if (overlay) overlay.classList.remove('active'); document.body.style.overflow = ''; }
    if (menuBtn) menuBtn.addEventListener('click', openSidebar);
    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
    if (overlay) overlay.addEventListener('click', closeSidebar);
    let sx = 0, sy = 0;
    document.addEventListener('touchstart', function(e) { sx = e.changedTouches[0].screenX; sy = e.changedTouches[0].screenY; }, { passive: true });
    document.addEventListener('touchend', function(e) {
        const dx = e.changedTouches[0].screenX - sx, dy = e.changedTouches[0].screenY - sy;
        if (Math.abs(dx) <= Math.abs(dy) || Math.abs(dx) < 55) return;
        if (e.cancelable) e.preventDefault();
        if (dx > 0 && sx < 40) openSidebar(); else if (dx < 0) closeSidebar();
    }, { passive: false });
}

function initLogout() {
    document.querySelectorAll('#logoutLink, #logoutLinkSidebar').forEach(function(link) {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            supabaseClient.auth.signOut().then(function() { window.location.href = '../../../index.html'; });
        });
    });
}

// ═══════════════════════════════════════════════════════════
// 16. INITIALISATION
// ═══════════════════════════════════════════════════════════
document.addEventListener('DOMContentLoaded', async function() {
    const user = await checkSession();
    if (!user) return;

    await loadProfile();
    if (!userProfile) return;

    initUserMenu();
    initSidebar();
    initLogout();

    document.getElementById('langSelect')?.addEventListener('change', function(e) {
        showToast('Langue : ' + e.target.options[e.target.selectedIndex].text, 'info');
    });
    document.getElementById('backBtn')?.addEventListener('click', function() { window.history.back(); });

    const urlParams = new URLSearchParams(window.location.search);
    const category = urlParams.get('type');
    if (!category || !CATEGORY_LABELS[category]) {
        showToast('Catégorie invalide, retour à la page de choix.', 'error');
        setTimeout(function() { window.location.href = 'carte-de-tournoi-choix.html'; }, 2000);
        return;
    }
    document.getElementById('categoryDisplay').value = CATEGORY_LABELS[category];
    document.getElementById('categoryLabel').textContent = CATEGORY_LABELS[category];

    document.getElementById('clubLogoBtn')?.addEventListener('click', function() { document.getElementById('clubLogoFile').click(); });
    document.getElementById('photoBtn')?.addEventListener('click', function() { document.getElementById('photoFile').click(); });

    document.getElementById('clubLogoFile')?.addEventListener('change', function() {
        handleFileSelect(this, document.getElementById('clubLogoPreview'), function(file) { clubLogoFile = file; });
    });
    document.getElementById('photoFile')?.addEventListener('change', function() {
        handleFileSelect(this, document.getElementById('photoPreview'), function(file) { photoFile = file; });
    });

    document.getElementById('ownerSignaturePreview')?.addEventListener('click', openSignatureModal);
    document.getElementById('clearSignatureBtn')?.addEventListener('click', function() { if (signaturePad) signaturePad.clear(); });
    document.getElementById('saveSignatureBtn')?.addEventListener('click', function() {
        if (!signaturePad || signaturePad.isEmpty()) { showToast('Veuillez signer.', 'warning'); return; }
        ownerSignatureData = signaturePad.toDataURL();
        // L'aperçu est un confort : même s'il échoue, la signature est gardée et la fenêtre se ferme.
        try {
            const apercu = document.getElementById('ownerSignaturePreview');
            if (apercu) apercu.innerHTML = '<img src="' + ownerSignatureData + '" alt="Signature" style="max-height:60px;">';
        } catch (err) { console.warn('Aperçu de la signature :', err); }
        closeSignatureModal();
    });
    window.closeSignatureModal = closeSignatureModal;

    document.getElementById('generateCardBtn')?.addEventListener('click', generateCard);

    // « Imprimer » et « PDF » : bloqués par HubiCartes tant que l'administration n'a pas validé et signé la carte
    HubiCartes.brancher(document.getElementById('cardPreview'), document.getElementById('printCardBtn'), document.getElementById('pdfCardBtn'));
    preremplirOrigine();
    chargerMesTournois();
    chargerMesCartes();
    document.getElementById('mesCartes')?.addEventListener('click', function(ev) {
        const b = ev.target.closest('.mc-voir'); if (!b) return;
        const c = mesCartes.filter(function(x) { return String(x.id) === b.getAttribute('data-id'); })[0];
        if (c) renderCardPreview(c);
    });

    document.getElementById('editCardBtn')?.addEventListener('click', function() {
        document.getElementById('cardPreviewSection').style.display = 'none';
        document.getElementById('formSection').style.display = 'block';
    });

    document.getElementById('resetFormBtn')?.addEventListener('click', function() {
        document.getElementById('carteForm').reset();
        ownerSignatureData = null;
        photoFile = null;
        clubLogoFile = null;
        document.getElementById('ownerSignaturePreview').innerHTML = '<i class="fas fa-pen"></i> Cliquez pour signer';
        document.getElementById('photoPreview').innerHTML = '';
        document.getElementById('categoryDisplay').value = CATEGORY_LABELS[category];
        preremplirOrigine();
        chargerMesTournois();
        document.getElementById('cardPreviewSection').style.display = 'none';
        document.getElementById('formSection').style.display = 'block';
    });
});

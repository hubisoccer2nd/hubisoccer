/* DEBUT : clubs/fiche-club.js */
// ========== FICHE-CLUB.JS – VERSION FINALE ==========
// ========== DÉBUT : CONFIGURATION SUPABASE ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// ========== FIN : CONFIGURATION SUPABASE ==========

// ========== DÉBUT : VARIABLES GLOBALES ==========
let currentClub = null;
let uploadedPhotoUrl = null;
let formModified = false;
// ========== FIN : VARIABLES GLOBALES ==========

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

function getInitiales(nom) {
    if (!nom) return '??';
    return nom
        .split(' ')
        .map(mot => mot.charAt(0).toUpperCase())
        .slice(0, 2)
        .join('');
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
    toast.className = `toast ${type}`;
    toast.innerHTML = `<div class="toast-icon"><i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle'}"></i></div><div class="toast-content">${escapeHtml(message)}</div><button class="toast-close"><i class="fas fa-times"></i></button>`;
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', () => {
        toast.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(() => toast.remove(), 300);
    });
    setTimeout(() => {
        if (toast.parentNode) {
            toast.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(() => toast.remove(), 300);
        }
    }, duration);
}

function showLoader() { document.getElementById('globalLoader').style.display = 'flex'; }
function hideLoader() { document.getElementById('globalLoader').style.display = 'none'; }

function generateLogin(nom) {
    const base = nom.toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 8);
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return base + random;
}

function generatePassword() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%';
    let pwd = '';
    for (let i = 0; i < 10; i++) pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    return pwd;
}

// ========== DEBUT : POSE DU MOT DE PASSE A L'INSCRIPTION ==========
// Cette page est une inscription LIBRE : c'est le visiteur lui-meme
// qui cree son compte. definir_mot_de_passe() ne peut donc pas
// servir, elle est reservee aux administrateurs declares.
//
// poser_mot_de_passe_initial() est ouverte a tous, mais elle ne
// peut remplir qu'une case VIDE : elle n'ecrase JAMAIS un mot de
// passe existant. Sans ce verrou, la cle anon — publique par
// nature — suffirait a poser un nouveau mot de passe sur un compte
// deja valide et a en prendre le controle.
//
// Avant, le mot de passe etait « hache » avec btoa(), un encodage
// reversible : la colonne contenait l'equivalent du mot de passe en
// clair, et la table est lisible avec la cle anon.
async function poserMotDePasseInitial(espace, identifiant, motDePasse) {
    const { data, error } = await supabasePublic.rpc('poser_mot_de_passe_initial', {
        p_espace: espace,
        p_id: String(identifiant),
        p_mot_de_passe: motDePasse
    });
    if (error) {
        console.error('poser_mot_de_passe_initial', error);
        return { ok: false, motif: error.message };
    }
    // ATTENTION : un echec renvoie { ok: false }, et cet objet est
    // VRAI en JavaScript. Tester « !data » ne suffit pas.
    if (!data || data.ok !== true) {
        return { ok: false, motif: (data && data.motif) || 'refus' };
    }
    return { ok: true };
}
// ========== FIN : POSE DU MOT DE PASSE A L'INSCRIPTION ==========
// ========== FIN : FONCTIONS UTILITAIRES ==========

// ========== DÉBUT : SAUVEGARDE AUTOMATIQUE LOCALSTORAGE ==========
function saveFormToLocalStorage() {
    const form = document.getElementById('formulaireInscription');
    if (!form) return;
    const data = {
        nom: document.getElementById('formNom')?.value || '',
        dateNaissance: document.getElementById('formDateNaissance')?.value || '',
        villeQuartier: document.getElementById('formVilleQuartier')?.value || '',
        telephone: document.getElementById('formTelephone')?.value || '',
        emailReseaux: document.getElementById('formEmailReseaux')?.value || '',
        specialite: document.getElementById('formSpecialite')?.value || '',
        piedMain: document.getElementById('formPiedMain')?.value || '',
        taille: document.getElementById('formTaille')?.value || '',
        poids: document.getElementById('formPoids')?.value || '',
        niveauEtudes: document.getElementById('formNiveauEtudes')?.value || '',
        metierSouhaite: document.getElementById('formMetierSouhaite')?.value || '',
        statutActuel: document.getElementById('formStatutActuel')?.value || '',
        nomClubActuel: document.getElementById('formNomClubActuel')?.value || '',
        contactResponsable: document.getElementById('formContactResponsable')?.value || ''
    };
    localStorage.setItem('hubi_fiche_form', JSON.stringify(data));
}

function restoreFormFromLocalStorage() {
    const saved = localStorage.getItem('hubi_fiche_form');
    if (!saved) return;
    try {
        const data = JSON.parse(saved);
        if (data.nom) document.getElementById('formNom').value = data.nom;
        if (data.dateNaissance) document.getElementById('formDateNaissance').value = data.dateNaissance;
        if (data.villeQuartier) document.getElementById('formVilleQuartier').value = data.villeQuartier;
        if (data.telephone) document.getElementById('formTelephone').value = data.telephone;
        if (data.emailReseaux) document.getElementById('formEmailReseaux').value = data.emailReseaux;
        if (data.specialite) document.getElementById('formSpecialite').value = data.specialite;
        if (data.piedMain) document.getElementById('formPiedMain').value = data.piedMain;
        if (data.taille) document.getElementById('formTaille').value = data.taille;
        if (data.poids) document.getElementById('formPoids').value = data.poids;
        if (data.niveauEtudes) document.getElementById('formNiveauEtudes').value = data.niveauEtudes;
        if (data.metierSouhaite) document.getElementById('formMetierSouhaite').value = data.metierSouhaite;
        if (data.statutActuel) document.getElementById('formStatutActuel').value = data.statutActuel;
        if (data.nomClubActuel) document.getElementById('formNomClubActuel').value = data.nomClubActuel;
        if (data.contactResponsable) document.getElementById('formContactResponsable').value = data.contactResponsable;
        // Mettre à jour l'affichage conditionnel du club actuel
        if (data.statutActuel === 'En club') {
            document.getElementById('groupeClubActuel').style.display = 'block';
        }
    } catch (e) {}
}

function clearFormLocalStorage() {
    localStorage.removeItem('hubi_fiche_form');
}

// Écouteurs pour sauvegarder à chaque modification
function setupAutoSave() {
    const form = document.getElementById('formulaireInscription');
    if (!form) return;
    const fields = form.querySelectorAll('input, select, textarea');
    fields.forEach(field => {
        field.addEventListener('input', () => { formModified = true; saveFormToLocalStorage(); });
        field.addEventListener('change', () => { formModified = true; saveFormToLocalStorage(); });
    });
}
// ========== FIN : SAUVEGARDE AUTOMATIQUE ==========

// ========== DÉBUT : UPLOAD PHOTO CORRIGÉ ==========
function setupPhotoUpload() {
    const box = document.getElementById('uploadPhoto');
    const input = document.getElementById('formPhoto');
    const statusDiv = document.getElementById('uploadStatusPhoto');
    const successDiv = document.getElementById('uploadSuccessPhoto');
    if (!box || !input) return;

    statusDiv.style.display = 'none';
    successDiv.style.display = 'none';
    uploadedPhotoUrl = null;

    // Supprimer tout ancien écouteur pour éviter les doublons
    input.removeEventListener('change', handleFileSelect);
    input.addEventListener('change', handleFileSelect);
}

async function handleFileSelect() {
    const input = document.getElementById('formPhoto');
    const statusDiv = document.getElementById('uploadStatusPhoto');
    const successDiv = document.getElementById('uploadSuccessPhoto');
    const file = input.files[0];
    if (!file) return;

    statusDiv.style.display = 'flex';
    successDiv.style.display = 'none';

    try {
        // La photo d'identité est rangée dans un espace PRIVÉ : le dépôt passe par un service du site
        // qui vérifie que c'est bien une photo, puis la range. Seule l'administration pourra la relire.
        const formData = new FormData();
        formData.append('fichier', file);
        let rep;
        try {
            rep = await fetch(SUPABASE_URL + '/functions/v1/deposer-photo-candidat', { method: 'POST', body: formData });
        } catch (e) {
            throw new Error('connexion impossible, vérifiez votre réseau puis réessayez.');
        }
        let corps = null;
        try { corps = await rep.json(); } catch (e) { corps = null; }
        if (!rep.ok || !corps || corps.ok !== true || !corps.url) {
            throw new Error((corps && corps.error) || ('dépôt refusé (code ' + rep.status + ').'));
        }
        uploadedPhotoUrl = corps.url;

        statusDiv.style.display = 'none';
        successDiv.style.display = 'flex';
        showToast('Photo téléversée avec succès.', 'success');
    } catch (err) {
        console.error(err);
        statusDiv.style.display = 'none';
        showToast('Erreur upload photo : ' + err.message, 'error');
        input.value = '';
    }
}
// ========== FIN : UPLOAD PHOTO ==========

// ========== DÉBUT : CHARGEMENT DU CLUB ==========
async function loadClub() {
    const params = new URLSearchParams(window.location.search);
    const clubId = params.get('id');
    if (!clubId) {
        document.getElementById('clubNom').textContent = 'Club introuvable.';
        return;
    }

    showLoader();
    try {
        const { data, error } = await supabasePublic
            .from('nosclub_clubs')
            .select('id,banniere_url,logo_url,nom,slogan,discipline_id,quartier,ville,statut,quota_max,quota_utilise,ambiance,parrain_nom,parrain_citation,parrain_contact,coach_nom,coach_contact,mission,engagements,conclusion,created_at,updated_at,philosophie,coach_login,parrain_login, nosclub_roles(nom, icone, type)')
            .eq('id', clubId)
            .single();
        if (error || !data) throw error || new Error('Club non trouvé');

        currentClub = data;
        displayClub(data);
        updateButtons(data);
    } catch (err) {
        console.error(err);
        document.getElementById('clubNom').textContent = 'Erreur de chargement du club.';
    } finally {
        hideLoader();
    }
}

function displayClub(club) {
    // Hero
    document.getElementById('clubNom').textContent = club.nom || '';
    document.getElementById('clubSlogan').textContent = club.slogan || '';

    // Badge capacité
    const quotaMax = club.quota_max || 30;
    const quotaUtilise = club.quota_utilise || 0;
    const disponible = quotaMax - quotaUtilise;
    const badge = document.getElementById('clubBadge');
    if (disponible <= 0) {
        badge.textContent = nosClubsT('club.complet');
        badge.className = 'club-badge badge-rouge';
    } else if (disponible <= 5) {
        badge.textContent = nosClubsT('club.presque_complet') + ' (' + nosClubsT('club.places', { places: disponible }) + ')';
        badge.className = 'club-badge badge-orange';
    } else {
        badge.textContent = nosClubsT('club.recrutement_ouvert') + ' (' + nosClubsT('club.places', { places: disponible }) + ')';
        badge.className = 'club-badge badge-vert';
    }

    // Logo ou initiales
    const logoContainer = document.getElementById('clubLogoContainer');
    if (club.logo_url) {
        logoContainer.innerHTML = `<img src="${escapeHtml(club.logo_url)}" alt="${escapeHtml(club.nom)}" class="club-logo-large">`;
    } else {
        logoContainer.innerHTML = `<div class="club-initiales-large">${getInitiales(club.nom)}</div>`;
    }

    // Bannière de fond
    const hero = document.getElementById('clubHero');
    if (club.banniere_url) {
        hero.style.backgroundImage = `url('${escapeHtml(club.banniere_url)}')`;
        hero.style.backgroundSize = 'cover';
        hero.style.backgroundPosition = 'center';
    }

    // Discipline
    document.getElementById('clubDiscipline').innerHTML = `<i class="fas ${escapeHtml(club.nosclub_roles?.icone || 'fa-users')}"></i> ${escapeHtml(club.nosclub_roles?.nom || '')}`;

    // Localisation
    document.getElementById('clubAdresse').innerHTML = `<i class="fas fa-map-marker-alt"></i> ${escapeHtml(club.quartier || '')}, ${escapeHtml(club.ville || '')}`;

    // Statut
    const statutTexte = club.statut === 'actif' ? (nosClubsT('fiche.statut_actif') || 'Actif (Enregistré HubISoccer)') : (nosClubsT('fiche.statut_archive') || 'Archivé');
    document.getElementById('clubStatut').innerHTML = `<i class="fas fa-check-circle"></i> ${statutTexte}`;

    // Effectif
    document.getElementById('clubEffectif').innerHTML = `<i class="fas fa-users"></i> ${quotaUtilise} / ${quotaMax} ${nosClubsT('fiche.membres') || 'membres'}`;

    // Ambiance
    document.getElementById('clubAmbiance').innerHTML = club.ambiance ? `<i class="fas fa-fire"></i> ${escapeHtml(club.ambiance)}` : '';

    // Parrain
    document.getElementById('clubParrainNom').innerHTML = club.parrain_nom ? `<strong><i class="fas fa-hands-helping"></i> ${escapeHtml(club.parrain_nom)}</strong>` : '';
    document.getElementById('clubParrainCitation').innerHTML = club.parrain_citation ? `« ${escapeHtml(club.parrain_citation)} »` : '';
    document.getElementById('clubParrainContact').innerHTML = club.parrain_contact ? `<i class="fas fa-phone-alt"></i> <a href="https://wa.me/${club.parrain_contact.replace(/[^0-9]/g, '')}" target="_blank">${escapeHtml(club.parrain_contact)}</a>` : '';

    // Coach
    document.getElementById('clubCoachNom').innerHTML = club.coach_nom ? `<strong><i class="fas fa-user-tie"></i> ${escapeHtml(club.coach_nom)}</strong>` : '';
    document.getElementById('clubCoachContact').innerHTML = club.coach_contact ? `<i class="fas fa-phone-alt"></i> <a href="https://wa.me/${club.coach_contact.replace(/[^0-9]/g, '')}" target="_blank">${escapeHtml(club.coach_contact)}</a>` : '';

    // Mission (contenu riche)
    document.getElementById('clubMission').innerHTML = club.mission || '';

    // Philosophie (contenu riche) – NOUVEAU
    document.getElementById('clubPhilosophie').innerHTML = club.philosophie || '';

    // Engagements (contenu riche)
    document.getElementById('clubEngagements').innerHTML = club.engagements || '';

    // Conclusion
    document.getElementById('clubConclusion').innerHTML = club.conclusion || '';

    // Pré-remplir le formulaire
    document.getElementById('formRole').value = club.nosclub_roles?.nom || '';
    document.getElementById('formClubId').value = club.id;
    document.getElementById('attenteClubId').value = club.id;

    // Configuration du bouton d'agrandissement de la bannière
    initAgrandirBanniere(club);

    applyNosClubsTranslations();
}

function updateButtons(club) {
    const quotaMax = club.quota_max || 30;
    const quotaUtilise = club.quota_utilise || 0;
    const disponible = quotaMax - quotaUtilise;

    const btnPostuler = document.getElementById('btnPostuler');
    const btnAttente = document.getElementById('btnAttente');

    if (disponible > 0) {
        btnPostuler.style.display = 'inline-block';
        btnAttente.style.display = 'none';
    } else {
        btnPostuler.style.display = 'none';
        btnAttente.style.display = 'inline-block';
    }
}
// ========== FIN : CHARGEMENT DU CLUB ==========

// ========== DÉBUT : MODALE AGRANDIR BANNIÈRE ==========
function initAgrandirBanniere(club) {
    const bouton = document.getElementById('btnAgrandirBanniere');
    if (!bouton) return;

    // Déterminer l'URL à afficher : bannière, sinon logo, sinon rien
    let mediaUrl = club.banniere_url || club.logo_url || null;
    if (!mediaUrl) {
        bouton.style.display = 'none'; // Rien à agrandir
        return;
    }
    bouton.style.display = 'inline-block';

    // Supprimer tout ancien écouteur pour éviter les doublons
    const newBouton = bouton.cloneNode(true);
    bouton.parentNode.replaceChild(newBouton, bouton);

    newBouton.addEventListener('click', () => {
        // Créer la modale si elle n'existe pas
        let modale = document.getElementById('banniereModal');
        if (!modale) {
            modale = document.createElement('div');
            modale.id = 'banniereModal';
            modale.className = 'modal';
            modale.innerHTML = `
                <div class="modal-content banniere-modal-content" style="background: rgba(0,0,0,0.9); border-radius: 20px; padding: 0; overflow: hidden; max-width: 90vw; max-height: 90vh; display: flex; align-items: center; justify-content: center; position: relative;">
                    <span class="close-modal close-banniere" style="position: absolute; top: 15px; right: 20px; font-size: 2rem; color: white; z-index: 10; cursor: pointer;">&times;</span>
                    <img src="" alt="Bannière du club" id="banniereImg" style="max-width: 100%; max-height: 85vh; object-fit: contain; border-radius: 10px;">
                </div>
            `;
            document.body.appendChild(modale);

            // Bouton de fermeture
            modale.querySelector('.close-banniere').addEventListener('click', () => {
                modale.classList.remove('active');
            });

            // Fermeture en cliquant en dehors de l'image
            modale.addEventListener('click', (e) => {
                if (e.target === modale) {
                    modale.classList.remove('active');
                }
            });

            // Touche Échap
            document.addEventListener('keydown', function escClose(e) {
                if (e.key === 'Escape' && modale.classList.contains('active')) {
                    modale.classList.remove('active');
                }
            });
        }

        // Définir la source et afficher
        const img = modale.querySelector('#banniereImg');
        img.src = mediaUrl;
        modale.classList.add('active');
    });
}
// ========== FIN : MODALE AGRANDIR BANNIÈRE ==========

// ========== DÉBUT : SOUMISSION FORMULAIRE COMPLET ==========
document.getElementById('formulaireInscription').addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!uploadedPhotoUrl) {
        showToast(nosClubsT('toast.photo_requise') || 'Veuillez téléverser votre photo d\'identité.', 'warning');
        return;
    }

    const clubId = document.getElementById('formClubId').value;
    const nom = document.getElementById('formNom').value.trim();
    const dateNaissance = document.getElementById('formDateNaissance').value;
    const villeQuartier = document.getElementById('formVilleQuartier').value.trim();
    const telephone = document.getElementById('formTelephone').value.trim();
    const emailReseaux = document.getElementById('formEmailReseaux').value.trim();
    const specialite = document.getElementById('formSpecialite').value.trim();
    const piedMain = document.getElementById('formPiedMain').value;
    const taille = document.getElementById('formTaille').value;
    const poids = document.getElementById('formPoids').value;
    const niveauEtudes = document.getElementById('formNiveauEtudes').value.trim();
    const metierSouhaite = document.getElementById('formMetierSouhaite').value.trim();
    const statutActuel = document.getElementById('formStatutActuel').value;
    const nomClubActuel = document.getElementById('formNomClubActuel').value.trim();
    const contactResponsable = document.getElementById('formContactResponsable').value.trim();

    // Disponibilités
    const disponibilites = {};
    document.querySelectorAll('.dispo-check:checked').forEach(cb => {
        const day = cb.dataset.day;
        const slot = cb.dataset.slot;
        if (!disponibilites[day]) disponibilites[day] = [];
        disponibilites[day].push(slot);
    });

    if (!nom || !dateNaissance || !villeQuartier || !telephone || !specialite) {
        showToast(nosClubsT('toast.champs_obligatoires') || 'Veuillez remplir tous les champs obligatoires.', 'warning');
        return;
    }

    const login = generateLogin(nom);
    const password = generatePassword();

    showLoader();
    try {
        const { data, error } = await supabasePublic
            .from('nosclub_inscriptions')
            .insert([{
                club_id: clubId,
                nom_complet: nom,
                date_naissance: dateNaissance,
                ville_quartier: villeQuartier,
                telephone: telephone,
                email: emailReseaux || null,
                reseaux_sociaux: emailReseaux || null,
                role_id: currentClub?.discipline_id,
                specialite_poste: specialite,
                pied_main_dominante: piedMain || null,
                taille_cm: taille || null,
                poids_kg: poids || null,
                niveau_etudes: niveauEtudes || null,
                metier_souhaite: metierSouhaite || null,
                statut_actuel: statutActuel,
                nom_club_actuel: statutActuel === 'En club' ? nomClubActuel : null,
                contact_responsable: statutActuel === 'En club' ? contactResponsable : null,
                disponibilites: Object.keys(disponibilites).length > 0 ? disponibilites : null,
                photo_identite_url: uploadedPhotoUrl,
                engagement_financier: true,
                login: login,
                statut: 'en_attente',
                created_at: new Date().toISOString()
            }])
            .select('id')
            .single();
        if (error) throw error;

        // Le mot de passe est pose par la base, en bcrypt. Si cette
        // etape echoue, l'inscription existe mais sans mot de passe
        // utilisable : on le dit clairement plutot que d'afficher
        // des identifiants qui ne fonctionneront pas.
        const pose = await poserMotDePasseInitial('talent', data.id, password);
        if (!pose.ok) {
            throw new Error('Inscription enregistree, mais le mot de passe n\'a pas pu '
                + 'etre pose (' + pose.motif + '). Contactez le club pour l\'activer.');
        }

        document.getElementById('successId').textContent = login;
        document.getElementById('successPwd').textContent = password;
        document.getElementById('formulaireModal').classList.remove('active');
        document.getElementById('successModal').classList.add('active');
        document.getElementById('formulaireInscription').reset();
        uploadedPhotoUrl = null;
        document.getElementById('uploadStatusPhoto').style.display = 'none';
        document.getElementById('uploadSuccessPhoto').style.display = 'none';
        document.getElementById('formPhoto').value = '';
        clearFormLocalStorage();
        formModified = false;
    } catch (err) {
        console.error(err);
        showToast((nosClubsT('toast.erreur_inscription') || 'Erreur lors de l\'inscription : ') + err.message, 'error');
    } finally {
        hideLoader();
    }
});
// ========== FIN : SOUMISSION FORMULAIRE COMPLET ==========

// ========== DÉBUT : SOUMISSION LISTE D'ATTENTE ==========
document.getElementById('formulaireAttente').addEventListener('submit', async (e) => {
    e.preventDefault();

    const clubId = document.getElementById('attenteClubId').value;
    const nom = document.getElementById('attenteNom').value.trim();
    const villeQuartier = document.getElementById('attenteVilleQuartier').value.trim();
    const telephone = document.getElementById('attenteTelephone').value.trim();
    const specialite = document.getElementById('attenteSpecialite').value.trim();
    const niveauEtudes = document.getElementById('attenteNiveauEtudes').value.trim();
    const motivation = document.getElementById('attenteMotivation').value.trim();

    if (!nom || !villeQuartier || !telephone) {
        showToast(nosClubsT('toast.champs_obligatoires') || 'Veuillez remplir les champs obligatoires.', 'warning');
        return;
    }

    showLoader();
    try {
        const { error } = await supabasePublic
            .from('nosclub_attente')
            .insert([{
                club_id: clubId,
                nom_complet: nom,
                ville_quartier: villeQuartier,
                telephone: telephone,
                specialite_poste: specialite || null,
                niveau_etudes: niveauEtudes || null,
                motivation: motivation || null,
                engagement_financier: true,
                statut: 'en_attente',
                created_at: new Date().toISOString()
            }]);
        if (error) throw error;

        document.getElementById('attenteModal').classList.remove('active');
        document.getElementById('formulaireAttente').reset();
        showToast(nosClubsT('toast.attente_succes') || 'Vous avez été inscrit sur la liste d\'attente avec succès.', 'success');
    } catch (err) {
        console.error(err);
        showToast((nosClubsT('toast.erreur_inscription') || 'Erreur lors de l\'inscription sur liste d\'attente : ') + err.message, 'error');
    } finally {
        hideLoader();
    }
});
// ========== FIN : SOUMISSION LISTE D'ATTENTE ==========

// ========== DÉBUT : OUVERTURE / FERMETURE MODALES ==========
let confirmationFermetureEnCours = false;
async function confirmCloseModal(modal) {
    if (formModified) {
        // Une seule question à la fois (Échap / clic dehors / croix).
        if (confirmationFermetureEnCours) return false;
        confirmationFermetureEnCours = true;
        try {
            const ok = await hubiConfirmer(nosClubsT('confirm_close') || 'Vous avez des modifications non sauvegardées. Voulez-vous vraiment fermer ?');
            if (!ok) return false;
        } finally {
            confirmationFermetureEnCours = false;
        }
    }
    return true;
}

document.getElementById('btnPostuler').addEventListener('click', () => {
    restoreFormFromLocalStorage();
    document.getElementById('formulaireModal').classList.add('active');
});

document.getElementById('btnAttente').addEventListener('click', () => {
    document.getElementById('attenteModal').classList.add('active');
});

document.querySelectorAll('.close-modal').forEach(btn => {
    btn.addEventListener('click', async () => {
        const modal = btn.closest('.modal');
        if (modal && await confirmCloseModal(modal)) {
            modal.classList.remove('active');
        }
    });
});

window.addEventListener('click', async (e) => {
    if (e.target.classList.contains('modal')) {
        const modale = e.target;
        if (await confirmCloseModal(modale)) {
            modale.classList.remove('active');
        }
    }
});

document.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') {
        // Si la fenêtre de confirmation est déjà ouverte, Échap la ferme
        // elle seule : on ne relance pas une seconde question.
        if (document.querySelector('.hubi-dlg-voile')) return;
        const activeModal = document.querySelector('.modal.active');
        if (activeModal && await confirmCloseModal(activeModal)) {
            activeModal.classList.remove('active');
        }
    }
});
// ========== FIN : OUVERTURE / FERMETURE MODALES ==========

// ========== DÉBUT : COPIE DES IDENTIFIANTS ==========
document.getElementById('copyIdsBtn').addEventListener('click', () => {
    const id = document.getElementById('successId').textContent;
    const pwd = document.getElementById('successPwd').textContent;
    const texte = `Identifiant: ${id}\nMot de passe: ${pwd}`;

    navigator.clipboard.writeText(texte).then(() => {
        showToast(nosClubsT('toast.copie_succes') || 'Identifiants copiés dans le presse-papiers !', 'success');
    }).catch(() => {
        showToast(nosClubsT('toast.erreur_copie') || 'Erreur lors de la copie.', 'error');
    });
});
// ========== FIN : COPIE DES IDENTIFIANTS ==========

// ========== DÉBUT : CHAMP STATUT ACTUEL DYNAMIQUE ==========
document.getElementById('formStatutActuel').addEventListener('change', function() {
    const groupe = document.getElementById('groupeClubActuel');
    if (this.value === 'En club') {
        groupe.style.display = 'block';
    } else {
        groupe.style.display = 'none';
    }
});
// ========== FIN : CHAMP STATUT ACTUEL DYNAMIQUE ==========

// ========== DÉBUT : TRADUCTIONS ==========
function applyNosClubsTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key) {
            if (el.tagName === 'INPUT' && el.hasAttribute('data-i18n-placeholder')) {
                el.placeholder = nosClubsT(key);
            } else {
                el.innerHTML = nosClubsT(key);
            }
        }
    });
    document.querySelectorAll('select option[data-i18n]').forEach(opt => {
        const key = opt.getAttribute('data-i18n');
        if (key) opt.textContent = nosClubsT(key);
    });
}

const langSelect = document.getElementById('langSelect');
if (langSelect) {
    langSelect.value = nosClubsCurrentLang;
    langSelect.addEventListener('change', (e) => {
        nosClubsSetLanguage(e.target.value);
        applyNosClubsTranslations();
        if (currentClub) displayClub(currentClub);
    });
}
// ========== FIN : TRADUCTIONS ==========

// ========== DÉBUT : MENU MOBILE ==========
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
// ========== FIN : MENU MOBILE ==========

// ========== INITIALISATION ==========
document.addEventListener('DOMContentLoaded', () => {
    applyNosClubsTranslations();
    loadClub();
    setupPhotoUpload();
    setupAutoSave();
});
// ========== FIN DE FICHE-CLUB.JS ==========
/* FIN : clubs/fiche-club.js */

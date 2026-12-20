/* DEBUT : public/admin/licences-admin/licences-admin.js */
/* ============================================================
   ADMINISTRATION DES LICENCES

   La page publique /verify/ n'avait aucune administration, et
   la table qu'elle interroge n'avait donc aucun moyen d'etre
   remplie : elle serait restee vide, comme les autres tables
   sans ecrivain. Cette page delivre les licences, les valide,
   et surtout donne le LIEN DE VERIFICATION a remettre au
   licencie — rien dans le site ne produisait ce lien.
   ============================================================ */

/* ========== DÉBUT : CONFIGURATION SUPABASE ========== */
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabaseAdmin = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
/* ========== FIN : CONFIGURATION SUPABASE ========== */

/* ========== DÉBUT : VARIABLES GLOBALES ========== */
let toutesLesLicences = [];
let idEnCours = null;
/* ========== FIN : VARIABLES GLOBALES ========== */

/* ========== DÉBUT : FONCTIONS UTILITAIRES ========== */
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
    const icone = type === 'success' ? 'fa-check-circle'
                : type === 'error'   ? 'fa-exclamation-circle'
                : type === 'warning' ? 'fa-exclamation-triangle'
                : 'fa-info-circle';
    toast.innerHTML =
        '<div class="toast-icon"><i class="fas ' + icone + '"></i></div>'
      + '<div class="toast-content">' + escapeHtml(message) + '</div>'
      + '<button class="toast-close"><i class="fas fa-times"></i></button>';
    container.appendChild(toast);
    const fermer = function () {
        toast.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(function () { toast.remove(); }, 300);
    };
    toast.querySelector('.toast-close').addEventListener('click', fermer);
    setTimeout(function () { if (toast.parentNode) fermer(); }, duration);
}

function showLoader() {
    const l = document.getElementById('globalLoader');
    if (l) l.style.display = 'flex';
}
function hideLoader() {
    const l = document.getElementById('globalLoader');
    if (l) l.style.display = 'none';
}

const PHOTO_PAR_DEFAUT = '../img/user-default.jpg';
function photoSure(v) {
    const s = String(v === null || v === undefined ? '' : v).trim();
    if (!s) return PHOTO_PAR_DEFAUT;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.slice(0, 2) === '//') return PHOTO_PAR_DEFAUT;
    if (s.indexOf(':') === -1 && /^[A-Za-z0-9_\-.\/]+$/.test(s)) return s;
    return PHOTO_PAR_DEFAUT;
}

function dateFr(v) {
    if (!v) return '';
    const d = new Date(v);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR');
}

// Le site est servi tantot a la racine du domaine, tantot sous
// un prefixe (/hubisoccer/). On deduit donc la racine du chemin
// de CETTE page, qui est toujours <racine>/public/admin/licences-admin/.
function lienVerification(id) {
    const p = window.location.pathname;
    const i = p.indexOf('/public/admin/');
    const racine = i !== -1 ? p.slice(0, i) : '';
    return window.location.origin + racine + '/verify/?id=' + encodeURIComponent(id);
}

function etatLisible(licence) {
    const s = String(licence.status || '').trim().toLowerCase();
    if (['rejected', 'refuse', 'refusee'].indexOf(s) !== -1) {
        return { classe: 'etat-refuse', texte: 'Refusée' };
    }
    if (['approved', 'approuve', 'approuvee', 'valide', 'validee'].indexOf(s) !== -1) {
        if (licence.valide_au) {
            const fin = new Date(licence.valide_au);
            if (!isNaN(fin.getTime())) {
                fin.setHours(23, 59, 59, 999);
                if (fin.getTime() < Date.now()) {
                    return { classe: 'etat-expire', texte: 'Expirée' };
                }
            }
        }
        return { classe: 'etat-approuve', texte: 'Validée' };
    }
    return { classe: 'etat-attente', texte: 'En attente' };
}
/* ========== FIN : FONCTIONS UTILITAIRES ========== */

/* ========== DÉBUT : CHARGEMENT ET AFFICHAGE ========== */
async function chargerLicences() {
    showLoader();
    try {
        // select('*') et non une liste de colonnes : avec PostgREST,
        // une seule colonne inconnue fait echouer TOUTE la requete.
        const { data, error } = await supabaseAdmin
            .from('license_requests')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        toutesLesLicences = data || [];
        afficherCompteurs();
        afficherTableau();
    } catch (err) {
        console.error(err);
        showToast('Impossible de charger les licences : ' + (err.message || ''), 'error');
        const tbody = document.getElementById('licencesBody');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="7">Chargement impossible.</td></tr>';
        }
    } finally {
        hideLoader();
    }
}

function afficherCompteurs() {
    let attente = 0, approuve = 0, refuse = 0, expire = 0;
    toutesLesLicences.forEach(function (l) {
        const e = etatLisible(l).texte;
        if (e === 'En attente') attente++;
        else if (e === 'Validée') approuve++;
        else if (e === 'Refusée') refuse++;
        else if (e === 'Expirée') expire++;
    });
    const poser = function (id, v) {
        const n = document.getElementById(id);
        if (n) n.textContent = v;
    };
    poser('nbTotal', toutesLesLicences.length);
    poser('nbAttente', attente);
    poser('nbApprouve', approuve);
    poser('nbRefuse', refuse);
    poser('nbExpire', expire);
}

function afficherTableau() {
    const tbody = document.getElementById('licencesBody');
    if (!tbody) return;

    const q = (document.getElementById('recherche') || {}).value || '';
    const filtre = q.trim().toLowerCase();
    const liste = !filtre ? toutesLesLicences : toutesLesLicences.filter(function (l) {
        return [l.id, l.prenom, l.nom, l.club, l.discipline, l.hubisoccer_id, l.saison]
            .map(function (v) { return String(v === null || v === undefined ? '' : v).toLowerCase(); })
            .join(' ').indexOf(filtre) !== -1;
    });

    if (liste.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7">'
            + (filtre ? 'Aucune licence ne correspond à cette recherche.'
                      : 'Aucune licence délivrée pour le moment.')
            + '</td></tr>';
        return;
    }

    tbody.innerHTML = liste.map(function (l) {
        const etat = etatLisible(l);
        const nomComplet = ((l.prenom || '') + ' ' + (l.nom || '')).trim() || '-';
        const validite = (l.valide_du || l.valide_au)
            ? (dateFr(l.valide_du) || '?') + ' → ' + (dateFr(l.valide_au) || '?')
            : '-';
        return '<tr>'
          + '<td><img src="' + escapeHtml(photoSure(l.photo_url)) + '" alt="" '
          +     'onerror="this.onerror=null;this.src=\'' + PHOTO_PAR_DEFAUT + '\';" '
          +     'style="width:50px;height:50px;object-fit:cover;border-radius:50%;"></td>'
          + '<td>' + escapeHtml(nomComplet) + '</td>'
          + '<td>' + escapeHtml(l.id) + '</td>'
          + '<td>' + escapeHtml(l.discipline || '-') + '</td>'
          + '<td>' + escapeHtml(validite) + '</td>'
          + '<td><span class="etat ' + etat.classe + '">' + escapeHtml(etat.texte) + '</span></td>'
          + '<td class="actions-cell">'
          +     '<button class="btn-icon btn-carte"  data-id="' + escapeHtml(l.id) + '" title="Carte : aperçu, impression, PDF"><i class="fas fa-id-card"></i></button>'
          +     '<button class="btn-icon btn-lien"   data-id="' + escapeHtml(l.id) + '" title="Lien de vérification"><i class="fas fa-link"></i></button>'
          +     '<button class="btn-icon btn-valider" data-id="' + escapeHtml(l.id) + '" title="Valider"><i class="fas fa-check"></i></button>'
          +     '<button class="btn-icon btn-refuser" data-id="' + escapeHtml(l.id) + '" title="Refuser"><i class="fas fa-ban"></i></button>'
          +     '<button class="btn-icon btn-edit"    data-id="' + escapeHtml(l.id) + '" title="Modifier"><i class="fas fa-edit"></i></button>'
          +     '<button class="btn-icon btn-delete"  data-id="' + escapeHtml(l.id) + '" title="Supprimer"><i class="fas fa-trash-alt"></i></button>'
          + '</td>'
          + '</tr>';
    }).join('');

    const brancher = function (classe, action) {
        tbody.querySelectorAll(classe).forEach(function (b) {
            b.addEventListener('click', function () { action(b.dataset.id); });
        });
    };
    brancher('.btn-carte', montrerCarte);
    brancher('.btn-lien', montrerLien);
    brancher('.btn-valider', function (id) { changerEtat(id, 'approuve'); });
    brancher('.btn-refuser', function (id) { changerEtat(id, 'refuse'); });
    brancher('.btn-edit', modifierLicence);
    brancher('.btn-delete', supprimerLicence);
}
/* ========== FIN : CHARGEMENT ET AFFICHAGE ========== */

/* ========== DÉBUT : CARTE DE LICENCE (aperçu, impression, PDF) ========== */
function montrerCarte(id) {
    const l = toutesLesLicences.find(function (x) { return String(x.id) === String(id); });
    const modal = document.getElementById('modalCarte');
    if (!l || !modal) return;
    const etat = etatLisible(l);
    const code = { 'etat-refuse': 'refus', 'etat-expire': 'expire', 'etat-attente': 'attente' }[etat.classe] || (etat.texte === 'Validée' ? 'ok' : 'attente');
    const photo = /^https:\/\//i.test(String(l.photo_url || '')) ? l.photo_url : '';
    const nom = ((l.prenom || '') + ' ' + (l.nom || '')).trim();
    const cfg = {
        genre: 'publique', etat: code, photo: photo, drapeau: HubiCartes.drapeauPays(l.pays),
        nom: l.nom || '', prenom: l.prenom || '', naissance: dateFr(l.date_naissance), lieuNaissance: l.lieu_naissance || '',
        nationalite: l.nationalite || '', pays: l.pays || '', discipline: l.discipline || '', club: l.club || '', saison: l.saison || '',
        numero: l.id, valideDu: dateFr(l.valide_du), valideAu: dateFr(l.valide_au), hid: l.hubisoccer_id || '',
        delivre: dateFr(l.updated_at || l.created_at), lienVerif: lienVerification(l.id)
    };
    HubiCartes.apercu(document.getElementById('carteApercu'), cfg, {
        titre: 'Licence' + (l.discipline ? ' ' + l.discipline : '') + ' — ' + (nom || l.id), sous: 'N° ' + l.id,
        fichier: HubiCartes.nomFichier('licence_' + l.id, nom)
    });
    const valide = code === 'ok';
    const note = document.getElementById('carteNote');
    if (note) {
        note.textContent = valide ? 'Cette carte porte un code QR : il ouvre la page de vérification publique de la licence.'
            : 'Cette licence est « ' + etat.texte.toLowerCase() + ' » : l\'impression et le PDF sont réservés aux licences validées.';
        note.className = 'carte-note' + (valide ? '' : ' alerte');
    }
    ['carteImprimer', 'cartePdf'].forEach(function (i) { const b = document.getElementById(i); if (b) b.disabled = !valide; });
    modal.classList.add('active');
}
/* ========== FIN : CARTE DE LICENCE ========== */

/* ========== DÉBUT : LIEN DE VÉRIFICATION ========== */
function montrerLien(id) {
    const lien = lienVerification(id);
    const modal = document.getElementById('modalLien');
    const texte = document.getElementById('texteLien');
    const ouvrir = document.getElementById('ouvrirLien');
    if (texte) texte.textContent = lien;
    if (ouvrir) ouvrir.href = lien;
    if (modal) modal.classList.add('active');
}

async function copierLien() {
    const texte = (document.getElementById('texteLien') || {}).textContent || '';
    if (!texte) return;
    try {
        // navigator.clipboard n'existe pas partout, et exige une
        // origine sure. On prevoit donc un repli.
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(texte);
        } else {
            const z = document.createElement('textarea');
            z.value = texte;
            z.setAttribute('readonly', '');
            z.style.position = 'fixed';
            z.style.left = '-9999px';
            document.body.appendChild(z);
            z.select();
            document.execCommand('copy');
            z.remove();
        }
        showToast('Lien copié.', 'success');
    } catch (e) {
        showToast('La copie automatique a échoué : sélectionnez le lien et copiez-le à la main.', 'warning');
    }
}
/* ========== FIN : LIEN DE VÉRIFICATION ========== */

/* ========== DÉBUT : FORMULAIRE ========== */
function valeur(id) {
    const n = document.getElementById(id);
    return n ? n.value.trim() : '';
}
function ouNull(v) { return v === '' ? null : v; }

function reinitialiserFormulaire() {
    const f = document.getElementById('licenceForm');
    if (f) f.reset();
    const p = document.getElementById('photoActuelle');
    if (p) p.textContent = '';
    idEnCours = null;
    const t = document.getElementById('formTitle');
    if (t) t.innerHTML = '<i class="fas fa-plus-circle"></i> Délivrer une licence';
    const c = document.getElementById('cancelBtn');
    if (c) c.style.display = 'none';
}

function modifierLicence(id) {
    const l = toutesLesLicences.find(function (x) { return String(x.id) === String(id); });
    if (!l) return;
    const poser = function (champ, v) {
        const n = document.getElementById(champ);
        if (n) n.value = v === null || v === undefined ? '' : v;
    };
    poser('licenceId', l.id);
    poser('prenom', l.prenom);
    poser('nom', l.nom);
    poser('dateNaissance', l.date_naissance);
    poser('lieuNaissance', l.lieu_naissance);
    poser('telephone', l.telephone);
    poser('nationalite', l.nationalite);
    poser('pays', l.pays);
    poser('discipline', l.discipline);
    poser('club', l.club);
    poser('saison', l.saison);
    poser('valideDu', l.valide_du);
    poser('valideAu', l.valide_au);
    poser('hubisoccerId', l.hubisoccer_id);
    poser('motifRefus', l.motif_refus);
    const sel = document.getElementById('statut');
    if (sel) {
        const e = etatLisible(l).texte;
        sel.value = e === 'Refusée' ? 'refuse' : (e === 'En attente' ? 'en_attente' : 'approuve');
    }
    const p = document.getElementById('photoActuelle');
    if (p) p.textContent = l.photo_url ? 'Une photo est déjà enregistrée. Choisissez un fichier pour la remplacer.' : '';
    idEnCours = l.id;
    const t = document.getElementById('formTitle');
    if (t) t.innerHTML = '<i class="fas fa-edit"></i> Modifier la licence ' + escapeHtml(l.id);
    const c = document.getElementById('cancelBtn');
    if (c) c.style.display = 'inline-block';
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function televerserPhoto(fichier) {
    const ext = (fichier.name.split('.').pop() || 'jpg').toLowerCase();
    const chemin = 'licences/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    // On reutilise le compartiment public_images, deja present et
    // public, avec un prefixe « licences/ » : inutile d'en creer un.
    const { error } = await supabaseAdmin.storage
        .from('public_images')
        .upload(chemin, fichier, { cacheControl: '3600', upsert: false });
    if (error) throw error;
    const { data } = supabaseAdmin.storage.from('public_images').getPublicUrl(chemin);
    return data.publicUrl;
}

async function enregistrer(e) {
    e.preventDefault();
    if (!valeur('prenom') || !valeur('nom')) {
        showToast('Le prénom et le nom sont obligatoires.', 'warning');
        return;
    }
    showLoader();
    try {
        const charge = {
            prenom: valeur('prenom'),
            nom: valeur('nom'),
            date_naissance: ouNull(valeur('dateNaissance')),
            lieu_naissance: ouNull(valeur('lieuNaissance')),
            telephone: ouNull(valeur('telephone')),
            nationalite: ouNull(valeur('nationalite')),
            pays: ouNull(valeur('pays')),
            discipline: ouNull(valeur('discipline')),
            club: ouNull(valeur('club')),
            saison: ouNull(valeur('saison')),
            valide_du: ouNull(valeur('valideDu')),
            valide_au: ouNull(valeur('valideAu')),
            hubisoccer_id: ouNull(valeur('hubisoccerId')),
            motif_refus: ouNull(valeur('motifRefus')),
            status: valeur('statut') || 'en_attente',
            updated_at: new Date().toISOString()
        };

        const fichier = (document.getElementById('photoFichier') || {}).files;
        if (fichier && fichier[0]) {
            try {
                charge.photo_url = await televerserPhoto(fichier[0]);
            } catch (err) {
                // Un televersement qui echoue ne doit pas faire perdre
                // la saisie : on enregistre le reste et on le dit.
                showToast('La photo n\'a pas pu être téléversée : ' + (err.message || '')
                    + ' La licence est enregistrée sans photo.', 'warning');
            }
        }

        if (idEnCours) {
            const { error } = await supabaseAdmin
                .from('license_requests').update(charge).eq('id', idEnCours);
            if (error) throw error;
            showToast('Licence ' + idEnCours + ' modifiée.', 'success');
        } else {
            // L'identifiant est genere par la base (LIC-AA-00001).
            const { data, error } = await supabaseAdmin
                .from('license_requests').insert([charge]).select('id');
            if (error) throw error;
            const nouvelId = data && data[0] ? data[0].id : null;
            showToast(nouvelId
                ? 'Licence ' + nouvelId + ' délivrée. Utilisez le bouton « lien » pour la remettre au licencié.'
                : 'Licence délivrée.', 'success');
        }

        reinitialiserFormulaire();
        await chargerLicences();
    } catch (err) {
        console.error(err);
        showToast('Enregistrement impossible : ' + (err.message || ''), 'error');
    } finally {
        hideLoader();
    }
}

async function changerEtat(id, etat) {
    const l = toutesLesLicences.find(function (x) { return String(x.id) === String(id); });
    let motif = null;
    if (etat === 'refuse') {
        motif = (await hubiDemander('Motif du refus (il sera affiché au vérificateur) :',
                              (l && l.motif_refus) || ''));
        if (motif === null) return;           // annulation
    }
    showLoader();
    try {
        const charge = { status: etat, updated_at: new Date().toISOString() };
        if (etat === 'refuse') charge.motif_refus = motif.trim() || null;
        const { error } = await supabaseAdmin
            .from('license_requests').update(charge).eq('id', id);
        if (error) throw error;
        showToast(etat === 'approuve' ? 'Licence ' + id + ' validée.'
                                      : 'Licence ' + id + ' refusée.', 'success');
        await chargerLicences();
    } catch (err) {
        console.error(err);
        showToast('Changement impossible : ' + (err.message || ''), 'error');
    } finally {
        hideLoader();
    }
}

async function supprimerLicence(id) {
    if (!(await hubiConfirmer('Supprimer définitivement la licence ' + id + ' ?\n\n'
        + 'Le lien de vérification déjà remis au licencié cessera de fonctionner.'))) return;
    showLoader();
    try {
        const { error } = await supabaseAdmin
            .from('license_requests').delete().eq('id', id);
        if (error) throw error;
        showToast('Licence ' + id + ' supprimée.', 'success');
        if (String(idEnCours) === String(id)) reinitialiserFormulaire();
        await chargerLicences();
    } catch (err) {
        console.error(err);
        showToast('Suppression impossible : ' + (err.message || ''), 'error');
    } finally {
        hideLoader();
    }
}
/* ========== FIN : FORMULAIRE ========== */

/* ========== DÉBUT : DÉMARRAGE ========== */
function demarrer() {
    const f = document.getElementById('licenceForm');
    if (f) f.addEventListener('submit', enregistrer);

    const annuler = document.getElementById('cancelBtn');
    if (annuler) annuler.addEventListener('click', reinitialiserFormulaire);

    const recherche = document.getElementById('recherche');
    if (recherche) recherche.addEventListener('input', afficherTableau);

    const zoneCarte = document.getElementById('carteApercu');
    if (zoneCarte && window.HubiCartes) HubiCartes.brancher(zoneCarte, document.getElementById('carteImprimer'), document.getElementById('cartePdf'));
    const modalCarte = document.getElementById('modalCarte');
    const fermerCarte = document.getElementById('carteFermer');
    if (modalCarte && fermerCarte) fermerCarte.addEventListener('click', function () { modalCarte.classList.remove('active'); });
    if (modalCarte) modalCarte.addEventListener('click', function (ev) { if (ev.target === modalCarte) modalCarte.classList.remove('active'); });

    const copier = document.getElementById('copierLien');
    if (copier) copier.addEventListener('click', copierLien);

    const fermer = document.getElementById('fermerModal');
    const modal = document.getElementById('modalLien');
    if (fermer && modal) fermer.addEventListener('click', function () { modal.classList.remove('active'); });
    if (modal) {
        modal.addEventListener('click', function (ev) {
            if (ev.target === modal) modal.classList.remove('active');
        });
    }

    const bascule = document.getElementById('menuToggle');
    const liens = document.getElementById('navLinks');
    if (bascule && liens) {
        bascule.addEventListener('click', function () { liens.classList.toggle('active'); });
    }

    const sortie = document.getElementById('logoutBtn');
    if (sortie) {
        sortie.addEventListener('click', async function (ev) {
            ev.preventDefault();
            try { await supabaseAdmin.auth.signOut(); } catch (e) {}
            window.location.href = '../administration.html';
        });
    }

    chargerLicences();
}

// Un ecouteur pose APRES que DOMContentLoaded soit passe ne se
// declenche jamais : la page resterait sur « Chargement… ».
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', demarrer);
} else {
    demarrer();
}
/* ========== FIN : DÉMARRAGE ========== */
/* FIN : public/admin/licences-admin/licences-admin.js */

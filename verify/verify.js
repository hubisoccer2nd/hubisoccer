/* DEBUT : verify/verify.js */
/* ============================================================
   VERIFICATION PUBLIQUE D'UNE LICENCE

   Cette page interrogeait un TROISIEME projet Supabase
   (wxlpcflanihqwumjwpjs), distinct de la base de l'espace
   public. Elle ne pouvait donc rien trouver : la table
   license_requests n'existait pas dans la base du site.
   Elle est desormais branchee sur la base actuelle, celle
   que lisent les 87 autres fichiers de l'espace public.

   La jointure imbriquee vers profiles a ete retiree : cette
   table n'a aucune contrainte, pas meme une cle primaire sur
   id, donc PostgREST ne peut etablir aucune relation. Le
   rapprochement se fait maintenant en une requete separee et
   FACULTATIVE — si elle echoue, la licence s'affiche quand
   meme, avec ses propres colonnes.
   ============================================================ */

/* ========== DEBUT : CONFIGURATION SUPABASE ========== */
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabaseVerify = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
/* ========== FIN : CONFIGURATION SUPABASE ========== */

const urlParams = new URLSearchParams(window.location.search);
const licenseId = urlParams.get('id');

/* ========== DEBUT : OUTILS ========== */
function showLoader() {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = 'flex';
}
function hideLoader() {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = 'none';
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

// La photo venait de la base et etait inseree telle quelle dans
// src="". Une valeur commencant par javascript: s'y executait.
// On n'accepte donc que http(s) ou un chemin relatif sur.
const PHOTO_PAR_DEFAUT = '../public/img/user-default.jpg';
function photoSure(v) {
    const s = String(v === null || v === undefined ? '' : v).trim();
    if (!s) return PHOTO_PAR_DEFAUT;
    if (/^https?:\/\//i.test(s)) return s;
    if (s.slice(0, 2) === '//') return PHOTO_PAR_DEFAUT;   // URL sans schema
    if (s.indexOf(':') === -1 && /^[A-Za-z0-9_\-.\/]+$/.test(s)) return s;
    return PHOTO_PAR_DEFAUT;
}

function dateFr(v) {
    if (!v) return '';
    const d = new Date(v);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString('fr-FR');
}

// Un seul endroit pour decider si une licence est validee, afin
// de ne dependre d'aucune convention de langue en base.
function estApprouvee(statut) {
    return ['approved', 'approuve', 'approuvee', 'valide', 'validee']
        .indexOf(String(statut || '').trim().toLowerCase()) !== -1;
}
function estRefusee(statut) {
    return ['rejected', 'refuse', 'refusee']
        .indexOf(String(statut || '').trim().toLowerCase()) !== -1;
}

function ligne(libelle, valeur) {
    if (!valeur) return '';
    return '<div class="info-item"><strong>' + escapeHtml(libelle)
         + '</strong><span>' + escapeHtml(valeur) + '</span></div>';
}
/* ========== FIN : OUTILS ========== */

/* ========== DEBUT : VERIFICATION ========== */
async function verifyLicense() {
    const resultDiv = document.getElementById('verificationResult');
    if (!resultDiv) return;
    showLoader();
    try {
        if (!licenseId) {
            resultDiv.innerHTML = '<p class="error-message">'
                + 'Aucun identifiant de licence n\'a ete fourni. '
                + 'Ouvrez cette page depuis le lien ou le code QR figurant sur la licence.'
                + '</p>';
            return;
        }

        // select('*') et non une liste de colonnes : avec PostgREST,
        // une seule colonne inconnue fait echouer TOUTE la requete.
        const { data: license, error } = await supabaseVerify
            .from('license_requests')
            .select('*')
            .eq('id', licenseId)
            .maybeSingle();

        if (error) {
            console.error(error);
            resultDiv.innerHTML = '<p class="error-message">'
                + 'La verification n\'a pas pu aboutir. Reessayez dans un instant.</p>';
            return;
        }
        if (!license) {
            resultDiv.innerHTML = '<p class="error-message">'
                + 'Aucune licence ne correspond a l\'identifiant '
                + escapeHtml(licenseId) + '.</p>';
            return;
        }

        // Rapprochement FACULTATIF avec profiles. Requete separee :
        // profiles n'a pas de cle primaire, donc aucune relation
        // imbriquee n'est possible. Un echec ici ne doit pas
        // empecher l'affichage de la licence.
        let player = null;
        if (license.player_id) {
            try {
                const r = await supabaseVerify
                    .from('profiles')
                    .select('*')
                    .eq('id', license.player_id)
                    .maybeSingle();
                if (!r.error) player = r.data;
            } catch (e) { /* la licence se suffit a elle-meme */ }
        }

        if (estRefusee(license.status)) {
            resultDiv.innerHTML =
                '<div style="text-align:center;">'
              + '<i class="fas fa-times-circle" style="font-size:3rem; color:var(--danger, #e74c3c);"></i>'
              + '<p class="error-message">Cette licence n\'est pas valide.</p>'
              + (license.motif_refus ? '<p>' + escapeHtml(license.motif_refus) + '</p>' : '')
              + '</div>';
            return;
        }

        if (!estApprouvee(license.status)) {
            resultDiv.innerHTML =
                '<div style="text-align:center;">'
              + '<i class="fas fa-hourglass-half" style="font-size:3rem; color:var(--warning);"></i>'
              + '<p class="error-message">Cette licence est en attente de validation.</p>'
              + '<p>Revenez plus tard.</p>'
              + '</div>';
            return;
        }

        // Licence approuvee : est-elle encore en cours de validite ?
        let expiree = false;
        if (license.valide_au) {
            const fin = new Date(license.valide_au);
            if (!isNaN(fin.getTime())) {
                fin.setHours(23, 59, 59, 999);
                expiree = fin.getTime() < Date.now();
            }
        }

        const nomComplet = (player && player.full_name)
            || ((license.prenom || '') + ' ' + (license.nom || '')).trim()
            || 'Nom non renseigne';
        const naissance = dateFr((player && player.date_of_birth) || license.date_naissance) || '-';
        const photo     = photoSure((player && player.avatar_url) || license.photo_url);
        const hubId     = (player && player.hubisoccer_id) || license.hubisoccer_id || license.id;
        const telephone = (player && player.phone) || license.telephone || '-';
        const nationale = (player && player.country) || license.nationalite || '-';

        const validite = (license.valide_du || license.valide_au)
            ? (dateFr(license.valide_du) || '?') + ' au ' + (dateFr(license.valide_au) || '?')
            : '';

        resultDiv.innerHTML =
            '<div style="text-align:center;">'
          + '<img src="' + escapeHtml(photo) + '" alt="Photo du licencie" '
          +      'onerror="this.onerror=null;this.src=\'' + PHOTO_PAR_DEFAUT + '\';" '
          +      'style="width:100px; height:100px; border-radius:50%; object-fit:cover; '
          +      'border:3px solid var(--gold); margin-bottom:15px;">'
          + '<h3>' + escapeHtml(nomComplet) + '</h3>'
          + (expiree
                ? '<span class="status-badge"><i class="fas fa-calendar-times"></i> Licence expiree</span>'
                : '<span class="status-badge valid"><i class="fas fa-check-circle"></i> Licence valide</span>')
          + '</div>'
          + '<div class="info-grid">'
          + ligne('ID HubISoccer', hubId)
          + ligne('Numero de licence', license.id)
          + ligne('Date de naissance', naissance)
          + ligne('Lieu de naissance', license.lieu_naissance)
          + ligne('Nationalite', nationale)
          + ligne('Telephone', telephone)
          + ligne('Pays', license.pays)
          + ligne('Discipline', license.discipline)
          + ligne('Club', license.club)
          + ligne('Saison', license.saison)
          + ligne('Validite', validite)
          + '</div>'
          + '<hr style="margin:20px 0;">'
          + '<p style="text-align:center; font-size:0.85rem; color:var(--gray);">'
          + 'Cette licence est delivree par HubISoccer conformement aux reglements de la FIFA.<br>'
          + 'Verification effectuee le ' + escapeHtml(new Date().toLocaleDateString('fr-FR')) + '.'
          + '</p>';
    } catch (err) {
        console.error(err);
        resultDiv.innerHTML = '<p class="error-message">'
            + 'La verification n\'a pas pu aboutir. Reessayez dans un instant.</p>';
    } finally {
        hideLoader();
    }
}
/* ========== FIN : VERIFICATION ========== */

// Un ecouteur pose APRES que DOMContentLoaded soit passe ne se
// declenche jamais : la page resterait sur « Lecture de la
// licence… » indefiniment. On regarde donc l'etat du document.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', verifyLicense);
} else {
    verifyLicense();
}
/* FIN : verify/verify.js */

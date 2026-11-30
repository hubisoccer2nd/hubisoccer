// ========== CREATEUR_AFFICHE.JS ==========
/* ============================================================
   Ce fichier ne contenait qu'une ligne :

       // Script createur_affiche – à compléter plus tard

   La page, elle, est complete : 16 controles, un canevas et
   Fabric.js charge. Les 16 controles etaient donc tous inertes,
   et les trois boutons d'alignement appelaient alignText(), qui
   n'existait nulle part.

   L'ensemble est ecrit en miroir de createur_logo, qui fonctionne,
   avec ce que l'affiche a de particulier : une photo de fond et
   ses trois filtres, et quatre blocs de texte nommes au lieu d'un.

   Trois defauts du modele ne sont PAS repris :
     - demandes_logos.user_id est uuid NOT NULL, mais le modele
       insere « ... || null » : sans session createur, l'envoi
       echoue sur une violation de contrainte et la personne lit
       « Erreur lors de la soumission » sans savoir pourquoi. Ici
       la session est verifiee AVANT, avec un message clair.
     - le modele met le nom du club brut dans le chemin de
       stockage ; une barre oblique ou un accent y casse l'envoi.
       Le nom est assaini.
     - config_json est de type jsonb ; le modele y ecrit une
       CHAINE JSON, ce qui l'enregistre comme un texte et non comme
       un objet. On passe l'objet.

   La boite « Note de l'Admin » du gabarit n'etait jamais remplie
   par personne : elle affiche maintenant commentaire_admin.
   ============================================================ */

// ========== DEBUT : CONFIGURATION SUPABASE ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const COMPARTIMENT = 'creation_de_affiche';
// ========== FIN : CONFIGURATION SUPABASE ==========

// ========== DEBUT : UTILITAIRES ==========
function escapeHtml(str) {
    // Converti AVANT d'echapper : un nombre ferait lever
    // « .replace is not a function ».
    str = (str === null || str === undefined) ? '' : String(str);
    if (!str) return '';
    // Le guillemet et l'apostrophe sont indispensables : sans eux,
    // une valeur SORT de l'attribut dans lequel on l'insere.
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
    toast.innerHTML = '<div class="toast-content">' + escapeHtml(message)
                    + '</div><button class="toast-close">×</button>';
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', function () { toast.remove(); });
    setTimeout(function () { toast.remove(); }, duration);
}

function showLoader() { const el = document.getElementById('globalLoader'); if (el) el.style.display = 'flex'; }
function hideLoader() { const el = document.getElementById('globalLoader'); if (el) el.style.display = 'none'; }

function $(id) { return document.getElementById(id); }

// Le nom du club part dans un chemin de stockage. Une barre
// oblique y creerait un dossier, un accent ou une espace peuvent
// faire refuser l'envoi.
function nomDeFichierSur(v) {
    return String(v === null || v === undefined ? '' : v)
        .normalize('NFD').replace(/[̀-ͯ]/g, '')   // accents
        .replace(/[^A-Za-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'sans-nom';
}

function sessionCreateur() {
    try {
        const brut = sessionStorage.getItem('designer_user');
        if (!brut) return null;
        const u = JSON.parse(brut);
        return (u && u.id) ? u : null;
    } catch (e) {
        return null;      // sessionStorage indisponible ou contenu illisible
    }
}
// ========== FIN : UTILITAIRES ==========

// ========== DEBUT : CANEVAS ==========
// Une affiche est au format portrait. On dimensionne le canevas
// d'apres la largeur reellement disponible : un canevas de 800 px
// fixes deborderait sur un telephone de 390 px. L'export, lui,
// passe par un multiplicateur pour garder la pleine resolution.
const RAPPORT = 1.414;                 // hauteur / largeur, format A
const LARGEUR_EXPORT = 1600;

let canvas = null;
const blocs = {};                      // mainTitle, subTitle, infoDate, infoContact
let imageFond = null;

function largeurUtile() {
    const enveloppe = document.querySelector('.canvas-wrapper');
    const dispo = enveloppe ? enveloppe.clientWidth : 0;
    // Le conteneur peut mesurer 0 avant la mise en page ; on retombe
    // alors sur la largeur de la fenetre, bornee.
    const l = dispo > 40 ? dispo : Math.min(window.innerWidth - 32, 760);
    return Math.max(260, Math.min(l, 760));
}

function creerCanevas() {
    const el = $('posterCanvas');
    if (!el) return false;
    const L = largeurUtile();
    canvas = new fabric.Canvas('posterCanvas', {
        width: L,
        height: Math.round(L * RAPPORT),
        backgroundColor: '#101018',
        preserveObjectStacking: true
    });
    return true;
}

// Les quatre blocs que textElementSelector propose. Leurs
// positions sont en PROPORTION de la taille du canevas, pour
// rester justes quelle que soit la largeur disponible.
const MODELE_BLOCS = [
    { cle: 'mainTitle',   texte: 'RECRUTEMENT',          y: 0.10, taille: 0.085, couleur: '#FFCC00', police: 'Bebas Neue',    gras: 'bold' },
    { cle: 'subTitle',    texte: 'NOM DU CLUB',          y: 0.19, taille: 0.055, couleur: '#FFFFFF', police: 'Oswald',        gras: 'bold' },
    { cle: 'infoDate',    texte: 'Date & lieu des essais', y: 0.78, taille: 0.032, couleur: '#FFFFFF', police: 'Montserrat',  gras: 'normal' },
    { cle: 'infoContact', texte: 'Contact : 00 00 00 00', y: 0.84, taille: 0.030, couleur: '#FFCC00', police: 'Montserrat',  gras: 'normal' }
];

function poserBlocs() {
    const L = canvas.getWidth();
    const H = canvas.getHeight();
    MODELE_BLOCS.forEach(function (m) {
        const t = new fabric.IText(m.texte, {
            left: L / 2,
            top: H * m.y,
            originX: 'center',
            originY: 'top',
            fontFamily: m.police,
            fontSize: Math.round(L * m.taille),
            fill: m.couleur,
            fontWeight: m.gras,
            textAlign: 'center',
            cleHubi: m.cle            // repere notre propre bloc
        });
        blocs[m.cle] = t;
        canvas.add(t);
        ajusterLargeur(t);
    });
}

/* Le sceau Trinite, annonce comme automatique par le pied du
   canevas. Les trois couleurs sont celles de la charte :
   corps #e74c3c, ame #3498db, esprit #27ae60. */
function poserSceauTrinite() {
    const L = canvas.getWidth();
    const H = canvas.getHeight();
    const r = Math.max(10, L * 0.030);
    const cx = L / 2;
    const cy = H * 0.935;

    const pastille = function (couleur, dx, libelle) {
        return new fabric.Circle({
            left: cx + dx, top: cy, radius: r,
            fill: couleur, originX: 'center', originY: 'center',
            opacity: 0.92, sceau: true, hubiLibelle: libelle
        });
    };

    const groupe = new fabric.Group([
        pastille('#e74c3c', -r * 1.15, 'corps'),
        pastille('#3498db', 0,          'ame'),
        pastille('#27ae60', r * 1.15,   'esprit'),
        new fabric.Text('CORPS · ÂME · ESPRIT', {
            left: cx, top: cy + r * 2.1,
            originX: 'center', originY: 'top',
            fontFamily: 'Montserrat',
            fontSize: Math.max(8, Math.round(L * 0.018)),
            fill: '#FFFFFF', opacity: 0.85, charSpacing: 120
        })
    ], {
        left: cx, top: cy,
        originX: 'center', originY: 'center',
        // Le sceau est automatique : on le laisse deplacable, mais
        // ni redimensionnable ni supprimable par megarde.
        hasControls: false,
        sceauTrinite: true
    });
    canvas.add(groupe);
    canvas.bringToFront(groupe);
}

/* Un bloc de texte ne doit jamais depasser l'affiche. Mesure du
   30/11 : « RECRUTEMENT » sortait du cadre des deux cotes, et un
   nom de club long aurait fait pire. La taille de police rendue
   depend aussi de la police REELLEMENT disponible — si la police
   choisie n'est pas chargee, le repli peut etre bien plus large.
   On mesure donc apres coup, et on reduit tant que ca depasse. */
function ajusterLargeur(t) {
    if (!t || !canvas) return false;
    const maxi = canvas.getWidth() * 0.90;
    const depart = t.fontSize;
    let garde = 0;
    // Reduction PROPORTIONNELLE, et non d'un point a la fois :
    // ramener 300 px a 30 demanderait 270 tours, et une boucle
    // bornee s'arreterait avant d'y arriver — mesure du 30/11, le
    // titre debordait encore a 240 px. Un rapport y parvient en
    // deux ou trois tours ; la boucle ne corrige plus que
    // l'arrondi. getScaledWidth tient compte d'un eventuel
    // redimensionnement de l'objet.
    while (t.getScaledWidth() > maxi && t.fontSize > 8 && garde < 12) {
        const rapport = maxi / t.getScaledWidth();
        const proposee = Math.floor(t.fontSize * rapport);
        t.set('fontSize', Math.max(8, proposee < t.fontSize ? proposee : t.fontSize - 1));
        t.initDimensions();
        garde++;
    }
    t.setCoords();
    return t.fontSize !== depart;      // vrai si on a du reduire
}

function ajusterTousLesBlocs() {
    Object.keys(blocs).forEach(function (c) { ajusterLargeur(blocs[c]); });
    if (canvas) canvas.renderAll();
}
// ========== FIN : CANEVAS ==========

// ========== DEBUT : BLOC DE TEXTE COURANT ==========
// textElementSelector designe le bloc sur lequel les outils
// agissent. On garde les deux sens : choisir dans la liste
// selectionne le bloc, et selectionner un bloc met la liste a jour.
function blocCourant() {
    const actif = canvas.getActiveObject();
    if (actif && actif.type === 'i-text') return actif;
    const cle = ($('textElementSelector') || {}).value;
    return blocs[cle] || null;
}

function selectionnerDepuisListe() {
    const cle = ($('textElementSelector') || {}).value;
    const t = blocs[cle];
    if (!t) return;
    canvas.setActiveObject(t);
    canvas.renderAll();
    refleterOutils(t);
}

function refleterOutils(t) {
    if (!t) return;
    const police = $('fontFamilySelect');
    const taille = $('fontSizeInput');
    const couleur = $('textColorPicker');
    if (police && t.fontFamily) police.value = t.fontFamily;
    if (taille && t.fontSize) taille.value = Math.round(t.fontSize);
    if (couleur && typeof t.fill === 'string' && /^#[0-9a-f]{6}$/i.test(t.fill)) couleur.value = t.fill;
    const liste = $('textElementSelector');
    if (liste && t.cleHubi) liste.value = t.cleHubi;
}
// ========== FIN : BLOC DE TEXTE COURANT ==========

// ========== DEBUT : PHOTO DE FOND ET SES FILTRES ==========
function appliquerFiltres() {
    if (!imageFond) return;
    const lum = parseInt(($('brightnessSlider') || {}).value || '0', 10) / 100;
    const con = parseInt(($('contrastSlider') || {}).value || '0', 10) / 100;
    const flo = parseInt(($('blurSlider') || {}).value || '0', 10) / 100;

    const f = [];
    if (lum) f.push(new fabric.Image.filters.Brightness({ brightness: lum }));
    if (con) f.push(new fabric.Image.filters.Contrast({ contrast: con }));
    if (flo) f.push(new fabric.Image.filters.Blur({ blur: flo }));

    imageFond.filters = f;
    imageFond.applyFilters();
    canvas.renderAll();
}

function chargerPhoto(fichier) {
    if (!fichier) return;
    if (!/^image\//.test(fichier.type)) {
        showToast('Ce fichier n\'est pas une image.', 'warning');
        return;
    }
    // 8 Mo : au-dela, le navigateur d'un telephone peut rendre
    // l'ame en construisant le canevas.
    if (fichier.size > 8 * 1024 * 1024) {
        showToast('Image trop lourde (' + Math.round(fichier.size / 1048576)
            + ' Mo). Choisissez-en une de moins de 8 Mo.', 'warning');
        return;
    }
    showLoader();
    const lecteur = new FileReader();
    lecteur.onerror = function () {
        hideLoader();
        showToast('Lecture de l\'image impossible.', 'error');
    };
    lecteur.onload = function (ev) {
        fabric.Image.fromURL(String(ev.target.result), function (img) {
            if (!img || !img.width) {
                hideLoader();
                showToast('Cette image n\'a pas pu être chargée.', 'error');
                return;
            }
            if (imageFond) canvas.remove(imageFond);

            // On couvre le canevas sans deformer : on prend le plus
            // grand des deux rapports, et on centre.
            const L = canvas.getWidth(), H = canvas.getHeight();
            const e = Math.max(L / img.width, H / img.height);
            img.set({
                left: L / 2, top: H / 2,
                originX: 'center', originY: 'center',
                scaleX: e, scaleY: e,
                selectable: false, evented: false      // c'est un fond
            });
            imageFond = img;
            canvas.add(img);
            canvas.sendToBack(img);
            appliquerFiltres();
            hideLoader();
            showToast('Photo du terrain importée.', 'success');
        }, { crossOrigin: 'anonymous' });
    };
    lecteur.readAsDataURL(fichier);
}
// ========== FIN : PHOTO DE FOND ==========

// ========== DEBUT : PALETTE DE COULEURS ==========
const COULEURS = [
    '#FF0000','#FF4444','#FF8800','#FFAA00','#FFFF00','#FFFF44','#88FF00','#44FF00',
    '#00FF00','#00FF44','#00FF88','#00FFAA','#00FFFF','#00CCFF','#0088FF','#0044FF',
    '#0000FF','#4400FF','#8800FF','#AA00FF','#FF00FF','#FF00AA','#FF0088','#FF0044',
    '#000000','#333333','#666666','#999999','#BBBBBB','#DDDDDD','#FFFFFF','#F5F5F5',
    '#1a1a1a','#2d2d2d','#404040','#555555','#777777','#aaaaaa','#cccccc','#e6e6e6',
    '#4B0082','#551B8C','#7B2FBE','#9C4DCC','#B366FF','#CC99FF','#E6CCFF','#FFCC00',
    '#e6b800','#cc9900','#996600','#663300','#331100','#FF5733','#C70039','#900C3F',
    '#581845','#1ABC9C','#2ECC71','#3498DB','#9B59B6','#E74C3C','#F39C12','#2980B9'
];

function construirePalette() {
    const p = $('colorPalette');
    if (!p) return;
    // Pas d'onclick= avec la couleur interpolee dans la chaine,
    // comme le fait le modele : on pose un attribut et un seul
    // ecouteur sur le conteneur.
    p.innerHTML = COULEURS.map(function (c) {
        return '<button type="button" class="color-swatch" data-couleur="' + escapeHtml(c)
             + '" style="background-color:' + escapeHtml(c) + '" title="' + escapeHtml(c) + '"'
             + ' aria-label="Appliquer la couleur ' + escapeHtml(c) + '"></button>';
    }).join('');
    p.addEventListener('click', function (e) {
        const b = e.target.closest('[data-couleur]');
        if (b) appliquerCouleur(b.getAttribute('data-couleur'));
    });
}

function appliquerCouleur(couleur) {
    const t = blocCourant();
    if (!t) { showToast('Choisissez d\'abord un bloc de texte.', 'info'); return; }
    t.set('fill', couleur);
    canvas.renderAll();
    refleterOutils(t);
}
// ========== FIN : PALETTE DE COULEURS ==========

// ========== DEBUT : ALIGNEMENT ==========
// Appelee depuis onclick= dans le gabarit : elle doit etre
// globale, sinon le bouton leve une ReferenceError.
window.alignText = function (alignement) {
    const t = blocCourant();
    if (!t || t.type !== 'i-text') {
        showToast('Choisissez d\'abord un bloc de texte.', 'info');
        return;
    }
    t.set('textAlign', alignement);
    canvas.renderAll();
};
// ========== FIN : ALIGNEMENT ==========

// ========== DEBUT : SOUMISSION ==========
async function soumettreAffiche() {
    const club = (($('clubNameInput') || {}).value || '').trim();
    const quartier = (($('neighborhoodInput') || {}).value || '').trim();

    if (!club || !quartier) {
        showToast('Renseignez le nom du club et le quartier avant de soumettre.', 'warning');
        return;
    }

    // demandes_affiches.user_id est uuid NOT NULL : sans session
    // createur, l'insertion ne peut PAS aboutir. On le dit avant,
    // plutot que de laisser la contrainte echouer.
    const createur = sessionCreateur();
    if (!createur) {
        showToast('Connectez-vous d\'abord à votre compte créateur, dans l\'espace '
            + 'Designer : une affiche est toujours rattachée à son auteur.', 'warning');
        return;
    }

    showLoader();
    try {
        const maintenant = new Date();
        const horodatage = maintenant.toISOString().slice(0, 19).replace(/[:T]/g, '-');
        const nomFichier = nomDeFichierSur(club) + '_' + nomDeFichierSur(quartier)
                         + '_' + horodatage + '_Affiche.png';

        // multiplier : le canevas est dimensionne pour l'ecran, pas
        // pour l'impression. On exporte a LARGEUR_EXPORT px de large.
        const facteur = Math.max(1, LARGEUR_EXPORT / canvas.getWidth());
        const dataURL = canvas.toDataURL({ format: 'png', quality: 1, multiplier: facteur });
        const blob = await (await fetch(dataURL)).blob();

        const { error: erreurStockage } = await supabasePublic.storage
            .from(COMPARTIMENT)
            .upload(nomFichier, blob, { contentType: 'image/png', upsert: false });
        if (erreurStockage) throw erreurStockage;

        const { error: erreurBase } = await supabasePublic
            .from('demandes_affiches')
            .insert([{
                user_id: createur.id,
                club_nom: club,
                quartier: quartier,
                file_url: nomFichier,
                // config_json est de type jsonb : on passe l'OBJET.
                // Le modele y ecrit une chaine, ce qui l'enregistre
                // comme un texte et non comme une structure.
                config_json: canvas.toJSON(['cleHubi', 'sceauTrinite']),
                statut: 'en_attente'
            }]);
        if (erreurBase) throw erreurBase;

        const badge = $('statusBadge');
        if (badge) { badge.textContent = 'EN ATTENTE'; badge.className = 'status-badge pending'; }
        const desc = $('statusDesc');
        if (desc) desc.textContent = 'Votre affiche est en cours de validation.';
        showToast('Affiche soumise. Elle sera téléchargeable une fois validée.', 'success');
    } catch (err) {
        console.error(err);
        showToast('Soumission impossible : ' + (err.message || 'erreur inconnue'), 'error');
    } finally {
        hideLoader();
    }
}
// ========== FIN : SOUMISSION ==========

// ========== DEBUT : ETAT ET TELECHARGEMENT ==========
async function relireEtat() {
    const club = (($('clubNameInput') || {}).value || '').trim();
    if (!club) return;
    try {
        // maybeSingle et non single : sans ligne, single leve une
        // erreur, et le modele s'appuie sur un try silencieux.
        const { data, error } = await supabasePublic
            .from('demandes_affiches')
            .select('*')
            .eq('club_nom', club)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error || !data) return;

        const badge = $('statusBadge');
        const desc = $('statusDesc');
        const section = $('downloadSection');
        const bouton = $('btnDownloadPoster');

        // La boite « Note de l'Admin » du gabarit n'etait remplie
        // par personne.
        const note = $('feedbackText');
        if (note) {
            note.textContent = data.commentaire_admin || 'Aucun retour pour le moment.';
        }

        if (data.statut === 'approuve') {
            if (section) section.classList.remove('locked');
            if (badge) { badge.textContent = 'VALIDÉE'; badge.className = 'status-badge approved'; }
            if (desc) desc.textContent = 'Affiche approuvée. Téléchargement disponible.';
            if (bouton && data.file_url) {
                bouton.disabled = false;
                bouton.onclick = function () {
                    window.open(SUPABASE_URL + '/storage/v1/object/public/'
                        + COMPARTIMENT + '/' + encodeURIComponent(data.file_url), '_blank');
                };
            }
        } else if (data.statut === 'rejete') {
            if (badge) { badge.textContent = 'REFUSÉE'; badge.className = 'status-badge pending'; }
            if (desc) desc.textContent = 'Affiche refusée. Lisez la note ci-dessous et renvoyez-en une.';
        } else if (data.statut === 'bloque') {
            if (badge) { badge.textContent = 'BLOQUÉE'; badge.className = 'status-badge pending'; }
            if (desc) desc.textContent = 'Affiche bloquée par l\'administration.';
        } else {
            if (badge) { badge.textContent = 'EN ATTENTE'; badge.className = 'status-badge pending'; }
            if (desc) desc.textContent = 'Votre affiche est en cours de validation.';
        }
    } catch (e) { /* l'etat n'est pas essentiel au travail en cours */ }
}
// ========== FIN : ETAT ET TELECHARGEMENT ==========

// ========== DEBUT : BRANCHEMENTS ==========
function brancher() {
    // ── Identite : le sous-titre suit le nom du club ──
    const nom = $('clubNameInput');
    if (nom) {
        nom.addEventListener('input', function (e) {
            if (blocs.subTitle) {
                blocs.subTitle.set('text', String(e.target.value || 'NOM DU CLUB').toUpperCase());
                // Un nom long sortirait du cadre sans cet ajustement.
                blocs.subTitle.set('fontSize', Math.round(canvas.getWidth() * 0.055));
                ajusterLargeur(blocs.subTitle);
                canvas.renderAll();
            }
        });
        let minuteur = null;
        nom.addEventListener('change', function () {
            clearTimeout(minuteur);
            minuteur = setTimeout(relireEtat, 400);
        });
    }
    const quartier = $('neighborhoodInput');
    if (quartier) {
        quartier.addEventListener('input', function (e) {
            if (blocs.infoDate) {
                const v = String(e.target.value || '').trim();
                blocs.infoDate.set('text', v ? 'Essais à ' + v : 'Date & lieu des essais');
                blocs.infoDate.set('fontSize', Math.round(canvas.getWidth() * 0.032));
                ajusterLargeur(blocs.infoDate);
                canvas.renderAll();
            }
        });
    }

    // ── Photo de fond et filtres ──
    const photo = $('imageUpload');
    if (photo) photo.addEventListener('change', function (e) { chargerPhoto(e.target.files && e.target.files[0]); });
    ['brightnessSlider', 'contrastSlider', 'blurSlider'].forEach(function (id) {
        const s = $(id);
        if (s) s.addEventListener('input', appliquerFiltres);
    });

    // ── Blocs de texte ──
    const liste = $('textElementSelector');
    if (liste) liste.addEventListener('change', selectionnerDepuisListe);

    const police = $('fontFamilySelect');
    if (police) police.addEventListener('change', function (e) {
        const t = blocCourant();
        if (t) { t.set('fontFamily', e.target.value); ajusterLargeur(t); canvas.renderAll(); }
    });

    const taille = $('fontSizeInput');
    if (taille) taille.addEventListener('input', function (e) {
        const t = blocCourant();
        const n = parseInt(e.target.value, 10);
        if (t && !isNaN(n) && n > 0) {
            t.set('fontSize', n);
            // Si la taille demandee ferait sortir le texte de
            // l'affiche, elle est ramenee — et on le DIT, en
            // remettant dans le champ la valeur reellement posee,
            // plutot que de laisser croire que 300 a ete applique.
            if (ajusterLargeur(t)) {
                e.target.value = Math.round(t.fontSize);
                showToast('Taille ramenée à ' + Math.round(t.fontSize)
                    + ' pour que le texte tienne dans l\'affiche.', 'info');
            }
            canvas.renderAll();
        }
    });

    const couleur = $('textColorPicker');
    if (couleur) couleur.addEventListener('input', function (e) {
        const t = blocCourant();
        if (t) { t.set('fill', e.target.value); canvas.renderAll(); }
    });

    const bascule = function (id, propriete, valeurA, valeurB) {
        const b = $(id);
        if (!b) return;
        b.addEventListener('click', function () {
            const t = blocCourant();
            if (!t) { showToast('Choisissez d\'abord un bloc de texte.', 'info'); return; }
            t.set(propriete, t[propriete] === valeurA ? valeurB : valeurA);
            canvas.renderAll();
        });
    };
    bascule('btnBold', 'fontWeight', 'bold', 'normal');
    bascule('btnItalic', 'fontStyle', 'italic', 'normal');
    const souligne = $('btnUnderline');
    if (souligne) souligne.addEventListener('click', function () {
        const t = blocCourant();
        if (!t) { showToast('Choisissez d\'abord un bloc de texte.', 'info'); return; }
        t.set('underline', !t.underline);
        canvas.renderAll();
    });

    // ── Couleurs ──
    const perso = $('customColorPicker');
    if (perso) perso.addEventListener('input', function (e) { appliquerCouleur(e.target.value); });

    // ── Finalisation ──
    const envoyer = $('btnSubmitPoster');
    if (envoyer) envoyer.addEventListener('click', soumettreAffiche);

    // ── La liste suit la selection faite au doigt sur le canevas ──
    canvas.on('selection:created', function (e) { refleterOutils(e.selected && e.selected[0]); });
    canvas.on('selection:updated', function (e) { refleterOutils(e.selected && e.selected[0]); });

    // ── Rotation de l'ecran : on redimensionne sans tout perdre ──
    let attente = null;
    window.addEventListener('resize', function () {
        clearTimeout(attente);
        attente = setTimeout(function () {
            const L = largeurUtile();
            if (Math.abs(L - canvas.getWidth()) < 8) return;
            const facteur = L / canvas.getWidth();
            canvas.setWidth(L);
            canvas.setHeight(Math.round(L * RAPPORT));
            canvas.getObjects().forEach(function (o) {
                o.set({
                    left: o.left * facteur,
                    top: o.top * facteur,
                    scaleX: (o.scaleX || 1) * facteur,
                    scaleY: (o.scaleY || 1) * facteur
                });
                if (o.fontSize) o.set('fontSize', o.fontSize * facteur);
                o.setCoords();
            });
            ajusterTousLesBlocs();
            canvas.renderAll();
        }, 250);
    });
}
// ========== FIN : BRANCHEMENTS ==========

// ========== DEBUT : DEMARRAGE ==========
function demarrer() {
    if (typeof fabric === 'undefined') {
        // Sans Fabric.js, la page serait muette et le visiteur ne
        // saurait pas pourquoi.
        showToast('La bibliothèque de dessin n\'a pas pu être chargée. '
            + 'Vérifiez votre connexion et rechargez la page.', 'error');
        return;
    }
    if (!creerCanevas()) {
        showToast('Le canevas est introuvable sur cette page.', 'error');
        return;
    }
    poserBlocs();
    poserSceauTrinite();
    construirePalette();
    selectionnerDepuisListe();
    brancher();
    canvas.renderAll();
    relireEtat();

    // Les polices Google arrivent APRES le premier rendu : la
    // largeur d'un texte change alors, et un bloc ajuste avant leur
    // arrivee peut se remettre a depasser. On re-ajuste quand le
    // navigateur annonce qu'elles sont pretes.
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(function () { ajusterTousLesBlocs(); });
    }
}

// Un ecouteur pose APRES que DOMContentLoaded soit passe ne se
// declenche jamais : la page resterait inerte.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', demarrer);
} else {
    demarrer();
}
// ========== FIN : DEMARRAGE ==========
// ========== FIN DE CREATEUR_AFFICHE.JS ==========

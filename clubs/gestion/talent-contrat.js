// ========== TALENT-CONTRAT.JS ==========
// ========== DÉBUT : CONFIGURATION SUPABASE ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// ========== FIN : CONFIGURATION SUPABASE ==========

// ========== DÉBUT : VARIABLES GLOBALES ==========
let currentTalent = null;
let currentClub = null;
let allTemplates = [];
let activeTemplate = null;
let canvas = null;
let ctx = null;
let isDrawing = false;
let lastX = 0, lastY = 0;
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

// sanitizeHtml vit maintenant dans assets/assainir.js, charge
// avant ce script. L'ancienne version etait une LISTE NOIRE qui
// exigeait des guillemets autour du gestionnaire : « <img src=x
// onerror=alert(1)> », sans guillemets, passait intact. La
// nouvelle est une liste blanche, et ne garde que ce qu'elle
// connait.
// Une fonction de securite dupliquee neuf fois, c'etait neuf
// endroits a corriger le jour ou l'on trouve un trou.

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
    toast.innerHTML = `
        <div class="toast-icon"><i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle'}"></i></div>
        <div class="toast-content">${escapeHtml(message)}</div>
        <button class="toast-close"><i class="fas fa-times"></i></button>
    `;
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
// ========== FIN : FONCTIONS UTILITAIRES ==========

// ========== DÉBUT : CHARGEMENT DES TEMPLATES ==========
async function loadTemplates() {
    try {
        const { data, error } = await supabasePublic
            .from('nosclub_contrats_templates')
            .select('*')
            .in('type_contrat', ['talent', 'reglement'])
            .eq('actif', true)
            .order('id', { ascending: true });

        if (error) throw error;
        allTemplates = data || [];
        if (allTemplates.length === 0) {
            document.getElementById('contratContent').innerHTML = '<p class="error-message">Aucun document disponible pour le moment.</p>';
            return;
        }

        renderTabs();
        switchDocument(allTemplates[0]);
    } catch (err) {
        console.error(err);
        document.getElementById('contratContent').innerHTML = '<p class="error-message">Erreur de chargement des documents.</p>';
    }
}

function renderTabs() {
    const tabsContainer = document.getElementById('contratTabs');
    if (!tabsContainer) return;
    tabsContainer.innerHTML = allTemplates.map((tpl, idx) => `
        <button class="tab-btn ${idx === 0 ? 'active' : ''}" data-id="${escapeHtml(tpl.id)}">
            <i class="fas fa-file-alt"></i> ${escapeHtml(tpl.titre)}
        </button>
    `).join('');

    tabsContainer.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tpl = allTemplates.find(t => t.id == btn.dataset.id);
            if (tpl) switchDocument(tpl);
        });
    });
}

function switchDocument(template) {
    activeTemplate = template;

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.id == template.id) btn.classList.add('active');
    });

    let contenu = template.contenu_html;

    if (currentTalent) {
        contenu = contenu
            .replace(/{{president_nom_complet}}/g, 'Sètondji Léonce Régis DOSSOU-YOVO')
            .replace(/{{signataire_nom}}/g, escapeHtml(currentTalent.nom_complet || 'Non désigné'))
            .replace(/{{signataire_role}}/g, 'Talent');
    }

    document.getElementById('contratContent').innerHTML = sanitizeHtml(contenu);
}
// ========== FIN : CHARGEMENT DES TEMPLATES ==========

// ========== DÉBUT : CHARGEMENT DU TALENT ==========
async function loadTalentData(talentId) {
    try {
        const { data: inscription, error } = await supabasePublic
            .from('nosclub_inscriptions')
            .select('id, club_id, nom_complet')
            .eq('id', talentId)
            .single();

        if (error || !inscription) throw error || new Error('Talent introuvable.');

        currentTalent = inscription;

        const { data: club } = await supabasePublic
            .from('nosclub_clubs')
            .select('id, nom')
            .eq('id', inscription.club_id)
            .single();

        currentClub = club;

        if (activeTemplate) {
            switchDocument(activeTemplate);
        }

        await checkExistingSignature();
    } catch (err) {
        console.error(err);
        showToast('Erreur de chargement des données du talent.', 'error');
    }
}

async function checkExistingSignature() {
    if (!currentTalent) return;
    try {
        const { data, error } = await supabasePublic
            .from('nosclub_contrats')
            .select('id, signe_le, type_signataire')
            .eq('inscription_id', currentTalent.id)
            .eq('type_signataire', 'talent')
            .maybeSingle();

        if (data) {
            document.getElementById('signatureStatus').innerHTML = `<i class="fas fa-check-circle" style="color:var(--success)"></i> Contrat talent signé le ${new Date(data.signe_le).toLocaleDateString('fr-FR')}.`;
            document.getElementById('saveSignatureBtn').disabled = true;
            document.getElementById('clearSignatureBtn').disabled = true;
        }
    } catch (err) {
        console.error(err);
    }
}
// ========== FIN : CHARGEMENT DU TALENT ==========

// ========== DÉBUT : GESTION DU CANVAS DE SIGNATURE ==========
function initCanvas() {
    canvas = document.getElementById('signatureCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    // Le dessin est calé sur la taille affichée (le trait tombe exactement sous le doigt) et le cadre est grand : voir assets/signature-confort.js
    function reglerTrait() { ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
    if (window.HubiSignature) {
        HubiSignature.ajuster(canvas, { conserver: true });
        HubiSignature.observer(canvas, function () { HubiSignature.ajuster(canvas, { conserver: true }); reglerTrait(); });
    }
    reglerTrait();

    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    canvas.addEventListener('mouseup', stopDrawing);
    canvas.addEventListener('mouseout', stopDrawing);

    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', stopDrawing);

    document.getElementById('clearSignatureBtn').addEventListener('click', clearCanvas);
    document.getElementById('saveSignatureBtn').addEventListener('click', saveSignature);

    const adresseInput = document.getElementById('adresseSignataire');
    const luCheckbox = document.getElementById('luApprouve');
    if (adresseInput) adresseInput.addEventListener('input', updateSignatureButtonState);
    if (luCheckbox) luCheckbox.addEventListener('change', updateSignatureButtonState);

    updateSignatureButtonState();
}

function updateSignatureButtonState() {
    const btn = document.getElementById('saveSignatureBtn');
    const adresse = document.getElementById('adresseSignataire')?.value.trim();
    const lu = document.getElementById('luApprouve')?.checked;
    const idPresent = currentTalent !== null && currentClub !== null;
    btn.disabled = !idPresent || !adresse || !lu;
}

function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    let x, y;
    if (e.touches) {
        x = e.touches[0].clientX - rect.left;
        y = e.touches[0].clientY - rect.top;
    } else {
        x = e.clientX - rect.left;
        y = e.clientY - rect.top;
    }
    return { x, y };
}

function startDrawing(e) {
    isDrawing = true;
    const coords = getCanvasCoords(e);
    lastX = coords.x;
    lastY = coords.y;
}

function draw(e) {
    if (!isDrawing) return;
    e.preventDefault();
    const coords = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
    lastX = coords.x;
    lastY = coords.y;
}

function stopDrawing() {
    isDrawing = false;
}

function handleTouchStart(e) {
    e.preventDefault();
    const coords = getCanvasCoords(e);
    lastX = coords.x;
    lastY = coords.y;
    isDrawing = true;
}

function handleTouchMove(e) {
    e.preventDefault();
    if (!isDrawing) return;
    const coords = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
    lastX = coords.x;
    lastY = coords.y;
}

function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

async function saveSignature() {
    if (!currentTalent || !currentClub || !activeTemplate) {
        showToast('La signature nécessite que vous soyez connecté via votre compte talent.', 'warning');
        return;
    }
    const adresse = document.getElementById('adresseSignataire').value.trim();
    const lu = document.getElementById('luApprouve').checked;
    if (!adresse) {
        showToast('Veuillez renseigner votre adresse complète.', 'warning');
        return;
    }
    if (!lu) {
        showToast('Vous devez confirmer avoir lu et approuvé le contrat.', 'warning');
        return;
    }

    const signatureData = window.HubiSignature ? HubiSignature.exporter(canvas, 'image/png', undefined, function (t, q) { return canvas.toDataURL(t, q); }) : canvas.toDataURL('image/png');
    if (!signatureData || signatureData === 'data:,') {
        showToast('Veuillez dessiner votre signature.', 'warning');
        return;
    }

    let contenuFinal = activeTemplate.contenu_html
        .replace(/{{president_nom_complet}}/g, 'Sètondji Léonce Régis DOSSOU-YOVO')
        .replace(/{{signataire_nom}}/g, escapeHtml(currentTalent.nom_complet || 'Non désigné'))
        .replace(/{{signataire_role}}/g, 'Talent');

    try {
        const { error } = await supabasePublic
            .from('nosclub_contrats')
            .insert([{
                club_id: currentClub.id,
                inscription_id: currentTalent.id,
                type_signataire: 'talent',
                contenu_contrat: contenuFinal,
                signature_data: signatureData,
                adresse: adresse,
                signe_le: new Date().toISOString()
            }]);

        if (error) throw error;

        showToast('Contrat signé avec succès !', 'success');
        document.getElementById('saveSignatureBtn').disabled = true;
        document.getElementById('clearSignatureBtn').disabled = true;
        document.getElementById('adresseSignataire').disabled = true;
        document.getElementById('luApprouve').disabled = true;
        document.getElementById('signatureStatus').innerHTML = `<i class="fas fa-check-circle" style="color:var(--success)"></i> Contrat enregistré.`;
    } catch (err) {
        console.error(err);
        showToast('Erreur lors de l\'enregistrement.', 'error');
    }
}
// ========== FIN : GESTION DU CANVAS DE SIGNATURE ==========

// ========== DÉBUT : MENU MOBILE ET DÉCONNEXION ==========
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

const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        NosClubsSession.fermer();
        window.location.href = 'nos-clubs-login.html';
    });
}
// ========== FIN : MENU MOBILE ET DÉCONNEXION ==========

// ========== INITIALISATION ==========
document.addEventListener('DOMContentLoaded', async () => {
    await loadTemplates();

    const talentId = NosClubsSession.id('talent');
    if (talentId) {
        await loadTalentData(talentId);
    } else {
        document.getElementById('saveSignatureBtn').disabled = true;
        document.getElementById('clearSignatureBtn').disabled = true;
        document.getElementById('signatureStatus').innerHTML = 'Connectez-vous avec votre compte talent pour pouvoir signer.';
    }

    initCanvas();
});
// ========== FIN DE TALENT-CONTRAT.JS ==========
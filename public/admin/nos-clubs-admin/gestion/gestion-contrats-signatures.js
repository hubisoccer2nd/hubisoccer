/* DEBUT : public/admin/nos-clubs-admin/gestion/gestion-contrats-signatures.js */
// ========== GESTION-CONTRATS-SIGNATURES.JS ==========
// ========== DÉBUT : CONFIGURATION SUPABASE ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabaseAdmin = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// ========== FIN : CONFIGURATION SUPABASE ==========

// ========== DÉBUT : VARIABLES GLOBALES ==========
let allSignatures = [];
// ========== FIN : VARIABLES GLOBALES ==========

// ========== DÉBUT : FONCTIONS UTILITAIRES ==========
function showToast(message, type = 'info', duration = 15000) {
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

function showLoader() { document.getElementById('globalLoader').style.display = 'flex'; }
function hideLoader() { document.getElementById('globalLoader').style.display = 'none'; }

function formatDate(dateStr) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
// ========== FIN : FONCTIONS UTILITAIRES ==========

// ========== DÉBUT : CHARGEMENT DES SIGNATURES ==========
async function loadSignatures() {
    showLoader();
    try {
        const { data, error } = await supabaseAdmin
            .from('nosclub_contrats')
            .select('*')
            .order('signe_le', { ascending: false });
        if (error) throw error;
        allSignatures = data || [];
        renderSignaturesTable();
    } catch (err) {
        console.error(err);
        showToast('Erreur chargement signatures', 'error');
    } finally {
        hideLoader();
    }
}

function getFilteredSignatures() {
    const type = document.getElementById('typeFilter').value;
    const date = document.getElementById('dateFilter').value;
    return allSignatures.filter(sig => {
        const matchType = type === 'all' || sig.type_signataire === type;
        const sigDate = sig.signe_le ? sig.signe_le.split('T')[0] : '';
        const matchDate = !date || sigDate === date;
        return matchType && matchDate;
    });
}

function renderSignaturesTable() {
    const tbody = document.getElementById('signaturesBody');
    if (!tbody) return;
    const filtered = getFilteredSignatures();
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-message">Aucune signature trouvée.</td></tr>';
        return;
    }
    tbody.innerHTML = filtered.map(sig => {
        return `
            <tr data-id="${escapeHtml(sig.id)}">
                <td class="id-cell">${escapeHtml(sig.id)}</td>
                <td>${escapeHtml(sig.type_signataire === 'talent' ? 'Talent #' + sig.inscription_id : 'Club #' + sig.inscription_id)}</td>
                <td>${escapeHtml(sig.type_signataire)}</td>
                <td>${formatDate(sig.signe_le)}</td>
                <td>${escapeHtml(sig.adresse || '-')}</td>
                <td class="actions-cell">
                    <button class="btn-icon btn-view" data-id="${escapeHtml(sig.id)}" title="Voir le contrat"><i class="fas fa-eye"></i></button>
                    <button class="btn-icon btn-delete" data-id="${escapeHtml(sig.id)}" title="Supprimer"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>
        `;
    }).join('');
    tbody.querySelectorAll('.btn-view').forEach(b => b.addEventListener('click', () => openViewModal(b.dataset.id)));
    tbody.querySelectorAll('.btn-delete').forEach(b => b.addEventListener('click', () => deleteSignature(b.dataset.id)));
}
// ========== FIN : CHARGEMENT DES SIGNATURES ==========

// ========== DÉBUT : MODALE VISUALISATION ==========
async function openViewModal(id) {
    const sig = allSignatures.find(s => s.id == id);
    if (!sig) return;

    // Contenu du contrat
    document.getElementById('viewContent').innerHTML = sanitizeHtml(sig.contenu_contrat || 'Contrat non disponible.');

    // Image de la signature
    const signatureContainer = document.getElementById('viewSignature');
    if (sig.signature_data) {
        signatureContainer.innerHTML = `<img src="${urlSure(sig.signature_data)}" alt="Signature" style="max-width: 300px; border: 1px solid var(--light-gray); border-radius: 12px;">`;
    } else {
        signatureContainer.innerHTML = '<p>Aucune signature enregistrée.</p>';
    }

    // Bouton imprimer
    const printBtn = document.getElementById('printContractBtn');
    printBtn.onclick = () => imprimerContrat(sig);

    document.getElementById('viewModal').classList.add('active');
}

function imprimerContrat(sig) {
    const contenu = sig.contenu_contrat || '';
    const signatureHtml = sig.signature_data
        ? `<img src="${urlSure(sig.signature_data)}" style="max-width: 300px;">`
        : '<p>Aucune signature</p>';
    const dateSignature = sig.signe_le ? new Date(sig.signe_le).toLocaleDateString('fr-FR') : '';
    const fenetre = window.open('', '_blank', 'width=800,height=600');
    fenetre.document.write(`
        <html>
            <head>
                <title>Contrat signé</title>
                <style>
                    body { font-family: 'Poppins', sans-serif; padding: 40px; line-height: 1.6; }
                    .signature { margin-top: 40px; border-top: 1px solid #ccc; padding-top: 20px; }
                    img { max-width: 300px; }
                </style>
            </head>
            <body>
                ${sanitizeHtml(contenu)}
                <div class="signature">
                    <p><strong>Signé le :</strong> ${dateSignature}</p>
                    <p><strong>Adresse :</strong> ${escapeHtml(sig.adresse || 'Non renseignée')}</p>
                    <div>${signatureHtml}</div>
                </div>
            </body>
        </html>
    `);
    fenetre.document.close();
    fenetre.onload = () => fenetre.print();
}
// ========== FIN : MODALE VISUALISATION ==========

// ========== DÉBUT : SUPPRESSION ==========
async function deleteSignature(id) {
    if (!(await hubiConfirmer('Supprimer définitivement cette signature ?'))) return;
    showLoader();
    try {
        const { error } = await supabaseAdmin
            .from('nosclub_contrats')
            .delete()
            .eq('id', id);
        if (error) throw error;
        showToast('Signature supprimée.', 'success');
        loadSignatures();
    } catch (err) {
        console.error(err);
        showToast('Erreur suppression signature.', 'error');
    } finally {
        hideLoader();
    }
}
// ========== FIN : SUPPRESSION ==========

// ========== DÉBUT : FERMETURE MODALES ==========
function closeAllModals() { document.querySelectorAll('.modal').forEach(m => m.classList.remove('active')); }
document.querySelectorAll('.close-modal').forEach(btn => btn.addEventListener('click', closeAllModals));
window.addEventListener('click', (e) => { if (e.target.classList.contains('modal')) closeAllModals(); });
// ========== FIN : FERMETURE MODALES ==========

// ========== DÉBUT : ÉVÉNEMENTS FILTRES ==========
document.getElementById('typeFilter').addEventListener('change', renderSignaturesTable);
document.getElementById('dateFilter').addEventListener('change', renderSignaturesTable);
document.getElementById('refreshBtn').addEventListener('click', () => {
    loadSignatures();
    showToast('Liste rafraîchie.', 'success');
});
// ========== FIN : ÉVÉNEMENTS FILTRES ==========

// ========== DÉBUT : MENU MOBILE ET DÉCONNEXION ==========
const menuToggle = document.getElementById('menuToggle');
const navLinks = document.getElementById('navLinks');
if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => { navLinks.classList.toggle('active'); menuToggle.classList.toggle('open'); });
    document.addEventListener('click', (e) => {
        if (!navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
            navLinks.classList.remove('active'); menuToggle.classList.remove('open');
        }
    });
}
const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        // VRAIE DÉCONNEXION
        localStorage.removeItem('hubiLang');
        window.location.href = '../../../index.html';
    });
}
// ========== FIN : MENU MOBILE ET DÉCONNEXION ==========

// ========== INITIALISATION ==========
document.addEventListener('DOMContentLoaded', () => {
    loadSignatures();
});
// ========== FIN DE GESTION-CONTRATS-SIGNATURES.JS ==========
/* FIN : public/admin/nos-clubs-admin/gestion/gestion-contrats-signatures.js */

// ========== DEBUT : ADRESSE SURE ==========
// Une adresse qui part dans un src= ou un href= demande plus que
// l'echappement des guillemets. Echapper empeche de SORTIR de
// l'attribut ; mais « javascript:alert(1) » execute du code sans
// avoir besoin d'en sortir, et « data:text/html,... » ouvre une page
// entiere ecrite par celui qui a rempli le champ.
//
// On n'accepte donc que trois formes :
//   · http:// et https://
//   · une image en data: (ce que rend un canvas, pour une signature)
//   · un chemin relatif SANS deux-points — donc sans schema possible
// Tout le reste devient une chaine vide : l'image ne s'affiche pas,
// ce qui est le bon comportement pour une adresse qu'on ne reconnait
// pas.
function urlSure(u) {
    const s = String(u === null || u === undefined ? '' : u).trim();
    const accepte =
        /^https?:\/\/[^\s"'<>]+$/i.test(s)
        || /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+\/=]+$/i.test(s)
        // « //evil.example.com » n'a pas de schema et passait ce
        // filtre : c'est une adresse RELATIVE AU PROTOCOLE, le
        // navigateur y ajoute https: et part sur un autre domaine.
        || (s.slice(0, 2) !== '//' && /^[A-Za-z0-9_\-.\/]+$/.test(s));
    return accepte ? s.replace(/"/g, '&quot;') : '';
}
// ========== FIN : ADRESSE SURE ==========
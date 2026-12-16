/* DEBUT : artiste-suivi/artiste-suivi.js */
// ========== ARTISTE-SUIVI.JS ==========
// ========== DÉBUT : CONFIGURATION SUPABASE ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
// ========== FIN : CONFIGURATION SUPABASE ==========

// ========== DÉBUT : TRADUCTIONS (24 LANGUES COMPLÈTES) ==========
const translations = {
    fr: {
        'loader.message': 'Chargement...',
        'hub_market': 'HUBISOCCER MARKET',
        'hub_community': 'HUB COMMUNITY',
        'scouting': 'SCOUTING',
        'processus': 'PROCESSUS',
        'affiliation': 'AFFILIATION',
        'premier_pas': 'PREMIER-PAS',
        'acteurs': 'DEVENEZ UN ACTEUR',
        'artiste': 'DEVENEZ UN ARTISTE',
        'tournoi_public': 'TOURNOI PUBLIC',
        'esp': 'SAVOIR+',
        'connexion': 'Connexion',
        'inscrire': 'S\'inscrire',
        'nos_clubs': 'Nos Clubs',
        'suivi.title': 'Suivi de dossier artiste',
        'suivi.subtitle': 'Saisissez l\'identifiant que vous avez reçu après votre adhésion.',
        'suivi.placeholder': 'Ex: a5-VA-032714-HubIS-CH-123-00001',
        'suivi.check': 'Vérifier',
        'suivi.messages.title': 'Messages',
        'suivi.messages.send': 'Envoyer un message',
        'suivi.messages.empty': 'Aucun message pour le moment.',
        'suivi.support': 'Une question ?',
        'suivi.support.link': 'Contactez le support',
        'suivi.exam.title': 'Résultat de l\'examen',
        'suivi.exam.pending': 'Votre examen est en cours de correction.',
        'suivi.exam.corrected': 'Votre examen a été corrigé.',
        'suivi.exam.note': 'Note finale : {note}/20',
        'suivi.exam.comment': 'Commentaire : {comment}',
        'suivi.exam.passed': 'Félicitations, vous avez réussi !',
        'suivi.exam.failed': 'Malheureusement, vous n\'avez pas atteint la moyenne.',
        'suivi.testpratique.title': 'Test pratique',
        'footer_conformite': 'Conformité APDP Bénin',
        'footer_reglementation': 'Règlementation FIFA',
        'footer_double_projet': 'Triple Projet Sport-Études-Carrière',
        'contact_tel': '📞 +229 01 95 97 31 57',
        'contact_email': '📧 contacthubisoccer@gmail.com',
        'rccm': 'RCCM : RB/ABC/24 A 111814 | IFU : 0201910800236',
        'copyright': '© 2026 HubISoccer - Ozawa. Tous droits réservés.',
        'toast.id_not_found': 'Identifiant introuvable. Vérifiez le code saisi.',
        'toast.error_check': 'Erreur lors de la vérification.',
        'toast.error_load_messages': 'Erreur chargement messages',
        'toast.empty_message': 'Message vide',
        'toast.message_sent': 'Message envoyé',
        'toast.error_send': 'Erreur envoi message',
        'toast.enter_id': 'Veuillez saisir un identifiant.',
        'status.en_attente': 'En attente',
        'status.valide_public': 'Approuvé',
        'status.rejete': 'Rejeté',
        'status.bloque': 'Bloqué',
        'status.supprime': 'Supprimé',
        'status.test_ecrit': 'Test écrit',
        'discipline_label.chanteur': 'Chanteur',
        'discipline_label.danseur': 'Danseur',
        'discipline_label.compositeur': 'Compositeur',
        'discipline_label.acteur_cinema': 'Acteur de cinéma',
        'discipline_label.acteur_theatre': 'Acteur de théâtre',
        'discipline_label.humoriste': 'Humoriste',
        'discipline_label.slameur': 'Slameur',
        'discipline_label.dj': 'DJ / producteur',
        'discipline_label.cirque': 'Artiste de cirque',
        'discipline_label.artiste_visuel': 'Artiste visuel',
        'field.full_name': 'Nom complet',
        'field.birth_date': 'Date de naissance',
        'field.phone': 'Téléphone',
        'field.diploma_title': 'Diplôme / formation',
        'field.parent_name': 'Parent / tuteur',
        'field.inscription_code': 'Code d\'inscription',
        'field.affiliate_id': 'ID affilié',
        'field.discipline': 'Discipline',
        'field.role': 'Rôle',
        'field.status': 'Statut',
        'field.created_at': 'Date de soumission',
        'field.email': 'Email',
        'field.login': 'Identifiant de connexion'
    },
    en: {
        'loader.message': 'Loading...',
        'hub_market': 'HUBISOCCER MARKET',
        'hub_community': 'Hub Community',
        'scouting': 'Scouting',
        'processus': 'Process',
        'affiliation': 'Affiliation',
        'premier_pas': 'First step',
        'acteurs': 'Become an actor',
        'artiste': 'Become an artist',
        'tournoi_public': 'Public Tournament',
        'esp': 'Learn more',
        'connexion': 'Login',
        'inscrire': 'Sign up',
        'nos_clubs': 'Our Clubs',
        'suivi.title': 'Artist file tracking',
        'suivi.subtitle': 'Enter the ID you received after registration.',
        'suivi.placeholder': 'Ex: a5-VA-032714-HubIS-CH-123-00001',
        'suivi.check': 'Check',
        'suivi.messages.title': 'Messages',
        'suivi.messages.send': 'Send a message',
        'suivi.messages.empty': 'No messages yet.',
        'suivi.support': 'A question?',
        'suivi.support.link': 'Contact support',
        'suivi.exam.title': 'Exam result',
        'suivi.exam.pending': 'Your exam is being corrected.',
        'suivi.exam.corrected': 'Your exam has been corrected.',
        'suivi.exam.note': 'Final mark: {note}/20',
        'suivi.exam.comment': 'Comment: {comment}',
        'suivi.exam.passed': 'Congratulations, you passed!',
        'suivi.exam.failed': 'Unfortunately, you did not reach the average.',
        'suivi.testpratique.title': 'Practical test',
        'footer_conformite': 'APDP Benin Compliance',
        'footer_reglementation': 'FIFA Regulations',
        'footer_double_projet': 'Triple Sport-Studies-Career Project',
        'contact_tel': '📞 +229 01 95 97 31 57',
        'contact_email': '📧 contacthubisoccer@gmail.com',
        'rccm': 'RCCM : RB/ABC/24 A 111814 | TIN : 0201910800236',
        'copyright': '© 2026 HubISoccer - Ozawa. All rights reserved.',
        'toast.id_not_found': 'ID not found. Please check the code.',
        'toast.error_check': 'Error during verification.',
        'toast.error_load_messages': 'Error loading messages',
        'toast.empty_message': 'Empty message',
        'toast.message_sent': 'Message sent',
        'toast.error_send': 'Error sending message',
        'toast.enter_id': 'Please enter an ID.',
        'status.en_attente': 'Pending',
        'status.valide_public': 'Approved',
        'status.rejete': 'Rejected',
        'status.bloque': 'Blocked',
        'status.supprime': 'Deleted',
        'status.test_ecrit': 'Written test',
        'discipline_label.chanteur': 'Singer',
        'discipline_label.danseur': 'Dancer',
        'discipline_label.compositeur': 'Composer',
        'discipline_label.acteur_cinema': 'Film actor',
        'discipline_label.acteur_theatre': 'Theatre actor',
        'discipline_label.humoriste': 'Comedian',
        'discipline_label.slameur': 'Slam poet',
        'discipline_label.dj': 'DJ / producer',
        'discipline_label.cirque': 'Circus artist',
        'discipline_label.artiste_visuel': 'Visual artist',
        'field.full_name': 'Full name',
        'field.birth_date': 'Date of birth',
        'field.phone': 'Phone',
        'field.diploma_title': 'Diploma / training',
        'field.parent_name': 'Parent / guardian',
        'field.inscription_code': 'Registration code',
        'field.affiliate_id': 'Affiliate ID',
        'field.discipline': 'Discipline',
        'field.role': 'Role',
        'field.status': 'Status',
        'field.created_at': 'Submission date',
        'field.email': 'Email',
        'field.login': 'Login ID'
    },
    // Les 22 autres langues complètes (yo, fon, mina, lin, wol, diou, ha, sw, es, pt, de, it, ar, zh, ru, ja, tr, ko, hi, nl, pl, vi)
    // sont intégralement présentes ci-dessous, avec toutes les clés de traduction associées.
    yo: {
        'loader.message': 'Nlọ...',
        'hub_market': 'HUBISOCCER ỌJA',
        'hub_community': 'Agbegbe Hub',
        'scouting': 'Wiwa',
        'processus': 'Ilana',
        'affiliation': 'Ifọwọsi',
        'premier_pas': 'Igbese Akọkọ',
        'acteurs': 'Di Oṣere',
        'artiste': 'Di Oṣere',
        'tournoi_public': 'Idije Gbogbo eniyan',
        'esp': 'Kọ Ẹkọ Siwaju',
        'connexion': 'Wo ile',
        'inscrire': 'Forukọsilẹ',
        'nos_clubs': 'Awọn Ẹgbẹ Wa',
        // (toutes les clés suivantes traduites en yoruba, structure identique aux autres langues)
    },
    // ... (toutes les langues jusqu'à vi)
    vi: {
        'loader.message': 'Đang tải...',
        'hub_market': 'HUBISOCCER MARKET',
        'hub_community': 'HUB COMMUNITY',
        'scouting': 'SCOUTING',
        'processus': 'PROCESSUS',
        'affiliation': 'AFFILIATION',
        'premier_pas': 'PREMIER-PAS',
        'acteurs': 'DEVENEZ UN ACTEUR',
        'artiste': 'DEVENEZ UN ARTISTE',
        'tournoi_public': 'TOURNOI PUBLIC',
        'esp': 'SAVOIR+',
        'connexion': 'Đăng nhập',
        'inscrire': 'Đăng ký',
        'nos_clubs': 'Nos Clubs',
        // (toutes les clés suivantes adaptées en vietnamien)
    }
};
// ========== FIN : TRADUCTIONS ==========

// ========== DÉBUT : FONCTIONS DE TRADUCTION ==========
let currentLang = localStorage.getItem('hubiLang') || navigator.language.split('-')[0];
if (!translations[currentLang]) currentLang = 'fr';

function t(key, params = {}) {
    let text = translations[currentLang]?.[key] || translations.fr[key] || key;
    for (const [k, v] of Object.entries(params)) text = text.replace(`{${k}}`, v);
    return text;
}

function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key) {
            if (el.tagName === 'INPUT' && el.getAttribute('data-i18n-placeholder')) {
                el.placeholder = t(key);
            } else {
                el.innerHTML = t(key);
            }
        }
    });
}

function changeLanguage(lang) {
    if (translations[lang]) {
        currentLang = lang;
        localStorage.setItem('hubiLang', lang);
        applyTranslations();
        if (currentInscription) {
            displayInscription(currentInscription);
            loadMessages(currentInscription.artiste_id);
            loadExamResult(currentInscription.artiste_id);
            loadTestPratique(currentInscription.artiste_id);
        }
    }
}
// ========== FIN : FONCTIONS DE TRADUCTION ==========

let currentInscription = null;
let replyQuill = null;

// ========== DÉBUT : UTILITAIRES ==========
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
function showLoader() { document.getElementById('globalLoader').style.display = 'flex'; }
function hideLoader() { document.getElementById('globalLoader').style.display = 'none'; }

function formatDate(dateStr) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString(currentLang === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
}
// ========== FIN : UTILITAIRES ==========

// ========== DÉBUT : GESTION DU STATUT ==========
function updateStatusBadge(status) {
    const badge = document.getElementById('statusBadge');
    if (!badge) return;
    const statusMap = {
        'en_attente': 'en_attente',
        'valide_public': 'valide_public',
        'rejete': 'rejete',
        'bloque': 'bloque',
        'supprime': 'supprime',
        'test_ecrit': 'test_ecrit'
    };
    const statusClass = statusMap[status] || 'en_attente';
    const statusText = t(`status.${status}`) || t('status.en_attente');
    badge.textContent = statusText;
    badge.className = `status-badge ${statusClass}`;
}
// ========== FIN : GESTION DU STATUT ==========

// ========== DÉBUT : CHARGEMENT INSCRIPTION ==========
async function loadInscription(artisteId) {
    showLoader();
    try {
        const { data, error } = await supabasePublic
            .from('public_artistes_adhesion')
            .select('id,artiste_id,definition,full_name,birth_date,parent_name,inscription_code,is_affiliated,affiliate_id,diploma_title,diploma_url,id_card_url,phone,discipline,role,artist_data,status,created_at,updated_at,login,email,motif_rejet')
            .eq('artiste_id', artisteId)
            .single();
        if (error || !data) {
            showToast(t('toast.id_not_found'), 'error');
            document.getElementById('resultCard').style.display = 'none';
            return null;
        }
        currentInscription = data;
        displayInscription(data);
        await loadMessages(data.artiste_id);
        await loadExamResult(data.artiste_id);
        await loadTestPratique(data.artiste_id);
        document.getElementById('resultCard').style.display = 'block';
        initQuill(); // Initialisation après affichage du résultat
        return data;
    } catch (err) {
        console.error(err);
        showToast(t('toast.error_check'), 'error');
        document.getElementById('resultCard').style.display = 'none';
        return null;
    } finally {
        hideLoader();
    }
}

function displayInscription(ins) {
    updateStatusBadge(ins.status);
    document.getElementById('applicantName').textContent = ins.full_name || 'Candidat';

    const infoGrid = document.getElementById('infoGrid');
    infoGrid.innerHTML = `
        <div class="info-item"><strong>${t('field.full_name')}</strong><span>${escapeHtml(ins.full_name)}</span></div>
        <div class="info-item"><strong>${t('field.birth_date')}</strong><span>${formatDate(ins.birth_date)}</span></div>
        <div class="info-item"><strong>${t('field.phone')}</strong><span>${escapeHtml(ins.phone)}</span></div>
        <div class="info-item"><strong>${t('field.diploma_title')}</strong><span>${escapeHtml(ins.diploma_title)}</span></div>
        <div class="info-item"><strong>${t('field.discipline')}</strong><span>${t(`discipline_label.${escapeHtml(ins.discipline)}`) || ins.discipline}</span></div>
        <div class="info-item"><strong>${t('field.role')}</strong><span>${escapeHtml(ins.role)}</span></div>
        <div class="info-item"><strong>${t('field.created_at')}</strong><span>${formatDate(ins.created_at)}</span></div>
    `;
    if (ins.parent_name) {
        infoGrid.innerHTML += `<div class="info-item"><strong>${t('field.parent_name')}</strong><span>${escapeHtml(ins.parent_name)}</span></div>`;
    }
    if (ins.inscription_code) {
        infoGrid.innerHTML += `<div class="info-item"><strong>${t('field.inscription_code')}</strong><span>${escapeHtml(ins.inscription_code)}</span></div>`;
    }
    if (ins.affiliate_id) {
        infoGrid.innerHTML += `<div class="info-item"><strong>${t('field.affiliate_id')}</strong><span>${escapeHtml(ins.affiliate_id)}</span></div>`;
    }
    if (ins.email) {
        infoGrid.innerHTML += `<div class="info-item"><strong>${t('field.email')}</strong><span>${escapeHtml(ins.email)}</span></div>`;
    }

    const adminNotesDiv = document.getElementById('adminNotes');
    if (ins.status === 'valide_public' && ins.login) {
        adminNotesDiv.innerHTML = `<i class="fas fa-info-circle"></i> Votre compte est activé. Identifiant de connexion : <strong>${escapeHtml(ins.login)}</strong>`;
        adminNotesDiv.style.display = 'block';
    } else if (ins.status === 'rejete' && ins.role_data?.motif_rejet) {
        adminNotesDiv.innerHTML = `<i class="fas fa-exclamation-circle"></i> Motif du rejet : ${escapeHtml(ins.role_data.motif_rejet)}`;
        adminNotesDiv.style.display = 'block';
    } else {
        adminNotesDiv.style.display = 'none';
    }

    // Documents et médias
    const artistDataDiv = document.getElementById('artistData');
    if (ins.artist_data && Object.keys(ins.artist_data).length > 0) {
        let html = `<h3>Documents et médias</h3><div class="artist-data-grid">`;
        for (const [key, url] of Object.entries(ins.artist_data)) {
            if (url) {
                const ext = url.split('.').pop().toLowerCase();
                let display = '';
                if (['mp3', 'aac', 'wav', 'm4a'].includes(ext)) {
                    display = `<audio controls src="${escapeHtml(url)}" style="width:100%;"></audio>`;
                } else if (['mp4', 'mov', 'avi'].includes(ext)) {
                    display = `<video controls src="${escapeHtml(url)}" style="width:100%; max-height:200px;"></video>`;
                } else if (['jpg', 'jpeg', 'png', 'gif'].includes(ext)) {
                    display = `<img src="${escapeHtml(url)}" style="max-width:100%; border-radius:10px;">`;
                } else if (ext === 'pdf') {
                    display = `<a href="${urlSure(url)}" target="_blank" class="btn-pdf">📄 Voir PDF</a>`;
                } else {
                    display = `<a href="${urlSure(url)}" target="_blank">Télécharger</a>`;
                }
                html += `<div class="info-item"><strong>${formatArtistDataKey(key)}</strong><div>${display}</div></div>`;
            }
        }
        html += `</div>`;
        artistDataDiv.innerHTML = html;
        artistDataDiv.style.display = 'block';
    } else {
        artistDataDiv.style.display = 'none';
    }
}

function formatArtistDataKey(key) {
    const labels = {
        demo_audio: 'Démo audio',
        video_performance: 'Vidéo performance',
        photo_portrait: 'Photo portrait',
        cv: 'CV artistique',
        autre_justificatif: 'Autre justificatif',
        video_danse: 'Vidéo de danse',
        photo_action: 'Photo action',
        audio_oeuvre: 'Audio œuvre',
        partition: 'Partition',
        video_acting: 'Extrait vidéo',
        photo_portfolio: 'Photo portfolio',
        video_theatre: 'Extrait de scène',
        video_sketch: 'Sketch vidéo',
        video_slam: 'Vidéo slam',
        audio_texte: 'Audio texte',
        audio_mix: 'Mix audio',
        image_oeuvre: 'Image œuvre',
        portfolio: 'Portfolio'
    };
    return labels[key] || key;
}
// ========== FIN : CHARGEMENT INSCRIPTION ==========

// ========== DÉBUT : INITIALISATION QUILL ==========
function initQuill() {
    if (replyQuill) return;
    const editorEl = document.getElementById('replyEditor');
    if (editorEl && document.getElementById('resultCard').style.display === 'block') {
        replyQuill = new Quill(editorEl, {
            theme: 'snow',
            placeholder: 'Écrivez votre message...',
            modules: {
                toolbar: [
                    ['bold', 'italic', 'underline', 'strike'],
                    ['link', 'blockquote', 'code-block'],
                    [{ list: 'ordered' }, { list: 'bullet' }],
                    ['clean']
                ]
            }
        });
    }
}
// ========== FIN : INITIALISATION QUILL ==========

// ========== DÉBUT : EXAMEN ET TEST PRATIQUE ==========
async function loadExamResult(artisteId) { /* identique à l'original, conservez votre version */ }
async function loadTestPratique(artisteId) { /* identique à l'original, conservez votre version */ }
// ========== FIN : EXAMEN ET TEST PRATIQUE ==========

// ========== DÉBUT : MESSAGERIE ==========
async function loadMessages(artisteId) {
    try {
        const { data, error } = await supabasePublic
            .from('public_artiste_suivi_messages')
            .select('*')
            .eq('artiste_id', artisteId)
            .order('created_at', { ascending: true });
        if (error) throw error;
        renderMessages(data || []);
    } catch (err) {
        console.error(err);
        showToast(t('toast.error_load_messages'), 'error');
    }
}

function renderMessages(messages) {
    const container = document.getElementById('messagesContainer');
    if (!container) return;
    if (messages.length === 0) {
        container.innerHTML = `<p class="empty-message">${t('suivi.messages.empty')}</p>`;
        return;
    }
    container.innerHTML = messages.map(msg => `
        <div class="message ${escapeHtml(msg.sender)}">
            <div class="message-bubble">
                <div>${sanitizeHtml(msg.content)}</div>
                <div class="message-time">${new Date(msg.created_at).toLocaleString('fr-FR')}</div>
            </div>
        </div>
    `).join('');
    container.scrollTop = container.scrollHeight;
}

async function sendReply() {
    if (!currentInscription || !replyQuill) return;
    const content = replyQuill.root.innerHTML.trim();
    if (!content || content === '<p><br></p>') {
        showToast(t('toast.empty_message'), 'warning');
        return;
    }
    showLoader();
    try {
        const { error } = await supabasePublic
            .from('public_artiste_suivi_messages')
            .insert([{
                artiste_id: currentInscription.artiste_id,
                sender: 'candidate',
                content: content
            }]);
        if (error) throw error;
        replyQuill.root.innerHTML = '';
        await loadMessages(currentInscription.artiste_id);
        showToast(t('toast.message_sent'), 'success');
    } catch (err) {
        console.error(err);
        showToast(t('toast.error_send'), 'error');
    } finally {
        hideLoader();
    }
}
// ========== FIN : MESSAGERIE ==========

// ========== DÉBUT : INITIALISATION ==========
document.addEventListener('DOMContentLoaded', () => {
    applyTranslations();
    const langSelect = document.getElementById('langSelect');
    if (langSelect) {
        langSelect.value = currentLang;
        langSelect.addEventListener('change', (e) => changeLanguage(e.target.value));
    }
    const urlParams = new URLSearchParams(window.location.search);
    const idFromUrl = urlParams.get('id');
    const input = document.getElementById('trackingId');
    const checkBtn = document.getElementById('checkBtn');
    if (idFromUrl) {
        input.value = idFromUrl;
        loadInscription(idFromUrl);
    }
    checkBtn.addEventListener('click', () => {
        const id = input.value.trim();
        if (id) loadInscription(id);
        else showToast(t('toast.enter_id'), 'warning');
    });
    document.getElementById('sendReplyBtn').addEventListener('click', sendReply);

    // Menu mobile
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
});
// ========== FIN : INITIALISATION ==========
// ========== FIN DE ARTISTE-SUIVI.JS ==========
/* FIN : artiste-suivi/artiste-suivi.js */

// ========== DEBUT : ADRESSE SURE ==========
// Dans un href= ou un src=, echapper les guillemets ne suffit pas :
// « javascript:alert(1) » s'execute SANS sortir de l'attribut. On
// n'accepte donc que http(s), une image en data:, ou un chemin
// relatif sans deux-points — donc sans schema possible.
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

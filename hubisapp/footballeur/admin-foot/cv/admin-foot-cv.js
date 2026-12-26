/* ============================================================
   HubISoccer — admin-foot-cv.js
   Administration des CV Professionnels · Footballeur
   ============================================================ */

'use strict';

// Début configuration Supabase
const SUPABASE_URL = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;
// Fin configuration Supabase

// Début état global
let currentAdmin = null;
let allCvData = [];
let selectedCv = null;
// Fin état global

// Début fonctions utilitaires
function showLoader(show) {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = show ? 'flex' : 'none';
}

function showToast(message, type = 'info', duration = 30000) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <div class="toast-icon"><i class="fas ${icons[type] || icons.info}"></i></div>
        <div class="toast-content">${message}</div>
        <button class="toast-close" aria-label="Fermer"><i class="fas fa-times"></i></button>
    `;
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', () => {
        toast.remove();
    });
    setTimeout(() => {
        if (toast.parentNode) toast.remove();
    }, duration);
}

function getInitials(name) {
    if (!name) return 'A';
    const parts = name.trim().split(/\s+/);
    return (parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : name[0]).toUpperCase();
}

function formatDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function updateAvatarUI() {
    const img = document.getElementById('userAvatar');
    const init = document.getElementById('userAvatarInitials');
    const url = currentAdmin?.avatar_url;
    if (url) {
        if (img) { img.src = url; img.style.display = 'block'; }
        if (init) init.style.display = 'none';
    } else {
        const initials = getInitials(currentAdmin?.full_name || currentAdmin?.display_name || 'A');
        if (init) { init.textContent = initials; init.style.display = 'flex'; }
        if (img) img.style.display = 'none';
    }
}
// Fin fonctions utilitaires

// ============================================================
// VÉRIFICATION ADMIN
// ============================================================

// Début fonction checkAdmin
async function checkAdmin() {
    showLoader(true);
    const { data: { user }, error } = await supabaseClient.auth.getUser();
    if (error || !user) {
        window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN';
        return false;
    }
    const { data: profile, error: profileError } = await supabaseClient
        .from('supabaseAuthPrive_profiles')
        .select('role_code, full_name, display_name, avatar_url')
        .eq('auth_uuid', user.id)
        .single();
    if (window.HubPrive && profile) await HubPrive.complete(supabaseClient, profile);
    if (profileError || !profile) {
        window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN';
        return false;
    }
    if (profile.role_code !== 'ADMIN' && profile.role_code !== 'FOOT_ADMIN') {
        showToast('Accès réservé aux administrateurs', 'error');
        setTimeout(() => window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN', 2000);
        return false;
    }
    currentAdmin = profile;
    document.getElementById('userName').textContent = profile.full_name || profile.display_name || 'Admin Foot';
    updateAvatarUI();
    showLoader(false);
    return true;
}
// Fin fonction checkAdmin

// ============================================================
// CHARGEMENT DES CV
// ============================================================

// Début fonction loadCvList
async function loadCvList() {
    showLoader(true);
    try {
        const { data, error } = await HubiPages.tout(() => supabaseClient
            .from('supabaseAuthPrive_cv_profiles')
            .select('*')
            .order('updated_at', { ascending: false }).order('id'));
        if (error) throw error;
        allCvData = data || [];
        await enrichWithProfiles();
        renderCvTable();
        updateStats();
    } catch (err) {
        console.error(err);
        showToast('Erreur chargement des CV', 'error');
    } finally {
        showLoader(false);
    }
}
// Fin fonction loadCvList

// Début fonction enrichWithProfiles
async function enrichWithProfiles() {
    const userIds = allCvData.map(cv => cv.user_id).filter(Boolean);
    if (!userIds.length) return;
    const { data: profiles } = await HubiPages.enPaquets(userIds, lot => supabaseClient
        .from('supabaseAuthPrive_profiles')
        .select('auth_uuid, hubisoccer_id, full_name, avatar_url, email, phone, nationality, country, height, weight')
        .in('auth_uuid', lot));
    const profileMap = {};
    (profiles || []).forEach(p => { profileMap[p.auth_uuid] = p; });
    allCvData = allCvData.map(cv => ({ ...cv, profile: profileMap[cv.user_id] || null }));
}
// Fin fonction enrichWithProfiles

// Début fonction renderCvTable
function renderCvTable() {
    const container = document.getElementById('cvTableContainer');
    if (!container) return;

    const searchTerm = document.getElementById('searchInput')?.value.toLowerCase() || '';
    const statusFilter = document.getElementById('statusFilter')?.value || 'all';

    const filtered = allCvData.filter(cv => {
        const profile = cv.profile || {};
        const parsed = parseCvJson(cv.cv_json);
        const fullName = profile.full_name || `${parsed.prenom || ''} ${parsed.nom || ''}`.trim();
        const matchSearch = fullName.toLowerCase().includes(searchTerm) ||
                            (profile.hubisoccer_id || '').toLowerCase().includes(searchTerm);
        const matchStatus = statusFilter === 'all' || cv.status === statusFilter;
        return matchSearch && matchStatus;
    });

    // Ordre : CV soumis d'abord (le plus ancien en tête), puis le reste du plus récent au plus ancien
    const modeTri = HubiTri.mode(statusFilter, 'submitted');
    HubiTri.trier(filtered, cv => cv.status === 'submitted',
        cv => cv.status === 'submitted' ? (cv.submitted_at || cv.updated_at) : (cv.updated_at || cv.created_at), modeTri);
    HubiTri.note('cvTableContainer', modeTri);

    if (!filtered.length) {
        container.innerHTML = '<p style="text-align:center;padding:40px;color:var(--text-muted);">Aucun CV trouvé.</p>';
        return;
    }

    let html = `
        <table class="cv-table">
            <thead>
                <tr>
                    <th>Joueur</th>
                    <th>HID</th>
                    <th>Email</th>
                    <th>Statut</th>
                    <th>Dernière mise à jour</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
    `;

    filtered.forEach(cv => {
        const profile = cv.profile || {};
        const parsed = parseCvJson(cv.cv_json);
        const fullName = profile.full_name || `${parsed.prenom || ''} ${parsed.nom || ''}`.trim();
        const statusLabels = { draft: 'Brouillon', submitted: 'Soumis', approved: 'Validé' };
        const statusLabel = statusLabels[cv.status] || cv.status;
        const avatarUrl = profile.avatar_url || '';
        const initials = getInitials(fullName);

        html += `
            <tr>
                <td>
                    <div class="user-cell">
                        ${avatarUrl ? `<img src="${urlSure(avatarUrl)}" class="user-avatar-small" onerror="this.style.display='none';nextElementSibling.style.display='flex';">` : ''}
                        <div class="avatar-initials-small" style="${avatarUrl ? 'display:none;' : 'display:flex;'}">${escapeHtml(initials)}</div>
                        <span>${escapeHtml(fullName || 'Inconnu')}</span>
                    </div>
                </td>
                <td><code>${escapeHtml(profile.hubisoccer_id || '—')}</code></td>
                <td>${escapeHtml(profile.email || '—')}</td>
                <td><span class="status-badge ${escapeHtml(cv.status)}">${escapeHtml(statusLabel)}</span></td>
                <td>${formatDate(cv.updated_at)}</td>
                <td>
                    <button class="btn-action view" onclick="openCvDetail('${escapeHtml(cv.id)}')"><i class="fas fa-eye"></i> Examiner</button>
                </td>
            </tr>
        `;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}
// Fin fonction renderCvTable

// Début fonction parseCvJson
function parseCvJson(json) {
    try { return JSON.parse(json); } catch (e) { return {}; }
}
// Fin fonction parseCvJson

// Début fonction updateStats
function updateStats() {
    document.getElementById('totalCvCount').textContent = allCvData.length;
    document.getElementById('submittedCvCount').textContent = allCvData.filter(c => c.status === 'submitted').length;
    document.getElementById('approvedCvCount').textContent = allCvData.filter(c => c.status === 'approved').length;
    document.getElementById('draftCvCount').textContent = allCvData.filter(c => c.status === 'draft').length;
}
// Fin fonction updateStats

// ============================================================
// MODALE DE DÉTAIL CV
// ============================================================

// Début fonction openCvDetail
async function openCvDetail(cvId) {
    const cv = allCvData.find(c => c.id == cvId);
    if (!cv) return;
    selectedCv = cv;

    // Remplir titre
    const profile = cv.profile || {};
    const parsed = parseCvJson(cv.cv_json);
    const fullName = profile.full_name || `${parsed.prenom || ''} ${parsed.nom || ''}`.trim();
    document.getElementById('cvDetailModalTitle').textContent = `CV de ${fullName}`;

    // Aperçu
    renderCvPreview(cv, profile, parsed);

    // Profil
    document.getElementById('detailHid').textContent = profile.hubisoccer_id || '—';
    document.getElementById('detailFullName').textContent = fullName;
    document.getElementById('detailEmail').textContent = profile.email || '—';
    document.getElementById('detailPhone').textContent = profile.phone || '—';
    document.getElementById('detailNationality').textContent = profile.nationality || '—';
    document.getElementById('detailCountry').textContent = profile.country || '—';
    document.getElementById('detailHeightWeight').textContent = `${profile.height || '—'} cm / ${profile.weight || '—'} kg`;
    document.getElementById('detailStatus').textContent = cv.status;

    // Validation
    document.getElementById('currentStatus').value = cv.status;
    document.getElementById('newStatusSelect').value = cv.status === 'approved' ? 'approved' : (cv.status === 'submitted' ? 'submitted' : 'draft');
    document.getElementById('validationComment').value = '';

    // Historique
    loadValidationHistory(cv.id);

    document.getElementById('cvDetailModal').style.display = 'flex';
}
// Fin fonction openCvDetail

// Début fonction renderCvPreview
function renderCvPreview(cv, profile, parsed) {
    const container = document.getElementById('cvPreviewContainer');
    if (!container) return;

    const fullName = profile.full_name || `${parsed.prenom || ''} ${parsed.nom || ''}`.trim();
    const contactLine = [
        parsed.email || profile.email || '',
        parsed.telephone || profile.phone || '',
        parsed.pays || profile.country || ''
    ].filter(Boolean).join(' · ');

    const age = calculateAge(parsed.dob);
    const avatarUrl = profile.avatar_url || parsed.photo_url || '';

    const formationsHtml = (parsed._education || []).map(f => `
        <div>
            <strong>${escapeHtml(f.diplome || '—')}</strong><br>
            ${escapeHtml(f.etablissement || '')} (${escapeHtml(f.annee || '')})
            ${f.mention ? `<br>Mention : ${escapeHtml(f.mention)}` : ''}
            ${f.description ? `<div style="margin-top:4px;">${richHtml(f.description)}</div>` : ''}
        </div>
    `).join('');

    const experiencesHtml = (parsed._experience || []).map(e => `
        <div>
            <strong>${escapeHtml(e.poste || '—')}</strong> - ${escapeHtml(e.club || '')}<br>
            <em>${escapeHtml(e.periode || '')}</em>
            ${e.description ? `<div style="margin-top:4px;">${richHtml(e.description)}</div>` : ''}
        </div>
    `).join('');

    const skillsHtml = (parsed._techSkills || []).map(s => `<div>${escapeHtml(s.name)} : ${escapeHtml(s.level)}%</div>`).join('');
    const languagesHtml = (parsed._languages || []).map(l => `<span>${escapeHtml(l.name)} (${escapeHtml(l.level)})</span>`).join(', ');
    const signatureImg = parsed.signature_url ? `<img src="${urlSure(parsed.signature_url)}" style="max-height:60px;">` : '';

    const html = `
        <div class="cv-preview-wrap">
            <div class="cv-preview-header">
                ${avatarUrl ? `<img src="${urlSure(avatarUrl)}" class="cv-preview-avatar">` : `<div class="cv-preview-avatar-init">${escapeHtml(fullName.charAt(0))}</div>`}
                <div>
                    <div class="cv-preview-name">${escapeHtml(fullName)}</div>
                    <div class="cv-preview-role">Footballeur · HubISoccer</div>
                    <div class="cv-preview-contacts">${escapeHtml(contactLine)} · ${age} ans</div>
                </div>
            </div>
            <div class="cv-preview-body">
                <div class="cv-col-left">
                    <div class="cv-section-head">Formation</div> ${formationsHtml || '<p>—</p>'}
                    <div class="cv-section-head">Compétences</div> ${skillsHtml || '<p>—</p>'}
                    <div class="cv-section-head">Langues</div> ${languagesHtml || '<p>—</p>'}
                </div>
                <div class="cv-col-right">
                    <div class="cv-section-head">Expériences</div> ${experiencesHtml || '<p>—</p>'}
                </div>
            </div>
            <div class="cv-preview-footer">
                <span>Fait le ${escapeHtml(parsed.dateSignature || '…')} à ${escapeHtml(parsed.lieuSignature || '…')}</span>
                ${signatureImg}
            </div>
        </div>
    `;
    container.innerHTML = html;
}
// Fin fonction renderCvPreview

// Début fonction closeCvDetailModal
function closeCvDetailModal() {
    document.getElementById('cvDetailModal').style.display = 'none';
    selectedCv = null;
}
// Fin fonction closeCvDetailModal

// Début fonction escapeHtml
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// Fin fonction escapeHtml

// Début fonction calculateAge
function calculateAge(dateString) {
    if (!dateString) return '—';
    const today = new Date();
    const birth = new Date(dateString);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
}
// Fin fonction calculateAge

// ============================================================
// VALIDATION / REJET DE CV
// ============================================================

// Début événement sur le bouton d'application du statut
document.addEventListener('DOMContentLoaded', () => {
    const applyBtn = document.getElementById('applyStatusBtn');
    if (applyBtn) {
        applyBtn.addEventListener('click', async () => {
            if (!selectedCv) return;
            const newStatus = document.getElementById('newStatusSelect').value;
            const comment = document.getElementById('validationComment').value.trim();
            if (newStatus === selectedCv.status) {
                showToast('Aucun changement de statut', 'warning');
                return;
            }

            showLoader(true);
            const updates = {
                status: newStatus,
                updated_at: new Date().toISOString()
            };
            if (newStatus === 'submitted') updates.submitted_at = new Date().toISOString();
            if (newStatus === 'approved') updates.validated_at = new Date().toISOString();

            const { error } = await supabaseClient
                .from('supabaseAuthPrive_cv_profiles')
                .update(updates)
                .eq('id', selectedCv.id);
            showLoader(false);

            if (error) {
                showToast('Erreur lors de la mise à jour: ' + error.message, 'error');
            } else {
                // Enregistrer dans l'historique
                await supabaseClient.from('supabaseAuthPrive_cv_validation_history').insert([{
                    cv_id: selectedCv.id,
                    admin_id: currentAdmin.auth_uuid,
                    previous_status: selectedCv.status,
                    new_status: newStatus,
                    comment: comment || null,
                    created_at: new Date().toISOString()
                }]);

                // Envoyer une notification au joueur
                const notifiedName = selectedCv.profile?.full_name || 'Footballeur';
                await supabaseClient.rpc('notif_envoyer', {
                    p_destinataires: [selectedCv.profile?.hubisoccer_id || ''],
                    p_type: 'cv_status',
                    p_titre: newStatus === 'approved' ? '✅ CV Validé !' : `📝 CV ${newStatus === 'draft' ? 'repasse en brouillon' : 'mis à jour'}`,
                    p_message: ({
                        approved: 'Votre CV professionnel a été validé.',
                        draft: 'Votre CV professionnel repasse en brouillon : vous pouvez le modifier puis le soumettre de nouveau.',
                        submitted: 'Votre CV professionnel est marqué comme soumis.'
                    }[newStatus] || 'Le statut de votre CV professionnel a changé.') + (comment ? ' Commentaire : ' + comment : '')
                });

                // Mettre à jour localement
                selectedCv.status = newStatus;
                if (newStatus === 'submitted') selectedCv.submitted_at = new Date().toISOString();
                if (newStatus === 'approved') selectedCv.validated_at = new Date().toISOString();
                document.getElementById('currentStatus').value = newStatus;
                document.getElementById('newStatusSelect').value = newStatus;
                showToast(`CV ${newStatus === 'approved' ? 'validé' : (newStatus === 'draft' ? 'repasse en brouillon' : 'soumis')} avec succès`, 'success');
                loadCvList(); // rafraîchir la table
                loadValidationHistory(selectedCv.id);
            }
        });
    }
});
// Fin événement statut

// Début fonction loadValidationHistory
async function loadValidationHistory(cvId) {
    const container = document.getElementById('validationHistoryContainer');
    if (!container) return;
    const { data } = await supabaseClient
        .from('supabaseAuthPrive_cv_validation_history')
        .select('*')
        .eq('cv_id', cvId)
        .order('created_at', { ascending: false });
    if (!data || data.length === 0) {
        container.innerHTML = '<p>Aucun historique.</p>';
        return;
    }
    let html = '<ul class="history-list">';
    data.forEach(h => {
        html += `
            <li>
                <span class="history-item">
                    <strong>${escapeHtml(h.previous_status)} → ${escapeHtml(h.new_status)}</strong>
                    <span style="font-size:0.8rem;color:var(--gray);">${formatDate(h.created_at)}</span>
                    ${h.comment ? `<p style="font-size:0.9rem;">${escapeHtml(h.comment)}</p>` : ''}
                </span>
            </li>
        `;
    });
    html += '</ul>';
    container.innerHTML = html;
}
// Fin fonction loadValidationHistory

// ============================================================
// UI SIDEBAR & MENU
// ============================================================

// Début fonction initSidebar
function initSidebar() {
    const sb = document.getElementById('leftSidebar'), ov = document.getElementById('sidebarOverlay');
    const mb = document.getElementById('menuToggle'), cb = document.getElementById('closeSidebar');
    const open = () => { sb?.classList.add('active'); ov?.classList.add('active'); document.body.style.overflow = 'hidden'; };
    const close = () => { sb?.classList.remove('active'); ov?.classList.remove('active'); document.body.style.overflow = ''; };
    if (mb) mb.addEventListener('click', open);
    if (cb) cb.addEventListener('click', close);
    if (ov) ov.addEventListener('click', close);
}
// Fin fonction initSidebar

// Début fonction initUserMenu
function initUserMenu() {
    const m = document.getElementById('userMenu'), d = document.getElementById('userDropdown');
    if (!m || !d) return;
    m.addEventListener('click', e => { e.stopPropagation(); d.classList.toggle('show'); });
    document.addEventListener('click', () => d.classList.remove('show'));
}
// Fin fonction initUserMenu

// Début fonction initLogout
function initLogout() {
    document.querySelectorAll('#logoutLink, #logoutLinkSidebar').forEach(link => {
        link.addEventListener('click', async e => {
            e.preventDefault();
            await supabaseClient.auth.signOut();
            window.location.href = '../../../authprive/portail/connexion.html?espace=FOOT_ADMIN';
        });
    });
}
// Fin fonction initLogout

// ============================================================
// EXPORT
// ============================================================

// Début fonction exportCvData
function exportCvData(format) {
    const searchTerm = document.getElementById('searchInput')?.value.toLowerCase() || '';
    const statusFilter = document.getElementById('statusFilter')?.value || 'all';
    const filtered = allCvData.filter(cv => {
        const profile = cv.profile || {};
        const fullName = profile.full_name || '';
        const matchSearch = fullName.toLowerCase().includes(searchTerm) ||
                            (profile.hubisoccer_id || '').toLowerCase().includes(searchTerm);
        const matchStatus = statusFilter === 'all' || cv.status === statusFilter;
        return matchSearch && matchStatus;
    });

    const rows = filtered.map(cv => ({
        'Joueur': cv.profile?.full_name || '',
        'HID': cv.profile?.hubisoccer_id || '',
        'Email': cv.profile?.email || '',
        'Statut': cv.status,
        'Mise à jour': formatDate(cv.updated_at)
    }));

    if (format === 'csv') {
        const csv = [Object.keys(rows[0]||{}).join(','), ...rows.map(r => Object.values(r).map(v => `"${v}"`).join(','))].join('\n');
        downloadBlob(csv, 'cv_pro.csv', 'text/csv');
    } else if (format === 'xlsx') {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'CV');
        XLSX.writeFile(wb, 'cv_pro.xlsx');
    } else if (format === 'pdf') {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        doc.setFontSize(12);
        doc.text('Liste des CV Pro', 14, 20);
        let y = 30;
        rows.forEach(r => {
            doc.text(`${r.Joueur} – ${r.HID} (${r.Statut})`, 14, y);
            y += 8;
            if (y > 280) { doc.addPage(); y = 20; }
        });
        doc.save('cv_pro.pdf');
    }
    document.getElementById('exportMenu')?.classList.remove('show');
}
// Fin fonction exportCvData

// Début fonction downloadBlob
function downloadBlob(content, fileName, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(a.href);
}
// Fin fonction downloadBlob

// ============================================================
// INITIALISATION
// ============================================================

// Début initialisation DOM
document.addEventListener('DOMContentLoaded', async () => {
    if (!await checkAdmin()) return;
    initSidebar();
    initUserMenu();
    initLogout();

    document.getElementById('searchInput')?.addEventListener('input', renderCvTable);
    document.getElementById('statusFilter')?.addEventListener('change', renderCvTable);
    document.getElementById('refreshBtn')?.addEventListener('click', loadCvList);
    document.getElementById('exportBtn')?.addEventListener('click', () => {
        document.getElementById('exportMenu').classList.toggle('show');
    });

    document.querySelectorAll('.export-menu button').forEach(btn => {
        btn.addEventListener('click', () => exportCvData(btn.dataset.format));
    });

    // Gestion des onglets dans la modale
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`tab-${tabId}`).classList.add('active');
        });
    });

    await loadCvList();

    // Exposer fonctions globales
    window.openCvDetail = openCvDetail;
    window.closeCvDetailModal = closeCvDetailModal;
});
// Fin initialisation DOM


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

// ========== DEBUT : TEXTE RICHE (editeur Quill) ==========
// La description et la biographie sont saisies dans l'editeur Quill et gardees SOUS FORME DE HTML.
// Ce HTML vient de la base : on ne le pose jamais tel quel dans la page. Il est relu dans un
// document inerte (DOMParser : rien ne s'execute, aucune image ne se charge), puis reconstruit
// balise par balise a partir d'une liste blanche (la mise en forme que l'editeur propose).
// Tout le reste — script, gestionnaire onclick/onerror, iframe, style, adresse javascript: — disparait.
function richHtml(html) {
    const BALISES = { P: 1, BR: 1, STRONG: 1, B: 1, EM: 1, I: 1, U: 1, S: 1, STRIKE: 1, OL: 1, UL: 1, LI: 1, A: 1, H1: 1, H2: 1, H3: 1, H4: 1, BLOCKQUOTE: 1, PRE: 1, CODE: 1, SPAN: 1, DIV: 1, SUB: 1, SUP: 1 };
    const ECARTEES = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, SVG: 1, MATH: 1, TEMPLATE: 1, NOSCRIPT: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1, LINK: 1, META: 1, BASE: 1, TITLE: 1, AUDIO: 1, VIDEO: 1, IMG: 1 };
    const source = new DOMParser().parseFromString('<!doctype html><body>' + String(html === null || html === undefined ? '' : html), 'text/html').body;
    const sortie = document.createElement('div');
    (function copie(de, vers) {
        Array.from(de.childNodes).forEach(function (n) {
            if (n.nodeType === 3) { vers.appendChild(document.createTextNode(n.nodeValue)); return; }
            if (n.nodeType !== 1) return;
            const tag = String(n.tagName).toUpperCase();
            if (ECARTEES[tag]) return;                          // l'element ET son contenu sont ignores
            if (!BALISES[tag]) { copie(n, vers); return; }      // balise inconnue : on garde seulement son texte
            const el = document.createElement(tag.toLowerCase());
            if (tag === 'A') {
                const h = String(n.getAttribute('href') || '').trim();
                if (/^(https?:\/\/|mailto:|tel:)/i.test(h)) {
                    el.setAttribute('href', h);
                    el.setAttribute('target', '_blank');
                    el.setAttribute('rel', 'noopener noreferrer');
                }
            }
            const cls = String(n.getAttribute('class') || '').split(/\s+/).filter(function (c) { return /^ql-[a-z0-9-]+$/.test(c); });
            if (cls.length) el.setAttribute('class', cls.join(' '));
            copie(n, el);
            vers.appendChild(el);
        });
    })(source, sortie);
    return sortie.innerHTML;
}
// ========== FIN : TEXTE RICHE ==========

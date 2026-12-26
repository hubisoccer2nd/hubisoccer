/* ============================================================
   HubISoccer -- arbitre-formation.js
   Formation & Lois du Jeu - Espace Corps Arbitral
   ------------------------------------------------------------
   Journal de formation continue de l'arbitre lui-meme -- meme
   pattern d'auto-suivi que Tests Physiques & Fitness, pas de
   selecteur externe.
   ============================================================ */
'use strict';

/* ---------- 1. CONFIGURATION SUPABASE ---------- */
const SUPABASE_URL      = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
const supabaseClient    = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
window.__SUPABASE_CLIENT = supabaseClient;

/* ---------- 2. ETAT GLOBAL ---------- */
let currentUser    = null;
let arbitreProfile = null;
let allEntries      = [];
let editingId          = null;
const TABLE       = 'supabaseAuthPrive_corps_arbitral_formation';

/* ---------- 3. LOADER ---------- */
function showLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'flex'; }
function hideLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'none'; }

/* ---------- 4. TOAST (duree 30 secondes) ---------- */
function showToast(msg, type, dur) {
    type = type || 'info';
    dur   = dur || 30000;
    let c = document.getElementById('toastContainer');
    if (!c) {
        c = document.createElement('div');
        c.id = 'toastContainer';
        c.className = 'toast-container';
        document.body.appendChild(c);
    }
    const ic = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.innerHTML = '<div class="toast-icon"><i class="fas ' + (ic[type] || ic.info) + '"></i></div>' +
                  '<div class="toast-content">' + msg + '</div>' +
                  '<button class="toast-close"><i class="fas fa-times"></i></button>';
    c.appendChild(t);
    t.querySelector('.toast-close').addEventListener('click', function() {
        t.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(function() { t.remove(); }, 300);
    });
    setTimeout(function() {
        if (t.parentNode) {
            t.style.animation = 'fadeOut 0.3s forwards';
            setTimeout(function() { t.remove(); }, 300);
        }
    }, dur);
}

/* ---------- 5. UTILITAIRES ---------- */
function getInitials(n) {
    if (!n) return '?';
    const p = n.trim().split(/\s+/);
    return (p.length >= 2 ? p[0][0] + p[p.length - 1][0] : n[0]).toUpperCase();
}

const STATUT_LABELS = { completee: 'Complétée', en_cours: 'En cours', prevue: 'Prévue' };
const STATUT_ICONS  = { completee: 'fa-check-circle', en_cours: 'fa-spinner', prevue: 'fa-hourglass-half' };
const STATUT_CLASS  = { completee: 'esprit', en_cours: 'ame', prevue: 'ame' };

/* ---------- 6. SESSION ---------- */
async function checkSession() {
    showLoader();
    const { data: { user }, error } = await supabaseClient.auth.getUser();
    if (error || !user) {
        window.location.href = '../../authprive/users/login.html?role=ARBIT';
        hideLoader();
        return null;
    }
    currentUser = user;
    return currentUser;
}

/* ---------- 7. CHARGEMENT PROFIL ---------- */
async function loadProfile() {
    const { data, error } = await supabaseClient
        .from('supabaseAuthPrive_profiles')
        .select('*')
        .eq('auth_uuid', currentUser.id)
        .single();
    if (error) { showToast('Erreur profil', 'error'); hideLoader(); return; }
    arbitreProfile = data;
    document.getElementById('userName').textContent = arbitreProfile.full_name || 'Arbitre';
    const ui = document.getElementById('userAvatar'), un = document.getElementById('userAvatarInitials');
    const url = arbitreProfile.avatar_url;
    if (url && url !== '') { if (ui) { ui.src = url; ui.style.display = 'block'; } if (un) un.style.display = 'none'; }
    else { const init = getInitials(arbitreProfile.full_name || 'A'); if (un) { un.textContent = init; un.style.display = 'flex'; } if (ui) ui.style.display = 'none'; }
}

/* ---------- 8. CHARGEMENT DES ENTREES ---------- */
async function loadEntries() {
    if (!arbitreProfile) return;
    showLoader();
    const { data, error } = await supabaseClient
        .from(TABLE)
        .select('*')
        .eq('arbitre_id', arbitreProfile.hubisoccer_id)
        .order('date_formation', { ascending: false });
    hideLoader();
    if (error) {
        console.warn('Table ' + TABLE + ' absente :', error.message);
        showToast('Table absente. Exécutez le script SQL <b>arbitre-formation-table.sql</b> dans Supabase.', 'warning');
        allEntries = [];
        return;
    }
    allEntries = data || [];
    renderAll();
    updateStats();
}

/* ---------- 9. STATS RAPIDES ---------- */
function updateStats() {
    document.getElementById('statTotal').textContent = allEntries.length;

    const y = new Date().getFullYear();
    const cetteAnnee = allEntries.filter(function(e) {
        return e.date_formation && new Date(e.date_formation).getFullYear() === y;
    }).length;
    document.getElementById('statAnnee').textContent = cetteAnnee;

    const heures = allEntries.reduce(function(s, e) { return s + (parseFloat(e.duree_heures) || 0); }, 0);
    document.getElementById('statHeures').textContent = heures;

    document.getElementById('statPrevues').textContent = allEntries.filter(function(e) { return e.statut === 'prevue'; }).length;
}

/* ---------- 10. RENDU DE LA LISTE ---------- */
function renderAll() {
    const filter = document.getElementById('filterSelect').value;
    const filtered = allEntries.filter(function(e) { return !filter || (e.type_formation === filter); });
    const grid = document.getElementById('entriesGrid');
    grid.innerHTML = '';
    if (!filtered.length) {
        grid.innerHTML = '<div class="empty-state"><i class="fas fa-book"></i><p>Aucun résultat.</p></div>';
        return;
    }
    filtered.forEach(function(item) {
        const card = document.createElement('div');
        card.className = 'entry-card';
        const dateStr = item.date_formation ? new Date(item.date_formation).toLocaleDateString('fr-FR') : '';
        const statutClass = STATUT_CLASS[item.statut] || 'ame';
        let meta = '';
        if (dateStr) meta += '<span><i class="fas fa-calendar-alt"></i>' + dateStr + '</span>';
        if (item.organisme) meta += '<span><i class="fas fa-building"></i>' + escapeHtml(item.organisme) + '</span>';
        if (item.duree_heures) meta += '<span><i class="fas fa-clock"></i>' + escapeHtml(item.duree_heures) + ' h</span>';
        card.innerHTML =
            '<div class="entry-card-header">' +
            '<span class="entry-card-title">' + escapeHtml(item.titre) + '</span>' +
            '<span class="entry-badge"><i class="fas ' + (STATUT_ICONS[item.statut] || 'fa-question-circle') + ' skill-dot-' + statutClass + '"></i> ' + (escapeHtml(STATUT_LABELS[item.statut] || item.statut)) + '</span>' +
            '</div>' +
            '<div class="entry-meta">' + meta + '</div>' +
            '<div style="font-size:.76rem;color:var(--primary);margin-top:4px;font-weight:600;">' + escapeHtml(item.type_formation) + '</div>' +
            '<div class="entry-actions">' +
            '<button class="btn-edit" onclick="openEdit(\'' + item.id + '\')"><i class="fas fa-edit"></i> Modifier</button>' +
            '<button class="btn-del" onclick="deleteEntry(\'' + item.id + '\')"><i class="fas fa-trash"></i> Supprimer</button>' +
            '</div>';
        grid.appendChild(card);
    });
}

/* ---------- 11. AJOUTER ---------- */
function openAdd() {
    editingId = null;
    document.getElementById('modalTitle').innerHTML = '<i class="fas fa-plus"></i> Nouvelle formation';
    document.getElementById('entryForm').reset();
    document.getElementById('f__id').value = '';
    document.getElementById('entryModal').classList.add('show');
}

/* ---------- 12. MODIFIER ---------- */
function openEdit(id) {
    const item = allEntries.find(function(e) { return e.id === id; });
    if (!item) return;
    editingId = id;
    document.getElementById('modalTitle').innerHTML = '<i class="fas fa-edit"></i> Modifier';
    document.getElementById('f__id').value = id;
    document.getElementById('f_type_formation').value = item.type_formation || '';
    document.getElementById('f_date_formation').value = item.date_formation || '';
    document.getElementById('f_titre').value = item.titre || '';
    document.getElementById('f_organisme').value = item.organisme || '';
    document.getElementById('f_duree_heures').value = item.duree_heures ?? '';
    document.getElementById('f_statut').value = item.statut || 'prevue';
    document.getElementById('f_notes').value = item.notes || '';
    document.getElementById('entryModal').classList.add('show');
}
window.openEdit = openEdit;

/* ---------- 13. SUPPRIMER ---------- */
async function deleteEntry(id) {
    if (!(await hubiConfirmer('Supprimer cette formation ?'))) return;
    showLoader();
    const r = await supabaseClient.from(TABLE).delete().eq('id', id);
    hideLoader();
    if (r.error) { showToast('Erreur suppression', 'error'); return; }
    showToast('Formation supprimée', 'info');
    allEntries = allEntries.filter(function(e) { return e.id !== id; });
    renderAll();
    updateStats();
}
window.deleteEntry = deleteEntry;

/* ---------- 14. ENREGISTRER (ajout ou modification) ---------- */
async function saveEntry() {
    if (!arbitreProfile) return;
    if (!document.getElementById('f_type_formation').value) { showToast('Sélectionnez un type.', 'warning'); return; }
    if (!document.getElementById('f_date_formation').value) { showToast('La date est obligatoire.', 'warning'); return; }
    if (!document.getElementById('f_titre').value.trim()) { showToast('Le titre est obligatoire.', 'warning'); return; }

    const data = {
        type_formation          : document.getElementById('f_type_formation').value,
        date_formation             : document.getElementById('f_date_formation').value,
        titre                         : document.getElementById('f_titre').value.trim(),
        organisme                       : document.getElementById('f_organisme').value || null,
        duree_heures                       : document.getElementById('f_duree_heures').value || null,
        statut                                : document.getElementById('f_statut').value,
        notes                                    : document.getElementById('f_notes').value || null
    };
    data.arbitre_id = arbitreProfile.hubisoccer_id;
    data.updated_at = new Date().toISOString();

    showLoader();
    let r;
    if (editingId) {
        r = await supabaseClient.from(TABLE).update(data).eq('id', editingId);
    } else {
        data.created_at = new Date().toISOString();
        r = await supabaseClient.from(TABLE).insert([data]).select().single();
    }
    hideLoader();
    if (r.error) { showToast('Erreur enregistrement : ' + r.error.message, 'error'); return; }
    showToast(editingId ? 'Formation modifiée !' : 'Formation enregistrée !', 'success');
    document.getElementById('entryModal').classList.remove('show');
    await loadEntries();
}

/* ---------- 15. MODALE ---------- */
function initModal() {
    document.getElementById('btnAdd').addEventListener('click', openAdd);
    document.getElementById('modalClose').addEventListener('click', function() { document.getElementById('entryModal').classList.remove('show'); });
    document.getElementById('modalCancel').addEventListener('click', function() { document.getElementById('entryModal').classList.remove('show'); });
    document.getElementById('modalSave').addEventListener('click', saveEntry);
    document.getElementById('entryModal').addEventListener('click', function(e) { if (e.target === this) this.classList.remove('show'); });
}

/* ---------- 16. FILTRE ---------- */
function initFilters() {
    const filterSelect = document.getElementById('filterSelect');
    ['Mise à jour Lois du Jeu', 'Stage de perfectionnement', 'Formation VAR', 'Séminaire fédéral', 'Autre'].forEach(function(type) {
        const opt = document.createElement('option');
        opt.value = type;
        opt.textContent = type;
        filterSelect.appendChild(opt);
    });
    filterSelect.addEventListener('change', renderAll);
}

/* ---------- 17. MENU UTILISATEUR ---------- */
function initUserMenu() {
    const m = document.getElementById('userMenu'), d = document.getElementById('userDropdown');
    if (!m || !d) return;
    m.addEventListener('click', function(e) { e.stopPropagation(); d.classList.toggle('show'); });
    document.addEventListener('click', function() { d.classList.remove('show'); });
}

/* ---------- 18. SIDEBAR + SWIPE ---------- */
function initSidebar() {
    const sb = document.getElementById('leftSidebar'), ov = document.getElementById('sidebarOverlay');
    const mb = document.getElementById('menuToggle'), cb = document.getElementById('closeLeftSidebar');
    function open()  { if (sb) sb.classList.add('active'); if (ov) ov.classList.add('active'); document.body.style.overflow = 'hidden'; }
    function close() { if (sb) sb.classList.remove('active'); if (ov) ov.classList.remove('active'); document.body.style.overflow = ''; }
    if (mb) mb.addEventListener('click', open);
    if (cb) cb.addEventListener('click', close);
    if (ov) ov.addEventListener('click', close);
    let sx = 0, sy = 0;
    document.addEventListener('touchstart', function(e) { sx = e.changedTouches[0].screenX; sy = e.changedTouches[0].screenY; }, { passive: true });
    document.addEventListener('touchend', function(e) {
        const dx = e.changedTouches[0].screenX - sx, dy = e.changedTouches[0].screenY - sy;
        if (Math.abs(dx) <= Math.abs(dy) || Math.abs(dx) < 55) return;
        if (e.cancelable) e.preventDefault();
        if (dx > 0 && sx < 50) open();
        else if (dx < 0) close();
    }, { passive: false });
}

/* ---------- 19. DECONNEXION ---------- */
function initLogout() {
    document.querySelectorAll('#logoutLink, #logoutLinkSidebar').forEach(function(l) {
        l.addEventListener('click', async function(e) {
            e.preventDefault();
            await supabaseClient.auth.signOut();
            window.location.href = '../../authprive/users/login.html?role=ARBIT';
        });
    });
}

/* ---------- 20. INITIALISATION ---------- */
document.addEventListener('DOMContentLoaded', async function() {
    const user = await checkSession();
    if (!user) return;
    await loadProfile();
    if (!arbitreProfile) {
        hideLoader();
        showToast('Profil introuvable', 'error');
        return;
    }
    await loadEntries();
    initModal();
    initFilters();
    initUserMenu();
    initSidebar();
    initLogout();
    document.getElementById('langSelect')?.addEventListener('change', function(e) {
        showToast('Langue : ' + e.target.options[e.target.selectedIndex].text, 'info');
    });
});

// ========== ECHAPPEMENT (meme corps que le reste du depot) ==========
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// ========== FIN : ECHAPPEMENT ==========

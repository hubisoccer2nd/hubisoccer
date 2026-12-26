/* ============================================================
   HubISoccer -- arbitre-evaluations.js
   Evaluations Recues - Espace Corps Arbitral
   ------------------------------------------------------------
   Le selecteur de match ne propose que les designations deja
   marquees "terminee", meme mecanique que Rapports de Match.
   Contrairement aux rapports, PAS de contrainte UNIQUE : plusieurs
   observateurs peuvent evaluer le meme match.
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
let designationsTerminees = [];
let editingId          = null;
const TABLE            = 'supabaseAuthPrive_corps_arbitral_evaluations';
const DESIGNATIONS_TABLE = 'supabaseAuthPrive_corps_arbitral_designations';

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

const RECO_CLASS = { 'Promotion recommandée': 'esprit', 'Maintien': 'ame', 'Vigilance': 'corps' };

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

/* ---------- 8. CHARGEMENT DES DESIGNATIONS TERMINEES (pour le selecteur) ---------- */
async function loadDesignationsTerminees() {
    if (!arbitreProfile) return;
    const { data, error } = await supabaseClient
        .from(DESIGNATIONS_TABLE)
        .select('id, equipe_domicile, equipe_visiteur, date_match')
        .eq('arbitre_id', arbitreProfile.hubisoccer_id)
        .eq('statut', 'terminee')
        .order('date_match', { ascending: false });
    if (error) { designationsTerminees = []; return; }
    designationsTerminees = data || [];
    const select = document.getElementById('f_designation_id');
    if (select) {
        designationsTerminees.forEach(function(d) {
            const opt = document.createElement('option');
            opt.value = d.id;
            const dateStr = d.date_match ? new Date(d.date_match).toLocaleDateString('fr-FR') : '';
            opt.textContent = d.equipe_domicile + ' vs ' + d.equipe_visiteur + (dateStr ? ' — ' + dateStr : '');
            select.appendChild(opt);
        });
    }
}

/* ---------- 9. CHARGEMENT DES ENTREES ---------- */
async function loadEntries() {
    if (!arbitreProfile) return;
    showLoader();
    const { data, error } = await supabaseClient
        .from(TABLE)
        .select('*')
        .eq('arbitre_id', arbitreProfile.hubisoccer_id)
        .order('date_match', { ascending: false });
    hideLoader();
    if (error) {
        console.warn('Table ' + TABLE + ' absente :', error.message);
        showToast('Table absente. Exécutez le script SQL <b>arbitre-evaluations-table.sql</b> dans Supabase.', 'warning');
        allEntries = [];
        return;
    }
    allEntries = data || [];
    renderAll();
    updateStats();
}

/* ---------- 10. STATS RAPIDES ---------- */
function updateStats() {
    document.getElementById('statTotal').textContent = allEntries.length;

    const scores = allEntries.map(function(e) { return e.score_global; }).filter(function(v) { return v !== null && v !== undefined; });
    const moyenne = scores.length ? (scores.reduce(function(s, v) { return s + v; }, 0) / scores.length) : 0;
    document.getElementById('statMoyenne').textContent = scores.length ? moyenne.toFixed(1) : '—';

    const now = new Date(), m = now.getMonth(), y = now.getFullYear();
    const mois = allEntries.filter(function(e) {
        if (!e.date_match) return false;
        const d = new Date(e.date_match);
        return d.getMonth() === m && d.getFullYear() === y;
    }).length;
    document.getElementById('statMois').textContent = mois;

    document.getElementById('statPromotions').textContent = allEntries.filter(function(e) { return e.recommandation_grade === 'Promotion recommandée'; }).length;
}

/* ---------- 11. RENDU DE LA LISTE ---------- */
function renderAll() {
    const search = document.getElementById('searchInput').value.toLowerCase();
    const filtered = allEntries.filter(function(e) {
        return !search ||
            (e.equipe_domicile || '').toLowerCase().includes(search) ||
            (e.equipe_visiteur || '').toLowerCase().includes(search);
    });
    const grid = document.getElementById('entriesGrid');
    grid.innerHTML = '';
    if (!filtered.length) {
        grid.innerHTML = '<div class="empty-state"><i class="fas fa-star-half-alt"></i><p>Aucun résultat.</p></div>';
        return;
    }
    filtered.forEach(function(item) {
        const card = document.createElement('div');
        card.className = 'entry-card';
        const dateStr = item.date_match ? new Date(item.date_match).toLocaleDateString('fr-FR') : '';
        let meta = '';
        if (dateStr) meta += '<span><i class="fas fa-calendar-alt"></i>' + dateStr + '</span>';
        if (item.nom_evaluateur) meta += '<span><i class="fas fa-user"></i>' + escapeHtml(item.nom_evaluateur) + '</span>';
        if (item.recommandation_grade) {
            const recoClass = RECO_CLASS[item.recommandation_grade] || 'ame';
            meta += '<span><i class="fas fa-circle skill-dot-' + recoClass + '"></i>' + escapeHtml(item.recommandation_grade) + '</span>';
        }
        card.innerHTML =
            '<div class="entry-card-header">' +
            '<span class="entry-card-title">' + escapeHtml(item.equipe_domicile) + ' vs ' + escapeHtml(item.equipe_visiteur) + '</span>' +
            '<span class="entry-badge">Score : ' + escapeHtml(item.score_global) + '/10</span>' +
            '</div>' +
            '<div class="entry-meta">' + meta + '</div>' +
            (item.points_forts ? '<div class="entry-desc" style="font-size:.8rem;color:var(--gray-dark);margin-top:6px;"><i class="fas fa-thumbs-up"></i> ' + escapeHtml(item.points_forts) + '</div>' : '') +
            '<div class="entry-actions">' +
            '<button class="btn-edit" onclick="openEdit(\'' + item.id + '\')"><i class="fas fa-edit"></i> Modifier</button>' +
            '<button class="btn-del" onclick="deleteEntry(\'' + item.id + '\')"><i class="fas fa-trash"></i> Supprimer</button>' +
            '</div>';
        grid.appendChild(card);
    });
}

/* ---------- 12. AJOUTER ---------- */
function openAdd() {
    editingId = null;
    document.getElementById('modalTitle').innerHTML = '<i class="fas fa-plus"></i> Nouvelle évaluation';
    document.getElementById('entryForm').reset();
    document.getElementById('f__id').value = '';
    document.getElementById('entryModal').classList.add('show');
}

/* ---------- 13. MODIFIER ---------- */
function openEdit(id) {
    const item = allEntries.find(function(e) { return e.id === id; });
    if (!item) return;
    editingId = id;
    document.getElementById('modalTitle').innerHTML = '<i class="fas fa-edit"></i> Modifier';
    document.getElementById('f__id').value = id;
    document.getElementById('f_designation_id').value = item.designation_id || '';
    document.getElementById('f_nom_evaluateur').value = item.nom_evaluateur || '';
    document.getElementById('f_score_global').value = item.score_global ?? '';
    document.getElementById('f_points_forts').value = item.points_forts || '';
    document.getElementById('f_points_amelioration').value = item.points_amelioration || '';
    document.getElementById('f_recommandation_grade').value = item.recommandation_grade || '';
    document.getElementById('f_notes').value = item.notes || '';
    document.getElementById('entryModal').classList.add('show');
}
window.openEdit = openEdit;

/* ---------- 14. SUPPRIMER ---------- */
async function deleteEntry(id) {
    if (!(await hubiConfirmer('Supprimer cette évaluation ?'))) return;
    showLoader();
    const r = await supabaseClient.from(TABLE).delete().eq('id', id);
    hideLoader();
    if (r.error) { showToast('Erreur suppression', 'error'); return; }
    showToast('Évaluation supprimée', 'info');
    allEntries = allEntries.filter(function(e) { return e.id !== id; });
    renderAll();
    updateStats();
}
window.deleteEntry = deleteEntry;

/* ---------- 15. ENREGISTRER (ajout ou modification) ---------- */
async function saveEntry() {
    if (!arbitreProfile) return;
    const designationId = document.getElementById('f_designation_id').value;
    if (!designationId) { showToast('Sélectionnez un match.', 'warning'); return; }
    if (!document.getElementById('f_score_global').value) { showToast('Le score global est obligatoire.', 'warning'); return; }

    const designation = designationsTerminees.find(function(d) { return String(d.id) === String(designationId); });
    if (!designation) { showToast('Match introuvable.', 'error'); return; }

    const data = {
        designation_id       : designationId,
        equipe_domicile         : designation.equipe_domicile,
        equipe_visiteur            : designation.equipe_visiteur,
        date_match                    : designation.date_match,
        nom_evaluateur                   : document.getElementById('f_nom_evaluateur').value || null,
        score_global                        : parseInt(document.getElementById('f_score_global').value, 10),
        points_forts                           : document.getElementById('f_points_forts').value || null,
        points_amelioration                       : document.getElementById('f_points_amelioration').value || null,
        recommandation_grade                         : document.getElementById('f_recommandation_grade').value || null,
        notes                                           : document.getElementById('f_notes').value || null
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
    showToast(editingId ? 'Évaluation modifiée !' : 'Évaluation enregistrée !', 'success');
    document.getElementById('entryModal').classList.remove('show');
    await loadEntries();
}

/* ---------- 16. MODALE ---------- */
function initModal() {
    document.getElementById('btnAdd').addEventListener('click', openAdd);
    document.getElementById('modalClose').addEventListener('click', function() { document.getElementById('entryModal').classList.remove('show'); });
    document.getElementById('modalCancel').addEventListener('click', function() { document.getElementById('entryModal').classList.remove('show'); });
    document.getElementById('modalSave').addEventListener('click', saveEntry);
    document.getElementById('entryModal').addEventListener('click', function(e) { if (e.target === this) this.classList.remove('show'); });
}

/* ---------- 17. RECHERCHE ---------- */
function initFilters() {
    document.getElementById('searchInput').addEventListener('input', renderAll);
}

/* ---------- 18. MENU UTILISATEUR ---------- */
function initUserMenu() {
    const m = document.getElementById('userMenu'), d = document.getElementById('userDropdown');
    if (!m || !d) return;
    m.addEventListener('click', function(e) { e.stopPropagation(); d.classList.toggle('show'); });
    document.addEventListener('click', function() { d.classList.remove('show'); });
}

/* ---------- 19. SIDEBAR + SWIPE ---------- */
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

/* ---------- 20. DECONNEXION ---------- */
function initLogout() {
    document.querySelectorAll('#logoutLink, #logoutLinkSidebar').forEach(function(l) {
        l.addEventListener('click', async function(e) {
            e.preventDefault();
            await supabaseClient.auth.signOut();
            window.location.href = '../../authprive/users/login.html?role=ARBIT';
        });
    });
}

/* ---------- 21. INITIALISATION ---------- */
document.addEventListener('DOMContentLoaded', async function() {
    const user = await checkSession();
    if (!user) return;
    await loadProfile();
    if (!arbitreProfile) {
        hideLoader();
        showToast('Profil introuvable', 'error');
        return;
    }
    await loadDesignationsTerminees();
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

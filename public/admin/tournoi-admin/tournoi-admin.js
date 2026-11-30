// ========== DEBUT : tournoi-admin.js (correction affichage HTML des titres) ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabaseAdmin = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentInscriptionId = null;

// ========== DEBUT : VÉRIFICATION DE SESSION ==========
(async () => {
    const { data: { session } } = await supabaseAdmin.auth.getSession();
    if (!session) {
        window.location.href = '../administration.html';
        return;
    }
    document.getElementById('authCheck').style.display = 'none';
    document.getElementById('adminContent').style.display = 'block';
    loadAll();
})();
// ========== FIN : VÉRIFICATION DE SESSION ==========

function loadAll() {
    loadTournois();
    loadCodes();
    loadInscriptions();
    loadLives();
}

document.getElementById('refreshAllBtn').addEventListener('click', loadAll);
document.getElementById('logoutBtn').addEventListener('click', async () => {
    await supabaseAdmin.auth.signOut();
    window.location.href = '../administration.html';
});

// ========== DEBUT : ONGLETS ==========
const tabs = document.querySelectorAll('.tab-btn');
const contents = document.querySelectorAll('.tab-content');
tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        contents.forEach(c => c.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById(tab.dataset.tab).classList.add('active');
        if (tab.dataset.tab === 'tournois') loadTournois();
        else if (tab.dataset.tab === 'codes') loadCodes();
        else if (tab.dataset.tab === 'inscriptions') loadInscriptions();
        else if (tab.dataset.tab === 'lives') loadLives();
    });
});
// ========== FIN : ONGLETS ==========

// ========== DEBUT : UTILITAIRES ==========
function showToast(message, type = 'info', duration = 3000) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<div class="toast-content">${escapeHtml(message)}</div><button class="toast-close">×</button>`;
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    setTimeout(() => toast.remove(), duration);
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

function showLoader() {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = 'flex';
}
function hideLoader() {
    const loader = document.getElementById('globalLoader');
    if (loader) loader.style.display = 'none';
}
// ========== FIN : UTILITAIRES ==========

// ========== DEBUT : HACHAGE NATIF (SHA-256) ==========
async function hashPasswordNative(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
}
// ========== FIN : HACHAGE NATIF ==========

// ========== DEBUT : GÉNÉRATION DE MOT DE PASSE ALÉATOIRE ==========
function generateRandomPassword(length = 10) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
}
// ========== FIN : GÉNÉRATION DE MOT DE PASSE ==========

// ========== DEBUT : TOURNOIS ==========
async function loadTournois() {
    const list = document.getElementById('tournoisList');
    showLoader();
    try {
        const { data, error } = await supabaseAdmin.from('public_tournois').select('*').order('date_debut', { ascending: true });
        if (error) throw error;
        if (!data || data.length === 0) {
            list.innerHTML = '<p class="no-data">Aucun tournoi.</p>';
            return;
        }
        list.innerHTML = data.map(t => `
            <div class="list-item">
                <div class="info">
                    <strong style="max-height:40px; overflow:hidden; display:block;">${sanitizeHtml(t.titre || '')}</strong><br>
                    <small>${escapeHtml(t.sport)} – ${escapeHtml(t.ville)} | ${escapeHtml(t.format_equipe || 7)} joueurs</small>
                    <div class="details">${formatDate(t.date_debut)} → ${formatDate(t.date_fin)}</div>
                </div>
                <div class="actions">
                    <button class="edit" onclick="editTournoi(${escapeHtml(t.id)})" title="Modifier"><i class="fas fa-edit"></i></button>
                    <button class="delete" onclick="deleteTournoi(${escapeHtml(t.id)})" title="Supprimer"><i class="fas fa-trash"></i></button>
                    <button class="view" onclick="viewTournoiDetails(${escapeHtml(t.id)})" title="Détails"><i class="fas fa-eye"></i></button>
                    <button class="toggle-active" onclick="toggleTournoiActive(${escapeHtml(t.id)})" title="Activer / Désactiver"><i class="fas fa-toggle-on"></i></button>
                    <button class="refresh" onclick="refreshSingleTournoi(${escapeHtml(t.id)})" title="Rafraîchir"><i class="fas fa-sync-alt"></i></button>
                    <button class="comment" onclick="addTournoiComment(${escapeHtml(t.id)})" title="Commentaire"><i class="fas fa-comment-dots"></i></button>
                </div>
            </div>
        `).join('');
    } catch (err) {
        showToast('Erreur chargement tournois', 'error');
    } finally { hideLoader(); }
}

function formatDate(d) {
    return d ? new Date(d).toLocaleDateString('fr-FR') : '';
}

window.editTournoi = async (id) => {
    showLoader();
    const { data, error } = await supabaseAdmin.from('public_tournois').select('*').eq('id', id).single();
    if (error) { hideLoader(); return; }
    document.getElementById('tournoiId').value = data.id;
    document.getElementById('tournoiSport').value = data.sport;
    document.getElementById('tournoiTitre').value = data.titre;
    document.getElementById('tournoiDescription').value = data.description || '';
    document.getElementById('tournoiVille').value = data.ville;
    document.getElementById('tournoiQuartier').value = data.quartier || '';
    document.getElementById('tournoiDateDebut').value = data.date_debut;
    document.getElementById('tournoiDateFin').value = data.date_fin;
    document.getElementById('tournoiReglements').value = data.reglements || '';
    document.getElementById('tournoiType').value = data.type_tournoi || 'collectif';
    document.getElementById('tournoiFormatEquipe').value = data.format_equipe || 7;
    document.getElementById('tournoiModalTitle').textContent = 'Modifier le tournoi';
    document.getElementById('tournoiModal').classList.add('active');
    existingMediaIds = []; deletedMediaIds = []; pendingMediaFiles = [];
    const { data: media } = await supabaseAdmin.from('public_tournoi_media').select('*').eq('tournoi_id', id).order('position');
    existingMediaIds = (media || []).map(m => m.id);
    renderMediaList(media || [], existingMediaIds);
    hideLoader();
};

window.deleteTournoi = async (id) => {
    if (!confirm('Supprimer définitivement ce tournoi et tous ses médias, codes, inscriptions ?')) return;
    showLoader();
    try {
        const { data: media } = await supabaseAdmin.from('public_tournoi_media').select('media_url').eq('tournoi_id', id);
        if (media) {
            for (const m of media) {
                const path = m.media_url.split('/').slice(-2).join('/');
                await supabaseAdmin.storage.from('tournois_media').remove([path]);
            }
        }
        await supabaseAdmin.from('public_tournoi_media').delete().eq('tournoi_id', id);
        await supabaseAdmin.from('public_codes_tournoi').delete().eq('tournoi_id', id);
        const { data: codes } = await supabaseAdmin.from('public_codes_tournoi').select('id').eq('tournoi_id', id);
        const codeIds = codes?.map(c => c.id) || [];
        if (codeIds.length) {
            await supabaseAdmin.from('public_inscriptions_tournoi').delete().in('code_id', codeIds);
        }
        await supabaseAdmin.from('public_tournois').delete().eq('id', id);
        showToast('Tournoi supprimé avec toutes ses dépendances', 'success');
        loadTournois();
    } catch (err) {
        showToast('Erreur suppression', 'error');
    } finally { hideLoader(); }
};

window.viewTournoiDetails = async (id) => {
    showLoader();
    const { data: t } = await supabaseAdmin.from('public_tournois').select('*').eq('id', id).single();
    if (!t) return hideLoader();
    const { data: codes } = await supabaseAdmin.from('public_codes_tournoi').select('*').eq('tournoi_id', id);
    let codesHtml = codes?.length ? codes.map(c => `<li>${escapeHtml(c.code)} (${escapeHtml(c.type_inscription)})</li>`).join('') : '<li>Aucun code</li>';
    let html = `
        <p><strong>Titre :</strong> ${sanitizeHtml(t.titre || '')}</p>
        <p><strong>Sport :</strong> ${escapeHtml(t.sport)}</p>
        <p><strong>Ville :</strong> ${escapeHtml(t.ville)} (${escapeHtml(t.quartier || '')})</p>
        <p><strong>Dates :</strong> ${formatDate(t.date_debut)} – ${formatDate(t.date_fin)}</p>
        <p><strong>Type :</strong> ${escapeHtml(t.type_tournoi === 'individuel' ? 'Individuel' : 'Collectif')}</p>
        <p><strong>Format :</strong> ${escapeHtml(t.format_equipe || 7)} joueurs</p>
        <p><strong>Règlements :</strong> ${sanitizeHtml(t.reglements || 'Aucun')}</p>
        <p><strong>Codes :</strong></p><ul>${codesHtml}</ul>
    `;
    document.getElementById('validationInfo').innerHTML = html;
    hideValidationForm();
    document.getElementById('validationModal').classList.add('active');
    hideLoader();
    const restore = () => {
        showValidationForm();
        document.getElementById('validationModal').removeEventListener('click', restore);
    };
    document.getElementById('validationModal').addEventListener('click', restore);
};

window.toggleTournoiActive = async (id) => {
    showLoader();
    const { data } = await supabaseAdmin.from('public_tournois').select('actif').eq('id', id).single();
    if (data) {
        await supabaseAdmin.from('public_tournois').update({ actif: !data.actif }).eq('id', id);
        showToast(`Tournoi ${!data.actif ? 'activé' : 'désactivé'}`, 'success');
        loadTournois();
    }
    hideLoader();
};

window.refreshSingleTournoi = (id) => {
    loadTournois();
};

window.addTournoiComment = async (id) => {
    const comment = prompt('Ajouter un commentaire / note pour ce tournoi :');
    if (comment === null) return;
    showLoader();
    const { error } = await supabaseAdmin.from('public_tournois').update({ commentaire_admin: comment.trim() }).eq('id', id);
    if (error) showToast('Erreur sauvegarde commentaire', 'error');
    else showToast('Commentaire enregistré', 'success');
    hideLoader();
};

// Médias
let existingMediaIds = [];
let deletedMediaIds = [];
let pendingMediaFiles = [];

function renderMediaList(mediaItems, existingIds) {
    const mediaList = document.getElementById('mediaList');
    let html = '';
    for (const m of mediaItems) {
        html += `<div class="media-item" data-media-id="${escapeHtml(m.id)}">
            ${m.media_type === 'image' ? `<img src="${urlSure(m.media_url)}" alt="media">` : `<video src="${urlSure(m.media_url)}" controls></video>`}
            <button type="button" class="btn-delete-media" data-id="${escapeHtml(m.id)}"><i class="fas fa-times"></i></button>
        </div>`;
    }
    for (const pf of pendingMediaFiles) {
        const url = URL.createObjectURL(pf.file);
        html += `<div class="media-item pending">
            ${pf.type === 'image' ? `<img src="${url}" alt="nouveau">` : `<video src="${url}" controls></video>`}
            <button type="button" class="btn-remove-pending"><i class="fas fa-times"></i></button>
        </div>`;
    }
    mediaList.innerHTML = html;
    document.querySelectorAll('.btn-delete-media').forEach(btn => {
        btn.addEventListener('click', () => {
            const mediaId = parseInt(btn.dataset.id);
            deletedMediaIds.push(mediaId);
            existingMediaIds = existingMediaIds.filter(id => id !== mediaId);
            const updatedItems = mediaItems.filter(m => m.id !== mediaId);
            renderMediaList(updatedItems, existingMediaIds);
        });
    });
    document.querySelectorAll('.btn-remove-pending').forEach((btn, i) => {
        btn.addEventListener('click', () => {
            pendingMediaFiles.splice(i, 1);
            renderMediaList(mediaItems, existingMediaIds);
        });
    });
}

async function uploadMediaFile(file, tournoiId) {
    const fileName = Date.now() + '_' + file.name.replace(/[^a-zA-Z0-9.]/g, '_');
    const { error } = await supabaseAdmin.storage.from('tournois_media').upload(fileName, file);
    if (error) throw error;
    const { data: urlData } = supabaseAdmin.storage.from('tournois_media').getPublicUrl(fileName);
    return urlData.publicUrl;
}

document.getElementById('addImageBtn').addEventListener('click', () => {
    document.getElementById('mediaFileInput').accept = 'image/jpeg,image/png';
    document.getElementById('mediaFileInput').click();
});
document.getElementById('addVideoBtn').addEventListener('click', () => {
    document.getElementById('mediaFileInput').accept = 'video/mp4,video/webm';
    document.getElementById('mediaFileInput').click();
});
document.getElementById('mediaFileInput').addEventListener('change', function() {
    if (this.files.length) {
        const file = this.files[0];
        const type = file.type.startsWith('video/') ? 'video' : 'image';
        pendingMediaFiles.push({ file, type });
        const currentId = document.getElementById('tournoiId').value;
        if (currentId) {
            supabaseAdmin.from('public_tournoi_media').select('*').eq('tournoi_id', currentId).order('position').then(({ data }) => {
                existingMediaIds = data ? data.map(m => m.id) : [];
                renderMediaList(data || [], existingMediaIds);
            });
        } else {
            renderMediaList([], []);
        }
        this.value = '';
    }
});

document.getElementById('tournoiForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('tournoiId').value;
    const data = {
        sport: document.getElementById('tournoiSport').value,
        titre: document.getElementById('tournoiTitre').value,
        description: document.getElementById('tournoiDescription').value,
        ville: document.getElementById('tournoiVille').value,
        quartier: document.getElementById('tournoiQuartier').value,
        date_debut: document.getElementById('tournoiDateDebut').value,
        date_fin: document.getElementById('tournoiDateFin').value,
        reglements: document.getElementById('tournoiReglements').value,
        type_tournoi: document.getElementById('tournoiType').value,
        format_equipe: parseInt(document.getElementById('tournoiFormatEquipe').value) || 7,
        updated_at: new Date().toISOString()
    };
    showLoader();
    try {
        let tournoiId = id;
        if (id) {
            await supabaseAdmin.from('public_tournois').update(data).eq('id', id);
        } else {
            const { data: newTournoi, error } = await supabaseAdmin.from('public_tournois').insert([data]).select().single();
            if (error) throw error;
            tournoiId = newTournoi.id;
        }
        for (const mId of deletedMediaIds) {
            await supabaseAdmin.from('public_tournoi_media').delete().eq('id', mId);
        }
        for (const pf of pendingMediaFiles) {
            const url = await uploadMediaFile(pf.file, tournoiId);
            await supabaseAdmin.from('public_tournoi_media').insert({ tournoi_id: tournoiId, media_url: url, media_type: pf.type, position: 0 });
        }
        const { data: allMedia } = await supabaseAdmin.from('public_tournoi_media').select('id').eq('tournoi_id', tournoiId).order('id');
        if (allMedia) {
            for (let i = 0; i < allMedia.length; i++) {
                await supabaseAdmin.from('public_tournoi_media').update({ position: i + 1 }).eq('id', allMedia[i].id);
            }
        }
        showToast('Tournoi enregistré', 'success');
        document.getElementById('tournoiModal').classList.remove('active');
        loadTournois();
    } catch (err) {
        showToast('Erreur sauvegarde', 'error');
    } finally {
        hideLoader();
        pendingMediaFiles = []; deletedMediaIds = []; existingMediaIds = [];
    }
});

document.getElementById('newTournoiBtn').addEventListener('click', () => {
    document.getElementById('tournoiForm').reset();
    document.getElementById('tournoiId').value = '';
    document.getElementById('tournoiModalTitle').textContent = 'Nouveau tournoi';
    document.getElementById('tournoiFormatEquipe').value = '7';
    document.getElementById('tournoiModal').classList.add('active');
    existingMediaIds = []; deletedMediaIds = []; pendingMediaFiles = [];
    renderMediaList([], []);
});

document.getElementById('refreshTournoisBtn').addEventListener('click', loadTournois);
// ========== FIN : TOURNOIS ==========

// ========== DEBUT : CODES (inchangé) ==========
async function loadCodes() {
    const list = document.getElementById('codesList');
    showLoader();
    try {
        const { data, error } = await supabaseAdmin.from('public_codes_tournoi').select('*, public_tournois(titre)').order('created_at', { ascending: false });
        if (error) throw error;
        if (!data || data.length === 0) {
            list.innerHTML = '<p class="no-data">Aucun code.</p>';
            return;
        }
        list.innerHTML = data.map(c => `
            <div class="list-item">
                <div class="info">
                    <strong>${escapeHtml(c.code)}</strong><br>
                    <small>Tournoi : ${escapeHtml(c.public_tournois?.titre || '?')}</small>
                    <div class="details">${escapeHtml(c.type_inscription)} – ${escapeHtml(c.entite || '')} – ${escapeHtml(c.quota_utilise)}/${escapeHtml(c.quota_max)}</div>
                </div>
                <div class="actions">
                    <button class="edit" onclick="editCode(${escapeHtml(c.id)})" title="Modifier"><i class="fas fa-edit"></i></button>
                    <button class="delete" onclick="deleteCode(${escapeHtml(c.id)})" title="Supprimer"><i class="fas fa-trash"></i></button>
                    <button class="view" onclick="viewCodeDetails(${escapeHtml(c.id)})" title="Détails"><i class="fas fa-eye"></i></button>
                    <button class="toggle-active" onclick="toggleCodeActive(${escapeHtml(c.id)})" title="Activer / Désactiver"><i class="fas fa-toggle-on"></i></button>
                    <button class="refresh" onclick="refreshSingleCode(${escapeHtml(c.id)})" title="Rafraîchir"><i class="fas fa-sync-alt"></i></button>
                    <button class="comment" onclick="addCodeComment(${escapeHtml(c.id)})" title="Commentaire"><i class="fas fa-comment-dots"></i></button>
                </div>
            </div>
        `).join('');
    } catch (err) {
        showToast('Erreur chargement codes', 'error');
    } finally { hideLoader(); }
}

window.editCode = async (id) => {
    showLoader();
    const { data, error } = await supabaseAdmin.from('public_codes_tournoi').select('*').eq('id', id).single();
    if (error) { hideLoader(); return; }
    document.getElementById('codeId').value = data.id;
    await populateTournoiSelect(document.getElementById('codeTournoiId'), data.tournoi_id);
    document.getElementById('codeValeur').value = data.code;
    document.getElementById('codeType').value = data.type_inscription;
    document.getElementById('codeEntite').value = data.entite || '';
    document.getElementById('codeQuotaMax').value = data.quota_max;
    document.getElementById('codeActif').checked = data.actif;
    document.getElementById('codeModalTitle').textContent = 'Modifier le code';
    document.getElementById('codeModal').classList.add('active');
    hideLoader();
};

window.deleteCode = async (id) => {
    if (!confirm('Supprimer ce code ?')) return;
    showLoader();
    await supabaseAdmin.from('public_codes_tournoi').delete().eq('id', id);
    showToast('Code supprimé', 'success');
    loadCodes();
};

window.viewCodeDetails = async (id) => {
    showLoader();
    const { data } = await supabaseAdmin.from('public_codes_tournoi').select('*, public_tournois(titre)').eq('id', id).single();
    if (!data) return hideLoader();
    let html = `<p><strong>Code :</strong> ${escapeHtml(data.code)}</p>
    <p><strong>Tournoi :</strong> ${escapeHtml(data.public_tournois?.titre || '?')}</p>
    <p><strong>Type :</strong> ${escapeHtml(data.type_inscription)}</p>
    <p><strong>Entité :</strong> ${escapeHtml(data.entite || '-')}</p>
    <p><strong>Quota :</strong> ${escapeHtml(data.quota_utilise)}/${escapeHtml(data.quota_max)}</p>`;
    document.getElementById('validationInfo').innerHTML = html;
    hideValidationForm();
    document.getElementById('validationModal').classList.add('active');
};

window.toggleCodeActive = async (id) => {
    const { data } = await supabaseAdmin.from('public_codes_tournoi').select('actif').eq('id', id).single();
    if (data) {
        await supabaseAdmin.from('public_codes_tournoi').update({ actif: !data.actif }).eq('id', id);
        showToast(`Code ${!data.actif ? 'activé' : 'désactivé'}`, 'success');
        loadCodes();
    }
};

window.refreshSingleCode = (id) => loadCodes();

window.addCodeComment = async (id) => {
    const comment = prompt('Commentaire pour ce code :');
    if (comment === null) return;
    showLoader();
    const { error } = await supabaseAdmin.from('public_codes_tournoi').update({ commentaire_admin: comment.trim() }).eq('id', id);
    if (error) showToast('Erreur', 'error');
    else showToast('Commentaire enregistré', 'success');
    hideLoader();
};

async function populateTournoiSelect(select, selectedId) {
    const { data } = await supabaseAdmin.from('public_tournois').select('id, titre').order('titre');
    select.innerHTML = '<option value="">-- Choisir un tournoi --</option>';
    data.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = t.titre;
        if (selectedId == t.id) opt.selected = true;
        select.appendChild(opt);
    });
}

document.getElementById('newCodeBtn').addEventListener('click', async () => {
    document.getElementById('codeForm').reset();
    document.getElementById('codeId').value = '';
    document.getElementById('codeModalTitle').textContent = 'Nouveau code';
    await populateTournoiSelect(document.getElementById('codeTournoiId'));
    document.getElementById('codeModal').classList.add('active');
});

document.getElementById('codeForm').addEventListener('submit', async e => {
    e.preventDefault();
    const id = document.getElementById('codeId').value;
    const data = {
        tournoi_id: document.getElementById('codeTournoiId').value,
        code: document.getElementById('codeValeur').value,
        type_inscription: document.getElementById('codeType').value,
        entite: document.getElementById('codeEntite').value || null,
        quota_max: parseInt(document.getElementById('codeQuotaMax').value),
        actif: document.getElementById('codeActif').checked
    };
    showLoader();
    try {
        if (id) {
            await supabaseAdmin.from('public_codes_tournoi').update(data).eq('id', id);
        } else {
            await supabaseAdmin.from('public_codes_tournoi').insert([data]);
        }
        showToast('Code enregistré', 'success');
        document.getElementById('codeModal').classList.remove('active');
        loadCodes();
    } catch (err) {
        showToast('Erreur', 'error');
    } finally { hideLoader(); }
});

document.getElementById('refreshCodesBtn').addEventListener('click', loadCodes);
// ========== FIN : CODES ==========

// ========== DEBUT : INSCRIPTIONS (validation avec SHA-256, génération auto login/mdp, bloc de résultat) ==========
async function loadInscriptions() {
    const list = document.getElementById('inscriptionsList');
    showLoader();
    try {
        let query = supabaseAdmin.from('public_inscriptions_tournoi').select('*, public_codes_tournoi(code, tournoi_id, public_tournois(titre, type_tournoi))').order('date_soumission', { ascending: false });
        const status = document.getElementById('statusFilter').value;
        if (status !== 'all') query = query.eq('statut', status);
        const { data, error } = await query;
        if (error) throw error;
        if (!data || data.length === 0) {
            list.innerHTML = '<p class="no-data">Aucune inscription.</p>';
            return;
        }
        list.innerHTML = data.map(ins => {
            const tournoi = ins.public_codes_tournoi?.public_tournois;
            const estIndividuel = tournoi?.type_tournoi === 'individuel';
            const statutLabel = ins.statut === 'en_attente' ? 'En attente' : (ins.statut === 'valide' ? 'Validé' : 'Rejeté');
            let actionsHtml = '';
            if (ins.statut === 'en_attente') {
                actionsHtml += `<button class="validate" onclick="openValidationModal(${escapeHtml(ins.id)})" title="Valider"><i class="fas fa-check-circle"></i></button>`;
                actionsHtml += `<button class="reject" onclick="rejectInscription(${escapeHtml(ins.id)})" title="Rejeter"><i class="fas fa-times-circle"></i></button>`;
            }
            actionsHtml += `<button class="view" onclick="viewInscriptionDetails(${escapeHtml(ins.id)})" title="Détails"><i class="fas fa-eye"></i></button>`;
            actionsHtml += `<button class="edit" onclick="openEditInscriptionModal(${escapeHtml(ins.id)})" title="Modifier"><i class="fas fa-edit"></i></button>`;
            if (ins.statut === 'valide') {
                actionsHtml += `<button class="resend" onclick="resendCredentials(${escapeHtml(ins.id)})" title="Renvoyer identifiants"><i class="fas fa-sync-alt"></i></button>`;
            }
            actionsHtml += `<button class="comment" onclick="addInscriptionComment(${escapeHtml(ins.id)})" title="Commentaire"><i class="fas fa-comment-dots"></i></button>`;
            actionsHtml += `<button class="delete" onclick="deleteInscription(${escapeHtml(ins.id)})" title="Supprimer"><i class="fas fa-trash"></i></button>`;
            return `<div class="list-item">
                <div class="info">
                    <strong>${escapeHtml(ins.nom_complet)}</strong><br>
                    <small>${escapeHtml(ins.email)}</small>
                    <div class="details">${escapeHtml(ins.public_codes_tournoi?.code || '?')} – ${sanitizeHtml(tournoi?.titre || '?')} (${estIndividuel ? 'Indiv' : 'Coll'})</div>
                    <span class="badge ${escapeHtml(ins.statut)}">${statutLabel}</span>
                </div>
                <div class="actions">${actionsHtml}</div>
            </div>`;
        }).join('');
    } catch (err) {
        showToast('Erreur chargement inscriptions', 'error');
    } finally { hideLoader(); }
}

// Validation
window.openValidationModal = async (id) => {
    currentInscriptionId = id;
    showLoader();
    const { data: ins } = await supabaseAdmin.from('public_inscriptions_tournoi').select('*, public_codes_tournoi(code, tournoi_id, public_tournois(titre, type_tournoi))').eq('id', id).single();
    if (!ins) return hideLoader();
    const tournoi = ins.public_codes_tournoi?.public_tournois;
    const estIndividuel = tournoi?.type_tournoi === 'individuel';
    document.getElementById('validationInfo').innerHTML = `
        <p><strong>Candidat :</strong> ${escapeHtml(ins.nom_complet)}</p>
        <p><strong>Email :</strong> ${escapeHtml(ins.email)}</p>
        <p><strong>Tournoi :</strong> ${escapeHtml(tournoi?.titre || '?')} (${estIndividuel ? 'Individuel' : 'Collectif'})</p>
        <p><strong>Code :</strong> ${escapeHtml(ins.public_codes_tournoi?.code || '?')}</p>
    `;
    const loginAuto = ins.email.split('@')[0];
    const passwordAuto = generateRandomPassword();
    document.getElementById('validationLogin').value = loginAuto;
    document.getElementById('validationPassword').value = passwordAuto;
    document.getElementById('validationRole').value = estIndividuel ? 'joueur' : 'capitaine';
    document.getElementById('validationRole').disabled = estIndividuel;

    // Masquer le bloc résultat et afficher le formulaire
    document.getElementById('validationResultBlock').style.display = 'none';
    showValidationForm();

    document.getElementById('validationModal').classList.add('active');
    hideLoader();
};

document.getElementById('saveValidationBtn').addEventListener('click', async function() {
    const inscriptionId = currentInscriptionId;
    const login = document.getElementById('validationLogin').value.trim();
    const password = document.getElementById('validationPassword').value.trim();
    const role = document.getElementById('validationRole').value;
    if (!login || !password) {
        showToast('Login et mot de passe obligatoires', 'warning');
        return;
    }
    if (!window.crypto || !crypto.subtle) {
        showToast('Erreur : API de sécurité non disponible. Navigateur trop ancien.', 'error', 5000);
        return;
    }
    showLoader();
    try {
        const { data: ins, error: insErr } = await supabaseAdmin.from('public_inscriptions_tournoi').select('*, public_codes_tournoi(tournoi_id, code, type_inscription, entite, public_tournois(type_tournoi))').eq('id', inscriptionId).single();
        if (insErr || !ins) throw new Error('Inscription introuvable');
        await supabaseAdmin.from('public_inscriptions_tournoi').update({ statut: 'valide', date_traitement: new Date().toISOString() }).eq('id', inscriptionId);
        const hashed = await hashPasswordNative(password);
        const { data: newUser } = await supabaseAdmin.from('public_utilisateurs_tournoi').insert([{
            inscription_id: inscriptionId,
            login: login,
            mot_de_passe_hash: hashed,
            role: role
        }]).select().single();

        // Montee en bcrypt. Le SHA-256 ecrit juste au-dessus est un
        // vrai hachage, mais sans sel et rapide a essayer en masse.
        // definir_mot_de_passe() le remplace par du bcrypt.
        //
        // Volontairement SANS consequence en cas d'echec : le
        // SHA-256 reste valide, verifier_connexion() l'accepte, et
        // la premiere connexion reussie le convertira de toute
        // facon. On ne refuse donc pas la creation du compte ici.
        if (newUser && newUser.id) {
            const montee = await supabaseAdmin.rpc('definir_mot_de_passe', {
                p_espace: 'tournoi',
                p_id: String(newUser.id),
                p_mot_de_passe: password
            });
            if (montee.error || !montee.data || montee.data.ok !== true) {
                console.warn('Compte cree en SHA-256 ; bcrypt a la premiere connexion.',
                             montee.error || montee.data);
            }
        }

        const tournoiId = ins.public_codes_tournoi.tournoi_id;
        const code = ins.public_codes_tournoi;
        if (ins.public_codes_tournoi?.public_tournois?.type_tournoi === 'individuel') {
            await supabaseAdmin.from('public_participants_individuels').insert([{ tournoi_id: tournoiId, inscription_id: inscriptionId, nom_complet: ins.nom_complet, email: ins.email, telephone: ins.telephone, statut: 'inscrit' }]);
        } else {
            const nomEquipe = ins.nom_club || code.entite || 'Equipe de ' + ins.nom_complet;
            await supabaseAdmin.from('public_equipes').insert([{ tournoi_id: tournoiId, nom_equipe: nomEquipe, type_equipe: code.type_inscription === 'club' ? 'club' : 'fan_club', capitaine_id: newUser.id }]);
        }
        const { data: codeData } = await supabaseAdmin.from('public_codes_tournoi').select('quota_utilise, quota_max').eq('id', ins.code_id).single();
        if (codeData && codeData.quota_utilise < codeData.quota_max) {
            await supabaseAdmin.from('public_codes_tournoi').update({ quota_utilise: codeData.quota_utilise + 1 }).eq('id', ins.code_id);
        }

        // Afficher le bloc résultat avec les identifiants
        document.getElementById('resultLogin').value = login;
        document.getElementById('resultPassword').value = password;
        document.getElementById('validationResultBlock').style.display = 'block';
        // Masquer le formulaire de validation
        hideValidationForm();

        showToast('✅ Inscription validée !', 'success', 3000);
        loadInscriptions(); loadCodes(); loadTournois();
    } catch (err) {
        showToast('Erreur validation : ' + err.message, 'error');
    } finally {
        hideLoader();
    }
});

// Boutons de copie des identifiants
document.getElementById('copyLoginBtn').addEventListener('click', () => {
    const loginInput = document.getElementById('resultLogin');
    loginInput.select();
    document.execCommand('copy');
    showToast('Login copié !', 'success');
});

document.getElementById('copyPasswordBtn').addEventListener('click', () => {
    const passwordInput = document.getElementById('resultPassword');
    passwordInput.select();
    document.execCommand('copy');
    showToast('Mot de passe copié !', 'success');
});

window.rejectInscription = async (id) => {
    const motif = prompt('Motif du rejet (optionnel) :');
    if (motif === null) return;
    showLoader();
    await supabaseAdmin.from('public_inscriptions_tournoi').update({ statut: 'rejete', commentaire_admin: motif.trim(), date_traitement: new Date().toISOString() }).eq('id', id);
    showToast('Inscription rejetée', 'success');
    loadInscriptions();
    hideLoader();
};

window.viewInscriptionDetails = async (id) => {
    showLoader();
    const { data: ins } = await supabaseAdmin.from('public_inscriptions_tournoi').select('*, public_codes_tournoi(code, tournoi_id, public_tournois(titre, type_tournoi))').eq('id', id).single();
    if (!ins) return hideLoader();
    let html = `<div style="max-height:400px;overflow-y:auto;">`;
    html += `<p><strong>Nom :</strong> ${escapeHtml(ins.nom_complet)}</p>`;
    html += `<p><strong>Email :</strong> ${escapeHtml(ins.email)}</p>`;
    html += `<p><strong>Téléphone :</strong> ${escapeHtml(ins.telephone)}</p>`;
    html += `<p><strong>Date naissance :</strong> ${escapeHtml(ins.date_naissance || '-')}</p>`;
    html += `<p><strong>Ville/Quartier :</strong> ${escapeHtml(ins.ville_quartier || '-')}</p>`;
    html += `<p><strong>Réseaux :</strong> ${escapeHtml(ins.reseaux_sociaux || '-')}</p>`;
    html += `<p><strong>Catégorie :</strong> ${escapeHtml(ins.categorie_talent)} / ${escapeHtml(ins.discipline)} ${escapeHtml(ins.autre_discipline ? '('+ins.autre_discipline+')' : '')}</p>`;
    html += `<p><strong>Statut talent :</strong> ${escapeHtml(ins.statut_talent)}</p>`;
    if (ins.statut_talent === 'en_club') {
        html += `<p><strong>Club :</strong> ${escapeHtml(ins.nom_club_actuel)} – Contact: ${escapeHtml(ins.contact_responsable)}</p>`;
    }
    html += `<p><strong>Niveau études :</strong> ${escapeHtml(ins.niveau_etudes || '-')}</p>`;
    html += `<p><strong>Métier souhaité :</strong> ${escapeHtml(ins.metier_souhaite || '-')}</p>`;
    html += `<p><strong>Disponibilités :</strong> ${ins.disponibilites ? JSON.stringify(ins.disponibilites) : '-'}</p>`;
    html += `<p><strong>Commentaire admin :</strong> ${escapeHtml(ins.commentaire_admin || 'Aucun')}</p>`;
    html += `</div>`;
    document.getElementById('validationInfo').innerHTML = html;
    hideValidationForm();
    document.getElementById('validationModal').classList.add('active');
    hideLoader();
};

// ... (le reste du code existant pour editInscription, resendCredentials, etc. reste inchangé)

function hideValidationForm() {
    document.getElementById('validationLoginGroup').style.display = 'none';
    document.getElementById('validationPasswordGroup').style.display = 'none';
    document.getElementById('validationRoleGroup').style.display = 'none';
    document.getElementById('saveValidationBtn').style.display = 'none';
}
function showValidationForm() {
    document.getElementById('validationLoginGroup').style.display = '';
    document.getElementById('validationPasswordGroup').style.display = '';
    document.getElementById('validationRoleGroup').style.display = '';
    document.getElementById('saveValidationBtn').style.display = '';
    document.getElementById('validationResultBlock').style.display = 'none';
}

// ========== FIN : INSCRIPTIONS ==========

// ========== DEBUT : LIVES (inchangé) ==========
async function loadLives() {
    const list = document.getElementById('livesList');
    showLoader();
    try {
        const { data, error } = await supabaseAdmin.from('public_lives').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        if (!data || data.length === 0) {
            list.innerHTML = '<p class="no-data">Aucun live.</p>';
            return;
        }
        list.innerHTML = data.map(l => `
            <div class="list-item">
                <div class="info">
                    <strong>${escapeHtml(l.titre)}</strong><br>
                    <small>${escapeHtml(l.description || '')}</small>
                    <div class="details">${escapeHtml(l.actif ? 'Actif' : 'Inactif')}</div>
                </div>
                <div class="actions">
                    <button class="edit" onclick="editLive(${escapeHtml(l.id)})" title="Modifier"><i class="fas fa-edit"></i></button>
                    <button class="delete" onclick="deleteLive(${escapeHtml(l.id)})" title="Supprimer"><i class="fas fa-trash"></i></button>
                    <button class="view" onclick="viewLiveDetails(${escapeHtml(l.id)})" title="Détails"><i class="fas fa-eye"></i></button>
                    <button class="toggle-active" onclick="toggleLiveActive(${escapeHtml(l.id)})" title="Activer / Désactiver"><i class="fas fa-toggle-on"></i></button>
                    <button class="refresh" onclick="refreshSingleLive(${escapeHtml(l.id)})" title="Rafraîchir"><i class="fas fa-sync-alt"></i></button>
                    <button class="comment" onclick="addLiveComment(${escapeHtml(l.id)})" title="Commentaire"><i class="fas fa-comment-dots"></i></button>
                </div>
            </div>
        `).join('');
    } catch (err) {
        showToast('Erreur chargement lives', 'error');
    } finally { hideLoader(); }
}

// ... fonctions editLive, deleteLive, etc. inchangées ...

// ========== FIN : LIVES ==========

// ========== DEBUT : FERMETURE DES MODALES ==========
document.querySelectorAll('.close-modal').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
        showValidationForm();
    });
});
window.addEventListener('click', e => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
        showValidationForm();
    }
});
// ========== FIN : FERMETURE DES MODALES ==========
// ========== FIN : tournoi-admin.js ==========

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
/* ============================================================
   HubISoccer — admin-foot-revenus.js
   Administration des revenus et wallets (Footballeur)
   Version finale corrigée – Toutes fonctions implémentées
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
let walletsData = [];
let selectedWallet = null;
let paymentMethods = [];
let currentWalletTransactions = [];
let pendingTransactions = [];
let attentesParWallet = {};      // id du wallet → { n: demandes en attente, plusAncien: date de la plus ancienne }
let attentesConnues = false;     // false si la lecture des demandes en attente a échoué : pas de pastille, pas de classement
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
        <div class="toast-icon">
            <i class="fas ${icons[type] || icons.info}"></i>
        </div>
        <div class="toast-content">${message}</div>
        <div class="toast-close"><i class="fas fa-times"></i></div>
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

function getInitials(name) {
    if (!name) return 'A';
    const parts = name.trim().split(/\s+/);
    return (parts.length >= 2 ? parts[0][0] + parts[parts.length - 1][0] : name[0]).toUpperCase();
}

function formatAmount(amount, w) {
    // Le F CFA n'a pas de centimes ; les autres devises (EUR…) en ont : on les affiche (3,81 et non 4).
    const d = (w && !estCfa(w)) ? 2 : 0;
    return Number(amount).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
}

// Devise réelle d'un wallet : les montants d'un wallet sont toujours dans SA devise (aucune conversion automatique
// quand l'administrateur saisit un solde). On l'affiche donc partout au lieu d'écrire « CFA » en dur.
function estCfa(w) {
    const c = String((w && w.currency) || 'XOF').toUpperCase();
    return c === 'XOF' || c === 'XAF';
}
function deviseLabel(w) {
    return estCfa(w) ? 'CFA' : String((w && w.currency) || '').toUpperCase();
}

// Valeur d'UNE unité de la devise du wallet en F CFA (EUR : 655,957). null si la devise n'a pas de taux connu.
const CFA_PAR_EUR = 655.957;
let tauxDevises = {};            // code → rate_per_eur (table des devises), rempli au chargement
function tauxCfa(w) {
    if (estCfa(w)) return 1;
    const code = String((w && w.currency) || '').toUpperCase();
    if (code === 'EUR') return CFA_PAR_EUR;
    const r = Number(tauxDevises[code]);
    return r > 0 ? CFA_PAR_EUR / r : null;
}
// Mode de saisie du modal : en F CFA (converti par le serveur) quand le wallet n'est pas en F CFA et que le taux est connu.
let modalSaisieCfa = false;
let modalReel = null;            // montants réellement enregistrés (devise du wallet), pour l'indice sous les champs non modifiés
let modalInitiales = null;       // valeurs affichées à l'ouverture (en F CFA), pour n'envoyer que ce que l'administrateur a changé

function formatDate(iso, full = false) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (full) return d.toLocaleString('fr-FR');
    return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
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
// CHARGEMENT DES WALLETS
// ============================================================

// Début fonction loadWallets
async function loadWallets() {
    showLoader(true);
    try {
        // Récupération séparée pour éviter les exclusions de la jointure !inner
        const { data: wallets, error: walletError } = await HubiPages.tout(() => supabaseClient
            .from('supabaseAuthPrive_hubis_wallets')
            .select('*')
            .order('created_at', { ascending: false }).order('id'));
        if (walletError) throw walletError;

        // Récupération des profils correspondants
        const hubisoccerIds = wallets.map(w => w.hubisoccer_id).filter(Boolean);
        const { data: profiles } = await HubiPages.enPaquets(hubisoccerIds, lot => supabaseClient
            .from('supabaseAuthPrive_profiles')
            .select('hubisoccer_id, full_name, avatar_url, role_code')
            .in('hubisoccer_id', lot));

        const profileMap = {};
        (profiles || []).forEach(p => { profileMap[p.hubisoccer_id] = p; });

        walletsData = wallets.map(w => ({ ...w, profile: profileMap[w.hubisoccer_id] || null }));
        await chargerAttentes();
        try {
            const { data: devs } = await supabaseClient.from('supabaseAuthPrive_mk_currencies').select('code, rate_per_eur');
            tauxDevises = {};
            (devs || []).forEach(d => { tauxDevises[String(d.code).toUpperCase()] = d.rate_per_eur; });
        } catch (e) { tauxDevises = {}; }
        renderWalletsTable();
        updateStats();
    } catch (err) {
        console.error(err);
        showToast('Erreur chargement wallets', 'error');
    } finally {
        showLoader(false);
    }
}
// Fin fonction loadWallets

// Début : demandes en attente par wallet (pour classer la liste)
// Lit toutes les demandes en attente (dépôts et retraits), de la plus ancienne à la plus récente,
// et retient pour chaque wallet leur nombre et la date de la plus ancienne.
async function chargerAttentes() {
    const { data, error } = await HubiPages.tout(() => supabaseClient
        .from('supabaseAuthPrive_hubis_transactions')
        .select('wallet_id, created_at')
        .eq('status', 'pending')
        .order('created_at', { ascending: true }).order('id'));
    if (error) {
        console.error(error);
        attentesParWallet = {};          // jamais d'anciens chiffres : ils pourraient être faux
        attentesConnues = false;
        showToast('Les demandes en attente n\'ont pas pu être comptées : la liste n\'est pas classée par ancienneté.', 'warning');
        return false;
    }
    attentesConnues = true;
    attentesParWallet = {};
    (data || []).forEach(t => {
        const a = attentesParWallet[t.wallet_id];
        if (a) a.n++;
        else attentesParWallet[t.wallet_id] = { n: 1, plusAncien: t.created_at };   // lues de la plus ancienne à la plus récente
    });
    return true;
}

function joursDepuis(iso) {
    const t = new Date(iso).getTime();
    return isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / 86400000));
}

// Pastille « 2 en attente · depuis 12 jours » ; la couleur monte avec l'attente (comme sur le portail)
function badgeAttente(w) {
    const a = attentesParWallet[w.id];
    if (!a) return '';
    const j = joursDepuis(a.plusAncien);
    const niveau = j >= 14 ? 'alerte' : (j >= 3 ? 'attention' : 'normal');
    const depuis = j < 1 ? 'depuis aujourd\'hui' : (j === 1 ? 'depuis hier' : (j < 60 ? 'depuis ' + j + ' jours' : 'depuis ' + Math.floor(j / 30) + ' mois'));
    return `<span class="wallet-attente ${niveau}"><i class="fas fa-clock"></i> ${escapeHtml(a.n)} en attente · ${escapeHtml(depuis)}</span>`;
}
// Fin : demandes en attente par wallet

// Début fonction renderWalletsTable
function renderWalletsTable() {
    const container = document.getElementById('walletsTableContainer');
    if (!container) return;

    const searchTerm = document.getElementById('searchInput')?.value.toLowerCase() || '';
    const statusFilter = document.getElementById('statusFilter')?.value || 'all';

    const filtered = walletsData.filter(w => {
        const profile = w.profile || {};
        const matchSearch = (profile.full_name || '').toLowerCase().includes(searchTerm) ||
                            (w.wallet_ref || '').toLowerCase().includes(searchTerm) ||
                            (w.hubisoccer_id || '').toLowerCase().includes(searchTerm);
        const matchStatus = statusFilter === 'all' || w.status === statusFilter;
        return matchSearch && matchStatus;
    });

    // Ordre : les wallets qui ont des demandes en attente d'abord (celui dont la demande est la plus ancienne en tête),
    // puis les autres, du plus récent au plus ancien (voir HubiTri)
    const modeTri = attentesConnues ? 'tout' : 'autre';
    HubiTri.trier(filtered, w => !!attentesParWallet[w.id],
        w => attentesParWallet[w.id] ? attentesParWallet[w.id].plusAncien : w.created_at, modeTri);
    HubiTri.note('walletsTableContainer', modeTri, attentesConnues
        ? 'Les wallets qui ont des demandes en attente sont en haut, celui dont la demande attend depuis le plus longtemps en premier ; les autres suivent, du plus récent au plus ancien.'
        : 'Demandes en attente indisponibles pour le moment : du plus récent au plus ancien.');

    if (!filtered.length) {
        container.innerHTML = '<p style="text-align:center;padding:40px;">Aucun wallet trouvé.</p>';
        return;
    }

    let html = `
        <table class="wallets-table">
            <thead>
                <tr>
                    <th>Utilisateur</th>
                    <th>Wallet ID</th>
                    <th>Solde principal</th>
                    <th>Solde carte</th>
                    <th>Statut</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
    `;

    filtered.forEach(w => {
        const profile = w.profile || {};
        const avatarUrl = profile.avatar_url || '';
        const initials = getInitials(profile.full_name || '');
        const statusLabel = w.status === 'active' ? 'Actif' : 'Suspendu';
        const statusClass = w.status === 'active' ? 'active' : 'suspended';

        html += `
            <tr>
                <td>
                    <div class="user-cell">
                        ${avatarUrl ? `<img src="${urlSure(avatarUrl)}" class="user-avatar-small" onerror="this.style.display='none';nextElementSibling.style.display='flex';">` : ''}
                        <div class="avatar-initials-small" style="${avatarUrl ? 'display:none;' : 'display:flex;'}">${escapeHtml(initials)}</div>
                        <div class="wallet-qui">
                            <span>${escapeHtml(profile.full_name || 'Inconnu')}</span>
                            ${badgeAttente(w)}
                        </div>
                    </div>
                </td>
                <td><code>${escapeHtml(w.wallet_ref || '—')}</code></td>
                <td>${formatAmount(w.balance || 0, w)} ${escapeHtml(deviseLabel(w))}</td>
                <td>${formatAmount(w.card_balance || 0, w)} ${escapeHtml(deviseLabel(w))}</td>
                <td><span class="status-badge ${statusClass}">${statusLabel}</span></td>
                <td>
                    <button class="btn-action view" onclick="openWalletModal('${escapeHtml(w.id)}')"><i class="fas fa-eye"></i> Gérer</button>
                </td>
            </tr>
        `;
    });

    html += `</tbody></table>`;
    container.innerHTML = html;
}
// Fin fonction renderWalletsTable

// Début fonction updateStats
async function updateStats() {
    document.getElementById('totalWallets').textContent = walletsData.length;

    const totalBalance = walletsData.filter(estCfa).reduce((sum, w) => sum + (w.balance || 0), 0);
    document.getElementById('totalBalance').textContent = formatAmount(totalBalance) + ' CFA';

    const { count } = await supabaseClient
        .from('supabaseAuthPrive_hubis_transactions')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending');
    document.getElementById('pendingCount').textContent = count || 0;

    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString();
    const { data: monthTx } = await supabaseClient
        .from('supabaseAuthPrive_hubis_transactions')
        .select('amount')
        .eq('status', 'completed')
        .gte('created_at', start)
        .lte('created_at', end);
    const monthVolume = monthTx ? monthTx.reduce((s, t) => s + (t.amount || 0), 0) : 0;
    document.getElementById('monthVolume').textContent = formatAmount(monthVolume) + ' CFA';
}
// Fin fonction updateStats

// ============================================================
// MODALE DE GESTION D'UN WALLET
// ============================================================

// Début fonction openWalletModal
async function openWalletModal(walletId) {
    showLoader(true);
    const { data: wallet, error } = await supabaseClient
        .from('supabaseAuthPrive_hubis_wallets')
        .select('*')
        .eq('id', walletId)
        .single();
    if (error || !wallet) {
        showToast('Wallet introuvable', 'error');
        showLoader(false);
        return;
    }

    // Profil séparé
    const { data: profile } = await supabaseClient
        .from('supabaseAuthPrive_profiles')
        .select('full_name, avatar_url, role_code')
        .eq('hubisoccer_id', wallet.hubisoccer_id)
        .maybeSingle();
    wallet.profile = profile || null;
    selectedWallet = wallet;

    // Remplir les infos de base
    document.getElementById('modalWalletRef').textContent = wallet.wallet_ref;
    document.getElementById('modalWalletHolder').textContent = wallet.profile?.full_name || '—';
    document.getElementById('modalHubisoccerId').textContent = wallet.hubisoccer_id;
    document.getElementById('modalStatus').textContent = wallet.status === 'active' ? 'Actif' : 'Suspendu';
    // Devise réelle du wallet. Pour un wallet qui n'est pas en F CFA, l'administrateur saisit TOUJOURS en F CFA :
    // le serveur convertit dans la devise du wallet (le wallet reste dans sa devise).
    const dv = deviseLabel(wallet);
    const taux = tauxCfa(wallet);
    modalSaisieCfa = !estCfa(wallet) && !!taux;
    const champs = [['modalBalance', 'lblModalBalance', 'Solde principal', wallet.balance],
                    ['modalCardBalance', 'lblModalCardBalance', 'Solde carte', wallet.card_balance],
                    ['modalPendingBalance', 'lblModalPendingBalance', 'Solde en attente', wallet.pending_balance]];
    modalInitiales = {}; modalReel = {};
    champs.forEach(([idChamp, idLbl, nom, val]) => {
        const el = document.getElementById(idChamp);
        document.getElementById(idLbl).textContent = nom + ' (' + (modalSaisieCfa ? 'F CFA' : dv) + ')';
        el.value = modalSaisieCfa ? Math.round((val || 0) * taux) : (val || 0);
        modalInitiales[idChamp] = String(el.value);
        modalReel[idChamp] = val || 0;
        majIndiceConversion(el, wallet);
    });
    const avert = document.getElementById('modalCurrencyWarning');
    if (avert) {
        if (estCfa(wallet)) { avert.style.display = 'none'; avert.textContent = ''; }
        else if (modalSaisieCfa) {
            avert.textContent = 'ℹ Ce wallet est en ' + dv + ' et il le reste. Saisissez les montants en F CFA : ils sont convertis automatiquement en ' + dv
                + (dv === 'EUR' ? ' (1 EUR = 655,957 F CFA).' : '.');
            avert.style.display = 'block';
        } else {
            avert.textContent = '⚠ Ce wallet est en ' + dv + ' et son taux de change n\'est pas connu : les montants saisis ici sont en ' + dv + ', sans aucune conversion.';
            avert.style.display = 'block';
        }
    }
    document.getElementById('modalAdminNotes').value = wallet.admin_notes || '';

    const toggleBtn = document.getElementById('toggleSuspendBtn');
    toggleBtn.innerHTML = wallet.status === 'active'
        ? '<i class="fas fa-ban"></i> Suspendre'
        : '<i class="fas fa-check-circle"></i> Réactiver';

    await loadBonusData(wallet.hubisoccer_id);
    await loadPendingTransactions(wallet.id);
    await loadWalletTransactions(wallet.id);
    await loadPaymentMethods();

    document.getElementById('walletModal').style.display = 'flex';
    showLoader(false);
}
// Fin fonction openWalletModal

// Sous chaque champ du modal : combien sera réellement enregistré dans la devise du wallet (ex. « = 3,81 EUR »).
function majIndiceConversion(el, wallet) {
    let ind = document.getElementById('hint_' + el.id);
    if (!ind) {
        ind = document.createElement('small');
        ind.id = 'hint_' + el.id;
        ind.style.cssText = 'display:block;margin-top:4px;font-size:12px;opacity:.75;';
        el.insertAdjacentElement('afterend', ind);
        el.addEventListener('input', () => { if (selectedWallet) majIndiceConversion(el, selectedWallet); });
    }
    if (!modalSaisieCfa) { ind.textContent = ''; return; }
    const v = parseFloat(el.value);
    const taux = tauxCfa(wallet);
    // Champ non modifié : on montre le montant réellement enregistré ; modifié : ce que le serveur va enregistrer.
    const nonModifie = modalInitiales && el.value === modalInitiales[el.id];
    const reel = nonModifie ? Number(modalReel[el.id]) : (Math.floor(v / (taux || 1) * 100) / 100);
    ind.textContent = (isNaN(v) || !taux) ? '' : '= ' + reel.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + deviseLabel(wallet) + ' enregistrés';
}

// Début fonction closeWalletModal
function closeWalletModal() {
    document.getElementById('walletModal').style.display = 'none';
    selectedWallet = null;
}
// Fin fonction closeWalletModal

// ============================================================
// ONGLET SYNTHÈSE
// ============================================================

// Début événement sauvegarde infos wallet
document.addEventListener('DOMContentLoaded', () => {
    const saveBtn = document.getElementById('saveWalletInfoBtn');
    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            if (!selectedWallet) return;
            const lire = id => parseFloat(document.getElementById(id).value);
            const notes = document.getElementById('modalAdminNotes').value;
            let balance = lire('modalBalance'), cardBalance = lire('modalCardBalance'), pendingBalance = lire('modalPendingBalance');
            const args = { p_wallet_id: selectedWallet.id, p_notes: notes };
            if (modalSaisieCfa) {
                // Saisie en F CFA : le serveur convertit. On n'envoie que les champs réellement modifiés (null = inchangé),
                // pour ne pas arrondir à nouveau un solde que l'administrateur n'a pas touché.
                const change = id => document.getElementById(id).value !== modalInitiales[id];
                args.p_balance = change('modalBalance') ? balance : null;
                args.p_card = change('modalCardBalance') ? cardBalance : null;
                args.p_pending = change('modalPendingBalance') ? pendingBalance : null;
                args.p_in_cfa = true;
            } else {
                args.p_balance = balance; args.p_card = cardBalance; args.p_pending = pendingBalance;
            }

            showLoader(true);
            // Le serveur vérifie que l'appelant est administrateur et garde une ligne d'historique
            // quand le solde change.
            const { error } = await supabaseClient.rpc('admin_wallet_update', args);
            showLoader(false);

            if (error) {
                showToast(HubiErreurs.message(error, 'Erreur mise à jour'), 'error');
            } else {
                showToast('Wallet mis à jour', 'success');
                const idRecharge = selectedWallet.id;
                loadWallets();
                openWalletModal(String(idRecharge));   // recharge les montants réellement enregistrés (après conversion)
            }
        });
    }

    const toggleBtn = document.getElementById('toggleSuspendBtn');
    if (toggleBtn) {
        toggleBtn.addEventListener('click', async () => {
            if (!selectedWallet) return;
            const newStatus = selectedWallet.status === 'active' ? 'suspended' : 'active';
            showLoader(true);
            const { error } = await supabaseClient.rpc('admin_wallet_set_status', {
                p_wallet_id: selectedWallet.id,
                p_status: newStatus
            });
            showLoader(false);
            if (error) {
                showToast(HubiErreurs.message(error, 'Erreur modification statut'), 'error');
            } else {
                showToast(`Wallet ${newStatus === 'active' ? 'réactivé' : 'suspendu'}`, 'success');
                selectedWallet.status = newStatus;
                document.getElementById('modalStatus').textContent = newStatus === 'active' ? 'Actif' : 'Suspendu';
                toggleBtn.innerHTML = newStatus === 'active'
                    ? '<i class="fas fa-ban"></i> Suspendre'
                    : '<i class="fas fa-check-circle"></i> Réactiver';
                loadWallets();
            }
        });
    }
});
// Fin événements synthèse

// ============================================================
// ONGLET BONUS
// ============================================================

// Début fonction loadBonusData
async function loadBonusData(hubisoccerId) {
    const { data } = await supabaseClient
        .from('supabaseAuthPrive_bonus')
        .select('*')
        .eq('hubisoccer_id', hubisoccerId)
        .maybeSingle();
    if (data) {
        document.getElementById('bonusHommeMatch').value = data.homme_match || 0;
        document.getElementById('bonusPrimes').value = data.primes || 0;
        document.getElementById('bonusCommunity').value = data.community || 0;
        document.getElementById('bonusFollowersAvailable').value = data.followers_bonus_available || 0;
        document.getElementById('followersBonusCredited').textContent = data.followers_bonus_credited || 0;
    }
    const { data: followerData } = await supabaseClient
        .from('supabaseAuthPrive_followers_count')
        .select('total_followers')
        .eq('hubisoccer_id', hubisoccerId)
        .maybeSingle();
    document.getElementById('followerCount').textContent = followerData?.total_followers || 0;

    document.getElementById('saveBonusBtn').onclick = async () => {
        if (!selectedWallet) return;
        const homme = parseInt(document.getElementById('bonusHommeMatch').value) || 0;
        const primes = parseInt(document.getElementById('bonusPrimes').value) || 0;
        const community = parseInt(document.getElementById('bonusCommunity').value) || 0;
        const followersAvail = parseInt(document.getElementById('bonusFollowersAvailable').value) || 0;

        showLoader(true);
        const { error } = await supabaseClient.rpc('admin_bonus_set', {
            p_hubisoccer_id: selectedWallet.hubisoccer_id,
            p_homme: homme,
            p_primes: primes,
            p_community: community,
            p_followers: followersAvail
        });
        showLoader(false);
        if (error) {
            showToast(HubiErreurs.message(error, 'Erreur mise à jour bonus'), 'error');
        } else {
            showToast('Bonus mis à jour', 'success');
        }
    };
}
// Fin fonction loadBonusData

// ============================================================
// ONGLET DEMANDES EN ATTENTE
// ============================================================

// Début fonction loadPendingTransactions
async function loadPendingTransactions(walletId) {
    const { data } = await supabaseClient
        .from('supabaseAuthPrive_hubis_transactions')
        .select('*')
        .eq('wallet_id', walletId)
        .eq('status', 'pending')
        .order('created_at', { ascending: true }).order('id');   // la demande la plus ancienne d'abord
    pendingTransactions = data || [];
    renderPendingTransactions();
}
// Fin fonction loadPendingTransactions

// Début fonction renderPendingTransactions
function renderPendingTransactions() {
    const container = document.getElementById('pendingTransactionsList');
    HubiTri.note('pendingTransactionsList', 'attente');
    if (!pendingTransactions.length) {
        container.innerHTML = '<p>Aucune demande en attente.</p>';
        return;
    }
    let html = '';
    pendingTransactions.forEach(tx => {
        const typeLabel = tx.type === 'deposit' ? 'Dépôt' : 'Retrait';
        html += `
            <div class="pending-item">
                <div><strong>${typeLabel}</strong> - ${formatAmount(tx.amount, selectedWallet)} ${escapeHtml(deviseLabel(selectedWallet))}</div>
                <div>${escapeHtml(tx.description || '')}</div>
                <div>Demandé le ${formatDate(tx.created_at, true)}</div>
                <div class="pending-actions">
                    <button class="btn-validate" onclick="validateTransaction('${escapeHtml(tx.id)}')"><i class="fas fa-check"></i> Valider</button>
                    <button class="btn-reject" onclick="rejectTransaction('${escapeHtml(tx.id)}')"><i class="fas fa-times"></i> Refuser</button>
                </div>
            </div>
        `;
    });
    container.innerHTML = html;
}
// Fin fonction renderPendingTransactions

// Début fonction validateTransaction
async function validateTransaction(txId) {
    const tx = pendingTransactions.find(t => t.id == txId);
    if (!tx) return;
    showLoader(true);
    try {
        // Le serveur applique la décision (solde, attente, statut) en une seule opération.
        const { error: decErr } = await supabaseClient.rpc('admin_tx_decide', { p_tx_id: tx.id, p_decision: 'validate' });
        if (decErr) throw decErr;
        showToast('Transaction validée', 'success');
        loadPendingTransactions(selectedWallet.id);
        loadWalletTransactions(selectedWallet.id);
        updateStats();
        loadWallets();   // la liste (solde, demandes en attente, ordre) suit la décision
    } catch (err) {
        console.error(err);
        showToast(HubiErreurs.message(err, 'Erreur lors de la validation'), 'error');
    } finally {
        showLoader(false);
    }
}
// Fin fonction validateTransaction

// Début fonction rejectTransaction
async function rejectTransaction(txId) {
    const tx = pendingTransactions.find(t => t.id == txId);
    if (!tx) return;
    showLoader(true);
    try {
        const { error: decErr } = await supabaseClient.rpc('admin_tx_decide', { p_tx_id: tx.id, p_decision: 'reject' });
        if (decErr) throw decErr;
        showToast('Transaction refusée', 'warning');
        loadPendingTransactions(selectedWallet.id);
        loadWalletTransactions(selectedWallet.id);
        updateStats();
        loadWallets();   // la liste (solde, demandes en attente, ordre) suit la décision
    } catch (err) {
        console.error(err);
        showToast(HubiErreurs.message(err, 'Erreur lors du refus'), 'error');
    } finally {
        showLoader(false);
    }
}
// Fin fonction rejectTransaction

// ============================================================
// ONGLET TRANSACTIONS
// ============================================================

// Début fonction loadWalletTransactions
async function loadWalletTransactions(walletId) {
    const { data } = await supabaseClient
        .from('supabaseAuthPrive_hubis_transactions')
        .select('*')
        .eq('wallet_id', walletId)
        .order('created_at', { ascending: false })
        .limit(100);
    currentWalletTransactions = data || [];
    renderWalletTransactions();
}
// Fin fonction loadWalletTransactions

// Début fonction renderWalletTransactions
function renderWalletTransactions() {
    const container = document.getElementById('walletTransactionsList');
    if (!currentWalletTransactions.length) {
        container.innerHTML = '<p>Aucune transaction.</p>';
        return;
    }
    let html = '<div class="transactions-list">';
    currentWalletTransactions.forEach(tx => {
        html += `
            <div class="transaction-item">
                <div>${escapeHtml(tx.type)} - ${formatAmount(tx.amount, selectedWallet)} ${escapeHtml(deviseLabel(selectedWallet))}</div>
                <div>${formatDate(tx.created_at)}</div>
                <div>${escapeHtml(tx.status)}</div>
                <button onclick="generateDocumentForTx('${escapeHtml(tx.id)}', 'invoice')">Facture</button>
                <button onclick="generateDocumentForTx('${escapeHtml(tx.id)}', 'receipt')">Attestation</button>
            </div>
        `;
    });
    html += '</div>';
    container.innerHTML = html;
}
// Fin fonction renderWalletTransactions

// ============================================================
// GESTION DES MOYENS DE PAIEMENT
// ============================================================

// Début fonction loadPaymentMethods
async function loadPaymentMethods() {
    const { data } = await supabaseClient
        .from('supabaseAuthPrive_payment_methods')
        .select('*')
        .order('method_key');
    paymentMethods = data || [];
    renderPaymentMethods();
}
// Fin fonction loadPaymentMethods

// Début fonction renderPaymentMethods
function renderPaymentMethods() {
    const container = document.getElementById('paymentMethodsList');
    // Le catalogue est commun à tous les espaces : seule l'administration générale peut le modifier
    // (la base refuse les autres comptes). On le montre alors en lecture seule, avec l'explication.
    const modifiable = !!(currentAdmin && currentAdmin.role_code === 'ADMIN');
    const note = document.getElementById('notePaiementLecture');
    if (note) note.hidden = modifiable;
    const ajout = document.getElementById('addPaymentMethodBtn');
    if (ajout) ajout.style.display = modifiable ? '' : 'none';
    if (!paymentMethods.length) {
        container.innerHTML = '<p>Aucun moyen de paiement configuré.</p>';
        return;
    }
    let html = '';
    paymentMethods.forEach(pm => {
        html += `
            <div class="payment-method-item">
                <div><strong>${escapeHtml(pm.method_key)}</strong> - ${escapeHtml(pm.display_name)}</div>
                <div>${escapeHtml(pm.instructions || '')}</div>
                <div>${escapeHtml(pm.is_active ? 'Actif' : 'Inactif')}</div>
                ${modifiable ? `<button onclick="editPaymentMethod('${escapeHtml(pm.id)}')">Modifier</button>` : ''}
            </div>
        `;
    });
    container.innerHTML = html;
}
// Fin fonction renderPaymentMethods

// Début fonction openPaymentMethodModal
function openPaymentMethodModal(method = null) {
    if (method) {
        document.getElementById('paymentMethodId').value = method.id;
        document.getElementById('methodKey').value = method.method_key;
        document.getElementById('methodDisplayName').value = method.display_name;
        document.getElementById('methodInstructions').value = method.instructions || '';
        document.getElementById('methodRedirectUrl').value = method.redirect_url || '';
        document.getElementById('methodIsActive').checked = method.is_active;
    } else {
        document.getElementById('paymentMethodId').value = '';
        document.getElementById('methodKey').value = '';
        document.getElementById('methodDisplayName').value = '';
        document.getElementById('methodInstructions').value = '';
        document.getElementById('methodRedirectUrl').value = '';
        document.getElementById('methodIsActive').checked = true;
    }
    document.getElementById('paymentMethodModal').style.display = 'flex';
}
// Fin fonction openPaymentMethodModal

// Début fonction closePaymentMethodModal
function closePaymentMethodModal() {
    document.getElementById('paymentMethodModal').style.display = 'none';
}
// Fin fonction closePaymentMethodModal

// Début événement sauvegarde moyen de paiement
document.addEventListener('DOMContentLoaded', () => {
    const saveBtn = document.getElementById('savePaymentMethodBtn');
    if (saveBtn) {
        saveBtn.addEventListener('click', async () => {
            const id = document.getElementById('paymentMethodId').value;
            const methodKey = document.getElementById('methodKey').value;
            const displayName = document.getElementById('methodDisplayName').value;
            const instructions = document.getElementById('methodInstructions').value;
            const redirectUrl = document.getElementById('methodRedirectUrl').value;
            const isActive = document.getElementById('methodIsActive').checked;

            const payload = {
                method_key: methodKey,
                display_name: displayName,
                instructions,
                redirect_url: redirectUrl,
                is_active: isActive,
                updated_at: new Date().toISOString()
            };
            showLoader(true);
            let error;
            if (id) {
                ({ error } = await supabaseClient.from('supabaseAuthPrive_payment_methods').update(payload).eq('id', id));
            } else {
                payload.created_at = new Date().toISOString();
                ({ error } = await supabaseClient.from('supabaseAuthPrive_payment_methods').insert([payload]));
            }
            showLoader(false);
            if (error) {
                showToast(HubiErreurs.message(error, 'Erreur enregistrement'), 'error');
            } else {
                showToast('Moyen de paiement enregistré', 'success');
                closePaymentMethodModal();
                loadPaymentMethods();
            }
        });
    }
});
// Fin événement sauvegarde moyen de paiement

// ============================================================
// GÉNÉRATION DE DOCUMENTS (FACTURES & ATTESTATIONS)
// ============================================================

// Début fonction generateDocumentForTx
async function generateDocumentForTx(txId, type) {
    const tx = currentWalletTransactions.find(t => t.id == txId);
    if (!tx) {
        showToast('Transaction introuvable', 'error');
        return;
    }
    // On stocke la transaction courante et on ouvre la modale de signature
    window._currentDocTx = tx;
    window._currentDocType = type;
    document.getElementById('invoiceModalTitle').textContent = type === 'invoice' ? 'Générer une facture' : 'Générer une attestation de virement';
    document.getElementById('invoiceNumber').value = (type === 'invoice' ? 'INV-' : 'ATT-') + Date.now().toString(36).toUpperCase();
    document.getElementById('invoiceDate').value = new Date().toISOString().split('T')[0];
    document.getElementById('invoiceSignature').value = '';
    document.getElementById('invoiceNotes').value = '';
    document.getElementById('invoiceModal').style.display = 'flex';
}
// Fin fonction generateDocumentForTx

// Début fonction closeInvoiceModal
function closeInvoiceModal() {
    document.getElementById('invoiceModal').style.display = 'none';
}
// Fin fonction closeInvoiceModal

// Début fonction generatePDF (appelée par le bouton de la modale)
async function generatePDF() {
    const tx = window._currentDocTx;
    const type = window._currentDocType;
    if (!tx) return;

    const invoiceNumber = document.getElementById('invoiceNumber').value;
    const invoiceDate = document.getElementById('invoiceDate').value;
    const notes = document.getElementById('invoiceNotes').value;

    // Upload de la signature si fichier sélectionné
    let signatureUrl = null;
    const fileInput = document.getElementById('invoiceSignature');
    if (fileInput.files.length > 0) {
        const file = fileInput.files[0];
        const path = `FOOT/${type}_${selectedWallet.hubisoccer_id}_${Date.now()}.png`;
        const { data: uploadData, error: uploadError } = await supabaseClient.storage
            .from('admin-wallet-assets')
            .upload(path, file, { cacheControl: '3600', upsert: true });
        if (!uploadError && uploadData) {
            signatureUrl = supabaseClient.storage.from('admin-wallet-assets').getPublicUrl(path).data.publicUrl;
        } else if (uploadError) {
            // Le document est quand même généré, mais l'administrateur doit savoir que la signature n'y figure pas
            showToast(HubiErreurs.message(uploadError, 'La signature n\'a pas pu être ajoutée au document'), 'warning');
        }
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 14;

    // Logo (base64 simplifié – à remplacer par logo officiel si disponible)
    // Ici nous insérons un emplacement texte ou un logo chargé depuis URL
    doc.setFontSize(22);
    doc.setTextColor(85, 27, 140);
    doc.text('HubISoccer', margin, 20);

    doc.setFontSize(10);
    doc.setTextColor(100);
    doc.text(`RCCM: RB/ABC/24 A 111814  |  IFU: 0201910800236`, margin, 28);
    doc.text(`+229 01 95 97 31 57  |  thehubisoccer@gmail.com`, margin, 34);

    doc.setFontSize(16);
    doc.setTextColor(0);
    doc.text(type === 'invoice' ? 'FACTURE' : 'ATTESTATION DE VIREMENT', margin, 46);

    doc.setFontSize(10);
    doc.text(`Numéro: ${invoiceNumber}`, margin, 56);
    doc.text(`Date: ${invoiceDate}`, margin, 62);
    doc.text(`Wallet: ${selectedWallet.wallet_ref}`, margin, 68);
    doc.text(`Titulaire: ${selectedWallet.profile?.full_name || 'N/A'}`, margin, 74);

    doc.text(`Transaction: ${tx.type} – ${formatAmount(tx.amount, selectedWallet)} ${deviseLabel(selectedWallet)}`, margin, 82);
    doc.text(`Description: ${tx.description || 'N/A'}`, margin, 88);

    if (notes) {
        doc.text(`Notes: ${notes}`, margin, 96);
    }

    if (signatureUrl) {
        try {
            const img = new Image();
            img.src = signatureUrl;
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
            });
            doc.addImage(img, 'PNG', margin, 104, 50, 20);
        } catch (e) {
            doc.text('Signature non chargée', margin, 104);
        }
        doc.text('Signature / Cachet', margin, 126);
    } else {
        doc.text('Signature: _________________________', margin, 104);
    }

    doc.text('HubISoccer – The Hub of Inspiration of Soccer', margin, 140);
    doc.save(`${invoiceNumber}.pdf`);

    closeInvoiceModal();
    showToast('PDF généré avec succès', 'success');
}
// Fin fonction generatePDF

// Événement sur le bouton de confirmation de la modale
document.addEventListener('DOMContentLoaded', () => {
    const confirmBtn = document.getElementById('confirmInvoiceBtn');
    if (confirmBtn) {
        confirmBtn.addEventListener('click', generatePDF);
    }
});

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
// EXPORT DE DONNÉES
// ============================================================

// Début fonction exportData
function exportData(format) {
    const filtered = walletsData.filter(w => {
        const searchTerm = document.getElementById('searchInput')?.value.toLowerCase() || '';
        const statusFilter = document.getElementById('statusFilter')?.value || 'all';
        const profile = w.profile || {};
        const matchSearch = (profile.full_name || '').toLowerCase().includes(searchTerm) ||
                            (w.wallet_ref || '').toLowerCase().includes(searchTerm) ||
                            (w.hubisoccer_id || '').toLowerCase().includes(searchTerm);
        const matchStatus = statusFilter === 'all' || w.status === statusFilter;
        return matchSearch && matchStatus;
    });

    const rows = filtered.map(w => ({
        'Wallet ID': w.wallet_ref,
        'Titulaire': w.profile?.full_name || '',
        'Solde principal': formatAmount(w.balance, w),
        'Solde carte': formatAmount(w.card_balance, w),
        'Devise': deviseLabel(w),
        'Statut': w.status
    }));

    if (format === 'csv') {
        const csv = [Object.keys(rows[0]||{}).join(','), ...rows.map(r => Object.values(r).map(v => `"${v}"`).join(','))].join('\n');
        downloadBlob(csv, 'wallets.csv', 'text/csv');
    } else if (format === 'xlsx') {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Wallets');
        XLSX.writeFile(wb, 'wallets.xlsx');
    } else if (format === 'pdf') {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();
        doc.setFontSize(12);
        doc.text('Liste des wallets', 14, 20);
        let y = 30;
        rows.forEach(r => {
            doc.text(`${r['Wallet ID']} - ${r['Titulaire']} - ${r['Solde principal']} ${r['Devise']}`, 14, y);
            y += 8;
            if (y > 280) { doc.addPage(); y = 20; }
        });
        doc.save('wallets.pdf');
    }
    document.getElementById('exportMenu').classList.remove('show');
}
// Fin fonction exportData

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

    document.getElementById('searchInput')?.addEventListener('input', renderWalletsTable);
    document.getElementById('statusFilter')?.addEventListener('change', renderWalletsTable);
    document.getElementById('refreshBtn')?.addEventListener('click', () => {
        loadWallets();
        updateStats();
    });

    document.getElementById('exportBtn')?.addEventListener('click', () => {
        document.getElementById('exportMenu').classList.toggle('show');
    });

    document.querySelectorAll('.export-menu button').forEach(btn => {
        btn.addEventListener('click', () => exportData(btn.dataset.format));
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const tabId = btn.dataset.tab;
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`tab-${tabId}`).classList.add('active');
        });
    });

    // Boutons de l'onglet Documents
    document.getElementById('generateInvoiceBtn')?.addEventListener('click', () => {
        if (!selectedWallet) return;
        // On peut générer une facture pour la dernière transaction ou pour un montant libre
        // Ici on propose avec une transaction fictive administrative (à adapter)
        showToast('Sélectionnez une transaction pour générer sa facture', 'info');
    });
    document.getElementById('generateReceiptBtn')?.addEventListener('click', () => {
        if (!selectedWallet) return;
        showToast('Sélectionnez une transaction pour générer son attestation', 'info');
    });

    await loadWallets();

    // Exposition globale des fonctions nécessaires aux onclick HTML
    window.openWalletModal = openWalletModal;
    window.closeWalletModal = closeWalletModal;
    window.validateTransaction = validateTransaction;
    window.rejectTransaction = rejectTransaction;
    window.editPaymentMethod = (id) => {
        const method = paymentMethods.find(p => p.id == id);
        if (method) openPaymentMethodModal(method);
    };
    window.closePaymentMethodModal = closePaymentMethodModal;
    window.generateDocumentForTx = generateDocumentForTx;
    window.closeInvoiceModal = closeInvoiceModal;
    document.getElementById('addPaymentMethodBtn')?.addEventListener('click', () => openPaymentMethodModal(null));
});
// Fin initialisation DOM

// ========== DEBUT : ECHAPPEMENT ==========
// Du texte venu de la base ne doit jamais entrer dans du HTML tel
// quel : un champ valant « <img src=x onerror=...> » s'executerait
// chez celui qui consulte la page.
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// ========== FIN : ECHAPPEMENT ==========

// Une adresse venue de la base ne doit jamais etre posee telle quelle dans un src ou un href :
// « javascript: » s'y executerait. On n'accepte que http(s), data:image, ou un chemin relatif.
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

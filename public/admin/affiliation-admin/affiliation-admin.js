/* DEBUT : public/admin/affiliation-admin/affiliation-admin.js */
// ========== AFFILIATION-ADMIN.JS (CORRIGÉ) ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabaseAdmin = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let affiliates = [];
let paymentRequests = [];

// ========== STATISTIQUES ==========
async function loadStats() {
    const { data: affiliatesData } = await supabaseAdmin.from('public_affiliates').select('*');
    const { data: conversionsData } = await supabaseAdmin.from('public_affiliate_conversions').select('*');
    const { data: paymentsData } = await supabaseAdmin.from('public_withdraw_requests').select('*');
    
    const totalAffiliates = affiliatesData?.length || 0;
    const totalValidated = affiliatesData?.filter(a => a.valide === true).length || 0;
    const totalInscriptions = conversionsData?.filter(c => c.conversion_type === 'inscription_sportif').length || 0;
    const totalVentes = conversionsData?.filter(c => c.conversion_type === 'achat_produit').length || 0;
    const totalPayments = paymentsData?.length || 0;
    const totalAmountPaid = paymentsData?.filter(p => p.status === 'approuvé').reduce((sum, p) => sum + (p.amount || 0), 0) || 0;
    
    document.getElementById('statsRow').innerHTML = `
        <div class="stat-box"><h3>${totalAffiliates}</h3><p>Affiliés inscrits</p></div>
        <div class="stat-box"><h3>${totalValidated}</h3><p>Affiliés validés</p></div>
        <div class="stat-box"><h3>${totalInscriptions}</h3><p>Inscriptions sportifs</p></div>
        <div class="stat-box"><h3>${totalVentes}</h3><p>Achats générés</p></div>
        <div class="stat-box"><h3>${totalPayments}</h3><p>Demandes de retrait</p></div>
        <div class="stat-box"><h3>${totalAmountPaid.toLocaleString()} FCFA</h3><p>Total retiré</p></div>
    `;
}

// ========== AFFILIÉS ==========
async function loadAffiliates() {
    const { data, error } = await supabaseAdmin.from('public_affiliates').select('*').order('created_at', { ascending: false });
    if (error) { console.error(error); return; }
    affiliates = data || [];
    renderAffiliates();
}

function renderAffiliates() {
    const searchTerm = document.getElementById('searchAffiliate')?.value.toLowerCase() || '';
    const statusFilter = document.getElementById('statusFilter')?.value || 'all';
    let filtered = affiliates;
    if (searchTerm) {
        filtered = filtered.filter(a => a.id.toLowerCase().includes(searchTerm) || a.nom?.toLowerCase().includes(searchTerm) || a.telephone?.includes(searchTerm));
    }
    if (statusFilter === 'valide') filtered = filtered.filter(a => a.valide === true);
    if (statusFilter === 'non_valide') filtered = filtered.filter(a => a.valide !== true);
    
    const container = document.getElementById('affiliatesList');
    if (filtered.length === 0) {
        container.innerHTML = '<p class="no-data">Aucun affilié trouvé.</p>';
        return;
    }
    let html = '';
    filtered.forEach(a => {
        html += `
            <div class="list-item" data-id="${escapeHtml(a.id)}">
                <div class="info">
                    <strong>${escapeHtml(a.nom || 'Anonyme')}</strong>
                    <small>ID: ${escapeHtml(a.id)}</small>
                    <small>Tél: ${escapeHtml(a.telephone || '-')}</small>
                    <small>Pays: ${escapeHtml(a.pays || '-')}</small>
                    <small>Statut: ${escapeHtml(a.valide ? '✅ Validé' : '⏳ En attente')}</small>
                </div>
                <div class="actions">
                    ${!a.valide ? `<button class="btn-validate" onclick="validateAffiliate('${escapeHtml(a.id)}')">Valider</button>` : ''}
                    <button class="btn-validate" onclick="definirPinAffilie('${escapeHtml(a.id)}')">Code PIN</button>
                    <button class="btn-reject" onclick="blockAffiliate('${escapeHtml(a.id)}')">Bloquer</button>
                </div>
            </div>
        `;
    });
    container.innerHTML = html;
}

window.validateAffiliate = async (id) => {
    if (!(await hubiConfirmer('Valider cet affilié ?'))) return;
    const { error } = await supabaseAdmin.from('public_affiliates').update({ valide: true }).eq('id', id);
    if (error) hubiMessage('Erreur : ' + error.message);
    else { hubiMessage('Affilié validé'); loadAffiliates(); loadStats(); }
};

// Pose ou reinitialise le code PIN d'un affilie (premier code d'un ancien compte, PIN oublie,
// compte bloque apres 5 erreurs). Le code n'est jamais relu : il est stocke hache.
// L'affilie peut ensuite le changer lui-meme dans son espace.
window.definirPinAffilie = async (id) => {
    const pin = (await hubiDemander('Nouveau code PIN pour cet affilié (4 à 6 chiffres, ni 0000 ni 1234) :', { inputmode: 'numeric' }));
    if (pin === null) return;
    const { data, error } = await supabaseAdmin.rpc('definir_pin_affilie', { p_affilie_id: id, p_pin: pin.trim() });
    if (error) { hubiMessage('Erreur : ' + error.message); return; }
    if (!data || !data.ok) {
        const messages = { pin_invalide: 'Code PIN invalide : 4 à 6 chiffres, sans répétition ni suite.', introuvable: 'Affilié introuvable.', non_autorise: 'Action réservée aux administrateurs.' };
        hubiMessage(messages[data && data.motif] || 'Erreur lors de l\'enregistrement du code PIN.');
        return;
    }
    hubiMessage('Code PIN enregistré. Transmettez-le à l\'affilié : ses sessions ouvertes ont été fermées et le blocage éventuel levé.');
};

window.blockAffiliate = async (id) => {
    if (!(await hubiConfirmer('Bloquer cet affilié ?'))) return;
    const { error } = await supabaseAdmin.from('public_affiliates').update({ valide: false }).eq('id', id);
    if (error) hubiMessage('Erreur : ' + error.message);
    else { hubiMessage('Affilié bloqué'); loadAffiliates(); loadStats(); }
};

// ========== DEMANDES DE RETRAIT ==========
async function loadPaymentRequests() {
    const { data, error } = await supabaseAdmin.from('public_withdraw_requests').select('*').order('requested_at', { ascending: false });
    if (error) { console.error(error); return; }
    paymentRequests = data || [];
    renderPaymentRequests();
}

function renderPaymentRequests() {
    const statusFilter = document.getElementById('paymentStatusFilter')?.value || 'all';
    let filtered = paymentRequests;
    if (statusFilter !== 'all') filtered = filtered.filter(p => p.status === statusFilter);
    
    const container = document.getElementById('paymentsList');
    if (filtered.length === 0) {
        container.innerHTML = '<p class="no-data">Aucune demande de retrait.</p>';
        return;
    }
    let html = '';
    for (const req of filtered) {
        const affiliate = affiliates.find(a => a.id === req.affiliate_id);
        const affiliateName = affiliate ? affiliate.nom : req.affiliate_id;
        html += `
            <div class="list-item" data-id="${escapeHtml(req.id)}">
                <div class="info">
                    <strong>${escapeHtml(affiliateName)}</strong>
                    <small>Montant: ${req.amount.toLocaleString()} FCFA</small>
                    <small>Statut: ${escapeHtml(req.status === 'en_attente' ? '⏳ En attente' : (req.status === 'approuvé' ? '✅ Approuvé' : '❌ Refusé'))}</small>
                    <small>Date: ${new Date(req.requested_at).toLocaleDateString()}</small>
                </div>
                <div class="actions">
                    ${req.status === 'en_attente' ? `<button class="btn-approve" onclick="approvePayment('${escapeHtml(req.id)}')">Approuver</button><button class="btn-refuse" onclick="refusePayment('${escapeHtml(req.id)}')">Refuser</button>` : ''}
                </div>
            </div>
        `;
    }
    container.innerHTML = html;
}

window.approvePayment = async (id) => {
    if (!(await hubiConfirmer('Approuver cette demande de retrait ?'))) return;
    const { error } = await supabaseAdmin.from('public_withdraw_requests').update({ status: 'approuvé', processed_at: new Date().toISOString() }).eq('id', id);
    if (error) hubiMessage('Erreur : ' + error.message);
    else { hubiMessage('Retrait approuvé'); loadPaymentRequests(); loadStats(); }
};

window.refusePayment = async (id) => {
    const reason = (await hubiDemander('Motif du refus (optionnel) :'));
    if (reason === null) return;   // « Annuler » : la demande n'est pas refusée
    const { error } = await supabaseAdmin.from('public_withdraw_requests').update({ status: 'rejeté', processed_at: new Date().toISOString() }).eq('id', id);
    if (error) hubiMessage('Erreur : ' + error.message);
    else { hubiMessage('Retrait refusé'); loadPaymentRequests(); loadStats(); }
};

// ========== MESSAGES ==========
async function loadMessages() {
    const { data, error } = await supabaseAdmin.from('public_affiliate_messages').select('*, public_affiliates(nom)').order('created_at', { ascending: false });
    if (error) { console.error(error); return; }
    const container = document.getElementById('messagesList');
    if (!data || data.length === 0) {
        container.innerHTML = '<p class="no-data">Aucun message envoyé.</p>';
        return;
    }
    let html = '';
    data.forEach(msg => {
        const affiliateName = msg.public_affiliates?.nom || msg.affiliate_id;
        html += `
            <div class="list-item">
                <div class="info">
                    <strong>À: ${escapeHtml(affiliateName)}</strong>
                    <p>${escapeHtml(msg.message)}</p>
                    <small>${new Date(msg.created_at).toLocaleString()}</small>
                </div>
            </div>
        `;
    });
    container.innerHTML = html;
}

async function populateAffiliateSelect() {
    const { data, error } = await supabaseAdmin.from('public_affiliates').select('id, nom').order('nom');
    if (error) return;
    const select = document.getElementById('targetAffiliate');
    select.innerHTML = '<option value="">Sélectionner un affilié</option>';
    data.forEach(aff => {
        select.innerHTML += `<option value="${escapeHtml(aff.id)}">${escapeHtml(aff.nom || aff.id)}</option>`;
    });
}

document.getElementById('sendMessageBtn')?.addEventListener('click', async () => {
    const affiliateId = document.getElementById('targetAffiliate').value;
    const message = document.getElementById('adminMessage').value.trim();
    if (!affiliateId || !message) {
        hubiMessage('Veuillez sélectionner un affilié et écrire un message.');
        return;
    }
    const { error } = await supabaseAdmin.from('public_affiliate_messages').insert([{
        affiliate_id: affiliateId,
        message: message,
        created_at: new Date().toISOString()
    }]);
    if (error) hubiMessage('Erreur : ' + error.message);
    else {
        hubiMessage('Message envoyé');
        document.getElementById('adminMessage').value = '';
        loadMessages();
    }
});

// ========== INITIALISATION ==========
document.addEventListener('DOMContentLoaded', async () => {
    await loadStats();
    await loadAffiliates();
    await loadPaymentRequests();
    await loadMessages();
    await populateAffiliateSelect();

    // Onglets
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.tab).classList.add('active');
            if (btn.dataset.tab === 'affiliates') loadAffiliates();
            if (btn.dataset.tab === 'payments') loadPaymentRequests();
            if (btn.dataset.tab === 'messages') loadMessages();
        });
    });

    // Rafraîchissements et filtres
    document.getElementById('refreshAffiliates')?.addEventListener('click', loadAffiliates);
    document.getElementById('refreshPayments')?.addEventListener('click', loadPaymentRequests);
    document.getElementById('searchAffiliate')?.addEventListener('input', renderAffiliates);
    document.getElementById('statusFilter')?.addEventListener('change', renderAffiliates);
    document.getElementById('paymentStatusFilter')?.addEventListener('change', renderPaymentRequests);

    // Déconnexion (redirection vers le portail admin)
    document.getElementById('logoutBtn')?.addEventListener('click', async () => {
        if ((await hubiConfirmer('Se déconnecter ?'))) window.location.href = '../administration.html';
    });
});
/* FIN : public/admin/affiliation-admin/affiliation-admin.js */

// ========== DEBUT : ECHAPPEMENT ==========
// Du texte venu de la base ne doit JAMAIS entrer dans innerHTML tel
// quel. Un nom valant « <img src=x onerror=...> » s'executerait dans
// le navigateur de celui qui consulte la page. Et comme l'ecriture
// est ouverte avec la cle anon, remplir un champ avec cela ne demande
// aucun privilege particulier.
function escapeHtml(v) {
    // Converti AVANT d'echapper : un nombre — un prix, une
    // quantite, un identifiant — ferait lever
    // « .replace is not a function », et l'exception remonte
    // dans le try qui entoure le chargement : la page annonce
    // une erreur alors que les donnees sont bien arrivees.
    v = (v === null || v === undefined) ? '' : String(v);
    if (!v) return '';
    // Le guillemet et l'apostrophe sont indispensables : sans
    // eux, une valeur venue de la base SORT de l'attribut.
    // Mesure du 30/11 : « " onerror="..." » injectait un vrai
    // attribut onerror, et le code s'executait.
    return v.replace(/[&<>"']/g, function (c) {
        if (c === '&') return '&amp;';
        if (c === '<') return '&lt;';
        if (c === '>') return '&gt;';
        if (c === '"') return '&quot;';
        return '&#39;';
    });
}
// ========== FIN : ECHAPPEMENT ==========
// ========== EMARKET-ADMIN.JS ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabaseAdmin = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ========== ÉLÉMENTS DOM GÉNÉRAUX ==========
const globalLoader = document.getElementById('globalLoader');
function showLoader() { if (globalLoader) globalLoader.style.display = 'flex'; }
function hideLoader() { if (globalLoader) globalLoader.style.display = 'none'; }

function showToast(message, type = 'info') {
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
    setTimeout(() => toast.remove(), 3000);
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

// ========== ONGLETS ==========
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        const tabId = btn.getAttribute('data-tab');
        tabBtns.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(tabId).classList.add('active');
        if (tabId === 'products') loadProducts();
        else if (tabId === 'orders') loadOrders();
        else if (tabId === 'customers') loadCustomers();
        else if (tabId === 'messages') loadMessages();
        else if (tabId === 'motsdepasse') loadReinitDemandes();
    });
});

// ========== PRODUITS ==========
let currentProductId = null;
let existingMediaIds = [];
let deletedMediaIds = [];
let pendingMediaFiles = [];

const productsList = document.getElementById('productsList');
const newProductBtn = document.getElementById('newProductBtn');
const refreshProductsBtn = document.getElementById('refreshProductsBtn');
const productModal = document.getElementById('productModal');
const productForm = document.getElementById('productForm');
const productIdField = document.getElementById('productId');
const productName = document.getElementById('productName');
const productDescription = document.getElementById('productDescription');
const productPrice = document.getElementById('productPrice');
const productStock = document.getElementById('productStock');
const productPaymentUrl = document.getElementById('productPaymentUrl');
const productFeatured = document.getElementById('productFeatured');
const mediaList = document.getElementById('mediaList');
const addImageBtn = document.getElementById('addImageBtn');
const addVideoBtn = document.getElementById('addVideoBtn');
const mediaFileInput = document.getElementById('mediaFileInput');
const closeModalBtns = document.querySelectorAll('.close-modal');

async function loadProducts() {
    showLoader();
    try {
        const { data, error } = await supabaseAdmin
            .from('public_emarket_products')
            .select('*')
            .order('id', { ascending: true });
        if (error) throw error;
        renderProducts(data || []);
    } catch (err) { showToast('Erreur chargement produits', 'error'); } finally { hideLoader(); }
}

function renderProducts(products) {
    if (!productsList) return;
    if (!products.length) { productsList.innerHTML = '<p>Aucun produit.</p>'; return; }
    let html = '';
    for (const p of products) {
        html += `
            <div class="item-card" data-id="${escapeHtml(p.id)}">
                <h3>${escapeHtml(p.name)}</h3>
                <p><strong>Prix:</strong> ${escapeHtml(p.price)} FCFA</p>
                <p><strong>Stock:</strong> ${escapeHtml(p.stock)} unités</p>
                <p>${p.featured ? '<span class="badge" style="background:var(--gold);">Vedette</span>' : ''}</p>
                <div class="card-actions">
                    <button class="btn-edit" data-id="${escapeHtml(p.id)}">✏️ Modifier</button>
                    <button class="btn-delete" data-id="${escapeHtml(p.id)}">🗑️ Supprimer</button>
                </div>
            </div>
        `;
    }
    productsList.innerHTML = html;
    document.querySelectorAll('#productsList .btn-edit').forEach(btn => btn.addEventListener('click', () => editProduct(btn.dataset.id)));
    document.querySelectorAll('#productsList .btn-delete').forEach(btn => btn.addEventListener('click', () => deleteProduct(btn.dataset.id)));
}

async function loadProductMedia(productId) {
    const { data, error } = await supabaseAdmin
        .from('public_emarket_product_media')
        .select('*')
        .eq('product_id', productId)
        .order('position');
    if (error) return [];
    return data || [];
}

function renderMediaList(mediaItems, existingIds) {
    if (!mediaList) return;
    let html = '';
    for (const m of mediaItems) {
        html += `
            <div class="media-item" data-media-id="${escapeHtml(m.id)}">
                ${m.media_type === 'image'
                    ? `<img src="${urlSure(m.media_url)}" alt="Image produit">`
                    : `<video src="${urlSure(m.media_url)}" controls></video>`}
                <button type="button" class="btn-delete-media" data-id="${escapeHtml(m.id)}"><i class="fas fa-times"></i></button>
            </div>
        `;
    }
    for (const pf of pendingMediaFiles) {
        const isImage = pf.type === 'image';
        const url = URL.createObjectURL(pf.file);
        html += `
            <div class="media-item pending">
                ${isImage
                    ? `<img src="${url}" alt="Nouveau média">`
                    : `<video src="${url}" controls></video>`}
                <button type="button" class="btn-remove-pending"><i class="fas fa-times"></i></button>
            </div>
        `;
    }
    mediaList.innerHTML = html;

    // Suppression d'un média existant
    document.querySelectorAll('.btn-delete-media').forEach(btn => {
        btn.addEventListener('click', () => {
            const mediaId = parseInt(btn.dataset.id);
            deletedMediaIds.push(mediaId);
            existingMediaIds = existingMediaIds.filter(id => id !== mediaId);
            renderMediaList(
                mediaItems.filter(m => m.id !== mediaId),
                existingMediaIds
            );
        });
    });
    // Suppression d'un média en attente
    document.querySelectorAll('.btn-remove-pending').forEach((btn, index) => {
        btn.addEventListener('click', () => {
            pendingMediaFiles.splice(index, 1);
            renderMediaList(mediaItems, existingMediaIds);
        });
    });
}

async function editProduct(id) {
    showLoader();
    try {
        const { data, error } = await supabaseAdmin
            .from('public_emarket_products')
            .select('*')
            .eq('id', id)
            .single();
        if (error) throw error;
        currentProductId = data.id;
        productIdField.value = data.id;
        productName.value = data.name;
        // poserDescription et non .value : la zone enrichie et le
        // champ source doivent etre remplis ensemble, et le
        // contenu passe par le filtre au passage.
        poserDescription(data.description || '');
        productPrice.value = data.price;
        productStock.value = data.stock || 0;
        productPaymentUrl.value = data.payment_url || '';
        productFeatured.checked = data.featured || false;

        const mediaItems = await loadProductMedia(data.id);
        existingMediaIds = mediaItems.map(m => m.id);
        deletedMediaIds = [];
        pendingMediaFiles = [];
        renderMediaList(mediaItems, existingMediaIds);

        document.getElementById('productModalTitle').textContent = 'Modifier le produit';
        productModal.classList.add('active');
    } catch (err) { showToast('Erreur chargement produit', 'error'); } finally { hideLoader(); }
}

async function deleteProduct(id) {
    if (!(await hubiConfirmer('Supprimer définitivement ce produit et tous ses médias ?'))) return;
    showLoader();
    try {
        const { error } = await supabaseAdmin
            .from('public_emarket_products')
            .delete()
            .eq('id', id);
        if (error) throw error;
        showToast('Produit supprimé', 'success');
        loadProducts();
    } catch (err) { showToast('Erreur suppression', 'error'); } finally { hideLoader(); }
}

newProductBtn.addEventListener('click', () => {
    currentProductId = null;
    productIdField.value = '';
    productName.value = '';
    poserDescription('');
    productPrice.value = '';
    productStock.value = '0';
    productPaymentUrl.value = '';
    productFeatured.checked = false;
    existingMediaIds = [];
    deletedMediaIds = [];
    pendingMediaFiles = [];
    renderMediaList([], []);
    document.getElementById('productModalTitle').textContent = 'Nouveau produit';
    productModal.classList.add('active');
});

addImageBtn.addEventListener('click', () => {
    mediaFileInput.accept = 'image/jpeg,image/png';
    mediaFileInput.click();
});
addVideoBtn.addEventListener('click', () => {
    mediaFileInput.accept = 'video/mp4,video/webm';
    mediaFileInput.click();
});

mediaFileInput.addEventListener('change', () => {
    if (mediaFileInput.files.length) {
        const file = mediaFileInput.files[0];
        const isVideo = file.type.startsWith('video/');
        const type = isVideo ? 'video' : 'image';
        pendingMediaFiles.push({ file, type });
        if (currentProductId) {
            loadProductMedia(currentProductId).then(mediaItems => {
                existingMediaIds = mediaItems.map(m => m.id);
                renderMediaList(mediaItems, existingMediaIds);
            });
        } else {
            renderMediaList([], []);
        }
        mediaFileInput.value = '';
    }
});

async function uploadMediaFile(file, productId) {
    const timestamp = Date.now();
    const safeName = `${timestamp}_${file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
    const filePath = `products/media/${productId}/${safeName}`;
    const { error } = await supabaseAdmin.storage
        .from('emarket_invoices')
        .upload(filePath, file);
    if (error) throw error;
    const { data: urlData } = supabaseAdmin.storage
        .from('emarket_invoices')
        .getPublicUrl(filePath);
    return urlData.publicUrl;
}

productForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = productName.value.trim();
    // Filtre AVANT d'enregistrer : ce qui part en base est deja
    // propre, donc une description posee par une autre voie ne
    // peut pas davantage porter de script.
    const descriptionBrute = productDescription.value.trim();
    const description = descriptionBrute ? filtrer(descriptionBrute) : null;
    const price = parseInt(productPrice.value);
    const stock = parseInt(productStock.value) || 0;
    const paymentUrl = productPaymentUrl.value.trim() || null;
    const featured = productFeatured.checked;

    if (!name || isNaN(price)) {
        showToast('Nom et prix requis', 'warning');
        return;
    }

    showLoader();
    try {
        let productId = currentProductId;
        const productData = { name, description, price, stock, payment_url: paymentUrl, featured };

        if (productId) {
            const { error } = await supabaseAdmin
                .from('public_emarket_products')
                .update(productData)
                .eq('id', productId);
            if (error) throw error;
        } else {
            const { data: newProduct, error } = await supabaseAdmin
                .from('public_emarket_products')
                .insert([productData])
                .select()
                .single();
            if (error) throw error;
            productId = newProduct.id;
            currentProductId = productId;
        }

        // Supprimer les médias marqués
        if (deletedMediaIds.length > 0) {
            const { error: delError } = await supabaseAdmin
                .from('public_emarket_product_media')
                .delete()
                .in('id', deletedMediaIds);
            if (delError) throw delError;
        }

        // Ajouter les nouveaux médias
        for (const pf of pendingMediaFiles) {
            const url = await uploadMediaFile(pf.file, productId);
            const { error: insError } = await supabaseAdmin
                .from('public_emarket_product_media')
                .insert([{
                    product_id: productId,
                    media_url: url,
                    media_type: pf.type,
                    position: 0
                }]);
            if (insError) throw insError;
        }

        // Réindexer les positions
        const { data: allMedia } = await supabaseAdmin
            .from('public_emarket_product_media')
            .select('id')
            .eq('product_id', productId)
            .order('id');
        if (allMedia) {
            for (let i = 0; i < allMedia.length; i++) {
                await supabaseAdmin
                    .from('public_emarket_product_media')
                    .update({ position: i + 1 })
                    .eq('id', allMedia[i].id);
            }
        }

        showToast('Produit sauvegardé avec succès', 'success');
        productModal.classList.remove('active');
        loadProducts();
    } catch (err) {
        console.error(err);
        showToast('Erreur lors de la sauvegarde', 'error');
    } finally {
        hideLoader();
        pendingMediaFiles = [];
        deletedMediaIds = [];
        existingMediaIds = [];
    }
});

// ========== COMMANDES ==========
const ordersList = document.getElementById('ordersList');
const refreshOrdersBtn = document.getElementById('refreshOrdersBtn');
const orderStatusFilter = document.getElementById('orderStatusFilter');
const orderDetailModal = document.getElementById('orderDetailModal');
const orderDetailContent = document.getElementById('orderDetailContent');
const orderStatusUpdate = document.getElementById('orderStatusUpdate');
const updateOrderStatusBtn = document.getElementById('updateOrderStatusBtn');
const adminReplyMessage = document.getElementById('adminReplyMessage');
const sendAdminReplyBtn = document.getElementById('sendAdminReplyBtn');
let currentOrderId = null;

async function loadOrders() {
    showLoader();
    try {
        let query = supabaseAdmin
            .from('public_emarket_orders')
            .select('*, public_emarket_customers(first_name, last_name, email)')
            .order('created_at', { ascending: false });
        const status = orderStatusFilter.value;
        if (status !== 'all') query = query.eq('status', status);
        const { data, error } = await query;
        if (error) throw error;
        renderOrders(data || []);
    } catch (err) { showToast('Erreur chargement commandes', 'error'); } finally { hideLoader(); }
}

function renderOrders(orders) {
    if (!ordersList) return;
    if (!orders.length) { ordersList.innerHTML = '<p>Aucune commande.</p>'; return; }
    let html = '';
    for (const o of orders) {
        const customerName = o.public_emarket_customers ? `${o.public_emarket_customers.first_name} ${o.public_emarket_customers.last_name}` : 'Client inconnu';
        html += `
            <div class="item-card" data-id="${escapeHtml(o.id)}">
                <h3>Commande #${escapeHtml(o.id)}</h3>
                <p><strong>Client:</strong> ${escapeHtml(customerName)}</p>
                <p><strong>Total TTC:</strong> ${escapeHtml(o.total_ttc)} FCFA</p>
                <p><strong>Statut:</strong> <span class="badge ${escapeHtml(o.status)}">${getStatusLabel(o.status)}</span></p>
                <div class="card-actions">
                    <button class="btn-view" data-id="${escapeHtml(o.id)}">👁️ Détails</button>
                </div>
            </div>
        `;
    }
    ordersList.innerHTML = html;
    document.querySelectorAll('#ordersList .btn-view').forEach(btn => btn.addEventListener('click', () => openOrderDetail(btn.dataset.id)));
}

function getStatusLabel(status) {
    switch(status) {
        case 'en_attente': return 'En attente';
        case 'payee': return 'Payée';
        case 'expediee': return 'Expédiée';
        case 'livree': return 'Livrée';
        case 'annulee': return 'Annulée';
        default: return status;
    }
}

async function openOrderDetail(orderId) {
    currentOrderId = orderId;
    showLoader();
    try {
        const { data: order, error } = await supabaseAdmin
            .from('public_emarket_orders')
            .select('*, public_emarket_customers(first_name, last_name, email, phone), public_emarket_order_items(*, public_emarket_products(name))')
            .eq('id', orderId)
            .single();
        if (error) throw error;
        const customer = order.public_emarket_customers;
        let itemsHtml = '';
        for (const item of order.public_emarket_order_items) {
            itemsHtml += `<p>${escapeHtml(item.public_emarket_products.name)} x${escapeHtml(item.quantity)} = ${escapeHtml(item.total_price)} FCFA</p>`;
        }
        orderDetailContent.innerHTML = `
            <p><strong>Client:</strong> ${escapeHtml(customer ? customer.first_name + ' ' + customer.last_name : '?')}</p>
            <p><strong>Email:</strong> ${escapeHtml(customer ? customer.email : '?')}</p>
            <p><strong>Téléphone:</strong> ${escapeHtml(customer ? customer.phone : '?')}</p>
            <p><strong>Date:</strong> ${new Date(order.created_at).toLocaleString()}</p>
            <p><strong>Total HT:</strong> ${escapeHtml(order.total_ht)} FCFA</p>
            <p><strong>TVA:</strong> ${escapeHtml(order.tva)} FCFA</p>
            <p><strong>Total TTC:</strong> ${escapeHtml(order.total_ttc)} FCFA</p>
            <p><strong>Articles:</strong></p>
            ${itemsHtml}
            ${order.invoice_proforma_url ? `<p><a href="${urlSure(order.invoice_proforma_url)}" target="_blank">Facture proforma</a></p>` : ''}
            ${order.invoice_definitive_url ? `<p><a href="${urlSure(order.invoice_definitive_url)}" target="_blank">Facture définitive</a></p>` : ''}
        `;
        orderStatusUpdate.value = order.status;
        adminReplyMessage.value = '';
        orderDetailModal.classList.add('active');
    } catch (err) { showToast('Erreur chargement détails', 'error'); } finally { hideLoader(); }
}

updateOrderStatusBtn.addEventListener('click', async () => {
    const newStatus = orderStatusUpdate.value;
    showLoader();
    try {
        const { error } = await supabaseAdmin
            .from('public_emarket_orders')
            .update({ status: newStatus })
            .eq('id', currentOrderId);
        if (error) throw error;
        showToast('Statut mis à jour', 'success');
        orderDetailModal.classList.remove('active');
        loadOrders();
    } catch (err) { showToast('Erreur mise à jour', 'error'); } finally { hideLoader(); }
});

sendAdminReplyBtn.addEventListener('click', async () => {
    const reply = adminReplyMessage.value.trim();
    if (!reply) { showToast('Message vide', 'warning'); return; }
    showLoader();
    try {
        const { data: order } = await supabaseAdmin
            .from('public_emarket_orders')
            .select('customer_id')
            .eq('id', currentOrderId)
            .single();
        if (order) {
            const { error } = await supabaseAdmin
                .from('public_emarket_messages')
                .insert([{
                    customer_id: order.customer_id,
                    order_id: currentOrderId,
                    message: reply,
                    admin_reply: null,
                    is_read: false
                }]);
            if (error) throw error;
            showToast('Réponse envoyée au client', 'success');
            adminReplyMessage.value = '';
        }
    } catch (err) { showToast('Erreur envoi réponse', 'error'); } finally { hideLoader(); }
});
refreshOrdersBtn.addEventListener('click', loadOrders);
orderStatusFilter.addEventListener('change', loadOrders);

// ========== CLIENTS ==========
const customersList = document.getElementById('customersList');
const refreshCustomersBtn = document.getElementById('refreshCustomersBtn');
async function loadCustomers() {
    showLoader();
    try {
        const { data, error } = await supabaseAdmin
            .from('public_emarket_customers')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) throw error;
        renderCustomers(data || []);
    } catch (err) { showToast('Erreur chargement clients', 'error'); } finally { hideLoader(); }
}
function renderCustomers(customers) {
    if (!customersList) return;
    if (!customers.length) { customersList.innerHTML = '<p>Aucun client.</p>'; return; }
    let html = '';
    for (const c of customers) {
        html += `
            <div class="item-card">
                <h3>${escapeHtml(c.first_name)} ${escapeHtml(c.last_name)}</h3>
                <p><strong>Email:</strong> ${escapeHtml(c.email)}</p>
                <p><strong>Tél:</strong> ${escapeHtml(c.phone || '-')}</p>
                <p><strong>Inscrit le:</strong> ${new Date(c.created_at).toLocaleDateString()}</p>
            </div>
        `;
    }
    customersList.innerHTML = html;
}
refreshCustomersBtn.addEventListener('click', loadCustomers);

// ========== MESSAGES ==========
const messagesList = document.getElementById('messagesList');
const refreshMessagesBtn = document.getElementById('refreshMessagesBtn');
const messageReplyModal = document.getElementById('messageReplyModal');
const replyMessageId = document.getElementById('replyMessageId');
const replyContent = document.getElementById('replyContent');
const sendReplyBtn = document.getElementById('sendReplyBtn');
let currentMessageId = null;

async function loadMessages() {
    showLoader();
    try {
        const { data, error } = await supabaseAdmin
            .from('public_emarket_messages')
            .select('*, public_emarket_customers(first_name, last_name, email)')
            .order('created_at', { ascending: false });
        if (error) throw error;
        renderMessages(data || []);
    } catch (err) { showToast('Erreur chargement messages', 'error'); } finally { hideLoader(); }
}
function renderMessages(messages) {
    if (!messagesList) return;
    if (!messages.length) { messagesList.innerHTML = '<p>Aucun message.</p>'; return; }
    let html = '';
    for (const msg of messages) {
        const customer = msg.public_emarket_customers;
        const customerName = customer ? `${customer.first_name} ${customer.last_name}` : 'Client inconnu';
        html += `
            <div class="item-card" data-id="${escapeHtml(msg.id)}">
                <h3>De: ${escapeHtml(customerName)}</h3>
                <p><strong>Email:</strong> ${customer ? escapeHtml(customer.email) : '-'}</p>
                ${msg.order_id ? `<p><strong>Commande #${escapeHtml(msg.order_id)}</strong></p>` : ''}
                <p><strong>Message:</strong> ${escapeHtml(msg.message)}</p>
                ${msg.admin_reply ? `<p><strong>Réponse admin:</strong> ${escapeHtml(msg.admin_reply)}</p>` : ''}
                <div class="card-actions">
                    ${!msg.admin_reply ? `<button class="btn-reply" data-id="${escapeHtml(msg.id)}">✏️ Répondre</button>` : ''}
                    <button class="btn-delete" data-id="${escapeHtml(msg.id)}">🗑️ Supprimer</button>
                </div>
            </div>
        `;
    }
    messagesList.innerHTML = html;
    document.querySelectorAll('#messagesList .btn-reply').forEach(btn => btn.addEventListener('click', () => openReplyModal(btn.dataset.id)));
    document.querySelectorAll('#messagesList .btn-delete').forEach(btn => btn.addEventListener('click', () => deleteMessage(btn.dataset.id)));
}
function openReplyModal(messageId) {
    currentMessageId = messageId;
    replyMessageId.value = messageId;
    replyContent.value = '';
    messageReplyModal.classList.add('active');
}
async function deleteMessage(messageId) {
    if (!(await hubiConfirmer('Supprimer ce message ?'))) return;
    showLoader();
    try {
        const { error } = await supabaseAdmin
            .from('public_emarket_messages')
            .delete()
            .eq('id', messageId);
        if (error) throw error;
        showToast('Message supprimé', 'success');
        loadMessages();
    } catch (err) { showToast('Erreur suppression', 'error'); } finally { hideLoader(); }
}
sendReplyBtn.addEventListener('click', async () => {
    const reply = replyContent.value.trim();
    if (!reply) { showToast('Veuillez écrire une réponse', 'warning'); return; }
    showLoader();
    try {
        const { error } = await supabaseAdmin
            .from('public_emarket_messages')
            .update({ admin_reply: reply, is_read: true })
            .eq('id', currentMessageId);
        if (error) throw error;
        showToast('Réponse envoyée', 'success');
        messageReplyModal.classList.remove('active');
        loadMessages();
    } catch (err) { showToast('Erreur envoi réponse', 'error'); } finally { hideLoader(); }
});
refreshMessagesBtn.addEventListener('click', loadMessages);

// ========== FERMETURE MODALES ==========
closeModalBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        productModal.classList.remove('active');
        orderDetailModal.classList.remove('active');
        messageReplyModal.classList.remove('active');
    });
});
window.addEventListener('click', (e) => {
    if (e.target === productModal) productModal.classList.remove('active');
    if (e.target === orderDetailModal) orderDetailModal.classList.remove('active');
    if (e.target === messageReplyModal) messageReplyModal.classList.remove('active');
});

// ========== MENU MOBILE ==========
const menuToggle = document.getElementById('menuToggle');
const navLinks = document.getElementById('navLinks');
if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => { navLinks.classList.toggle('active'); menuToggle.classList.toggle('open'); });
    document.addEventListener('click', (e) => {
        if (!navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
            navLinks.classList.remove('active');
            menuToggle.classList.remove('open');
        }
    });
}
const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) logoutBtn.addEventListener('click', (e) => { e.preventDefault(); showToast('Déconnexion (à venir)', 'info'); });

// ========== INITIALISATION ==========
loadProducts();
loadOrders();
loadCustomers();
loadMessages();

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
/* ========== DEBUT : DEMANDES DE MOT DE PASSE ==========
   Le formulaire « mot de passe oublie » de la boutique n'envoyait
   rien : il affichait « fonctionnalite a venir » et se refermait.
   La personne restait bloquee, et l'administration n'apprenait
   jamais qu'elle l'etait.

   Il n'est PAS possible de lui renvoyer son ancien mot de passe.
   Les mots de passe e-marketing sont stockes haches par bcrypt
   (c'est deja le cas depuis l'origine, la boutique utilise
   bcryptjs a l'inscription) : le hachage est a sens unique, nul
   ne peut en retrouver le mot de passe d'origine, pas meme
   l'administration ni la base. C'est precisement ce qui protege
   les clients si la base est lue par un tiers.

   On en pose donc un NOUVEAU, via definir_mot_de_passe(), une
   fonction de la base reservee aux administrateurs declares. Il
   est affiche une seule fois pour etre transmis.
   ========== */

const reinitList = document.getElementById('reinitList');
const filtreReinit = document.getElementById('filtreReinit');
const refreshReinitBtn = document.getElementById('refreshReinitBtn');
const badgeReinit = document.getElementById('badgeReinit');
const modalNouveauMdp = document.getElementById('modalNouveauMdp');

let demandesReinit = [];

// Alphabet sans caractere ambigu : ni O/0, ni I/l/1. Un mot de
// passe doit pouvoir etre dicte au telephone sans malentendu.
const ALPHABET_MDP = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function engendrerMotDePasse(longueur) {
    const n = longueur || 10;
    const sortie = [];
    if (window.crypto && window.crypto.getRandomValues) {
        const octets = new Uint32Array(n);
        window.crypto.getRandomValues(octets);
        for (let i = 0; i < n; i++) {
            sortie.push(ALPHABET_MDP[octets[i] % ALPHABET_MDP.length]);
        }
    } else {
        // Repli : Math.random n'est pas cryptographique, mais vaut
        // mieux qu'un echec. Le mot de passe est de toute facon
        // destine a etre change par la personne.
        for (let i = 0; i < n; i++) {
            sortie.push(ALPHABET_MDP[Math.floor(Math.random() * ALPHABET_MDP.length)]);
        }
    }
    return sortie.join('');
}

async function loadReinitDemandes() {
    if (!reinitList) return;
    showLoader();
    try {
        let requete = supabaseAdmin
            .from('public_emarket_reinit_mdp')
            .select('*')
            .order('created_at', { ascending: false });
        const filtre = filtreReinit ? filtreReinit.value : 'en_attente';
        if (filtre) requete = requete.eq('statut', filtre);

        const { data, error } = await requete;
        if (error) throw error;
        demandesReinit = data || [];
        renderReinitDemandes();
        await rafraichirBadgeReinit();
    } catch (err) {
        console.error(err);
        showToast('Erreur chargement des demandes : ' + (err.message || ''), 'error');
        reinitList.innerHTML = '<p>Chargement impossible.</p>';
    } finally {
        hideLoader();
    }
}

// Le compteur de l'onglet se lit a part : la liste affichee peut
// etre filtree sur « traitees », le badge doit rester celui des
// demandes en attente.
async function rafraichirBadgeReinit() {
    if (!badgeReinit) return;
    try {
        const { count, error } = await supabaseAdmin
            .from('public_emarket_reinit_mdp')
            .select('id', { count: 'exact', head: true })
            .eq('statut', 'en_attente');
        if (error) throw error;
        if (count && count > 0) {
            badgeReinit.textContent = count;
            badgeReinit.style.display = 'inline-block';
        } else {
            badgeReinit.style.display = 'none';
        }
    } catch (e) { /* le badge n'est pas essentiel */ }
}

function renderReinitDemandes() {
    if (!reinitList) return;
    if (!demandesReinit.length) {
        reinitList.innerHTML = '<p>Aucune demande.</p>';
        return;
    }
    reinitList.innerHTML = demandesReinit.map(function (d) {
        const statut = String(d.statut || 'en_attente');
        const enAttente = statut === 'en_attente';
        return '<div class="item-card">'
          + '<h3>' + escapeHtml(d.email) + ' '
          +   '<span class="etat-reinit ' + escapeHtml(statut) + '">'
          +   escapeHtml(statut === 'en_attente' ? 'en attente'
                       : statut === 'traitee' ? 'traitée' : 'ignorée')
          +   '</span></h3>'
          + '<p><strong>Demandé le :</strong> '
          +   escapeHtml(new Date(d.created_at).toLocaleString('fr-FR')) + '</p>'
          + (d.message ? '<p><strong>Message :</strong> ' + escapeHtml(d.message) + '</p>' : '')
          + (d.traitee_le ? '<p><strong>Traitée le :</strong> '
                + escapeHtml(new Date(d.traitee_le).toLocaleString('fr-FR')) + '</p>' : '')
          + '<div class="card-actions">'
          + (enAttente
                ? '<button class="btn-primary btn-regenerer" data-id="' + escapeHtml(d.id)
                  + '" data-client="' + escapeHtml(d.customer_id)
                  + '" data-email="' + escapeHtml(d.email) + '">'
                  + '<i class="fas fa-key"></i> Générer un nouveau mot de passe</button>'
                  + '<button class="btn-secondary btn-ignorer" data-id="' + escapeHtml(d.id) + '">'
                  + '<i class="fas fa-times"></i> Ignorer</button>'
                : '')
          + '</div>'
          + '</div>';
    }).join('');

    reinitList.querySelectorAll('.btn-regenerer').forEach(function (b) {
        b.addEventListener('click', function () {
            regenererMotDePasse(b.dataset.id, b.dataset.client, b.dataset.email);
        });
    });
    reinitList.querySelectorAll('.btn-ignorer').forEach(function (b) {
        b.addEventListener('click', function () { marquerDemande(b.dataset.id, 'ignoree'); });
    });
}

async function marquerDemande(id, statut) {
    showLoader();
    try {
        const { error } = await supabaseAdmin
            .from('public_emarket_reinit_mdp')
            .update({ statut: statut, traitee_le: new Date().toISOString() })
            .eq('id', id);
        if (error) throw error;
        await loadReinitDemandes();
    } catch (err) {
        console.error(err);
        showToast('Mise à jour impossible : ' + (err.message || ''), 'error');
    } finally {
        hideLoader();
    }
}

async function regenererMotDePasse(idDemande, idClient, email) {
    if (!idClient) {
        showToast('Cette demande n\'est rattachée à aucun compte.', 'error');
        return;
    }
    if (!(await hubiConfirmer('Générer un nouveau mot de passe pour ' + email + ' ?\n\n'
        + 'L\'ancien cessera aussitôt de fonctionner. Le nouveau sera affiché '
        + 'une seule fois : notez-le avant de fermer la fenêtre.'))) return;

    const nouveau = engendrerMotDePasse(10);
    showLoader();
    try {
        // definir_mot_de_passe hache le mot de passe EN BASE avec
        // bcrypt. Verifie : un hachage produit ainsi est accepte par
        // bcryptjs 2.4.3, la bibliotheque que charge la boutique,
        // donc la connexion existante continue de fonctionner.
        const { data, error } = await supabaseAdmin.rpc('definir_mot_de_passe', {
            p_espace: 'emarket',
            p_id: String(idClient),
            p_mot_de_passe: nouveau
        });
        if (error) throw error;
        if (!data || data.ok !== true) {
            const motif = (data && data.motif) || 'motif inconnu';
            showToast('Le mot de passe n\'a pas été changé : ' + motif, 'error');
            return;
        }

        const champCompte = document.getElementById('mdpCompte');
        const champTexte = document.getElementById('mdpTexte');
        if (champCompte) champCompte.textContent = email;
        if (champTexte) champTexte.textContent = nouveau;
        if (modalNouveauMdp) modalNouveauMdp.classList.add('active');

        await marquerDemande(idDemande, 'traitee');
    } catch (err) {
        console.error(err);
        showToast('Échec de la régénération : ' + (err.message || ''), 'error');
    } finally {
        hideLoader();
    }
}

async function copierMotDePasse() {
    const texte = (document.getElementById('mdpTexte') || {}).textContent || '';
    if (!texte) return;
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(texte);
        } else {
            const z = document.createElement('textarea');
            z.value = texte;
            z.setAttribute('readonly', '');
            z.style.position = 'fixed';
            z.style.left = '-9999px';
            document.body.appendChild(z);
            z.select();
            document.execCommand('copy');
            z.remove();
        }
        showToast('Mot de passe copié.', 'success');
    } catch (e) {
        showToast('La copie automatique a échoué : sélectionnez-le et copiez-le à la main.', 'warning');
    }
}

if (refreshReinitBtn) refreshReinitBtn.addEventListener('click', loadReinitDemandes);
if (filtreReinit) filtreReinit.addEventListener('change', loadReinitDemandes);
if (document.getElementById('copierMdp')) {
    document.getElementById('copierMdp').addEventListener('click', copierMotDePasse);
}
if (document.getElementById('fermerMdp') && modalNouveauMdp) {
    document.getElementById('fermerMdp').addEventListener('click', function () {
        modalNouveauMdp.classList.remove('active');
        // On efface l'affichage : il ne doit rien rester a l'ecran.
        const champTexte = document.getElementById('mdpTexte');
        if (champTexte) champTexte.textContent = '';
    });
}

// Le badge doit etre juste des l'ouverture de la page, sans
// attendre que l'onglet soit visite.
rafraichirBadgeReinit();
/* ========== FIN : DEMANDES DE MOT DE PASSE ========== */

/* ========== DEBUT : EDITEUR DE DESCRIPTION ==========
   La description etait un <textarea rows="3">, et la page publique
   l'affichait par escapeHtml : toute mise en forme ressortait en
   texte brut, tassee dans un paragraphe gris.

   On ecrit maintenant en HTML. Le texte enregistre passe par
   sanitizeHtml — le MEME filtre que celui qui affiche cote public —
   donc l'apercu montre exactement ce que le visiteur verra, et
   aucun script ni gestionnaire d'evenement ne peut etre enregistre.
   ========== */

const zoneRiche = document.getElementById('productDescriptionRiche');
const sourceHtml = document.getElementById('productDescription');
const apercuDesc = document.getElementById('apercuDescription');
const basculeCode = document.getElementById('basculeCode');
const editeurCouleur = document.getElementById('editeurCouleur');

// Si le filtre partage n'est pas la, on n'enregistre PAS du HTML
// brut : on retombe sur du texte echappe. Mieux vaut une
// description terne qu'une injection.
function filtrer(html) {
    if (typeof window.sanitizeHtml === 'function') return window.sanitizeHtml(html);
    console.warn('[HubISoccer] assainir.js absent : la description est enregistrée en texte simple.');
    return escapeHtml(String(html || '').replace(/<[^>]*>/g, ''));
}

// La zone enrichie est la source de verite tant qu'on n'est pas en
// mode code ; on recopie dans le <textarea>, qui est le champ que
// la sauvegarde lit.
function synchroniserDepuisRiche() {
    if (!zoneRiche || !sourceHtml) return;
    sourceHtml.value = zoneRiche.innerHTML.trim();
    rafraichirApercu();
}

function synchroniserDepuisSource() {
    if (!zoneRiche || !sourceHtml) return;
    zoneRiche.innerHTML = filtrer(sourceHtml.value);
    rafraichirApercu();
}

function rafraichirApercu() {
    if (!apercuDesc) return;
    const html = (sourceHtml && sourceHtml.value || '').trim();
    apercuDesc.innerHTML = html
        ? filtrer(html)
        : '<p style="color:#6c757d;">La description apparaîtra ici.</p>';
}

// Remplit l'editeur : appele a l'ouverture d'un produit existant.
function poserDescription(html) {
    const propre = filtrer(html || '');
    if (zoneRiche) zoneRiche.innerHTML = propre;
    if (sourceHtml) sourceHtml.value = propre;
    rafraichirApercu();
}

function enModeCode() {
    return sourceHtml && sourceHtml.style.display !== 'none';
}

(function brancherEditeur() {
    if (!zoneRiche || !sourceHtml) return;

    zoneRiche.addEventListener('input', synchroniserDepuisRiche);
    zoneRiche.addEventListener('blur', synchroniserDepuisRiche);
    sourceHtml.addEventListener('input', rafraichirApercu);

    // ── La barre d'outils ──
    const barre = document.querySelector('#editeurDescription .editeur-barre');
    if (barre) {
        barre.addEventListener('click', async function (e) {
            const b = e.target.closest('button');
            if (!b || b.id === 'basculeCode') return;
            e.preventDefault();
            if (enModeCode()) {
                showToast('Repassez en mode visuel pour utiliser la barre d\'outils.', 'info');
                return;
            }
            zoneRiche.focus();

            // La fenetre de saisie (lien / image) prend le focus : on
            // retient la selection pour la remettre avant d'appliquer.
            const selection = window.getSelection();
            const plage = (selection && selection.rangeCount) ? selection.getRangeAt(0).cloneRange() : null;
            const restaurerSelection = function () {
                zoneRiche.focus();
                if (plage && selection) {
                    selection.removeAllRanges();
                    selection.addRange(plage);
                }
            };

            const cmd = b.getAttribute('data-cmd');
            const bloc = b.getAttribute('data-bloc');
            const action = b.getAttribute('data-action');

            try {
                if (cmd) {
                    // execCommand est declare obsolete, mais c'est le
                    // seul moyen simple qui marche partout sans
                    // embarquer une bibliotheque entiere.
                    document.execCommand(cmd, false, null);
                } else if (bloc) {
                    document.execCommand('formatBlock', false, bloc);
                } else if (action === 'lien') {
                    const u = (await hubiDemander('Adresse du lien (https://…) :', 'https://'));
                    restaurerSelection();
                    if (u) {
                        // On verifie AVANT de poser : le filtre
                        // retirerait un href douteux, autant le dire
                        // tout de suite.
                        if (!/^(https?:\/\/|mailto:|tel:|#)/i.test(u.trim())) {
                            showToast('Adresse refusée. Utilisez https://, mailto: ou tel:', 'warning');
                        } else {
                            document.execCommand('createLink', false, u.trim());
                        }
                    }
                } else if (action === 'image') {
                    const u = (await hubiDemander('Adresse de l\'image (https://…) :', 'https://'));
                    restaurerSelection();
                    if (u) {
                        if (!/^https?:\/\//i.test(u.trim())) {
                            showToast('Adresse refusée. L\'image doit être en https://', 'warning');
                        } else {
                            document.execCommand('insertImage', false, u.trim());
                        }
                    }
                }
            } catch (err) {
                console.error(err);
            }
            synchroniserDepuisRiche();
        });
    }

    if (editeurCouleur) {
        editeurCouleur.addEventListener('input', function (e) {
            if (enModeCode()) return;
            zoneRiche.focus();
            try { document.execCommand('foreColor', false, e.target.value); } catch (err) {}
            synchroniserDepuisRiche();
        });
    }

    // ── La bascule visuel / code ──
    if (basculeCode) {
        basculeCode.addEventListener('click', function (e) {
            e.preventDefault();
            if (enModeCode()) {
                synchroniserDepuisSource();
                sourceHtml.style.display = 'none';
                zoneRiche.style.display = '';
                basculeCode.classList.remove('actif');
                basculeCode.innerHTML = '&lt;/&gt; HTML';
            } else {
                synchroniserDepuisRiche();
                zoneRiche.style.display = 'none';
                sourceHtml.style.display = '';
                basculeCode.classList.add('actif');
                basculeCode.innerHTML = '<i class="fas fa-eye"></i> Visuel';
            }
        });
    }

    // Coller : on ne laisse pas entrer le HTML d'un autre site tel
    // quel, il arriverait avec ses polices, ses classes et parfois
    // ses scripts. On le fait passer par le filtre.
    zoneRiche.addEventListener('paste', function (e) {
        const dt = e.clipboardData;
        if (!dt) return;
        const html = dt.getData('text/html');
        const texte = dt.getData('text/plain');
        e.preventDefault();
        const morceau = html ? filtrer(html) : escapeHtml(texte).replace(/\n/g, '<br>');
        try {
            document.execCommand('insertHTML', false, morceau);
        } catch (err) {
            zoneRiche.innerHTML += morceau;
        }
        synchroniserDepuisRiche();
    });

    rafraichirApercu();
})();
/* ========== FIN : EDITEUR DE DESCRIPTION ========== */

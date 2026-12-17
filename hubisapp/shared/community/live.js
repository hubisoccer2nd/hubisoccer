// ============================================================
//  HUBISOCCER — LIVE.JS (VERSION CORRIGÉE)
//  Lives en direct — WebRTC natif (hub-live.js) + Supabase Realtime
// ============================================================

'use strict';

// sb, currentUser, currentProfile sont déjà définis dans session.js

let hostEngine = null;      // hôte : moteur qui diffuse à chaque spectateur (hub-live.js)
let watcher = null;         // spectateur : connexion vers l'hôte (hub-live.js)
let roomEntered = false;    // la salle du live est affichée
let localStream = null;
let currentLiveId = null;
let isHost = false;
let liveStartTime = null;
let durationTimer = null;
let pingTimer = null;
let pollTimer = null;
let shopTimer = null, liveItems = [];
const MK_PUBLIC = 'https://niewavngipvowwxxguqu.supabase.co/storage/v1/object/public/market_media/';
let chatChannel = null;
let lastChatId = 0;
let lastGiftId = 0;
let historyReady = false;
const seenChat = new Set();
const seenGift = new Set();
let giftsInfo = null;       // { has_wallet, balance, currency, gifts: [...] } : tout vient du serveur
let sendingGift = false;
let pendingGiftRequest = null;
let chatSending = false;
let accessToken = null;     // gardé pour terminer le live quand l'onglet se ferme
let cameraStream = null;
let micEnabled = true;
let camEnabled = true;
let facingMode = 'user';
let strengthCount = 0;
let liveConnectedViewers = 0;   // spectateurs réellement connectés à mon flux (hôte)
let currentLiveHostId = null;

// ------------------------------------------------------------
//  Tout ce qui touche à l'argent et à l'état d'un live est décidé
//  par le serveur (fonctions live_start, live_join, live_ping,
//  live_end, live_send_chat, live_gifts_info, send_live_gift).
//  Le navigateur n'envoie que des demandes et affiche la réponse.
// ------------------------------------------------------------
async function rpc(name, args) {
    const { data, error } = await sb.rpc(name, args || {});
    if (error) throw error;
    return data;
}

function formatMoney(amount, currency) {
    const cur = String(currency || 'XOF').toUpperCase();
    const n = Number(amount) || 0;
    if (cur !== 'EUR' && cur !== 'XOF' && cur !== 'XAF') {
        try { return n.toLocaleString('fr-FR', { style: 'currency', currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
        catch (e) { return `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${cur}`; }
    }
    const txt = n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: cur === 'EUR' ? 2 : 0 });
    return cur === 'EUR' ? `${txt} €` : `${txt} F CFA`;
}

function newRequestId() {
    if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

async function closeStaleLives() {
    try { await sb.rpc('live_close_stale'); } catch (e) { /* sans importance : la liste s'affiche quand même */ }
}

async function initSessionAndProfile() {
    const auth = await requireAuth();
    if (!auth) return false;

    // Jeton de connexion gardé à jour : sert à prévenir le serveur quand l'onglet se ferme.
    try {
        const { data: { session } } = await sb.auth.getSession();
        accessToken = session ? session.access_token : null;
        sb.auth.onAuthStateChange((_evt, s) => { if (s) accessToken = s.access_token; });
    } catch (e) { /* le serveur fermera de lui-même un live abandonné */ }

    document.getElementById('liveUserName').textContent = currentProfile.full_name || currentProfile.display_name || 'Utilisateur';
    updateAvatarDisplay(currentProfile.avatar_url, currentProfile.full_name || currentProfile.display_name, 'liveUser');
    updateAvatarDisplay(currentProfile.avatar_url, currentProfile.full_name || currentProfile.display_name, 'chatUser');

    return true;
}

function updateAvatarDisplay(avatarUrl, fullName, type) {
    const avatar = document.getElementById(type === 'liveUser' ? 'liveUserAvatar' : 'chatUserAvatar');
    const initials = document.getElementById(type === 'liveUser' ? 'liveUserAvatarInitials' : 'chatUserAvatarInitials');
    if (!avatar || !initials) return;
    const text = getInitials(fullName);
    if (avatarUrl && avatarUrl !== '') {
        avatar.src = avatarUrl;
        avatar.style.display = 'block';
        initials.style.display = 'none';
    } else {
        avatar.style.display = 'none';
        initials.style.display = 'flex';
        initials.textContent = text;
    }
}

async function loadLives() {
    // Les lives abandonnés par leur hôte (onglet fermé, réseau perdu) sont clos côté serveur.
    await closeStaleLives();
    // LOT A — filet sous la jointure. Sans clé étrangère déclarée,
    // PostgREST refusait la requête ENTIÈRE et la grille des lives
    // devenait blanche, sans un mot.
    const { data, error } = await HubJointure.avecFilet(sb, {
        requete: () => sb
            .from('supabaseAuthPrive_live_sessions')
            .select('*, host:supabaseAuthPrive_profiles!host_hubisoccer_id(full_name, display_name, avatar_url, role_code)')
            .eq('is_active', true)
            .order('started_at', { ascending: false }),
        requeteSansJointure: () => sb
            .from('supabaseAuthPrive_live_sessions')
            .select('*')
            .eq('is_active', true)
            .order('started_at', { ascending: false }),
        liens: [HubJointure.profil('host', 'host_hubisoccer_id',
                                   'hubisoccer_id, full_name, display_name, avatar_url, role_code')]
    });

    const grid = document.getElementById('livesGrid');
    if (error || !data || data.length === 0) {
        grid.innerHTML = `<div class="lives-empty"><i class="fas fa-broadcast-tower" style="font-size:2.5rem;opacity:0.2"></i><p>Aucun live en ce moment.<br>Sois le premier à démarrer !</p></div>`;
    } else {
        grid.innerHTML = data.map(l => makeLiveCard(l)).join('');
        grid.querySelectorAll('.live-card').forEach((card, i) => {
            card.addEventListener('click', () => joinLive(data[i]));
        });
    }
    loadPastLives();
}

function makeLiveCard(l) {
    const host = l.host || {};
    const hostName = host.full_name || host.display_name || 'Hôte';
    const avatarUrl = host.avatar_url;
    const initials = getInitials(hostName);
    return `
        <div class="live-card">
            <div class="live-card-thumb">
                ${avatarUrl ? `<img src="${escapeAttr(avatarUrl)}" alt="" style="display:block;">` : ''}
                <div class="live-card-thumb-placeholder"><i class="fas fa-video"></i></div>
                <div class="live-card-overlay"></div>
                <div class="live-card-badge"><i class="fas fa-circle" style="font-size:0.5rem"></i> LIVE</div>
                <div class="live-card-viewers"><i class="fas fa-eye"></i> ${escapeHtml(l.viewers_count || 0)}</div>
            </div>
            <div class="live-card-body">
                <div class="live-card-title">${escapeHtml(l.title || 'Live sans titre')}</div>
                <div class="live-card-host">
                    ${avatarUrl ? `<img src="${escapeAttr(avatarUrl)}" alt="">` : `<div class="live-card-host-initials">${initials}</div>`}
                    <span class="live-card-host-name">${escapeHtml(hostName)}</span>
                </div>
                ${host.role_code ? `<div class="live-card-sport">${escapeHtml(host.role_code)}</div>` : ''}
            </div>
        </div>
    `;
}

async function loadPastLives() {
    const { data } = await HubJointure.avecFilet(sb, {
        requete: () => sb
            .from('supabaseAuthPrive_live_sessions')
            .select('*, host:supabaseAuthPrive_profiles!host_hubisoccer_id(full_name, display_name)')
            .eq('is_active', false)
            .order('ended_at', { ascending: false })
            .limit(8),
        requeteSansJointure: () => sb
            .from('supabaseAuthPrive_live_sessions')
            .select('*')
            .eq('is_active', false)
            .order('ended_at', { ascending: false })
            .limit(8),
        liens: [HubJointure.profil('host', 'host_hubisoccer_id',
                                   'hubisoccer_id, full_name, display_name')]
    });

    const grid = document.getElementById('pastLivesGrid');
    if (!data || data.length === 0) {
        grid.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:0.8rem">Aucun live récent</p>';
        return;
    }
    grid.innerHTML = data.map(l => `
        <div class="past-live-item">
            <div class="past-live-title">${escapeHtml(l.title || 'Live terminé')}</div>
            <div class="past-live-meta">
                ${escapeHtml(l.host?.full_name || '—')} · ${escapeHtml(l.max_viewers || 0)} spectateurs max
                ${l.ended_at ? ` · ${new Date(l.ended_at).toLocaleDateString('fr-FR')}` : ''}
            </div>
        </div>
    `).join('');
}

async function startLive() {
    const title = document.getElementById('liveTitle').value.trim();
    if (!title) { toast('Donne un titre à ton live', 'warning'); return; }

    const btn = document.getElementById('goLiveBtn');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Démarrage...';

    try {
        if (!localStream) {
            localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: true });
        }

        if (!window.HubLive || !HubLive.supported()) throw new Error('Ce navigateur ne permet pas de diffuser un live');

        // Le serveur crée le live (un seul à la fois par hôte) et prévient les abonnés.
        const session = await rpc('live_start', {
            p_title: title,
            p_description: document.getElementById('liveDescription').value.trim() || null,
            p_category: document.getElementById('liveCategory').value
        });
        currentLiveId = session.id;
        currentLiveHostId = session.host_hubisoccer_id;
        isHost = true;

        // Connexion directe avec chaque spectateur, signalée par la base (plus de serveur PeerJS public).
        hostEngine = HubLive.host({
            sb, me: currentProfile, liveId: session.id, stream: localStream,
            onViewers: (n) => { liveConnectedViewers = n; }
        });
        closeModal('modalStartLive');
        enterLiveRoom(session, localStream, true);
    } catch (err) {
        console.error('Erreur démarrage live:', err);
        // Le live a déjà été créé côté serveur mais la salle n'a pas pu s'ouvrir : on le referme.
        if (currentLiveId && isHost) {
            rpc('live_end', { p_live_id: currentLiveId }).catch(() => {});
            hostEngine?.destroy(); hostEngine = null;
            currentLiveId = null; currentLiveHostId = null; isHost = false;
        }
        if (err.name === 'NotAllowedError') toast('Autorise l\'accès à la caméra et au micro', 'warning');
        else toast('Erreur démarrage : ' + (err.message || err), 'error');
        btn.disabled = false; btn.innerHTML = '<i class="fas fa-circle"></i> Go Live !';
    }
}

async function joinLive(liveSession) {
    try {
        // Le serveur compte le spectateur et renvoie le live à jour (hôte, titre, compteurs).
        // Un live terminé ou inexistant est refusé ici, avec un message clair.
        const live = await rpc('live_join', { p_live_id: liveSession.id });
        if (live.host_hubisoccer_id === currentProfile.hubisoccer_id) {
            toast('Ce live est le tien : il est déjà ouvert dans un autre onglet', 'info');
            return;
        }
        currentLiveId = live.id;
        currentLiveHostId = live.host_hubisoccer_id;
        isHost = false;

        if (!window.HubLive || !HubLive.supported()) {
            rpc('live_leave', { p_live_id: live.id }).catch(() => {});
            currentLiveId = null; currentLiveHostId = null;
            toast('Ce navigateur ne permet pas de regarder un live', 'warning');
            return;
        }

        // Connexion directe à l'hôte, signalée par la base (plus de serveur PeerJS public).
        roomEntered = false;
        watcher = HubLive.watch({
            sb, me: currentProfile, liveId: live.id, hostHid: live.host_hubisoccer_id,
            onStream: (stream) => {
                if (!roomEntered) { roomEntered = true; enterLiveRoom(live, stream, false); }
                else document.getElementById('remoteVideo').srcObject = stream;
            },
            onState: (st) => {
                if (st === 'reconnecting') toast('Connexion instable… reprise en cours', 'info');
                else if (st === 'busy') { toast('Ce live est complet pour le moment, réessaie dans un instant', 'info'); abandonJoin(); }
                else if (st === 'failed') {
                    toast(roomEntered ? 'Connexion au live perdue' : 'Impossible de rejoindre ce live (connexion impossible)', 'error');
                    if (roomEntered) leaveLive(); else abandonJoin();
                }
            }
        });
    } catch (err) {
        toast(err.message || 'Impossible de rejoindre ce live', 'warning');
    }
}

// Le spectateur n'a pas pu se connecter : on libère sa place côté serveur et on revient à la liste.
function abandonJoin() {
    watcher?.destroy(); watcher = null;
    if (currentLiveId && !isHost) rpc('live_leave', { p_live_id: currentLiveId }).catch(() => {});
    currentLiveId = null; currentLiveHostId = null; roomEntered = false;
}

function enterLiveRoom(session, stream, host) {
    document.getElementById('livesListView').style.display = 'none';
    document.getElementById('liveRoomView').style.display = 'block';

    if (host) {
        const localVid = document.getElementById('localVideo');
        localVid.srcObject = stream;
        localVid.style.display = 'block';
        document.getElementById('stopLiveBtn').style.display = 'flex';
        document.getElementById('toggleCamBtn').style.display = 'flex';
        document.getElementById('toggleMicBtn').style.display = 'flex';
        document.getElementById('flipCamBtn').style.display = 'flex';
    } else {
        document.getElementById('remoteVideo').srcObject = stream;
    }

    const hostProfile = session.host || {};
    const hostName = hostProfile.full_name || hostProfile.display_name || 'Hôte';
    document.getElementById('liveHostName').textContent = hostName;
    document.getElementById('liveHostTitle').textContent = session.title || '';

    const hostAvatar = document.getElementById('liveHostAvatar');
    const hostInitials = document.getElementById('liveHostAvatarInitials');
    if (hostProfile.avatar_url && hostProfile.avatar_url !== '') {
        hostAvatar.src = hostProfile.avatar_url;
        hostAvatar.style.display = 'block';
        hostInitials.style.display = 'none';
    } else {
        hostAvatar.style.display = 'none';
        hostInitials.style.display = 'flex';
        hostInitials.textContent = getInitials(hostName);
    }

    // Durée affichée = depuis l'heure de départ enregistrée par le serveur
    const started = session.started_at ? new Date(session.started_at).getTime() : NaN;
    liveStartTime = (started && started <= Date.now()) ? started : Date.now();
    document.getElementById('viewersCount').textContent = session.viewers_count || 0;
    durationTimer = setInterval(updateDuration, 1000);
    pingTimer = setInterval(pingLive, 20000);
    pingLive();

    subscribeToChat(session.id);
    document.getElementById('shopBtn').style.display = host ? 'flex' : 'none';
    liveItems = []; renderShopStrip();
    loadLiveItems();
    clearInterval(shopTimer);
    shopTimer = setInterval(loadLiveItems, 8000);
    addSystemMessage(`${host ? 'Tu as démarré' : 'Tu as rejoint'} le live de ${hostName}. Bienvenue ! 👋`);
    toast(host ? '🔴 Tu es en live !' : 'Live rejoint !', host ? 'error' : 'success');
}

function updateDuration() {
    const elapsed = Math.floor((Date.now() - liveStartTime) / 1000);
    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    document.getElementById('liveDuration').textContent = `${m}:${s.toString().padStart(2, '0')}`;
}

// Battement de présence (toutes les 20 s) : le serveur compte les spectateurs réellement
// là, garde le live ouvert tant que l'hôte est présent et dit si le live est terminé.
async function pingLive() {
    if (!currentLiveId) return;
    const liveId = currentLiveId;
    try {
        const { data: { session } } = await sb.auth.getSession();
        if (session) accessToken = session.access_token;
        const r = await rpc('live_ping', { p_live_id: liveId });
        if (liveId !== currentLiveId) return;
        document.getElementById('viewersCount').textContent = r.viewers_count || 0;
        if (!r.is_active) {
            toast(isHost ? 'Ton live a été terminé' : 'Le live est terminé', 'info');
            leaveLive();
        }
    } catch (e) { /* réseau coupé : on réessaie au prochain battement */ }
}

// Le chat et les cadeaux sont des lignes écrites par le serveur : tout le monde les lit
// en direct (Realtime), avec une relève toutes les 4 s si le direct est coupé.
function subscribeToChat(liveId) {
    lastChatId = 0; lastGiftId = 0; historyReady = false;
    seenChat.clear(); seenGift.clear();
    chatChannel = sb.channel(`live_chat_${liveId}`)
        .on('broadcast', { event: 'reaction' }, (payload) => {
            spawnFloatingEmoji(payload.payload.emoji);
        })
        .on('broadcast', { event: 'strength' }, (payload) => {
            strengthCount = payload.payload.count || 0;
            document.getElementById('strengthCount').textContent = strengthCount;
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'supabaseAuthPrive_live_chat_messages', filter: `live_id=eq.${liveId}` },
            (p) => showChatRow(p.new))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'supabaseAuthPrive_live_gifts', filter: `live_id=eq.${liveId}` },
            (p) => showGiftRow(p.new))
        .subscribe();
    loadRecentChat(liveId);
    pollTimer = setInterval(pollLive, 4000);
}

async function loadRecentChat(liveId) {
    try {
        const { data: msgs } = await sb.from('supabaseAuthPrive_live_chat_messages')
            .select('*').eq('live_id', liveId).order('id', { ascending: false }).limit(30);
        if (liveId !== currentLiveId) return;
        (msgs || []).slice().reverse().forEach(showChatRow);
        // Les cadeaux d'avant mon arrivée ne sont pas rejoués : on note seulement où on en est.
        const { data: gifts } = await sb.from('supabaseAuthPrive_live_gifts')
            .select('id').eq('live_id', liveId).order('id', { ascending: false }).limit(1);
        if (gifts && gifts[0]) lastGiftId = Math.max(lastGiftId, gifts[0].id);
    } catch (e) { /* le direct et la relève prendront le relais */ }
    if (liveId === currentLiveId) historyReady = true;
}

async function pollLive() {
    if (!currentLiveId || !historyReady) return;
    const liveId = currentLiveId;
    try {
        const [m, g] = await Promise.all([
            sb.from('supabaseAuthPrive_live_chat_messages').select('*').eq('live_id', liveId).gt('id', lastChatId).order('id', { ascending: true }).limit(50),
            sb.from('supabaseAuthPrive_live_gifts').select('*').eq('live_id', liveId).gt('id', lastGiftId).order('id', { ascending: true }).limit(50)
        ]);
        if (liveId !== currentLiveId) return;
        (m.data || []).forEach(showChatRow);
        (g.data || []).forEach(showGiftRow);
    } catch (e) { /* prochain tour */ }
}

function showChatRow(row) {
    if (!row || row.id == null || seenChat.has(row.id)) return;
    seenChat.add(row.id);
    lastChatId = Math.max(lastChatId, row.id);
    const own = !!currentUser && row.user_id === currentUser.id;
    addChatMessage({
        author: row.full_name || 'Membre',
        avatar: row.avatar_url,
        text: row.message,
        time: row.created_at ? new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
    }, own);
}

function showGiftRow(row) {
    if (!row || row.id == null || seenGift.has(row.id)) return;
    seenGift.add(row.id);
    lastGiftId = Math.max(lastGiftId, row.id);
    addGiftMessage({
        author: row.sender_name || 'Membre',
        emoji: row.gift_emoji,
        giftName: row.gift_label,
        amount: row.coins_amount
    });
}

async function sendChatMessage() {
    const input = document.getElementById('liveChatInput');
    const content = input.value.trim();
    if (!content || !currentLiveId || chatSending) return;
    chatSending = true;
    input.value = '';
    try {
        // Le serveur nettoie le texte, vérifie que le live est ouvert et signe le message du nom du membre.
        const row = await rpc('live_send_chat', { p_live_id: currentLiveId, p_message: content });
        showChatRow(row);
    } catch (err) {
        input.value = content;
        toast(err.message || 'Message non envoyé', 'warning');
    } finally {
        chatSending = false;
    }
}

function addChatMessage(msg, isOwn = false) {
    const area = document.getElementById('liveChatMessages');
    const div = document.createElement('div');
    div.className = `chat-msg ${isOwn ? 'own' : ''}`;
    div.innerHTML = `
        ${!isOwn ? (msg.avatar ? `<img class="chat-msg-avatar" src="${escapeAttr(msg.avatar)}" alt="">` : `<div class="chat-msg-avatar-initials">${getInitials(msg.author)}</div>`) : ''}
        <div class="chat-msg-bubble">
            ${!isOwn ? `<div class="chat-msg-author">${escapeHtml(msg.author)}</div>` : ''}
            <div class="chat-msg-text">${escapeHtml(msg.text)}</div>
            <div class="chat-msg-time">${escapeHtml(msg.time || '')}</div>
        </div>
    `;
    area.appendChild(div);
    area.scrollTop = area.scrollHeight;
}

function addSystemMessage(text) {
    const area = document.getElementById('liveChatMessages');
    const div = document.createElement('div');
    div.className = 'chat-msg system';
    div.innerHTML = `<div class="chat-msg-bubble">${escapeHtml(text)}</div>`;
    area.appendChild(div);
    area.scrollTop = area.scrollHeight;
}

function addGiftMessage(payload) {
    const area = document.getElementById('liveChatMessages');
    const div = document.createElement('div');
    div.className = 'chat-msg gift';
    div.innerHTML = `<div class="chat-msg-bubble">🎁 <strong>${escapeHtml(payload.author)}</strong> a envoyé ${escapeHtml(payload.emoji)} ${escapeHtml(payload.giftName)} (${escapeHtml(formatMoney(payload.amount, 'XOF'))}) !</div>`;
    area.appendChild(div);
    area.scrollTop = area.scrollHeight;
    spawnFloatingEmoji(payload.emoji);
}

function spawnFloatingEmoji(emoji) {
    const container = document.getElementById('floatingReactions');
    const el = document.createElement('div');
    el.className = 'floating-emoji';
    el.textContent = emoji;
    el.style.left = (10 + Math.random() * 60) + 'px';
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}

async function sendReaction(emoji) {
    closeModal('modalReact');
    spawnFloatingEmoji(emoji);
    await chatChannel?.send({ type: 'broadcast', event: 'reaction', payload: { emoji, user_id: currentProfile.hubisoccer_id } });
}
window.sendReaction = sendReaction;

async function sendStrength() {
    strengthCount++;
    document.getElementById('strengthCount').textContent = strengthCount;
    spawnFloatingEmoji('💪');
    await chatChannel?.send({ type: 'broadcast', event: 'strength', payload: { count: strengthCount, user_id: currentProfile.hubisoccer_id } });
    addSystemMessage(`💪 Énergie envoyée ! Total : ${strengthCount}`);
}

function toggleMic() {
    if (!localStream) return;
    micEnabled = !micEnabled;
    localStream.getAudioTracks().forEach(t => t.enabled = micEnabled);
    const btn = document.getElementById('toggleMicBtn');
    btn.classList.toggle('muted', !micEnabled);
    btn.innerHTML = micEnabled ? '<i class="fas fa-microphone"></i>' : '<i class="fas fa-microphone-slash"></i>';
    toast(micEnabled ? 'Micro activé' : 'Micro coupé', 'info');
}

function toggleCam() {
    if (!localStream) return;
    camEnabled = !camEnabled;
    localStream.getVideoTracks().forEach(t => t.enabled = camEnabled);
    const btn = document.getElementById('toggleCamBtn');
    btn.classList.toggle('muted', !camEnabled);
    btn.innerHTML = camEnabled ? '<i class="fas fa-video"></i>' : '<i class="fas fa-video-slash"></i>';
    toast(camEnabled ? 'Caméra activée' : 'Caméra coupée', 'info');
}

async function flipCamera() {
    if (!localStream || !isHost) return;
    facingMode = facingMode === 'user' ? 'environment' : 'user';
    localStream.getTracks().forEach(t => t.stop());
    try {
        localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode }, audio: true });
        document.getElementById('localVideo').srcObject = localStream;
        // Les spectateurs déjà connectés reçoivent la nouvelle image sans se reconnecter.
        hostEngine?.setStream(localStream);
        localStream.getAudioTracks().forEach(t => t.enabled = micEnabled);
        localStream.getVideoTracks().forEach(t => t.enabled = camEnabled);
        toast('Caméra retournée', 'info');
    } catch (err) {
        toast('Impossible de retourner la caméra', 'error');
    }
}

async function stopLive() {
    if (!confirm('Terminer ton live ?')) return;
    try {
        // Heure de fin et durée sont fixées par le serveur ; seul l'hôte peut terminer son live.
        await rpc('live_end', { p_live_id: currentLiveId });
    } catch (err) {
        toast(err.message || 'Impossible de terminer le live', 'error');
        return;
    }
    addSystemMessage('Le live est terminé. Merci à tous ! 👋');
    setTimeout(leaveLive, 2000);
}

function leaveLive() {
    clearInterval(durationTimer);
    clearInterval(pingTimer);
    clearInterval(pollTimer);
    clearInterval(shopTimer);
    liveItems = []; renderShopStrip();
    localStream?.getTracks().forEach(t => t.stop());
    hostEngine?.destroy(); hostEngine = null;
    watcher?.destroy(); watcher = null;
    if (chatChannel) { sb.removeChannel(chatChannel); chatChannel = null; }

    // Le serveur décompte le spectateur (et le ferait de toute façon au bout de 60 s sans battement).
    if (!isHost && currentLiveId) rpc('live_leave', { p_live_id: currentLiveId }).catch(() => {});

    historyReady = false;
    document.getElementById('liveRoomView').style.display = 'none';
    document.getElementById('livesListView').style.display = 'block';
    currentLiveId = null; currentLiveHostId = null; isHost = false; localStream = null; roomEntered = false;
    loadLives();
    toast('Live quitté', 'info');
}

// ========== DEBUT : VENTE EN DIRECT (HUBIMARKET) ==========
// L'hôte présente des articles de sa boutique ; ils apparaissent sous la vidéo de tous les spectateurs.
async function loadLiveItems() {
    const id = currentLiveId;
    if (!id) return;
    try {
        const { data, error } = await sb.rpc('mk_live_items', { p_live_id: id });
        if (error || id !== currentLiveId) return;
        liveItems = Array.isArray(data) ? data : [];
        renderShopStrip();
    } catch (e) { /* prochain tour */ }
}

function renderShopStrip() {
    const strip = document.getElementById('liveShopStrip');
    if (!strip) return;
    strip.hidden = !liveItems.length;
    strip.innerHTML = liveItems.map(c => {
        const img = typeof c.cover === 'string' && c.cover.indexOf(MK_PUBLIC) === 0 ? c.cover : '';
        const flash = c.flash && c.flash.pct ? `<span class="lsc-flash">−${escapeHtml(Number(c.flash.pct))} %</span>` : '';
        return `<a class="live-shop-card" href="../market/article.html?id=${encodeURIComponent(c.id)}" target="_blank" rel="noopener">
            <span class="lsc-img">${img ? `<img src="${escapeAttr(img)}" alt="" loading="lazy">` : '<i class="fas fa-image"></i>'}${flash}</span>
            <span class="lsc-body"><span class="lsc-title">${escapeHtml(c.title)}</span>
            <span class="lsc-price">${escapeHtml(formatMoney(c.price, c.currency))}</span>
            <span class="lsc-go">Acheter <i class="fas fa-arrow-up-right-from-square"></i></span></span></a>`;
    }).join('');
}

async function openShopManager() {
    if (!isHost || !currentLiveId) return;
    const box = document.getElementById('liveShopList');
    box.innerHTML = '<div class="c-spinner" style="margin:20px auto;"></div>';
    openModal('modalLiveShop');
    try {
        const { data, error } = await sb.rpc('mk_live_pickable', { p_live_id: currentLiveId });
        if (error) throw error;
        const rows = Array.isArray(data) ? data : [];
        if (!rows.length) {
            box.innerHTML = `<div class="c-empty"><p>Vous n'avez aucun article en ligne sur HubiMarket.</p><a class="btn-ghost" href="../market/vendre.html" target="_blank" rel="noopener" style="display:inline-block;margin-top:10px">Ouvrir mon espace vendeur</a></div>`;
            return;
        }
        box.innerHTML = rows.map(r => {
            const c = r.card || {};
            const img = typeof c.cover === 'string' && c.cover.indexOf(MK_PUBLIC) === 0 ? c.cover : '';
            return `<div class="ls-row" data-pid="${escapeAttr(c.id)}">
                <div class="ls-img">${img ? `<img src="${escapeAttr(img)}" alt="" loading="lazy">` : '<i class="fas fa-image"></i>'}</div>
                <div class="ls-info"><b>${escapeHtml(c.title)}</b><span>${escapeHtml(formatMoney(c.price, c.currency))}</span></div>
                <button class="${r.pinned ? 'btn-ghost' : 'btn-primary'} ls-toggle" data-pinned="${r.pinned ? '1' : '0'}">${r.pinned ? 'Retirer' : 'Présenter'}</button>
            </div>`;
        }).join('');
    } catch (e) {
        box.innerHTML = `<div class="c-empty"><p>Impossible de charger vos articles : ${escapeHtml(e.message || e)}</p></div>`;
    }
}

async function toggleShopItem(btn) {
    const row = btn.closest('.ls-row'); if (!row || !currentLiveId) return;
    const pinned = btn.dataset.pinned === '1';
    btn.disabled = true;
    const { error } = await sb.rpc(pinned ? 'mk_live_unpin' : 'mk_live_pin', { p_live_id: currentLiveId, p_product_id: Number(row.dataset.pid) });
    if (error) { btn.disabled = false; toast(error.message || 'Action impossible', 'error'); return; }
    toast(pinned ? 'Article retiré du live' : 'Article présenté dans le live', 'success');
    await openShopManager();
    loadLiveItems();
}
// ========== FIN : VENTE EN DIRECT (HUBIMARKET) ==========

async function previewCamera() {
    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        document.getElementById('cameraPreview').srcObject = cameraStream;
        localStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
        document.querySelector('.camera-preview-overlay').style.display = 'none';
        document.getElementById('goLiveBtn').disabled = false;
        toast('Caméra prête ✅', 'success');
    } catch (err) {
        if (err.name === 'NotAllowedError') toast('Autorise l\'accès à la caméra', 'warning');
        else toast('Erreur caméra : ' + err.message, 'error');
    }
}

function appendEmoji(emoji) {
    const input = document.getElementById('liveChatInput');
    input.value += emoji;
    input.focus();
}
window.appendEmoji = appendEmoji;

function shareLive() {
    const url = `${window.location.origin}/hubisoccer/hubisapp/shared/community/live.html?room=${currentLiveId}`;
    navigator.clipboard.writeText(url);
    toast('Lien du live copié !', 'success');
}

// Catalogue des cadeaux, prix dans la devise du portefeuille et solde : fournis par le serveur.
async function loadGiftsInfo() {
    try {
        giftsInfo = await rpc('live_gifts_info');
    } catch (e) {
        giftsInfo = null;
    }
    renderGiftsModal();
    return giftsInfo;
}

function renderGiftsModal() {
    const balEl = document.getElementById('userBalance');
    const grid = document.getElementById('giftsGrid');
    if (!giftsInfo) {
        if (balEl) balEl.textContent = '—';
        grid.innerHTML = '<p style="font-size:0.85rem;opacity:0.7;grid-column:1/-1">Les cadeaux sont momentanément indisponibles.</p>';
        return;
    }
    if (balEl) balEl.textContent = giftsInfo.has_wallet ? formatMoney(giftsInfo.balance, giftsInfo.currency) : 'aucun portefeuille HubIS';
    grid.innerHTML = (giftsInfo.gifts || []).map(g => `
        <div class="gift-item" data-gift="${escapeAttr(g.id)}">
            <div class="gift-emoji">${escapeHtml(g.emoji)}</div>
            <div class="gift-name">${escapeHtml(g.label)}</div>
            <div class="gift-price">${escapeHtml(formatMoney(g.price, giftsInfo.currency))}</div>
        </div>
    `).join('');
    grid.querySelectorAll('.gift-item').forEach(el => el.addEventListener('click', () => sendGift(el.dataset.gift)));
    const note = document.getElementById('giftsNote');
    if (note) {
        const pct = Number(giftsInfo.host_share_percent);
        note.textContent = Number.isFinite(pct) ? `Le cadeau est débité de ton portefeuille HubIS. L'hôte reçoit ${pct} % du montant.` : '';
    }
}

async function sendGift(giftId) {
    if (sendingGift) return;
    if (!currentLiveId || !currentLiveHostId || currentLiveHostId === currentProfile.hubisoccer_id) {
        toast('Tu ne peux pas t\'offrir un cadeau', 'warning');
        return;
    }
    // Le serveur vérifie tout : live ouvert, cadeau du catalogue, solde, portefeuilles actifs,
    // puis débite, crédite l'hôte et écrit les deux lignes de transaction en une seule opération.
    // Le même numéro de demande est réutilisé si l'envoi est répété après une coupure :
    // le serveur ne débitera jamais deux fois la même demande.
    const key = currentLiveId + ':' + giftId;
    if (!pendingGiftRequest || pendingGiftRequest.key !== key) pendingGiftRequest = { key, id: newRequestId() };
    sendingGift = true;
    try {
        const r = await rpc('send_live_gift', { p_live_id: currentLiveId, p_gift_id: giftId, p_request_id: pendingGiftRequest.id });
        pendingGiftRequest = null;
        if (giftsInfo && r.balance !== undefined && r.balance !== null) giftsInfo.balance = r.balance;
        renderGiftsModal();
        closeModal('modalGifts');
        spawnFloatingEmoji(r.emoji);
        showGiftRow({ id: r.gift_row_id, sender_name: currentProfile.full_name || currentProfile.display_name || 'Moi',
                      gift_emoji: r.emoji, gift_label: r.label, coins_amount: r.price_xof });
        toast(`${r.emoji} Cadeau envoyé !`, 'success');
    } catch (err) {
        toast(err.message || 'Cadeau non envoyé', 'error');
        loadGiftsInfo();
    } finally {
        sendingGift = false;
    }
}
window.sendGift = sendGift;

async function init() {
    setLoader(true, 'Chargement du profil...');
    const sessionOk = await initSessionAndProfile();
    if (!sessionOk) return;

    await loadLives();
    setLoader(false);

    // Lien d'un live (?room=) : le serveur dit lui-même si le live est encore ouvert.
    const roomId = parseInt(new URLSearchParams(window.location.search).get('room'), 10);
    if (Number.isFinite(roomId)) joinLive({ id: roomId });

    document.getElementById('startLiveBtn').addEventListener('click', () => {
        document.getElementById('liveTitle').value = '';
        document.getElementById('liveDescription').value = '';
        document.getElementById('goLiveBtn').disabled = true;
        document.querySelector('.camera-preview-overlay').style.display = 'flex';
        openModal('modalStartLive');
    });

    document.getElementById('previewCamBtn').addEventListener('click', previewCamera);
    document.getElementById('goLiveBtn').addEventListener('click', startLive);

    document.getElementById('toggleMicBtn').addEventListener('click', toggleMic);
    document.getElementById('toggleCamBtn').addEventListener('click', toggleCam);
    document.getElementById('flipCamBtn').addEventListener('click', flipCamera);
    document.getElementById('stopLiveBtn').addEventListener('click', stopLive);
    document.getElementById('leaveLiveBtn').addEventListener('click', leaveLive);

    document.getElementById('strengthBtn').addEventListener('click', sendStrength);
    document.getElementById('openGiftBtn').addEventListener('click', () => {
        if (isHost) { toast('Tu ne peux pas t\'offrir un cadeau', 'warning'); return; }
        loadGiftsInfo();
        openModal('modalGifts');
    });
    document.getElementById('shareBtn').addEventListener('click', shareLive);
    document.getElementById('shopBtn').addEventListener('click', openShopManager);
    document.getElementById('liveShopList').addEventListener('click', (e) => { const b = e.target.closest('.ls-toggle'); if (b) toggleShopItem(b); });
    document.getElementById('reactBtn').addEventListener('click', () => openModal('modalReact'));

    const chatInput = document.getElementById('liveChatInput');
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
    });
    document.getElementById('chatSendBtn').addEventListener('click', sendChatMessage);
    document.getElementById('clearChatBtn').addEventListener('click', () => {
        document.getElementById('liveChatMessages').innerHTML = '';
    });

    document.querySelectorAll('.c-modal').forEach(m => {
        m.addEventListener('click', (e) => { if (e.target === m) closeModal(m.id); });
    });

    // Fermeture de l'onglet : on prévient le serveur (envoi qui survit à la page).
    // Si cela échoue, le serveur ferme de lui-même un live dont l'hôte ne donne plus signe de vie.
    window.addEventListener('beforeunload', () => {
        if (currentLiveId && accessToken) {
            try {
                fetch(`${SUPABASE_URL}/rest/v1/rpc/${isHost ? 'live_end' : 'live_leave'}`, {
                    method: 'POST', keepalive: true,
                    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON, Authorization: 'Bearer ' + accessToken },
                    body: JSON.stringify({ p_live_id: currentLiveId })
                });
            } catch (e) { /* le serveur fermera le live tout seul */ }
        }
        localStream?.getTracks().forEach(t => t.stop());
        hostEngine?.destroy();
        watcher?.destroy();
    });
}

document.addEventListener('DOMContentLoaded', init);

// ========== DEBUT : ECHAPPEMENT ==========
// Du texte venu de la base ne doit jamais entrer dans innerHTML
// tel quel : un champ valant « <img src=x onerror=...> »
// s'executerait chez celui qui consulte la page.
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// ========== FIN : ECHAPPEMENT ==========
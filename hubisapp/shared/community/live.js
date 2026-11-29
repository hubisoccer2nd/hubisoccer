// ============================================================
//  HUBISOCCER — LIVE.JS (VERSION CORRIGÉE)
//  Lives en direct — PeerJS Cloud + Supabase Realtime
// ============================================================

'use strict';

// sb, currentUser, currentProfile sont déjà définis dans session.js

let peer = null;
let localStream = null;
let currentCall = null;
let currentLiveId = null;
let isHost = false;
let liveStartTime = null;
let durationTimer = null;
let viewersTimer = null;
let chatChannel = null;
let cameraStream = null;
let micEnabled = true;
let camEnabled = true;
let facingMode = 'user';
let strengthCount = 0;
let currentLiveHostId = null;

const GIFTS = [
    { id:'ball', emoji:'⚽', name:'Ballon', price:10 },
    { id:'trophy', emoji:'🏆', name:'Trophée', price:50 },
    { id:'star', emoji:'⭐', name:'Étoile', price:20 },
    { id:'fire', emoji:'🔥', name:'Feu', price:5 },
    { id:'medal', emoji:'🏅', name:'Médaille', price:30 },
    { id:'diamond', emoji:'💎', name:'Diamant', price:100 },
    { id:'crown', emoji:'👑', name:'Couronne', price:200 },
    { id:'rocket', emoji:'🚀', name:'Fusée', price:75 }
];

async function initSessionAndProfile() {
    const auth = await requireAuth();
    if (!auth) return false;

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

        const { data: session, error } = await sb.from('supabaseAuthPrive_live_sessions').insert({
            host_hubisoccer_id: currentProfile.hubisoccer_id,
            title,
            description: document.getElementById('liveDescription').value.trim() || null,
            category: document.getElementById('liveCategory').value,
            is_active: true,
            viewers_count: 0,
            max_viewers: 0,
            started_at: new Date().toISOString()
        }).select().single();

        if (error) throw error;
        currentLiveId = session.id;
        currentLiveHostId = currentProfile.hubisoccer_id;
        isHost = true;

        // Utilisation du serveur cloud gratuit de PeerJS
        peer = new Peer(currentLiveId, { host: '0.peerjs.com', port: 443, secure: true });
        peer.on('open', (id) => {
            console.log('Peer ID:', id);
            closeModal('modalStartLive');
            enterLiveRoom(session, localStream, true);
        });
        peer.on('call', (call) => {
            call.answer(localStream);
            call.on('stream', (stream) => {
                document.getElementById('remoteVideo').srcObject = stream;
            });
        });
        peer.on('error', (err) => { toast('Erreur PeerJS : ' + err.type, 'error'); });

        await notifyFollowers(session);
    } catch (err) {
        console.error('Erreur démarrage live:', err);
        if (err.name === 'NotAllowedError') toast('Autorise l\'accès à la caméra et au micro', 'warning');
        else toast('Erreur démarrage : ' + err.message, 'error');
        btn.disabled = false; btn.innerHTML = '<i class="fas fa-circle"></i> Go Live !';
    }
}

async function notifyFollowers(session) {
    const { data: followers } = await sb
        .from('supabaseAuthPrive_follows')
        .select('follower_hubisoccer_id')
        .eq('following_hubisoccer_id', currentProfile.hubisoccer_id)
        .limit(100);
    if (!followers || !followers.length) return;
    const notifs = followers.map(f => ({
        recipient_hubisoccer_id: f.follower_hubisoccer_id,
        type: 'live',
        title: 'Nouveau live',
        message: `${currentProfile.full_name || currentProfile.display_name} est en live : "${session.title}"`,
        data: { link: `live.html?room=${session.id}` }
    }));
    await sb.from('supabaseAuthPrive_notifications').insert(notifs);
}

async function joinLive(liveSession) {
    try {
        currentLiveId = liveSession.id;
        currentLiveHostId = liveSession.host_hubisoccer_id;
        isHost = false;

        peer = new Peer({ host: '0.peerjs.com', port: 443, secure: true });
        peer.on('open', () => {
            const call = peer.call(liveSession.id, null);
            call.on('stream', (stream) => {
                currentCall = call;
                enterLiveRoom(liveSession, stream, false);
            });
            call.on('close', () => { toast('Le live est terminé', 'info'); leaveLive(); });
        });
        peer.on('error', () => { toast('Impossible de rejoindre ce live', 'error'); });

        const newCount = (liveSession.viewers_count || 0) + 1;
        await sb.from('supabaseAuthPrive_live_sessions').update({
            viewers_count: newCount,
            max_viewers: Math.max(liveSession.max_viewers || 0, newCount)
        }).eq('id', liveSession.id);
    } catch (err) {
        toast('Erreur connexion au live : ' + err.message, 'error');
    }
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

    liveStartTime = Date.now();
    durationTimer = setInterval(updateDuration, 1000);
    viewersTimer = setInterval(refreshViewers, 10000);

    subscribeToChat(session.id);
    addSystemMessage(`${host ? 'Tu as démarré' : 'Tu as rejoint'} le live de ${hostName}. Bienvenue ! 👋`);
    toast(host ? '🔴 Tu es en live !' : 'Live rejoint !', host ? 'error' : 'success');
}

function updateDuration() {
    const elapsed = Math.floor((Date.now() - liveStartTime) / 1000);
    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    document.getElementById('liveDuration').textContent = `${m}:${s.toString().padStart(2, '0')}`;
}

async function refreshViewers() {
    if (!currentLiveId) return;
    const { data } = await sb.from('supabaseAuthPrive_live_sessions').select('viewers_count').eq('id', currentLiveId).single();
    if (data) document.getElementById('viewersCount').textContent = data.viewers_count || 0;
}

function subscribeToChat(liveId) {
    chatChannel = sb.channel(`live_chat_${liveId}`)
        .on('broadcast', { event: 'chat_message' }, (payload) => {
            if (payload.payload.user_id !== currentProfile.hubisoccer_id) {
                addChatMessage(payload.payload);
            }
        })
        .on('broadcast', { event: 'reaction' }, (payload) => {
            spawnFloatingEmoji(payload.payload.emoji);
        })
        .on('broadcast', { event: 'gift' }, (payload) => {
            addGiftMessage(payload.payload);
        })
        .on('broadcast', { event: 'strength' }, (payload) => {
            strengthCount = payload.payload.count || 0;
            document.getElementById('strengthCount').textContent = strengthCount;
        })
        .subscribe();
}

async function sendChatMessage() {
    const input = document.getElementById('liveChatInput');
    const content = input.value.trim();
    if (!content) return;
    input.value = '';

    const msg = {
        user_id: currentProfile.hubisoccer_id,
        author: currentProfile.full_name || currentProfile.display_name || 'Utilisateur',
        avatar: currentProfile.avatar_url,
        text: content,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    addChatMessage(msg, true);
    await chatChannel?.send({ type: 'broadcast', event: 'chat_message', payload: msg });
    await sb.from('supabaseAuthPrive_live_chat_messages').insert({
        live_session_id: currentLiveId,
        user_hubisoccer_id: currentProfile.hubisoccer_id,
        content
    });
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
    div.innerHTML = `<div class="chat-msg-bubble">🎁 <strong>${escapeHtml(payload.author)}</strong> a envoyé ${escapeHtml(payload.emoji)} ${escapeHtml(payload.giftName)} (${escapeHtml(payload.price)} HubiCoins) !</div>`;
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
        toast('Caméra retournée', 'info');
    } catch (err) {
        toast('Impossible de retourner la caméra', 'error');
    }
}

async function stopLive() {
    if (!confirm('Terminer ton live ?')) return;
    await sb.from('supabaseAuthPrive_live_sessions').update({
        is_active: false,
        ended_at: new Date().toISOString(),
        duration_seconds: Math.floor((Date.now() - liveStartTime) / 1000)
    }).eq('id', currentLiveId);
    addSystemMessage('Le live est terminé. Merci à tous ! 👋');
    setTimeout(leaveLive, 2000);
}

function leaveLive() {
    clearInterval(durationTimer);
    clearInterval(viewersTimer);
    localStream?.getTracks().forEach(t => t.stop());
    currentCall?.close();
    peer?.destroy();
    chatChannel?.unsubscribe();

    if (!isHost && currentLiveId) {
        sb.from('supabaseAuthPrive_live_sessions').select('viewers_count').eq('id', currentLiveId).single().then(({ data }) => {
            if (data) sb.from('supabaseAuthPrive_live_sessions').update({ viewers_count: Math.max(0, (data.viewers_count || 1) - 1) }).eq('id', currentLiveId);
        });
    }

    document.getElementById('liveRoomView').style.display = 'none';
    document.getElementById('livesListView').style.display = 'block';
    currentLiveId = null; isHost = false; peer = null; localStream = null;
    loadLives();
    toast('Live quitté', 'info');
}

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

// Solde affiché dans la fenêtre des cadeaux
async function loadMyBalance() {
    try {
        const { data } = await sb.from('supabaseAuthPrive_hubis_wallets')
            .select('balance')
            .eq('user_hubisoccer_id', currentProfile.hubisoccer_id)
            .maybeSingle();
        const bal = data?.balance || 0;
        const el = document.getElementById('userBalance');
        if (el) el.textContent = `${bal} HubiCoins`;
        return bal;
    } catch (e) {
        return 0;
    }
}

async function sendGift(gift) {
    // Le cadeau était purement décoratif : rien n'était débité ni crédité.
    if (!currentLiveHostId || currentLiveHostId === currentProfile.hubisoccer_id) {
        toast('Vous ne pouvez pas vous offrir un cadeau', 'warning');
        return;
    }

    const balance = await loadMyBalance();
    if (balance < gift.price) {
        toast(`Solde insuffisant : ${gift.price} 🪙 requis, vous avez ${balance} 🪙`, 'error');
        return;
    }

    try {
        // Débit conditionnel : n'aboutit que si le solde n'a pas changé entre-temps
        const { data: debited } = await sb.from('supabaseAuthPrive_hubis_wallets')
            .update({ balance: balance - gift.price })
            .eq('user_hubisoccer_id', currentProfile.hubisoccer_id)
            .eq('balance', balance)
            .select('balance');

        if (!debited || debited.length === 0) {
            toast('Votre solde a changé, veuillez réessayer', 'warning');
            return;
        }

        // Crédit de l'hôte du live
        const { data: hostWallet } = await sb.from('supabaseAuthPrive_hubis_wallets')
            .select('balance')
            .eq('user_hubisoccer_id', currentLiveHostId)
            .maybeSingle();
        await sb.from('supabaseAuthPrive_hubis_wallets').upsert(
            { user_hubisoccer_id: currentLiveHostId, balance: (hostWallet?.balance || 0) + gift.price },
            { onConflict: 'user_hubisoccer_id' }
        );

        // Trace de la transaction
        await sb.from('supabaseAuthPrive_hubis_transactions').insert({
            sender_hubisoccer_id: currentProfile.hubisoccer_id,
            receiver_hubisoccer_id: currentLiveHostId,
            amount: gift.price,
            type: 'live_gift',
            reference_id: currentLiveId,
            message: gift.name
        });

        await sb.from('supabaseAuthPrive_live_gifts').insert({
            live_session_id: currentLiveId,
            sender_hubisoccer_id: currentProfile.hubisoccer_id,
            gift_type: gift.id,
            gift_price: gift.price,
            emoji: gift.emoji
        });

        await sb.from('supabaseAuthPrive_notifications').insert({
            recipient_hubisoccer_id: currentLiveHostId,
            type: 'coins_received',
            title: 'Cadeau reçu',
            message: `${currentProfile.full_name || currentProfile.display_name} vous a offert ${gift.emoji} ${gift.name} (${gift.price} 🪙)`,
            data: { link: `live.html?room=${currentLiveId}` }
        });

        closeModal('modalGifts');
        spawnFloatingEmoji(gift.emoji);
        const msg = {
            author: currentProfile.full_name || currentProfile.display_name,
            avatar: currentProfile.avatar_url,
            emoji: gift.emoji,
            giftName: gift.name,
            price: gift.price
        };
        addGiftMessage(msg);
        await chatChannel?.send({ type: 'broadcast', event: 'gift', payload: msg });
        await loadMyBalance();
        toast(`${gift.emoji} Cadeau envoyé !`, 'success');
    } catch (err) {
        toast('Erreur : ' + err.message, 'error');
    }
}
window.sendGift = sendGift;

function buildGiftsGrid() {
    const grid = document.getElementById('giftsGrid');
    grid.innerHTML = GIFTS.map(g => `
        <div class="gift-item" onclick="sendGift(${JSON.stringify(g).replace(/"/g, '&quot;')})">
            <div class="gift-emoji">${escapeHtml(g.emoji)}</div>
            <div class="gift-name">${escapeHtml(g.name)}</div>
            <div class="gift-price">${escapeHtml(g.price)} 🪙</div>
        </div>
    `).join('');
}

async function init() {
    setLoader(true, 'Chargement du profil...');
    const sessionOk = await initSessionAndProfile();
    if (!sessionOk) return;

    await loadLives();
    buildGiftsGrid();
    setLoader(false);

    const params = new URLSearchParams(window.location.search);
    const roomId = params.get('room');
    if (roomId) {
        const { data } = await HubJointure.avecFilet(sb, {
            requete: () => sb.from('supabaseAuthPrive_live_sessions')
                .select('*, host:supabaseAuthPrive_profiles!host_hubisoccer_id(full_name, display_name, avatar_url, role_code)')
                .eq('id', roomId).eq('is_active', true).maybeSingle(),
            requeteSansJointure: () => sb.from('supabaseAuthPrive_live_sessions')
                .select('*')
                .eq('id', roomId).eq('is_active', true).maybeSingle(),
            liens: [HubJointure.profil('host', 'host_hubisoccer_id',
                                       'hubisoccer_id, full_name, display_name, avatar_url, role_code')]
        });
        if (data) joinLive(data);
        else toast('Ce live est terminé ou introuvable', 'warning');
    }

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
    document.getElementById('openGiftBtn').addEventListener('click', () => { loadMyBalance(); openModal('modalGifts'); });
    document.getElementById('shareBtn').addEventListener('click', shareLive);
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

    window.addEventListener('beforeunload', () => {
        if (currentLiveId && isHost) {
            sb.from('supabaseAuthPrive_live_sessions').update({ is_active: false, ended_at: new Date().toISOString() }).eq('id', currentLiveId);
        }
        localStream?.getTracks().forEach(t => t.stop());
        peer?.destroy();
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
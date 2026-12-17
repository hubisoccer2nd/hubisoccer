// ============================================================
//  HUBISOCCER — STORIES-VIEW.JS (VISIONNEUSE) – VERSION FINALE
//  - Tous les boutons fonctionnent (y compris sur vidéo)
//  - Navigation par flèches, swipe, appui long
//  - Réponses texte, audio, média, HubiCoins, réactions
//  - Options (vues, télécharger, supprimer, masquer, signaler)
//  - Démarrage sur la story demandée
// ============================================================

'use strict';

// sb, currentUser, currentProfile sont déjà définis dans session.js

// ========== DEBUT : VARIABLES GLOBALES ==========
let storyGroups = [];
let activeGroupIdx = 0;
let activeStoryIdx = 0;
let isPaused = false;
let isMuted = true;                     // 🔥 Son coupé par défaut (meilleure UX mobile)
let storyTimer = null;
let storyStartTime = null;
let groupStartTime = null;
const MAX_GROUP_DURATION = 10 * 60 * 1000;
let currentStoryDuration = 10000;
let currentOptionsStory = null;
let pendingMediaReplyFile = null;
let pendingMediaReplyType = null;
let selectedCoinsAmount = 0;
let mediaRecorder = null;
let audioChunks = [];
let recInterval = null;
let recSeconds = 0;
let pendingAudioBlob = null;
let touchStartX = 0;
let touchStartY = 0;
let touchStartTime = 0;
let longPressTimer = null;
// ========== FIN : VARIABLES GLOBALES ==========

// ========== DEBUT : SESSION ET AVATAR ==========
async function initSessionAndProfile() {
    try {
        const auth = await requireAuth();
        if (!auth) return false;

        if (!currentProfile || !currentProfile.hubisoccer_id) {
            toast('Erreur de profil. Veuillez vous reconnecter.', 'error');
            window.location.href = 'feed-setup.html';
            return false;
        }

        const { data: comm } = await sb
            .from('supabaseAuthPrive_communities')
            .select('id')
            .eq('hubisoccer_id', currentProfile.hubisoccer_id)
            .maybeSingle();

        if (!comm) {
            toast('Vous devez créer votre communauté pour accéder aux stories', 'warning');
            window.location.href = 'feed-setup.html';
            return false;
        }

        updateAvatarDisplay(
            currentProfile.avatar_url,
            currentProfile.full_name || currentProfile.display_name,
            'svReplyAvatar',
            'svReplyAvatarInitials'
        );
        return true;
    } catch (err) {
        toast('Erreur de session : ' + err.message, 'error');
        return false;
    }
}

function updateAvatarDisplay(avatarUrl, fullName, imgId, initialsId) {
    const img = document.getElementById(imgId);
    const initials = document.getElementById(initialsId);
    if (!img || !initials) return;

    const text = getInitials(fullName);

    if (avatarUrl && avatarUrl !== '') {
        img.src = avatarUrl;
        img.style.display = 'block';
        initials.style.display = 'none';
    } else {
        img.style.display = 'none';
        initials.style.display = 'flex';
        initials.textContent = text;
    }
}
// ========== FIN : SESSION ET AVATAR ==========

// ========== DEBUT : CHARGEMENT DES STORIES DEPUIS L'URL ==========
function getParamsFromUrl() {
    const params = new URLSearchParams(window.location.search);
    return {
        userId: params.get('user'),
        storyId: params.get('story')
    };
}

async function loadTargetStories(userId, storyId) {
    try {
        const maintenant = new Date().toISOString();
        const { data: stories, error } = await HubJointure.avecFilet(sb, {
            requete: () => sb
                .from('supabaseAuthPrive_stories')
                .select('*, author:supabaseAuthPrive_profiles!user_hubisoccer_id(hubisoccer_id, full_name, display_name, avatar_url, feed_id, role_code)')
                .eq('user_hubisoccer_id', userId)
                .gt('expires_at', maintenant)
                .order('created_at', { ascending: true }),
            requeteSansJointure: () => sb
                .from('supabaseAuthPrive_stories')
                .select('*')
                .eq('user_hubisoccer_id', userId)
                .gt('expires_at', maintenant)
                .order('created_at', { ascending: true }),
            liens: [HubJointure.profil('author', 'user_hubisoccer_id', 'hubisoccer_id, full_name, display_name, avatar_url, feed_id, role_code')]
        });

        if (error || !stories || stories.length === 0) {
            toast('Aucune story disponible', 'error');
            window.location.href = 'stories.html';
            return false;
        }

        const group = {
            profile: stories[0].author,
            stories: stories,
            userId: userId
        };
        storyGroups = [group];

        // 🔥 CORRECTION : démarrer sur la story demandée (C2/C3)
        const startIdx = stories.findIndex(s => s.id === storyId);
        activeStoryIdx = startIdx >= 0 ? startIdx : 0;
        activeGroupIdx = 0;

        return true;
    } catch (err) {
        toast('Erreur chargement : ' + err.message, 'error');
        window.location.href = 'stories.html';
        return false;
    }
}
// ========== FIN : CHARGEMENT ==========

// ========== DEBUT : RENDU DE LA STORY COURANTE ==========
function renderCurrentStory() {
    const group = storyGroups[activeGroupIdx];
    if (!group) {
        closeViewer();
        return;
    }

    if (groupStartTime && Date.now() - groupStartTime >= MAX_GROUP_DURATION) {
        toast('Limite de 10 minutes atteinte', 'info');
        closeViewer();
        return;
    }

    const story = group.stories[activeStoryIdx];
    if (!story) {
        closeViewer();
        return;
    }

    clearStoryTimer();
    buildProgressBars(group.stories.length);

    const p = group.profile || {};
    const name = p.full_name || p.display_name || 'Utilisateur';
    updateAvatarDisplay(p.avatar_url, name, 'svAuthorAvatar', 'svAuthorAvatarInitials');

    document.getElementById('svAuthorName').textContent = name;
    document.getElementById('svAuthorTime').textContent = timeSince(story.created_at);
    document.getElementById('svAuthorHandle').textContent = p.feed_id ? '@' + p.feed_id : '';
    document.getElementById('svOptionsBtn').style.display = 'flex';
    currentOptionsStory = story;

    const captionEl = document.getElementById('svCaption');
    if (story.caption) {
        captionEl.textContent = story.caption;
        captionEl.style.display = 'block';
    } else {
        captionEl.style.display = 'none';
    }

    const mediaArea = document.getElementById('svMediaArea');
    const mediaLoader = document.getElementById('svMediaLoader');
    mediaLoader.style.display = 'flex';
    while (mediaArea.children.length > 1) {
        mediaArea.removeChild(mediaArea.lastChild);
    }

    currentStoryDuration = Math.min(3600, Math.max(5, story.duration || 10)) * 1000;

    if (story.media_type === 'video') {
        const vid = document.createElement('video');
        vid.className = 'sv-story-video';
        vid.src = story.media_url;
        vid.autoplay = true;
        vid.playsInline = true;
        vid.muted = isMuted;
        vid.loop = false;
        vid.setAttribute('playsinline', '');
        vid.setAttribute('webkit-playsinline', '');
        vid.onloadeddata = () => {
            mediaLoader.style.display = 'none';
            const videoDuration = vid.duration * 1000;
            startStoryTimer(Math.min(currentStoryDuration, videoDuration || currentStoryDuration));
        };
        vid.onerror = () => {
            mediaLoader.style.display = 'none';
            startStoryTimer(currentStoryDuration);
        };
        mediaArea.appendChild(vid);
        document.getElementById('svMuteBtn').style.display = 'flex';
        updateMuteIcon();
    } else if (story.media_type === 'text') {
        const div = document.createElement('div');
        div.className = 'sv-story-text-card';
        div.style.background = story.text_bg || 'linear-gradient(135deg,#551B8C,#3d1266)';
        div.textContent = story.text_content || '';
        mediaArea.appendChild(div);
        mediaLoader.style.display = 'none';
        document.getElementById('svMuteBtn').style.display = 'none';
        startStoryTimer(currentStoryDuration);
    } else {
        const img = document.createElement('img');
        img.className = 'sv-story-img';
        img.src = story.media_url;
        img.alt = '';
        img.onload = () => {
            mediaLoader.style.display = 'none';
            startStoryTimer(currentStoryDuration);
        };
        img.onerror = () => {
            mediaLoader.style.display = 'none';
            startStoryTimer(currentStoryDuration);
        };
        mediaArea.appendChild(img);
        document.getElementById('svMuteBtn').style.display = 'none';
    }

    markStoryViewed(story.id);
}

function buildProgressBars(count) {
    const container = document.getElementById('svProgressBars');
    container.innerHTML = Array.from({ length: count }, (_, i) => `
        <div class="sv-prog-bar" data-bar-idx="${i}" onclick="jumpToStory(${i})">
            <div class="sv-prog-fill" id="progFill_${i}" style="width:${i < activeStoryIdx ? '100%' : '0%'}"></div>
        </div>
    `).join('');
}

function startStoryTimer(duration) {
    clearStoryTimer();
    isPaused = false;
    storyStartTime = Date.now();

    const fill = document.getElementById(`progFill_${activeStoryIdx}`);
    if (fill) {
        fill.style.transition = `width ${duration}ms linear`;
        setTimeout(() => { if (fill) fill.style.width = '100%'; }, 30);
    }

    storyTimer = setTimeout(() => goToNextStory(), duration);
}

function clearStoryTimer() {
    if (storyTimer) {
        clearTimeout(storyTimer);
        storyTimer = null;
    }
}
// ========== FIN : RENDU ==========

// ========== DEBUT : NAVIGATION ==========
function goToNextStory() {
    const group = storyGroups[activeGroupIdx];
    if (!group) {
        closeViewer();
        return;
    }
    if (activeStoryIdx < group.stories.length - 1) {
        activeStoryIdx++;
        renderCurrentStory();
    } else {
        closeViewer();
    }
}

function goToPrevStory() {
    if (activeStoryIdx > 0) {
        activeStoryIdx--;
        renderCurrentStory();
    }
}

function jumpToStory(idx) {
    const group = storyGroups[activeGroupIdx];
    if (!group || idx < 0 || idx >= group.stories.length) return;
    activeStoryIdx = idx;
    renderCurrentStory();
}
window.jumpToStory = jumpToStory;

function closeViewer() {
    clearStoryTimer();
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
    }
    document.querySelectorAll('.sv-story-video').forEach(v => { v.pause(); v.src = ''; });
    window.location.href = 'stories.html';
}
// ========== FIN : NAVIGATION ==========

// ========== DEBUT : PAUSE / REPRISE ==========
function pauseStory() {
    if (isPaused) return;
    isPaused = true;
    clearStoryTimer();
    const vid = document.querySelector('.sv-story-video');
    if (vid) vid.pause();
    const fill = document.getElementById(`progFill_${activeStoryIdx}`);
    if (fill) {
        const elapsed = Date.now() - (storyStartTime || Date.now());
        const pct = Math.min(100, (elapsed / currentStoryDuration) * 100);
        fill.style.transition = 'none';
        fill.style.width = pct + '%';
    }
    document.getElementById('svPausePlayIcon').className = 'fas fa-play';
}

function resumeStory() {
    if (!isPaused) return;
    isPaused = false;
    const elapsed = storyStartTime ? Date.now() - storyStartTime : 0;
    const remaining = Math.max(500, currentStoryDuration - elapsed);
    const vid = document.querySelector('.sv-story-video');
    if (vid) vid.play();
    const fill = document.getElementById(`progFill_${activeStoryIdx}`);
    if (fill) {
        fill.style.transition = `width ${remaining}ms linear`;
        setTimeout(() => { if (fill) fill.style.width = '100%'; }, 30);
    }
    storyTimer = setTimeout(() => goToNextStory(), remaining);
    document.getElementById('svPausePlayIcon').className = 'fas fa-pause';
}

function togglePause() {
    if (isPaused) {
        resumeStory();
    } else {
        pauseStory();
    }
}
// ========== FIN : PAUSE/REPRISE ==========

// ========== DEBUT : GESTES TACTILES (IGNORE LES BOUTONS) ==========
function shouldIgnoreTouchTarget(element) {
    return element.closest('button, a, input, select, textarea, .sv-prog-bar, .sv-option-btn, .sv-close-btn, .sv-mute-btn, .sv-quick-btn, .sv-reply-send-btn, .sv-rec-cancel, .sv-rec-stop, .coins-preset, .c-modal-close, .btn-primary, .btn-ghost, .btn-danger, .btn-gold, .story-option-item, .story-react-grid span') !== null;
}

function setupSwipeGestures() {
    const viewer = document.getElementById('storyViewerPage');
    viewer.addEventListener('touchstart', onTouchStart, { passive: false });
    viewer.addEventListener('touchmove', onTouchMove, { passive: false });
    viewer.addEventListener('touchend', onTouchEnd, { passive: false });
}

function onTouchStart(e) {
    if (shouldIgnoreTouchTarget(e.target)) return;
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchStartTime = Date.now();
    longPressTimer = setTimeout(() => {
        togglePause();
        showPauseOverlay(isPaused);
    }, 300);
}

function onTouchMove(e) {
    if (shouldIgnoreTouchTarget(e.target)) return;
    clearTimeout(longPressTimer);
    const dy = e.touches[0].clientY - touchStartY;
    if (dy > 80 && Math.abs(e.touches[0].clientX - touchStartX) < 60) {
        document.getElementById('storyViewerPage').style.transform = `translateY(${dy}px)`;
        document.getElementById('storyViewerPage').style.opacity = `${1 - dy / 300}`;
    }
}

function onTouchEnd(e) {
    if (shouldIgnoreTouchTarget(e.target)) return;
    clearTimeout(longPressTimer);
    showPauseOverlay(false);
    document.getElementById('storyViewerPage').style.transform = '';
    document.getElementById('storyViewerPage').style.opacity = '';

    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    const dt = Date.now() - touchStartTime;

    if (Math.abs(dx) > 60 && Math.abs(dy) < 40 && dt < 400) {
        if (dx < 0) goToNextStory();
        else goToPrevStory();
        return;
    }

    if (dy > 100 && Math.abs(dx) < 60) {
        closeViewer();
        return;
    }
}

function showPauseOverlay(show) {
    let el = document.querySelector('.sv-pause-overlay');
    if (!el) {
        el = document.createElement('div');
        el.className = 'sv-pause-overlay';
        el.innerHTML = '<div class="sv-pause-icon"><i class="fas fa-pause"></i></div>';
        document.getElementById('storyViewerPage').appendChild(el);
    }
    el.classList.toggle('visible', show);
}
// ========== FIN : GESTES ==========

// ========== DEBUT : MUTE ==========
function toggleMute() {
    isMuted = !isMuted;
    const vid = document.querySelector('.sv-story-video');
    if (vid) vid.muted = isMuted;
    updateMuteIcon();
}

function updateMuteIcon() {
    document.getElementById('svMuteIcon').className = isMuted ? 'fas fa-volume-mute' : 'fas fa-volume-up';
}
// ========== FIN : MUTE ==========

// ========== DEBUT : MARQUAGE DES VUES ==========
async function markStoryViewed(storyId) {
    if (!currentProfile || !currentProfile.hubisoccer_id) return;
    try {
        await sb.from('supabaseAuthPrive_story_views').upsert({
            story_id: storyId,
            viewer_hubisoccer_id: currentProfile.hubisoccer_id,
            viewed_at: new Date().toISOString()
        }, { onConflict: 'story_id, viewer_hubisoccer_id' });
    } catch (err) {
        // silencieux
    }
}
// ========== FIN : MARQUAGE ==========

// ========== DEBUT : RÉPONSES TEXTE ==========
let envoiTexteEnCours = false;   // évite l'envoi en double (Entrée + clic)
async function sendTextReply() {
    if (envoiTexteEnCours) return;
    const input = document.getElementById('svReplyInput');
    const text = input.value.trim();
    if (!text) return;

    const story = storyGroups[activeGroupIdx]?.stories[activeStoryIdx];
    if (!story) return;

    envoiTexteEnCours = true;
    input.disabled = true;
    try {
        await sendStoryReplyMessage(story.user_hubisoccer_id, text, null, null);
        input.value = '';                       // vidé seulement une fois la réponse réellement partie
        toast('Réponse envoyée ✅', 'success');
    } catch (err) {
        // Le texte reste dans le champ : rien n'est perdu, on peut réessayer.
        toast('Réponse non envoyée — ' + describeDbError(err) + '. Ton texte est conservé, réessaie.', 'error');
    } finally {
        envoiTexteEnCours = false;
        input.disabled = false;
    }
}
// ========== FIN : RÉPONSES TEXTE ==========

// ========== DEBUT : AUDIO ==========
async function startAudioRecorder() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        recSeconds = 0;

        mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
        mediaRecorder.onstop = async () => {
            pendingAudioBlob = new Blob(audioChunks, { type: 'audio/webm' });
            stream.getTracks().forEach(t => t.stop());
            await uploadAndSendAudioReply();
        };

        mediaRecorder.start();
        document.getElementById('svAudioRecorder').style.display = 'flex';
        document.getElementById('svReplyRow').style.display = 'none';

        recInterval = setInterval(() => {
            recSeconds++;
            const m = Math.floor(recSeconds / 60);
            const s = recSeconds % 60;
            document.getElementById('svRecTime').textContent = `${m}:${s.toString().padStart(2, '0')}`;
            if (recSeconds >= 300) stopAudioRecorder();
        }, 1000);
    } catch (err) {
        toast('Micro non disponible', 'warning');
    }
}

function stopAudioRecorder() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
    }
    clearInterval(recInterval);
    document.getElementById('svAudioRecorder').style.display = 'none';
    document.getElementById('svReplyRow').style.display = 'flex';
}

function cancelAudioRecorder() {
    pendingAudioBlob = null;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.ondataavailable = null;
        mediaRecorder.stop();
    }
    clearInterval(recInterval);
    document.getElementById('svAudioRecorder').style.display = 'none';
    document.getElementById('svReplyRow').style.display = 'flex';
    toast('Enregistrement annulé', 'info');
}

async function uploadAndSendAudioReply() {
    if (!pendingAudioBlob) return;

    const story = storyGroups[activeGroupIdx]?.stories[activeStoryIdx];
    if (!story) return;

    try {
        const fileName = `story_reply_audio/${currentProfile.hubisoccer_id}_${Date.now()}.webm`;
        const { error } = await sb.storage.from('post_media').upload(fileName, pendingAudioBlob);
        if (error) throw error;

        const { data } = sb.storage.from('post_media').getPublicUrl(fileName);
        await sendStoryReplyMessage(story.user_hubisoccer_id, '🎤 Message vocal', data.publicUrl, 'audio');
        toast('Message vocal envoyé ✅', 'success');
    } catch (err) {
        toast('Message vocal non envoyé — ' + describeDbError(err), 'error');
    }
    pendingAudioBlob = null;
}
// ========== FIN : AUDIO ==========

// ========== DEBUT : RÉPONSES MÉDIA ==========
function openMediaReply(type) {
    pendingMediaReplyType = type;

    document.getElementById('mediaReplyTitle').textContent = type === 'photo' ? 'Répondre par photo' : 'Répondre par vidéo';
    document.getElementById('mediaReplyIcon').className = type === 'photo' ? 'fas fa-camera' : 'fas fa-video';
    document.getElementById('mediaReplyHint').textContent = `Clique pour choisir une ${type === 'photo' ? 'photo' : 'vidéo'}`;
    document.getElementById('mediaReplyInput').accept = type === 'photo' ? 'image/*' : 'video/*';

    document.getElementById('mediaReplyPreview').innerHTML = `
        <div class="media-reply-drop" id="mediaReplyDrop">
            <i class="fas ${type === 'photo' ? 'fa-camera' : 'fa-video'}" style="font-size:2rem;color:var(--gray)"></i>
            <p>Clique pour choisir une ${type === 'photo' ? 'photo' : 'vidéo'}</p>
            <input type="file" id="mediaReplyInput" accept="${type === 'photo' ? 'image/*' : 'video/*'}" style="display:none">
        </div>
    `;

    const drop = document.getElementById('mediaReplyDrop');
    const inp = document.getElementById('mediaReplyInput');
    drop.addEventListener('click', () => inp.click());
    inp.addEventListener('change', e => {
        const f = e.target.files[0];
        if (!f) return;
        pendingMediaReplyFile = f;
        const url = URL.createObjectURL(f);
        const isVid = f.type.startsWith('video/');
        document.getElementById('mediaReplyPreview').innerHTML = isVid
            ? `<video src="${url}" controls style="width:100%;max-height:200px;border-radius:8px"></video>`
            : `<img src="${url}" style="width:100%;max-height:200px;object-fit:cover;border-radius:8px">`;
    });

    openModal('modalMediaReply');
}

async function sendMediaReply() {
    if (!pendingMediaReplyFile) {
        toast('Sélectionne un fichier', 'warning');
        return;
    }

    const story = storyGroups[activeGroupIdx]?.stories[activeStoryIdx];
    if (!story) return;

    const btn = document.getElementById('sendMediaReplyBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    try {
        const ext = pendingMediaReplyFile.name.split('.').pop();
        const path = `story_replies/${currentProfile.hubisoccer_id}_${Date.now()}.${ext}`;
        const { error } = await sb.storage.from('post_media').upload(path, pendingMediaReplyFile);
        if (error) throw error;

        const { data } = sb.storage.from('post_media').getPublicUrl(path);
        const caption = document.getElementById('mediaReplyCaption').value.trim();
        const mediaType = pendingMediaReplyFile.type.startsWith('video/') ? 'video' : 'image';

        await sendStoryReplyMessage(
            story.user_hubisoccer_id,
            caption || `📷 ${mediaType === 'video' ? 'Vidéo' : 'Photo'}`,
            data.publicUrl,
            mediaType
        );

        closeModal('modalMediaReply');
        toast('Réponse envoyée ✅', 'success');
        pendingMediaReplyFile = null;
        document.getElementById('mediaReplyCaption').value = '';
    } catch (err) {
        // La fenêtre reste ouverte avec le fichier choisi : on peut réessayer.
        toast('Réponse non envoyée — ' + describeDbError(err), 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-paper-plane"></i> Envoyer';
    }
}
// ========== FIN : MÉDIA ==========

// ========== DEBUT : MESSAGERIE ==========
// Envoie la réponse dans la messagerie de l'auteur de la story. Renvoie l'identifiant de la
// conversation. En cas d'échec à n'importe quelle étape, LÈVE une erreur : l'appelant l'affiche
// et garde le texte de l'utilisateur (avant, l'erreur était avalée et « Réponse envoyée » s'affichait
// même quand rien n'était parti).
async function sendStoryReplyMessage(recipientId, content, mediaUrl, mediaType) {
    const myId = currentProfile.hubisoccer_id;

    // 1. Une conversation directe existe-t-elle déjà avec cette personne ?
    const { data: mesParts, error: errMes } = await sb
        .from('supabaseAuthPrive_conversation_participants')
        .select('conversation_id')
        .eq('user_hubisoccer_id', myId);
    if (errMes) throw errMes;
    const mesConvs = (mesParts || []).map(p => p.conversation_id);

    let convId = null;
    if (mesConvs.length) {
        const { data: communes, error: errCom } = await sb
            .from('supabaseAuthPrive_conversation_participants')
            .select('conversation_id')
            .eq('user_hubisoccer_id', recipientId)
            .in('conversation_id', mesConvs);
        if (errCom) throw errCom;
        const candidates = (communes || []).map(c => c.conversation_id);
        if (candidates.length) {
            const { data: directes, error: errDir } = await sb
                .from('supabaseAuthPrive_conversations')
                .select('id')
                .in('id', candidates)
                .or('is_group.is.null,is_group.eq.false')
                .order('updated_at', { ascending: false })
                .limit(1);
            if (errDir) throw errDir;
            if (directes && directes.length) convId = directes[0].id;
        }
    }

    // 2. Sinon on en crée une, avec les deux participants.
    if (!convId) {
        const { data: newConv, error: errConv } = await sb
            .from('supabaseAuthPrive_conversations')
            .insert({ is_group: false })
            .select()
            .single();
        if (errConv) throw errConv;
        if (!newConv) throw new Error('la conversation n\'a pas pu être créée');
        convId = newConv.id;
        const { error: errPart } = await sb.from('supabaseAuthPrive_conversation_participants').insert([
            { conversation_id: convId, user_hubisoccer_id: myId },
            { conversation_id: convId, user_hubisoccer_id: recipientId }
        ]);
        if (errPart) throw errPart;
    }

    // 3. Le message.
    const { error: errMsg } = await sb.from('supabaseAuthPrive_messages').insert({
        conversation_id: convId,
        user_hubisoccer_id: myId,
        content: content || null,
        media_url: mediaUrl || null,
        media_type: mediaType || null,
        deleted_for: [],
        reactions: {},
        edited: false,
        pinned: false
    });
    if (errMsg) throw errMsg;

    // 4. Remonter la conversation dans la liste : le message est parti, un échec ici n'est pas bloquant.
    const { error: errUp } = await sb.from('supabaseAuthPrive_conversations')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', convId);
    if (errUp) console.warn('[stories] conversation non remontée :', errUp.message);

    return convId;
}
// ========== FIN : MESSAGERIE ==========

// ========== DEBUT : HUBICOINS ==========
// Les pourboires passent par le serveur : il vérifie la story, le solde et les portefeuilles,
// débite le membre, crédite l'auteur (sa part) et écrit l'historique en une seule opération.
function formatCoins(amount, currency) {
    const cur = String(currency || 'XOF').toUpperCase();
    const n = Number(amount) || 0;
    if (cur !== 'EUR' && cur !== 'XOF' && cur !== 'XAF') {
        try { return n.toLocaleString('fr-FR', { style: 'currency', currency: cur, minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
        catch (e) { return `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} ${cur}`; }
    }
    const txt = n.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: cur === 'EUR' ? 2 : 0 });
    return cur === 'EUR' ? `${txt} €` : `${txt} F CFA`;
}

async function loadCoinsBalance() {
    const el = document.getElementById('coinsBalance');
    try {
        const { data, error } = await sb.rpc('live_gifts_info');
        if (error || !data) throw error || new Error('indisponible');
        el.textContent = data.has_wallet ? formatCoins(data.balance, data.currency) : 'aucun portefeuille HubIS';
    } catch {
        el.textContent = '—';
    }
}

async function sendHubiCoins() {
    const amount = selectedCoinsAmount || parseInt(document.getElementById('coinsCustomAmount').value || '0');
    const message = document.getElementById('coinsMessage').value.trim();

    if (!amount || amount <= 0) {
        toast('Indique un montant', 'warning');
        return;
    }

    const story = storyGroups[activeGroupIdx]?.stories[activeStoryIdx];
    if (!story || story.user_hubisoccer_id === currentProfile.hubisoccer_id) {
        toast('Impossible', 'warning');
        return;
    }

    const btn = document.getElementById('confirmSendCoinsBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    try {
        const { data, error } = await sb.rpc('send_story_tip', { p_story_id: story.id, p_amount: amount, p_message: message || null });
        if (error) throw error;
        if (!data || data.ok !== true) throw new Error('Envoi refusé');

        closeModal('modalSendCoins');
        toast(`${formatCoins(amount, 'XOF')} envoyés !`, 'success');
        document.getElementById('coinsCustomAmount').value = '';
        document.getElementById('coinsMessage').value = '';
        selectedCoinsAmount = 0;
        document.querySelectorAll('.coins-preset').forEach(b => b.classList.remove('selected'));
        loadCoinsBalance();
    } catch (err) {
        toast(err.message || 'Envoi impossible', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-paper-plane"></i> Envoyer';
    }
}
// ========== FIN : HUBICOINS ==========

// ========== DEBUT : RÉACTIONS ==========
async function sendStoryReaction(emoji) {
    const story = storyGroups[activeGroupIdx]?.stories[activeStoryIdx];
    if (!story) return;

    closeModal('modalStoryReact');

    try {
        const { data: existing, error: errEx } = await sb
            .from('supabaseAuthPrive_story_reactions')
            .select('id, emoji')
            .eq('story_id', story.id)
            .eq('user_hubisoccer_id', currentProfile.hubisoccer_id)
            .maybeSingle();
        if (errEx) throw errEx;

        let res, retiree = false;
        if (existing) {
            if (existing.emoji === emoji) {
                retiree = true;
                res = await sb.from('supabaseAuthPrive_story_reactions').delete().eq('id', existing.id);
            } else {
                res = await sb.from('supabaseAuthPrive_story_reactions').update({ emoji }).eq('id', existing.id);
            }
        } else {
            res = await sb.from('supabaseAuthPrive_story_reactions').insert({
                story_id: story.id,
                user_hubisoccer_id: currentProfile.hubisoccer_id,
                emoji
            });
        }
        if (res.error) throw res.error;

        toast(retiree ? `${emoji} retirée` : `${emoji} Réaction !`, 'success');
    } catch (err) {
        toast('Réaction non enregistrée — ' + describeDbError(err), 'error');
    }
}
// ========== FIN : RÉACTIONS ==========

// ========== DEBUT : OPTIONS ==========
function openSvOptions() {
    const story = storyGroups[activeGroupIdx]?.stories[activeStoryIdx];
    if (!story) return;

    currentOptionsStory = story;

    const isOwn = story.user_hubisoccer_id === currentProfile.hubisoccer_id;
    document.getElementById('optionsModalTitle').textContent = isOwn ? 'Options de ma story' : 'Options';

    document.getElementById('optionsModalBody').innerHTML = isOwn
        ? `
            <button class="story-option-item" id="viewStoryViewsBtn"><i class="fas fa-eye"></i> Voir les vues</button>
            <button class="story-option-item" id="downloadStoryBtn"><i class="fas fa-download"></i> Télécharger</button>
            <button class="story-option-item" id="hideStoryBtn"><i class="fas fa-eye-slash"></i> Masquer...</button>
            <hr><button class="story-option-item danger" id="deleteStoryBtn"><i class="fas fa-trash-alt"></i> Supprimer</button>
        `
        : `
            <button class="story-option-item" id="muteAuthorBtn"><i class="fas fa-bell-slash"></i> Masquer les stories</button>
            <button class="story-option-item danger" id="reportStoryBtn"><i class="fas fa-flag"></i> Signaler</button>
        `;

    if (isOwn) {
        document.getElementById('viewStoryViewsBtn').addEventListener('click', showStoryViewers);
        document.getElementById('downloadStoryBtn').addEventListener('click', downloadCurrentStory);
        document.getElementById('hideStoryBtn').addEventListener('click', hideCurrentStory);
        document.getElementById('deleteStoryBtn').addEventListener('click', () => {
            closeModal('modalStoryOptions');
            showConfirmModal('Supprimer ?', 'Définitif.', deleteCurrentStory);
        });
    } else {
        document.getElementById('muteAuthorBtn').addEventListener('click', muteStoryAuthor);
        document.getElementById('reportStoryBtn').addEventListener('click', reportCurrentStory);
    }

    openModal('modalStoryOptions');
}

async function showStoryViewers() {
    closeModal('modalStoryOptions');
    const story = currentOptionsStory;
    if (!story) return;

    const { data } = await HubJointure.avecFilet(sb, {
        requete: () => sb
            .from('supabaseAuthPrive_story_views')
            .select('*, viewer:supabaseAuthPrive_profiles!viewer_hubisoccer_id(full_name, display_name, avatar_url)')
            .eq('story_id', story.id)
            .order('viewed_at', { ascending: false }),
        requeteSansJointure: () => sb
            .from('supabaseAuthPrive_story_views')
            .select('*')
            .eq('story_id', story.id)
            .order('viewed_at', { ascending: false }),
        liens: [HubJointure.profil('viewer', 'viewer_hubisoccer_id', 'hubisoccer_id, full_name, display_name, avatar_url')]
    });

    document.getElementById('svViewersCount').textContent = data?.length || 0;
    const list = document.getElementById('svViewersList');
    list.innerHTML = (data || []).map(v => {
        const viewer = v.viewer || {};
        const name = viewer.full_name || viewer.display_name || 'Utilisateur';
        return `<div class="sv-viewer-item">
            ${viewer.avatar_url ? `<img src="${escapeAttr(viewer.avatar_url)}">` : `<div class="sv-viewer-avatar-initials">${getInitials(name)}</div>`}
            <span class="sv-viewer-name">${escapeHtml(name)}</span>
            <span class="sv-viewer-time">${timeSince(v.viewed_at)}</span>
        </div>`;
    }).join('') || '<p style="padding:20px;text-align:center">Aucune vue</p>';

    document.getElementById('svViewersPanel').style.display = 'flex';
}

function closeViewersPanel() {
    document.getElementById('svViewersPanel').style.display = 'none';
}

async function downloadCurrentStory() {
    closeModal('modalStoryOptions');
    const story = currentOptionsStory;
    if (!story?.media_url) {
        toast('Non disponible', 'info');
        return;
    }
    const a = document.createElement('a');
    a.href = story.media_url;
    a.download = `story_${Date.now()}.${story.media_type === 'video' ? 'mp4' : 'jpg'}`;
    a.click();
    toast('Téléchargement démarré', 'success');
}

async function hideCurrentStory() {
    closeModal('modalStoryOptions');
    const story = currentOptionsStory;
    if (!story) return;

    if (!confirm('Masquer cette story à tous les autres utilisateurs ?')) return;

    try {
        const { data: allUsers } = await sb
            .from('supabaseAuthPrive_profiles')
            .select('hubisoccer_id')
            .neq('hubisoccer_id', currentProfile.hubisoccer_id);

        const hiddenFor = [...new Set([...(story.hidden_for || []), ...allUsers.map(u => u.hubisoccer_id)])];

        await sb.from('supabaseAuthPrive_stories')
            .update({ hidden_for: hiddenFor })
            .eq('id', story.id);

        toast('Story masquée', 'success');
        window.location.href = 'stories.html';
    } catch (err) {
        toast('Erreur masquage', 'error');
    }
}

async function deleteCurrentStory() {
    const story = currentOptionsStory;
    if (!story || story.user_hubisoccer_id !== currentProfile.hubisoccer_id) return;

    await sb.from('supabaseAuthPrive_stories').delete().eq('id', story.id);
    toast('Story supprimée', 'success');
    window.location.href = 'stories.html';
}

async function muteStoryAuthor() {
    const group = storyGroups[activeGroupIdx];
    if (!group) return;

    for (const s of group.stories) {
        const { data } = await sb
            .from('supabaseAuthPrive_stories')
            .select('hidden_for')
            .eq('id', s.id)
            .single();
        const hidden = data?.hidden_for || [];
        if (!hidden.includes(currentProfile.hubisoccer_id)) {
            hidden.push(currentProfile.hubisoccer_id);
            await sb.from('supabaseAuthPrive_stories').update({ hidden_for: hidden }).eq('id', s.id);
        }
    }

    toast('Stories masquées', 'success');
    window.location.href = 'stories.html';
}

async function reportCurrentStory() {
    const story = currentOptionsStory;
    if (!story) return;

    const reason = prompt('Raison du signalement (optionnel)');
    const { error } = await sb.from('supabaseAuthPrive_reports').insert({
        story_id: story.id,
        reporter_hubisoccer_id: currentProfile.hubisoccer_id,
        reason: reason || 'Signalement story'
    });
    if (error) { toast('Signalement non envoyé — ' + describeDbError(error), 'error'); return; }

    toast('Signalement envoyé. Merci !', 'success');
    closeModal('modalStoryOptions');
}

let currentConfirmCallback = null;
function showConfirmModal(title, msg, cb) {
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmDesc').textContent = msg;
    currentConfirmCallback = cb;
    openModal('modalConfirm');
}
// ========== FIN : OPTIONS ==========

// ========== DEBUT : INITIALISATION ==========
async function init() {
    setLoader(true, 'Chargement...', 20);
    if (!await initSessionAndProfile()) {
        setLoader(false);
        return;
    }

    const { userId, storyId } = getParamsFromUrl();
    if (!userId || !storyId) {
        toast('Paramètres manquants', 'error');
        window.location.href = 'stories.html';
        return;
    }

    if (!await loadTargetStories(userId, storyId)) {
        setLoader(false);
        return;
    }

    groupStartTime = Date.now();
    renderCurrentStory();
    setupSwipeGestures();

    document.getElementById('svNavPrev').addEventListener('click', goToPrevStory);
    document.getElementById('svNavNext').addEventListener('click', goToNextStory);
    document.getElementById('svTapPrev').addEventListener('click', goToPrevStory);
    document.getElementById('svTapNext').addEventListener('click', goToNextStory);
    document.getElementById('svCloseBtn').addEventListener('click', closeViewer);
    document.getElementById('svOptionsBtn').addEventListener('click', openSvOptions);
    document.getElementById('svMuteBtn').addEventListener('click', toggleMute);
    document.getElementById('svPausePlayBtn').addEventListener('click', togglePause);
    document.getElementById('svReplySendBtn').addEventListener('click', sendTextReply);

    const replyInput = document.getElementById('svReplyInput');
    replyInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') sendTextReply();
    });

    document.getElementById('svSendAudioBtn').addEventListener('click', startAudioRecorder);
    document.getElementById('svRecStop').addEventListener('click', stopAudioRecorder);
    document.getElementById('svRecCancel').addEventListener('click', cancelAudioRecorder);
    document.getElementById('svSendPhotoBtn').addEventListener('click', () => openMediaReply('photo'));
    document.getElementById('svSendVideoBtn').addEventListener('click', () => openMediaReply('video'));
    document.getElementById('sendMediaReplyBtn').addEventListener('click', sendMediaReply);
    document.getElementById('svLikeStoryBtn').addEventListener('click', () => openModal('modalStoryReact'));

    document.querySelectorAll('.story-react-grid span').forEach(el => {
        el.addEventListener('click', () => sendStoryReaction(el.dataset.emoji));
    });

    document.getElementById('svSendCoinsBtn').addEventListener('click', () => {
        loadCoinsBalance();
        openModal('modalSendCoins');
    });

    document.querySelectorAll('.coins-preset').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.coins-preset').forEach(b => b.classList.remove('selected'));
            btn.classList.add('selected');
            selectedCoinsAmount = parseInt(btn.dataset.amount);
            document.getElementById('coinsCustomAmount').value = '';
        });
    });

    document.getElementById('coinsCustomAmount').addEventListener('input', () => {
        document.querySelectorAll('.coins-preset').forEach(b => b.classList.remove('selected'));
        selectedCoinsAmount = 0;
    });

    document.getElementById('confirmSendCoinsBtn').addEventListener('click', sendHubiCoins);
    document.getElementById('closeViewersPanelBtn').addEventListener('click', closeViewersPanel);

    document.getElementById('confirmActionBtn').addEventListener('click', () => {
        if (currentConfirmCallback) {
            currentConfirmCallback();
            currentConfirmCallback = null;
        }
        closeModal('modalConfirm');
    });

    document.querySelectorAll('.c-modal').forEach(m => {
        m.addEventListener('click', e => {
            if (e.target === m) closeModal(m.id);
        });
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') goToNextStory();
        if (e.key === 'ArrowLeft') goToPrevStory();
        if (e.key === 'Escape') closeViewer();
    });

    await loadCoinsBalance();
    setLoader(false);
}
// ========== FIN : INITIALISATION ==========

// ========== DEBUT : DÉMARRAGE ==========
document.addEventListener('DOMContentLoaded', init);
// ========== FIN : DÉMARRAGE ==========

// ============================================================
//  FIN DU FICHIER STORIES-VIEW.JS
// ============================================================
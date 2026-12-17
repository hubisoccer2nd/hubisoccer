/* ============================================================
   HubISoccer — hub-call.js
   Moteur d'appels audio / vidéo 1 à 1 (WebRTC natif, sans PeerJS).

   Comment ça marche
   · L'appel est une ligne de la base (supabaseAuthPrive_calls) créée,
     acceptée et close UNIQUEMENT par des fonctions serveur
     (call_start, call_respond, call_end) : personne ne peut sonner
     chez un inconnu ni se faire passer pour un autre.
   · Les messages de connexion (offre, réponse, candidats réseau) passent
     par la table call_signals via call_signal : lisible des deux
     interlocuteurs seulement.
   · Les changements arrivent en temps réel (postgres_changes) ET par un
     rattrapage régulier : si le temps réel est coupé (réseau mobile,
     veille), l'appel aboutit quand même.
   · Les serveurs de relais (TURN) rendent l'appel possible derrière
     les réseaux mobiles et les pare-feu : sans eux, « pas de son ».

   Utilisation (voir discuss.js) :
     const moteur = HubCall.create({ sb, me, audioEl });
     moteur.on('incoming', fn) ; moteur.on('state', fn) ; …
     await moteur.start(convId, 'audio'|'video') ; moteur.accept() ; …
   ============================================================ */
(function (global) {
    'use strict';

    var T_CALLS = 'supabaseAuthPrive_calls';
    var T_SIGNALS = 'supabaseAuthPrive_call_signals';
    var T_PROFILES = 'supabaseAuthPrive_profiles';

    /* ---------- Serveurs STUN / TURN ----------
       STUN : découvre l'adresse publique.  TURN : relaie l'audio quand la
       connexion directe est impossible (réseaux mobiles, pare-feu).
       Les relais ci-dessous sont des relais PUBLICS gratuits : à remplacer
       par les vôtres en définissant, avant ce script :
         window.HUBI_ICE_SERVERS = [{ urls: 'turn:…', username: '…', credential: '…' }, …]  */
    var ICE_PAR_DEFAUT = [
        { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
        {
            urls: [
                'turn:openrelay.metered.ca:80',
                'turn:openrelay.metered.ca:443',
                'turn:openrelay.metered.ca:443?transport=tcp',
                'turns:openrelay.metered.ca:443?transport=tcp'
            ],
            username: 'openrelayproject',
            credential: 'openrelayproject'
        }
    ];

    var SONNERIE_MAX_MS = 45000;      // l'appelant abandonne après 45 s
    var CONNEXION_MAX_MS = 25000;     // délai pour établir le son après décrochage
    var INSTABLE_MAX_MS = 9000;       // « déconnecté » toléré avant de relancer
    var APPEL_VALIDE_MS = 70000;      // un appel plus ancien n'est plus proposé

    function supported() {
        return !!(global.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    }

    function iceServers() {
        return Array.isArray(global.HUBI_ICE_SERVERS) && global.HUBI_ICE_SERVERS.length ? global.HUBI_ICE_SERVERS : ICE_PAR_DEFAUT;
    }

    /* ---------- Sonnerie (WebAudio, sans fichier) + vibration + titre ---------- */
    var Ringer = (function () {
        var ctx = null, timer = null, titleTimer = null, titleBase = null, unlockBound = false;

        function unlock() {
            try { if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (e) { /* ignoré */ }
        }
        function bindUnlock() {
            if (unlockBound) return;
            unlockBound = true;
            ['pointerdown', 'touchstart', 'keydown', 'click'].forEach(function (ev) {
                document.addEventListener(ev, unlock, { passive: true });
            });
        }
        function beep(entrant) {
            if (!ctx) return;
            try {
                var o = ctx.createOscillator(), g = ctx.createGain();
                o.connect(g); g.connect(ctx.destination);
                o.frequency.value = entrant ? 880 : 440;
                g.gain.setValueAtTime(0.0001, ctx.currentTime);
                g.gain.exponentialRampToValueAtTime(entrant ? 0.2 : 0.08, ctx.currentTime + 0.05);
                g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
                o.start(); o.stop(ctx.currentTime + 0.75);
            } catch (e) { /* ignoré */ }
        }
        function start(entrant, label) {
            stop();
            try {
                var AC = global.AudioContext || global.webkitAudioContext;
                if (AC) { ctx = new AC(); bindUnlock(); unlock(); }
            } catch (e) { ctx = null; }
            beep(entrant);
            timer = setInterval(function () {
                beep(entrant);
                if (entrant && navigator.vibrate) { try { navigator.vibrate([500, 250, 500]); } catch (e) { /* ignoré */ } }
            }, entrant ? 1600 : 2600);
            if (entrant && navigator.vibrate) { try { navigator.vibrate([500, 250, 500]); } catch (e) { /* ignoré */ } }
            if (entrant && label) {
                titleBase = document.title;
                var on = false;
                titleTimer = setInterval(function () { on = !on; document.title = on ? '📞 ' + label : titleBase; }, 900);
            }
        }
        function stop() {
            if (timer) { clearInterval(timer); timer = null; }
            if (titleTimer) { clearInterval(titleTimer); titleTimer = null; if (titleBase != null) document.title = titleBase; titleBase = null; }
            if (navigator.vibrate) { try { navigator.vibrate(0); } catch (e) { /* ignoré */ } }
            if (ctx) { try { ctx.close(); } catch (e) { /* ignoré */ } ctx = null; }
        }
        return { start: start, stop: stop, unlock: unlock };
    })();

    /* ---------- Moteur ---------- */
    function create(opts) {
        var sb = opts.sb;
        var me = opts.me;                      // { hubisoccer_id, full_name, avatar_url }
        var audioEl = opts.audioEl || null;    // <audio> de sortie (appel audio)
        var pollIdleMs = opts.pollIdleMs || 6000;
        var pollBusyMs = opts.pollBusyMs || 1500;

        var handlers = {};
        var st = {
            state: 'idle',        // idle | outgoing | incoming | connecting | active
            call: null,           // ligne de la base
            peer: null,           // { hubisoccer_id, name, avatar }
            type: 'audio',
            pc: null,
            local: null,
            remote: null,
            isCaller: false,
            micOn: true,
            camOn: true,
            facing: 'user',
            lastSignalId: 0,
            seen: {},             // signaux déjà traités
            pendingIce: [],
            pendingSignals: [],
            remoteSet: false,
            restarts: 0,
            timers: {},
            channels: [],
            pollTimer: null,
            destroyed: false,
            busyLock: false,
            accepting: false,     // vrai pendant mon propre décrochage
            token: null
        };

        function on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return api; }
        function emit(ev, a, b) { (handlers[ev] || []).forEach(function (fn) { try { fn(a, b); } catch (e) { console.warn('[HubCall] ' + ev, e); } }); }
        function setState(s, info) { if (st.state === s) return; st.state = s; emit('state', s, info); schedulePoll(); }
        function clearTimer(n) { if (st.timers[n]) { clearTimeout(st.timers[n]); st.timers[n] = null; } }
        function setTimer(n, ms, fn) { clearTimer(n); st.timers[n] = setTimeout(fn, ms); }

        /* ----- accès base ----- */
        function rpc(name, args) {
            return Promise.resolve(sb.rpc(name, args)).then(function (r) {
                if (r.error) throw r.error;
                return r.data;
            });
        }
        function fetchCall(id) {
            return Promise.resolve(sb.from(T_CALLS).select('*').eq('id', id).maybeSingle()).then(function (r) { return r.data || null; });
        }
        function fetchMyActiveCalls() {
            return Promise.resolve(sb.from(T_CALLS).select('*').in('status', ['ringing', 'accepted']).order('created_at', { ascending: false }).limit(5))
                .then(function (r) { return r.data || []; });
        }
        function fetchSignals(callId, afterId) {
            return Promise.resolve(sb.from(T_SIGNALS).select('*').eq('call_id', callId).gt('id', afterId).order('id', { ascending: true }))
                .then(function (r) { return r.data || []; });
        }
        function fetchPeer(hid) {
            return Promise.resolve(sb.from(T_PROFILES).select('hubisoccer_id, full_name, display_name, avatar_url').eq('hubisoccer_id', hid).maybeSingle())
                .then(function (r) {
                    var p = r.data || {};
                    return { hubisoccer_id: hid, name: p.full_name || p.display_name || 'Un membre', avatar: p.avatar_url || null };
                }).catch(function () { return { hubisoccer_id: hid, name: 'Un membre', avatar: null }; });
        }
        function sendSignal(kind, payload) {
            if (!st.call) return Promise.resolve();
            return rpc('call_signal', { p_id: st.call.id, p_kind: kind, p_payload: payload }).catch(function (e) { console.warn('[HubCall] signal', kind, e && e.message); });
        }

        /* ----- médias locaux ----- */
        function getMedia(type) {
            var audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
            var video = type === 'video' ? { facingMode: st.facing, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } } : false;
            return navigator.mediaDevices.getUserMedia({ audio: audio, video: video });
        }
        function mediaErrorMessage(err) {
            if (!err) return 'Micro indisponible';
            if (err.name === 'NotAllowedError' || err.name === 'SecurityError') return 'Autorisez l\'accès au micro' + (st.type === 'video' ? ' et à la caméra' : '') + ' dans votre navigateur';
            if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') return 'Aucun micro détecté sur cet appareil';
            if (err.name === 'NotReadableError') return 'Le micro est utilisé par une autre application';
            return 'Micro ou caméra indisponible';
        }
        async function acquireLocal(type) {
            try {
                return await getMedia(type);
            } catch (err) {
                if (type === 'video' && err && err.name !== 'NotAllowedError') {
                    // caméra absente ou occupée : on bascule en audio seul plutôt que d'échouer
                    emit('toast', 'Caméra indisponible : appel audio seulement', 'warning');
                    st.type = 'audio';
                    return await getMedia('audio');
                }
                throw err;
            }
        }
        function stopLocal() {
            if (st.local) { st.local.getTracks().forEach(function (t) { try { t.stop(); } catch (e) { /* ignoré */ } }); }
            st.local = null;
        }

        /* ----- connexion WebRTC ----- */
        function buildPeerConnection() {
            var pc = new RTCPeerConnection({ iceServers: iceServers(), bundlePolicy: 'max-bundle', iceCandidatePoolSize: 2 });
            st.pc = pc;
            st.remoteSet = false;
            st.pendingIce = [];
            if (st.local) st.local.getTracks().forEach(function (t) { pc.addTrack(t, st.local); });
            pc.onicecandidate = function (e) {
                if (e.candidate) sendSignal('ice', e.candidate.toJSON ? e.candidate.toJSON() : e.candidate);
            };
            pc.ontrack = function (e) {
                var stream = (e.streams && e.streams[0]) || null;
                if (!stream) { stream = st.remote || new MediaStream(); stream.addTrack(e.track); }
                st.remote = stream;
                attachRemote(stream);
            };
            function evaluer() {
                var c = pc.connectionState, i = pc.iceConnectionState;
                if (c === 'connected' || i === 'connected' || i === 'completed') {
                    clearTimer('instable'); clearTimer('connexion');
                    st.restarts = 0;
                    if (st.state !== 'active') { setState('active'); }
                    emit('quality', 'good');
                } else if (c === 'disconnected' || i === 'disconnected') {
                    emit('quality', 'unstable');
                    setTimer('instable', INSTABLE_MAX_MS, function () { recover('disconnected'); });
                } else if (c === 'failed' || i === 'failed') {
                    recover('failed');
                }
            }
            pc.onconnectionstatechange = evaluer;
            pc.oniceconnectionstatechange = evaluer;
            return pc;
        }
        function attachRemote(stream) {
            emit('remoteStream', stream);
            if (audioEl && st.type !== 'video') {
                audioEl.srcObject = stream;
                audioEl.muted = false;
                var p = audioEl.play && audioEl.play();
                if (p && p.catch) p.catch(function () { emit('needsGesture'); });
            }
        }
        function resumeAudio() {
            Ringer.unlock();
            if (audioEl && audioEl.srcObject) {
                var p = audioEl.play && audioEl.play();
                if (p && p.catch) p.catch(function () { /* encore bloqué */ });
            }
            emit('quality', 'good');
        }
        async function recover(why) {
            if (st.destroyed || !st.pc || st.state === 'idle') return;
            if (st.isCaller && st.restarts < 2) {
                st.restarts++;
                emit('toast', 'Connexion instable… reprise', 'info');
                try {
                    var offer = await st.pc.createOffer({ iceRestart: true });
                    await st.pc.setLocalDescription(offer);
                    await sendSignal('offer', { type: offer.type, sdp: offer.sdp });
                    setTimer('instable', INSTABLE_MAX_MS * 2, function () { finish('failed'); });
                    return;
                } catch (e) { /* on abandonne ci-dessous */ }
            }
            if (!st.isCaller && st.restarts < 2) {
                // l'appelé attend la nouvelle offre de l'appelant ; on laisse un délai
                st.restarts++;
                setTimer('instable', INSTABLE_MAX_MS * 2, function () { finish('failed'); });
                return;
            }
            finish('failed');
        }
        async function applySignal(sig) {
            if (!st.pc) { st.pendingSignals.push(sig); return; }
            var pc = st.pc;
            try {
                if (sig.kind === 'offer') {
                    await pc.setRemoteDescription({ type: 'offer', sdp: sig.payload.sdp });
                    st.remoteSet = true;
                    await flushIce();
                    var answer = await pc.createAnswer();
                    await pc.setLocalDescription(answer);
                    await sendSignal('answer', { type: answer.type, sdp: answer.sdp });
                } else if (sig.kind === 'answer') {
                    if (pc.signalingState === 'have-local-offer') {
                        await pc.setRemoteDescription({ type: 'answer', sdp: sig.payload.sdp });
                        st.remoteSet = true;
                        await flushIce();
                    }
                } else if (sig.kind === 'ice') {
                    if (st.remoteSet) { await pc.addIceCandidate(sig.payload).catch(function () { /* candidat périmé */ }); }
                    else st.pendingIce.push(sig.payload);
                }
            } catch (e) {
                console.warn('[HubCall] signal ' + sig.kind, e && e.message);
            }
        }
        async function flushIce() {
            var list = st.pendingIce; st.pendingIce = [];
            for (var i = 0; i < list.length; i++) { try { await st.pc.addIceCandidate(list[i]); } catch (e) { /* ignoré */ } }
        }
        function handleSignals(list) {
            list.forEach(function (sig) {
                if (st.seen[sig.id]) return;
                st.seen[sig.id] = true;
                if (sig.id > st.lastSignalId) st.lastSignalId = sig.id;
                if (!st.call || sig.call_id !== st.call.id) return;
                applySignal(sig);
            });
        }
        async function startOffer() {
            if (!st.pc) buildPeerConnection();
            var offer = await st.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: st.type === 'video' });
            await st.pc.setLocalDescription(offer);
            await sendSignal('offer', { type: offer.type, sdp: offer.sdp });
        }

        /* ----- cycle de vie ----- */
        function teardown() {
            ['sonnerie', 'connexion', 'instable'].forEach(clearTimer);
            Ringer.stop();
            if (st.pc) { try { st.pc.onconnectionstatechange = st.pc.oniceconnectionstatechange = st.pc.onicecandidate = st.pc.ontrack = null; st.pc.close(); } catch (e) { /* ignoré */ } }
            st.pc = null;
            stopLocal();
            if (audioEl) { try { audioEl.pause(); audioEl.srcObject = null; } catch (e) { /* ignoré */ } }
            st.remote = null; st.call = null; st.peer = null; st.isCaller = false;
            st.lastSignalId = 0; st.seen = {}; st.pendingIce = []; st.pendingSignals = []; st.remoteSet = false; st.restarts = 0;
            st.micOn = true; st.camOn = true; st.busyLock = false; st.accepting = false;
        }
        function finish(reason, silent) {
            var call = st.call, wasActive = st.state === 'active';
            var id = call && call.id;
            teardown();
            setState('idle');
            emit('ended', reason, { wasActive: wasActive });
            if (id) { rpc('call_end', { p_id: id, p_reason: reason }).catch(function () { /* déjà clos */ }); }
            return silent;
        }
        function remoteClosed(status) {
            // l'autre partie (ou le serveur) a clos l'appel : on nettoie sans rappeler call_end
            var wasActive = st.state === 'active';
            var reason = ['rejected', 'cancelled', 'missed', 'answered_elsewhere'].indexOf(status) >= 0 ? status : 'ended';
            teardown();
            setState('idle');
            emit('ended', reason, { wasActive: wasActive, remote: true });
        }

        async function showIncoming(call) {
            if (st.state !== 'idle' || st.busyLock) return;
            if (Date.now() - new Date(call.created_at).getTime() > APPEL_VALIDE_MS) return;
            st.call = call; st.type = call.call_type; st.isCaller = false;
            st.peer = await fetchPeer(call.caller_hid);
            if (!st.call || st.call.id !== call.id) return;
            setState('incoming');
            emit('incoming', call, st.peer);
            Ringer.start(true, st.peer.name + ' vous appelle');
            setTimer('sonnerie', APPEL_VALIDE_MS, function () { if (st.state === 'incoming') remoteClosed('missed'); });
        }

        async function onCallRow(row) {
            if (!row) return;
            // nouvel appel pour moi
            if (row.callee_hid === me.hubisoccer_id && row.status === 'ringing' && (!st.call || st.call.id !== row.id)) { showIncoming(row); return; }
            if (!st.call || st.call.id !== row.id) return;
            st.call = Object.assign({}, st.call, row);
            if (row.status === 'accepted') {
                if (st.isCaller && st.state === 'outgoing') {
                    Ringer.stop(); clearTimer('sonnerie');
                    setState('connecting');
                    setTimer('connexion', CONNEXION_MAX_MS, function () { if (st.state !== 'active') finish('failed'); });
                    try { await startOffer(); } catch (e) { finish('failed'); }
                } else if (!st.isCaller && st.state === 'incoming' && !st.accepting) {
                    // décroché depuis un autre appareil / une autre page (et pas par moi-même)
                    remoteClosed('answered_elsewhere');
                }
            } else if (row.status !== 'ringing') {
                remoteClosed(row.status);
            }
        }

        /* ----- temps réel + rattrapage ----- */
        function subscribe() {
            try {
                var ch = sb.channel('hubi-calls-' + me.hubisoccer_id)
                    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: T_CALLS, filter: 'callee_hid=eq.' + me.hubisoccer_id }, function (p) { onCallRow(p.new); })
                    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: T_CALLS, filter: 'callee_hid=eq.' + me.hubisoccer_id }, function (p) { onCallRow(p.new); })
                    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: T_CALLS, filter: 'caller_hid=eq.' + me.hubisoccer_id }, function (p) { onCallRow(p.new); })
                    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: T_SIGNALS, filter: 'to_hid=eq.' + me.hubisoccer_id }, function (p) { handleSignals([p.new]); })
                    .subscribe();
                st.channels.push(ch);
            } catch (e) { console.warn('[HubCall] temps réel indisponible, rattrapage seul', e && e.message); }
        }
        async function poll() {
            if (st.destroyed) return;
            try {
                var rows = await fetchMyActiveCalls();
                if (st.call) {
                    var cur = rows.find(function (r) { return r.id === st.call.id; });
                    if (cur) { await onCallRow(cur); }
                    else if (st.state !== 'idle') {
                        var fresh = await fetchCall(st.call.id);
                        if (fresh && fresh.status !== 'ringing' && fresh.status !== 'accepted') await onCallRow(fresh);
                    }
                    if (st.call) handleSignals(await fetchSignals(st.call.id, st.lastSignalId));
                } else {
                    var entrant = rows.find(function (r) { return r.callee_hid === me.hubisoccer_id && r.status === 'ringing'; });
                    if (entrant) await onCallRow(entrant);
                }
            } catch (e) { /* réseau coupé : on réessaie au prochain tour */ }
            schedulePoll();
        }
        function schedulePoll() {
            if (st.destroyed) return;
            if (st.pollTimer) clearTimeout(st.pollTimer);
            var busy = st.state !== 'idle';
            var ms = busy ? pollBusyMs : (document.hidden ? pollIdleMs * 2 : pollIdleMs);
            st.pollTimer = setTimeout(poll, ms);
        }

        /* ----- actions ----- */
        var RAISONS = {
            blocked: 'Appel impossible : conversation bloquée',
            busy: 'Votre correspondant est déjà en ligne',
            already_in_call: 'Vous avez déjà un appel en cours',
            group: 'Les appels de groupe arrivent bientôt — appels 1 à 1 disponibles',
            no_peer: 'Correspondant introuvable',
            unavailable: 'Conversation introuvable'
        };

        async function start(convId, type, peer) {
            if (st.state !== 'idle') { emit('toast', 'Un appel est déjà en cours', 'warning'); return false; }
            if (!supported()) { emit('toast', 'Ce navigateur ne permet pas les appels. Utilisez Chrome, Safari ou Firefox à jour.', 'error'); return false; }
            if (global.isSecureContext === false) { emit('toast', 'Les appels exigent une connexion sécurisée (https).', 'error'); return false; }
            st.busyLock = true;
            st.type = type === 'video' ? 'video' : 'audio';
            st.isCaller = true;
            st.peer = peer || null;
            try {
                // le micro d'abord : pas de sonnerie chez l'autre si vous refusez l'accès
                st.local = await acquireLocal(st.type);
            } catch (err) {
                st.busyLock = false;
                emit('toast', mediaErrorMessage(err), 'warning');
                teardown();
                return false;
            }
            var res;
            try { res = await rpc('call_start', { p_conv: convId, p_type: st.type }); }
            catch (e) { teardown(); emit('toast', 'Appel impossible pour le moment : ' + (e.message || 'erreur réseau'), 'error'); return false; }
            if (!res || !res.ok) {
                teardown();
                emit('toast', RAISONS[res && res.reason] || 'Appel impossible', 'warning');
                return false;
            }
            st.call = res.call;
            emit('localStream', st.local);
            setState('outgoing');
            Ringer.start(false);
            // notification hors navigateur pour l'appelé (sans attendre, sans bloquer l'appel)
            try { if (sb.functions && sb.functions.invoke) sb.functions.invoke('send-push', { body: { action: 'call', call_id: st.call.id } }); } catch (e) { /* facultatif */ }
            setTimer('sonnerie', SONNERIE_MAX_MS, function () { if (st.state === 'outgoing') finish('no_answer'); });
            return true;
        }

        async function accept() {
            if (st.state !== 'incoming' || !st.call || st.accepting) return false;
            var callId = st.call.id;
            st.accepting = true;
            Ringer.stop(); clearTimer('sonnerie');
            try { st.local = await acquireLocal(st.type); }
            catch (err) {
                emit('toast', mediaErrorMessage(err), 'warning');
                st.accepting = false;
                reject();
                return false;
            }
            var res;
            try { res = await rpc('call_respond', { p_id: callId, p_action: 'accept' }); }
            catch (e) { teardown(); setState('idle'); emit('ended', 'failed', {}); return false; }
            if (!res || !res.ok) { teardown(); setState('idle'); emit('toast', 'Cet appel n\'est plus disponible', 'info'); emit('ended', 'missed', {}); return false; }
            st.call = res.call;
            emit('localStream', st.local);
            buildPeerConnection();
            setState('connecting');
            setTimer('connexion', CONNEXION_MAX_MS, function () { if (st.state !== 'active') finish('failed'); });
            // signaux arrivés avant le décrochage
            var queued = st.pendingSignals; st.pendingSignals = [];
            queued.forEach(applySignal);
            handleSignals(await fetchSignals(callId, 0).catch(function () { return []; }));
            return true;
        }

        function reject() {
            if (st.state !== 'incoming' || !st.call) return;
            finish('rejected');
        }
        function hangup() {
            if (st.state === 'idle') return;
            finish(st.state === 'outgoing' ? 'cancelled' : 'ended');
        }
        function setMic(on) {
            st.micOn = !!on;
            if (st.local) st.local.getAudioTracks().forEach(function (t) { t.enabled = st.micOn; });
            return st.micOn;
        }
        function setCam(on) {
            st.camOn = !!on;
            if (st.local) st.local.getVideoTracks().forEach(function (t) { t.enabled = st.camOn; });
            return st.camOn;
        }
        async function flip() {
            if (st.type !== 'video' || !st.local || !st.pc) return false;
            var prev = st.facing;
            st.facing = st.facing === 'user' ? 'environment' : 'user';
            try {
                var s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: st.facing } });
                var track = s.getVideoTracks()[0];
                var sender = st.pc.getSenders().find(function (x) { return x.track && x.track.kind === 'video'; });
                if (sender && track) await sender.replaceTrack(track);
                st.local.getVideoTracks().forEach(function (t) { t.stop(); st.local.removeTrack(t); });
                st.local.addTrack(track);
                emit('localStream', st.local);
                return true;
            } catch (e) {
                st.facing = prev;
                emit('toast', 'Impossible de changer de caméra', 'warning');
                return false;
            }
        }

        /* fermeture de la page : on raccroche côté serveur (requête qui survit au déchargement) */
        function bindUnload() {
            function onHide() {
                var tok = (opts.getToken && opts.getToken()) || st.token;
                if (!st.call || st.state === 'idle' || !tok) return;
                try {
                    fetch(sb.supabaseUrl + '/rest/v1/rpc/call_end', {
                        method: 'POST', keepalive: true,
                        headers: { 'Content-Type': 'application/json', apikey: sb.supabaseKey, Authorization: 'Bearer ' + tok },
                        body: JSON.stringify({ p_id: st.call.id, p_reason: 'page_closed' })
                    });
                } catch (e) { /* meilleur effort */ }
            }
            global.addEventListener('pagehide', onHide);
            st.onHide = onHide;
            try {
                Promise.resolve(sb.auth.getSession()).then(function (r) { st.token = r && r.data && r.data.session && r.data.session.access_token; });
                sb.auth.onAuthStateChange(function (_e, session) { st.token = session && session.access_token; });
            } catch (e) { /* ignoré */ }
        }

        function destroy() {
            st.destroyed = true;
            if (st.pollTimer) clearTimeout(st.pollTimer);
            st.channels.forEach(function (c) { try { sb.removeChannel(c); } catch (e) { /* ignoré */ } });
            if (st.onHide) global.removeEventListener('pagehide', st.onHide);
            teardown();
        }

        var api = {
            on: on, start: start, accept: accept, reject: reject, hangup: hangup,
            setMic: setMic, setCam: setCam, flip: flip, resumeAudio: resumeAudio, destroy: destroy,
            get state() { return st.state; },
            get type() { return st.type; },
            get call() { return st.call; },
            get peer() { return st.peer; },
            get micOn() { return st.micOn; },
            get camOn() { return st.camOn; },
            get local() { return st.local; },
            /* utilisé par les tests : relance un tour de rattrapage immédiat */
            _poll: poll
        };

        subscribe();
        bindUnload();
        schedulePoll();
        // premier rattrapage tout de suite : un appel déjà en train de sonner doit apparaître sans attendre
        setTimeout(poll, 50);
        return api;
    }

    global.HubCall = { create: create, supported: supported, iceServers: iceServers, ringer: Ringer };
})(window);

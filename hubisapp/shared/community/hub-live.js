/* ============================================================
   HubISoccer — hub-live.js
   Moteur de lives (WebRTC natif, sans PeerJS ni serveur tiers).

   Comment ça marche
   · L'hôte diffuse sa caméra ; chaque spectateur ouvre sa propre
     connexion WebRTC vers l'hôte (HubLive.host / HubLive.watch).
   · Les messages de connexion (offre, réponse, candidats réseau) passent
     par la table live_signals via la fonction serveur live_signal :
       - seul un spectateur réellement entré dans le live peut écrire à
         l'hôte, et seul l'hôte peut répondre à un spectateur présent ;
       - chacun ne lit que les messages qui lui sont adressés.
     Personne ne peut donc se faire passer pour l'hôte ni détourner un live.
   · Les messages arrivent en temps réel (postgres_changes) ET par un
     rattrapage régulier : si le temps réel est coupé (réseau mobile,
     veille), le spectateur se connecte quand même.
   · Les serveurs de relais (TURN) permettent de se connecter derrière
     les réseaux mobiles et les pare-feu. Ils se règlent une seule fois
     dans assets/hub-ice-config.js (window.HUBI_ICE_SERVERS), comme pour
     les appels.
   · Chaque spectateur reçoit son propre flux depuis l'appareil de l'hôte :
     le débit par spectateur est plafonné et le nombre de spectateurs
     connectés est limité (HUBI_LIVE_MAX_VIEWERS, 15 par défaut). Au-delà,
     il faudra un serveur de diffusion dédié.

   Utilisation (voir live.js) :
     const hote = HubLive.host({ sb, me, liveId, stream, onViewers });
     hote.setStream(nouveauFlux)   // changement de caméra sans coupure
     hote.destroy();
     const vue = HubLive.watch({ sb, me, liveId, hostHid, onStream, onState });
     vue.destroy();
   ============================================================ */
(function (global) {
    'use strict';

    var T_SIGNALS = 'supabaseAuthPrive_live_signals';

    /* Relais publics gratuits par défaut : à remplacer par les vôtres dans
       assets/hub-ice-config.js (window.HUBI_ICE_SERVERS). */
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

    var DEBIT_MAX = 800000;          // bits/s envoyés à CHAQUE spectateur (l'hôte multiplie par leur nombre)
    var ESSAI_MAX_MS = 20000;        // délai pour qu'une connexion s'établisse avant de la recommencer
    var ESSAIS_MAX = 3;              // le spectateur abandonne après 3 tentatives
    var INSTABLE_MAX_MS = 7000;      // « déconnecté » toléré avant de recommencer
    var ZOMBIE_MAX_MS = 35000;       // l'hôte ferme une connexion jamais établie au bout de ce délai

    function supported() {
        return !!(global.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    }

    function iceServers() {
        return Array.isArray(global.HUBI_ICE_SERVERS) && global.HUBI_ICE_SERVERS.length ? global.HUBI_ICE_SERVERS : ICE_PAR_DEFAUT;
    }

    function maxViewers() {
        var n = Number(global.HUBI_LIVE_MAX_VIEWERS);
        return n > 0 ? n : 15;
    }

    function randomId() {
        if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
        return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    }

    function plainSdp(d) { return d ? { type: d.type, sdp: d.sdp } : null; }
    function plainCand(c) { return c && c.toJSON ? c.toJSON() : c; }

    /* ---------- Réception des signaux adressés à moi ----------
       Temps réel + rattrapage : rien n'est perdu même si le direct est coupé. */
    function createSignals(sb, me, liveId, onSignal, isBusy) {
        var seen = {}, lastId = 0, rt = false, timer = null, channel = null, stopped = false, polling = false;

        function handle(row) {
            if (!row || stopped || String(row.live_id) !== String(liveId) || seen[row.id]) return;
            seen[row.id] = true;
            if (row.id > lastId) lastId = row.id;
            try { onSignal(row); } catch (e) { /* un signal mal formé ne doit pas bloquer les suivants */ }
        }

        function poll() {
            if (stopped || polling) return Promise.resolve();
            polling = true;
            return Promise.resolve(sb.from(T_SIGNALS).select('*').eq('live_id', liveId).gt('id', lastId)
                .order('id', { ascending: true }).limit(200))
                .then(function (r) { ((r && r.data) || []).forEach(handle); })
                .catch(function () { /* réseau coupé : on réessaie au tour suivant */ })
                .then(function () { polling = false; });
        }

        function loop() {
            if (stopped) return;
            var ms = rt ? (isBusy() ? 3000 : 9000) : (isBusy() ? 1200 : 2500);
            timer = setTimeout(function () { poll().then(loop); }, ms);
        }

        function start() {
            try {
                channel = sb.channel('hubi-live-sig-' + liveId + '-' + me + '-' + randomId().slice(0, 8))
                    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: T_SIGNALS, filter: 'to_hid=eq.' + me }, function (p) { handle(p.new); })
                    .subscribe(function (status) { rt = (status === 'SUBSCRIBED'); });
            } catch (e) { rt = false; }
            poll().then(loop);
        }

        function stop() {
            stopped = true;
            clearTimeout(timer);
            try { if (channel) sb.removeChannel(channel); } catch (e) { /* déjà fermé */ }
        }

        return { start: start, stop: stop, poll: poll };
    }

    function sendSignal(sb, liveId, to, kind, payload) {
        return Promise.resolve(sb.rpc('live_signal', { p_live_id: liveId, p_to: to, p_kind: kind, p_payload: payload }))
            .then(function (r) { return !(r && r.error); })
            .catch(function () { return false; });
    }

    /* ============================================================
       HÔTE : répond à chaque spectateur avec son flux.
       ============================================================ */
    function host(opts) {
        var sb = opts.sb, me = opts.me.hubisoccer_id, liveId = opts.liveId;
        var stream = opts.stream;
        var peers = {};                       // hubisoccer_id du spectateur -> connexion
        var dead = false, sweeper = null;

        function count() {
            var n = 0;
            for (var k in peers) { if (peers[k].pc.connectionState === 'connected') n++; }
            return n;
        }
        function notify() { if (opts.onViewers) { try { opts.onViewers(count()); } catch (e) { /* affichage seulement */ } } }
        function busy() {
            for (var k in peers) { if (peers[k].pc.connectionState !== 'connected') return true; }
            return false;
        }

        function closePeer(who) {
            var r = peers[who];
            if (!r) return;
            delete peers[who];
            try { r.pc.onicecandidate = null; r.pc.onconnectionstatechange = null; r.pc.close(); } catch (e) { /* déjà fermé */ }
            notify();
        }

        function limitBitrate(pc) {
            pc.getSenders().forEach(function (s) {
                if (!s.track || s.track.kind !== 'video' || !s.getParameters) return;
                try {
                    var prm = s.getParameters();
                    if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
                    prm.encodings[0].maxBitrate = DEBIT_MAX;
                    s.setParameters(prm).catch(function () { /* navigateur sans réglage de débit */ });
                } catch (e) { /* idem */ }
            });
        }

        function flushIce(r) {
            r.remote = true;
            r.queue.splice(0).forEach(function (c) { r.pc.addIceCandidate(c).catch(function () { /* candidat périmé */ }); });
        }

        function onOffer(from, p) {
            if (!p.conn || !p.sdp) return Promise.resolve();
            var cur = peers[from];
            if (cur && cur.conn === p.conn) return Promise.resolve();          // offre déjà traitée
            if (cur) closePeer(from);                                           // le spectateur recommence : la nouvelle remplace l'ancienne
            var n = 0; for (var k in peers) n++;
            if (n >= maxViewers()) {
                return sendSignal(sb, liveId, from, 'answer', { conn: p.conn, busy: true });
            }

            var pc = new RTCPeerConnection({ iceServers: iceServers(), bundlePolicy: 'max-bundle' });
            var rec = { conn: p.conn, pc: pc, queue: [], remote: false, since: Date.now() };
            peers[from] = rec;

            pc.onicecandidate = function (e) {
                if (e.candidate) sendSignal(sb, liveId, from, 'ice', { conn: p.conn, candidate: plainCand(e.candidate) });
            };
            pc.onconnectionstatechange = function () {
                var s = pc.connectionState;
                if (s === 'failed' || s === 'closed') { if (peers[from] === rec) closePeer(from); }
                else notify();
            };

            return pc.setRemoteDescription(p.sdp).then(function () {
                flushIce(rec);
                // Le flux part vers CE spectateur (il a demandé à recevoir seulement).
                stream.getTracks().forEach(function (t) { pc.addTrack(t, stream); });
                return pc.createAnswer();
            }).then(function (ans) {
                return pc.setLocalDescription(ans);
            }).then(function () {
                limitBitrate(pc);
                return sendSignal(sb, liveId, from, 'answer', { conn: p.conn, sdp: plainSdp(pc.localDescription) });
            }).catch(function () {
                if (peers[from] === rec) closePeer(from);
            });
        }

        function onIce(from, p) {
            var r = peers[from];
            if (!r || r.conn !== p.conn || !p.candidate) return;
            if (r.remote) r.pc.addIceCandidate(p.candidate).catch(function () { /* candidat périmé */ });
            else r.queue.push(p.candidate);
        }

        var signals = createSignals(sb, me, liveId, function (row) {
            if (dead) return;
            var p = row.payload || {};
            if (row.kind === 'offer') onOffer(row.from_hid, p);
            else if (row.kind === 'ice') onIce(row.from_hid, p);
        }, busy);
        signals.start();

        // Ferme les connexions qui ne s'établissent jamais (spectateur parti en route).
        sweeper = setInterval(function () {
            var now = Date.now();
            Object.keys(peers).forEach(function (k) {
                var r = peers[k];
                if (r.pc.connectionState !== 'connected' && now - r.since > ZOMBIE_MAX_MS) closePeer(k);
            });
        }, 5000);

        return {
            // Changement de caméra : les spectateurs déjà connectés reçoivent la nouvelle image sans reconnexion.
            setStream: function (next) {
                if (!next) return;
                stream = next;
                Object.keys(peers).forEach(function (k) {
                    peers[k].pc.getSenders().forEach(function (s) {
                        if (!s.track) return;
                        var t = next.getTracks().filter(function (x) { return x.kind === s.track.kind; })[0];
                        if (t) s.replaceTrack(t).catch(function () { /* la connexion se refera au prochain tour */ });
                    });
                });
            },
            viewers: count,
            destroy: function () {
                dead = true;
                clearInterval(sweeper);
                signals.stop();
                Object.keys(peers).forEach(closePeer);
            },
            _signals: signals
        };
    }

    /* ============================================================
       SPECTATEUR : se connecte à l'hôte et reçoit son flux.
       États signalés à onState : connecting · connected · reconnecting · busy · failed
       ============================================================ */
    function watch(opts) {
        var sb = opts.sb, me = opts.me.hubisoccer_id, liveId = opts.liveId, hostHid = opts.hostHid;
        var conn = null, pc = null, queue = [], remote = false, stream = null;
        var tries = 0, attemptTimer = null, unstableTimer = null, stopped = false, connected = false, state = '';

        function setState(s) { if (state === s) return; state = s; if (opts.onState) { try { opts.onState(s); } catch (e) { /* affichage seulement */ } } }

        function dropPc() {
            clearTimeout(attemptTimer); clearTimeout(unstableTimer);
            if (pc) { try { pc.ontrack = null; pc.onicecandidate = null; pc.onconnectionstatechange = null; pc.close(); } catch (e) { /* déjà fermé */ } }
            pc = null; queue = []; remote = false;
        }

        function retryOrFail() {
            if (stopped) return;
            if (tries >= ESSAIS_MAX) { dropPc(); setState('failed'); return; }
            setState(connected ? 'reconnecting' : 'connecting');
            connect();
        }

        function connect() {
            if (stopped) return;
            dropPc();
            tries++;
            conn = randomId();
            var thisConn = conn;
            var mine = pc = new RTCPeerConnection({ iceServers: iceServers(), bundlePolicy: 'max-bundle' });
            stream = new MediaStream();
            mine.addTransceiver('video', { direction: 'recvonly' });
            mine.addTransceiver('audio', { direction: 'recvonly' });

            mine.ontrack = function (e) {
                stream.addTrack(e.track);
                if (opts.onStream) { try { opts.onStream(stream); } catch (err) { /* affichage seulement */ } }
            };
            mine.onicecandidate = function (e) {
                if (e.candidate) sendSignal(sb, liveId, hostHid, 'ice', { conn: thisConn, candidate: plainCand(e.candidate) });
            };
            mine.onconnectionstatechange = function () {
                if (pc !== mine) return;
                var s = mine.connectionState;
                if (s === 'connected') {
                    clearTimeout(attemptTimer); clearTimeout(unstableTimer);
                    tries = 0; connected = true;
                    setState('connected');
                } else if (s === 'disconnected') {
                    clearTimeout(unstableTimer);
                    unstableTimer = setTimeout(function () { if (pc === mine && mine.connectionState !== 'connected') retryOrFail(); }, INSTABLE_MAX_MS);
                } else if (s === 'failed') {
                    retryOrFail();
                }
            };

            // Si la connexion n'est pas établie dans le délai : on recommence (l'hôte remplace l'ancienne).
            attemptTimer = setTimeout(function () { if (pc === mine && mine.connectionState !== 'connected') retryOrFail(); }, ESSAI_MAX_MS);

            mine.createOffer().then(function (off) { return mine.setLocalDescription(off); }).then(function () {
                if (pc !== mine) return;
                return sendSignal(sb, liveId, hostHid, 'offer', { conn: thisConn, sdp: plainSdp(mine.localDescription) }).then(function (ok) {
                    if (!ok && pc === mine) { clearTimeout(attemptTimer); retryOrFail(); }
                });
            }).catch(function () { if (pc === mine) retryOrFail(); });
        }

        var signals = createSignals(sb, me, liveId, function (row) {
            if (stopped || !pc) return;
            var p = row.payload || {};
            if (p.conn !== conn) return;                       // message d'une tentative précédente
            if (row.kind === 'answer') {
                if (p.busy) { dropPc(); stopped = true; setState('busy'); return; }
                if (!p.sdp || remote) return;
                var mine = pc;
                mine.setRemoteDescription(p.sdp).then(function () {
                    if (pc !== mine) return;
                    remote = true;
                    queue.splice(0).forEach(function (c) { mine.addIceCandidate(c).catch(function () { /* candidat périmé */ }); });
                }).catch(function () { if (pc === mine) retryOrFail(); });
            } else if (row.kind === 'ice' && p.candidate) {
                if (remote && pc) pc.addIceCandidate(p.candidate).catch(function () { /* candidat périmé */ });
                else queue.push(p.candidate);
            }
        }, function () { return !connected || state !== 'connected'; });

        setState('connecting');
        signals.start();
        connect();

        return {
            get state() { return state; },
            destroy: function () {
                stopped = true;
                dropPc();
                signals.stop();
            },
            _signals: signals
        };
    }

    global.HubLive = { host: host, watch: watch, supported: supported, iceServers: iceServers };
})(window);

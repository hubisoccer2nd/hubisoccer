/* ============================================================
   HubISoccer — hub-call-global.js
   Appels entrants sur TOUTES les pages de l'espace privé + notifications
   d'appel hors de l'application.

   · Une bannière « X vous appelle » (Répondre / Refuser) apparaît sur
     n'importe quelle page de l'espace privé, avec sonnerie et vibration.
     « Répondre » ouvre la discussion qui décroche l'appel.
   · Les notifications push (service worker /sw.js) préviennent même quand
     l'application est fermée. iPhone/iPad : l'application doit d'abord être
     ajoutée à l'écran d'accueil (règle d'Apple).
   · Ce script est chargé par app-prive.js et app-prive-com.js.
   La page de discussion (discuss.html) gère elle-même l'écran d'appel.
   ============================================================ */
(function () {
    'use strict';
    var me = document.currentScript;
    if (!me || !me.src || window.__hubiCallGlobal) return;
    window.__hubiCallGlobal = true;

    var ROOT = new URL('../', me.src).href;
    var SB_URL = 'https://niewavngipvowwxxguqu.supabase.co';
    var SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
    var STORE = 'sb-niewavngipvowwxxguqu-auth-token';
    var chemin = location.pathname;
    var surDiscuss = /\/messagerie\/discuss\.html$/.test(chemin);
    var d = document;
    var UA = navigator.userAgent || '';
    var iOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
    var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

    /* ---------- 1. Application installable (manifeste + réglages iOS) ---------- */
    function entete() {
        var h = d.head; if (!h) return;
        function ajouter(tag, attrs, test) {
            if (d.querySelector(test)) return;
            var n = d.createElement(tag); Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); }); h.appendChild(n);
        }
        ajouter('link', { rel: 'manifest', href: ROOT + 'manifest.webmanifest' }, 'link[rel="manifest"]');
        ajouter('meta', { name: 'theme-color', content: '#551B8C' }, 'meta[name="theme-color"]');
        ajouter('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }, 'meta[name="apple-mobile-web-app-capable"]');
        ajouter('meta', { name: 'mobile-web-app-capable', content: 'yes' }, 'meta[name="mobile-web-app-capable"]');
        ajouter('meta', { name: 'apple-mobile-web-app-title', content: 'HubISoccer' }, 'meta[name="apple-mobile-web-app-title"]');
        ajouter('link', { rel: 'apple-touch-icon', href: ROOT + 'hubisapp/img/logo-navbar.png' }, 'link[rel="apple-touch-icon"]');
    }
    entete();

    /* ---------- 2. Session ---------- */
    function session() {
        try { var s = JSON.parse(localStorage.getItem(STORE) || 'null'); return s && s.access_token ? s : null; } catch (e) { return null; }
    }
    function jeton() { var s = session(); return s ? s.access_token : null; }
    function uid() {
        try { return JSON.parse(atob(jeton().split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return null; }
    }
    function attendre(test, ms, pas) {
        return new Promise(function (ok) {
            var t0 = Date.now();
            (function tour() { var v = test(); if (v) return ok(v); if (Date.now() - t0 > ms) return ok(null); setTimeout(tour, pas || 150); })();
        });
    }
    function charger(src) {
        return new Promise(function (ok, ko) { var s = d.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; d.head.appendChild(s); });
    }
    function client() {
        if (window.__SUPABASE_CLIENT && window.__SUPABASE_CLIENT.rpc) return window.__SUPABASE_CLIENT;
        if (!window.supabase) return null;
        // client en lecture de la session de la page : il ne la renouvelle pas lui-même (pas de course entre deux clients)
        return window.supabase.createClient(SB_URL, SB_KEY, { accessToken: function () { return Promise.resolve(jeton()); } });
    }

    /* ---------- 3. Notifications push ---------- */
    function b64u(buf) { var s = ''; var b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
    function cleVersBytes(b64) {
        var p = '='.repeat((4 - b64.length % 4) % 4); var r = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); var o = new Uint8Array(r.length);
        for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o;
    }
    function pushPossible() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }

    var HubPush = {
        status: function () {
            if (!pushPossible()) return (iOS && !standalone) ? 'ios-install' : 'unsupported';
            if (Notification.permission === 'denied') return 'denied';
            return Notification.permission === 'granted' ? 'granted' : 'default';
        },
        _cle: function () {
            var cache = null; try { cache = localStorage.getItem('hubi_vapid'); } catch (e) { /* ignoré */ }
            if (cache) return Promise.resolve(cache);
            return fetch(SB_URL + '/functions/v1/send-push?action=key', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + (jeton() || SB_KEY) } })
                .then(function (r) { if (!r.ok) throw new Error('clé indisponible'); return r.json(); })
                .then(function (j) { try { localStorage.setItem('hubi_vapid', j.publicKey); } catch (e) { /* ignoré */ } return j.publicKey; });
        },
        /* abonne cet appareil (sans jamais redemander la permission) */
        ensureSubscribed: function () {
            if (!pushPossible() || Notification.permission !== 'granted' || !session()) return Promise.resolve(false);
            var sb = HubPush._sb || client(); if (!sb) return Promise.resolve(false);
            return navigator.serviceWorker.register(ROOT + 'sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
                return HubPush._cle().then(function (cle) {
                    return reg.pushManager.getSubscription().then(function (sub) {
                        if (sub && sub.options && sub.options.applicationServerKey && b64u(sub.options.applicationServerKey) !== cle) {
                            return sub.unsubscribe().then(function () { return null; });
                        }
                        return sub;
                    }).then(function (sub) {
                        return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleVersBytes(cle) });
                    });
                });
            }).then(function (sub) {
                var marque = sub.endpoint + '|' + new Date().toISOString().slice(0, 10);
                var deja = null; try { deja = localStorage.getItem('hubi_push_sync'); } catch (e) { /* ignoré */ }
                if (deja === marque) return true;
                return Promise.resolve(sb.rpc('push_subscribe', { p_endpoint: sub.endpoint, p_p256dh: b64u(sub.getKey('p256dh')), p_auth: b64u(sub.getKey('auth')), p_ua: UA.slice(0, 280) }))
                    .then(function (r) { if (r.error) throw r.error; try { localStorage.setItem('hubi_push_sync', marque); } catch (e) { /* ignoré */ } return true; });
            }).catch(function (e) { if (window.console) console.warn('[HubISoccer] notifications :', e && e.message); return false; });
        },
        /* à appeler depuis un geste de l'utilisateur (bouton) */
        enable: function () {
            if (!pushPossible()) return Promise.resolve(HubPush.status());
            return Notification.requestPermission().then(function (p) { return p === 'granted' ? HubPush.ensureSubscribed().then(function () { return 'granted'; }) : p; });
        }
    };
    window.HubPush = HubPush;

    /* ---------- 4. Habillage (injecté, charte HubISoccer) ---------- */
    function style() {
        if (d.getElementById('hubiCallStyle')) return;
        var s = d.createElement('style'); s.id = 'hubiCallStyle';
        s.textContent =
            '#hubiCallBanner{position:fixed;left:0;right:0;top:0;z-index:2147483000;display:flex;justify-content:center;padding:calc(env(safe-area-inset-top,0px) + 10px) 10px 0;pointer-events:none;font-family:Poppins,system-ui,sans-serif;animation:hubiDown .28s ease-out}' +
            '#hubiCallBanner .hc-box{box-sizing:border-box;pointer-events:auto;width:100%;max-width:560px;display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:18px;color:#fff;background:linear-gradient(135deg,#551B8C,#2f0e52);box-shadow:0 14px 40px rgba(22,22,31,.45);border:1px solid rgba(255,204,0,.55)}' +
            '#hubiCallBanner .hc-av{flex:0 0 auto;width:52px;height:52px;border-radius:50%;background:#FFCC00;color:#16161F;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.1rem;overflow:hidden;position:relative}' +
            '#hubiCallBanner .hc-av img{width:100%;height:100%;object-fit:cover}' +
            '#hubiCallBanner .hc-txt{flex:1 1 auto;min-width:0}' +
            '#hubiCallBanner .hc-nom{font-weight:700;font-size:1rem;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
            '#hubiCallBanner .hc-sub{font-size:.82rem;opacity:.85}' +
            '#hubiCallBanner button{flex:0 0 auto;width:52px;height:52px;border:0;border-radius:50%;color:#fff;font-size:1.15rem;cursor:pointer;display:flex;align-items:center;justify-content:center}' +
            '#hubiCallBanner .hc-oui{background:#27ae60}#hubiCallBanner .hc-non{background:#e74c3c}' +
            '#hubiCallBanner button:focus-visible{outline:3px solid #FFCC00;outline-offset:2px}' +
            '@keyframes hubiDown{from{transform:translateY(-120%)}to{transform:none}}' +
            '#hubiPushPrompt{position:fixed;left:12px;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:2147482000;display:flex;justify-content:center;pointer-events:none;font-family:Poppins,system-ui,sans-serif}' +
            '#hubiPushPrompt .hp-box{box-sizing:border-box;pointer-events:auto;width:100%;max-width:520px;background:#fff;color:#16161F;border-radius:16px;padding:12px 14px;box-shadow:0 10px 32px rgba(22,22,31,.25);border:1px solid rgba(85,27,140,.25);display:flex;gap:12px;align-items:center}' +
            '#hubiPushPrompt .hp-ic{flex:0 0 auto;width:40px;height:40px;border-radius:50%;background:#551B8C;color:#FFCC00;display:flex;align-items:center;justify-content:center}' +
            '#hubiPushPrompt .hp-txt{flex:1 1 auto;font-size:.86rem;line-height:1.35}' +
            '#hubiPushPrompt .hp-act{display:flex;flex-direction:column;gap:6px;flex:0 0 auto}' +
            '#hubiPushPrompt button{border:0;border-radius:10px;padding:9px 12px;font-weight:600;font-size:.82rem;cursor:pointer;min-height:40px}' +
            '#hubiPushPrompt .hp-ok{background:#551B8C;color:#fff}#hubiPushPrompt .hp-plus{background:#f0eef4;color:#16161F}' +
            '@media (min-width:900px){#hubiPushPrompt{bottom:24px;left:auto;right:24px;justify-content:flex-end}}';
        d.head.appendChild(s);
    }
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function initiales(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (m) { return m[0] || ''; }).join('').toUpperCase() || '?'; }

    /* ---------- 5. Bannière d'appel entrant (pages autres que la discussion) ---------- */
    var banniere = null;
    function montrerAppel(call, peer, moteur) {
        style(); cacherAppel();
        banniere = d.createElement('div'); banniere.id = 'hubiCallBanner'; banniere.setAttribute('role', 'alertdialog'); banniere.setAttribute('aria-live', 'assertive');
        banniere.innerHTML =
            '<div class="hc-box">' +
            '<div class="hc-av">' + (peer.avatar ? '<img alt="" src="' + esc(peer.avatar) + '">' : esc(initiales(peer.name))) + '</div>' +
            '<div class="hc-txt"><div class="hc-nom">' + esc(peer.name) + '</div><div class="hc-sub">' + (call.call_type === 'video' ? 'Appel vidéo entrant…' : 'Appel audio entrant…') + '</div></div>' +
            '<button type="button" class="hc-non" aria-label="Refuser l\'appel"><i class="fas fa-phone-slash" aria-hidden="true"></i></button>' +
            '<button type="button" class="hc-oui" aria-label="Répondre à l\'appel"><i class="fas fa-phone" aria-hidden="true"></i></button>' +
            '</div>';
        d.body.appendChild(banniere);
        banniere.querySelector('.hc-non').addEventListener('click', function () { moteur.reject(); });
        banniere.querySelector('.hc-oui').addEventListener('click', function () {
            var url = ROOT + 'hubisapp/shared/messagerie/discuss.html?conv=' + encodeURIComponent(call.conversation_id) + '&callId=' + encodeURIComponent(call.id) + '&autoanswer=1';
            moteur.destroy();                 // la discussion reprend l'appel encore en train de sonner
            location.href = url;
        });
    }
    function cacherAppel() { if (banniere && banniere.parentNode) banniere.parentNode.removeChild(banniere); banniere = null; }

    /* ---------- 6. Invitation à activer les notifications ---------- */
    function invitation() {
        var fichier = chemin.split('/').pop();
        if (['conversation.html', 'feed.html'].indexOf(fichier) === -1 || d.getElementById('hubiPushPrompt')) return;
        var st = HubPush.status();
        if (['default', 'ios-install'].indexOf(st) === -1) return;
        var cle = 'hubi_push_dismiss_' + st, dernier = 0;
        try { dernier = Number(localStorage.getItem(cle) || 0); } catch (e) { /* ignoré */ }
        if (Date.now() - dernier < (st === 'ios-install' ? 14 : 7) * 86400000) return;
        style();
        var n = d.createElement('div'); n.id = 'hubiPushPrompt';
        var texte = st === 'ios-install'
            ? '<strong>Recevoir les appels sur iPhone / iPad</strong><br>Touchez <i class="fas fa-arrow-up-from-bracket" aria-hidden="true"></i> Partager, puis « Sur l\'écran d\'accueil », et ouvrez HubISoccer depuis cette icône.'
            : '<strong>Être prévenu des appels</strong><br>Même quand l\'application est fermée, comme un appel normal.';
        n.innerHTML = '<div class="hp-box" role="region" aria-label="Notifications d\'appel"><div class="hp-ic"><i class="fas fa-bell" aria-hidden="true"></i></div><div class="hp-txt">' + texte + '</div><div class="hp-act">' +
            (st === 'default' ? '<button type="button" class="hp-ok">Activer</button>' : '') + '<button type="button" class="hp-plus">' + (st === 'default' ? 'Plus tard' : 'Compris') + '</button></div></div>';
        d.body.appendChild(n);
        function fermer() { try { localStorage.setItem(cle, String(Date.now())); } catch (e) { /* ignoré */ } if (n.parentNode) n.parentNode.removeChild(n); }
        n.querySelector('.hp-plus').addEventListener('click', fermer);
        var ok = n.querySelector('.hp-ok');
        if (ok) ok.addEventListener('click', function () { HubPush.enable().then(function () { if (n.parentNode) n.parentNode.removeChild(n); }); });
    }

    /* ---------- 7. Démarrage ---------- */
    function demarrer() {
        if (!session() || /\/authprive\/users\//.test(chemin)) return;
        attendre(function () { return client(); }, 8000).then(function (sb) {
            if (!sb) return;
            HubPush._sb = sb;
            HubPush.ensureSubscribed();
            invitation();
            if (surDiscuss) return;                                   // la page de discussion a son propre moteur
            var sub = uid(); if (!sub) return;
            Promise.resolve(sb.from('supabaseAuthPrive_profiles').select('hubisoccer_id, full_name, display_name, avatar_url').eq('auth_uuid', sub).maybeSingle()).then(function (r) {
                var p = r.data; if (!p) return;
                return (window.HubCall ? Promise.resolve() : charger(ROOT + 'assets/hub-ice-config.js').catch(function () { /* facultatif */ }).then(function () { return charger(ROOT + 'hubisapp/shared/messagerie/hub-call.js'); })).then(function () {
                    if (!window.HubCall || !HubCall.supported()) return;
                    var moteur = HubCall.create({ sb: sb, me: p, getToken: jeton });
                    window.__hubiCallEngine = moteur;
                    moteur.on('incoming', function (call, peer) { montrerAppel(call, peer, moteur); });
                    moteur.on('ended', cacherAppel);
                    d.addEventListener('visibilitychange', function () { if (!d.hidden && moteur._poll) moteur._poll(); });
                    window.addEventListener('focus', function () { if (moteur._poll) moteur._poll(); });
                });
            }).catch(function (e) { if (window.console) console.warn('[HubISoccer] appels :', e && e.message); });
        });
    }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();

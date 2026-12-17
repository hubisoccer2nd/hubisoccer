/* ============================================================
   HubISoccer — service worker (notifications push uniquement)
   ------------------------------------------------------------
   · Aucune mise en cache et aucun traitement des requêtes : le site se
     comporte exactement comme sans service worker.
   · Affiche les appels entrants et les notifications reçues par push,
     même quand l'application est fermée.
   · Un appui sur « Répondre » (ou sur la notification) ouvre la page de
     discussion qui décroche l'appel.
   ============================================================ */
'use strict';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });

function page(chemin) { return new URL(chemin, self.registration.scope).href; }
var ICONE = page('hubisapp/img/logo-navbar.png');

self.addEventListener('push', function (event) {
    var data = {};
    try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }

    if (data.kind === 'call') {
        var video = data.callType === 'video';
        var url = page('hubisapp/shared/messagerie/discuss.html?conv=' + encodeURIComponent(data.convId) + '&callId=' + encodeURIComponent(data.callId));
        var options = {
            body: video ? 'Appel vidéo entrant' : 'Appel audio entrant',
            icon: data.fromAvatar || ICONE,
            badge: ICONE,
            tag: 'call-' + data.callId,
            renotify: true,
            requireInteraction: true,
            vibrate: [500, 250, 500, 250, 500, 250, 500],
            data: { url: url, callId: data.callId },
            actions: [
                { action: 'answer', title: 'Répondre' },
                { action: 'decline', title: 'Refuser' }
            ]
        };
        event.waitUntil(
            self.registration.showNotification((data.fromName || 'Un membre') + ' vous appelle', options).then(function () {
                // une sonnerie ne reste pas affichée indéfiniment : l'appel expire côté serveur
                return new Promise(function (fin) {
                    setTimeout(function () {
                        self.registration.getNotifications({ tag: 'call-' + data.callId }).then(function (liste) {
                            liste.forEach(function (n) { n.close(); });
                            fin();
                        });
                    }, 60000);
                });
            })
        );
        return;
    }

    event.waitUntil(self.registration.showNotification(data.title || 'HubISoccer', {
        body: data.message || 'Vous avez une nouvelle notification.',
        icon: ICONE,
        badge: ICONE,
        data: { url: page('hubisapp/shared/community/notifications.html') }
    }));
});

self.addEventListener('notificationclick', function (event) {
    var n = event.notification;
    n.close();
    if (event.action === 'decline') return;                     // refuser = ignorer ; l'appel expire de lui-même
    var url = (n.data && n.data.url) || page('hubisapp/shared/messagerie/conversation.html');
    if (event.action === 'answer' || (n.data && n.data.callId)) url += (url.indexOf('?') >= 0 ? '&' : '?') + 'autoanswer=1';

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (fenetres) {
            for (var i = 0; i < fenetres.length; i++) {
                var f = fenetres[i];
                if ('navigate' in f && 'focus' in f) {
                    return f.focus().then(function (c) { return (c || f).navigate(url); }).catch(function () { return self.clients.openWindow(url); });
                }
            }
            return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
        })
    );
});

self.addEventListener('pushsubscriptionchange', function (event) {
    // l'abonnement est renouvelé à la prochaine ouverture de l'application (hub-call-global.js)
    event.waitUntil(Promise.resolve());
});

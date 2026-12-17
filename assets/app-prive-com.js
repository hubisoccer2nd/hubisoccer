/* ============================================================
   HUBISOCCER — VERSION « APPLICATION » · COMMUNAUTÉ ET MESSAGERIE (espace privé)
   ------------------------------------------------------------
   Les pages de hubisapp/shared/community/ et hubisapp/shared/messagerie/
   gardent leur barre du haut et leur menu : leurs scripts s'y appuient.
   Ce fichier ne fait que deux choses :
     1. poser la classe « app-c » sur <html> (elle active les feuilles
        « VERSION « APPLICATION » » de chaque page) ;
     2. ajouter, sur téléphone, la barre d'onglets du bas :
        Fil · Recherche · Messages · Alertes · Menu.
   Il se charge dans <head>, avant les feuilles de style.
   ============================================================ */
(function () {
    'use strict';
    var racine = document.documentElement;
    racine.classList.add('app-c');

    // appels entrants sur toutes les pages + notifications d'appel (voir hub-call-global.js)
    try {
        var csGlobal = document.currentScript;
        if (csGlobal && csGlobal.src) {
            var gs = document.createElement('script');
            gs.src = new URL('hub-call-global.js', csGlobal.src).href;
            document.head.appendChild(gs);
        }
    } catch (e) { /* facultatif */ }

    var chemin = location.pathname;
    var fichier = (chemin.split('/').pop() || '').replace(/\.html$/, '');
    var dansMsg = /\/messagerie\//.test(chemin);

    // pages plein écran ou d'amorçage : pas de barre d'onglets
    var SANS_ONGLETS = ['discuss', 'live', 'stories', 'stories-view', 'feed-setup', 'diagnostic', 'construction'];
    if (SANS_ONGLETS.indexOf(fichier) !== -1) { racine.classList.add('ac-sans-onglets'); return; }

    // chemins relatifs à la page courante (community/ et messagerie/ sont voisins)
    var vers = dansMsg ? '../community/' : '';
    var versMsg = dansMsg ? '' : '../messagerie/';

    var ONGLETS = [
        { id: 'feed', ic: 'fa-newspaper', txt: 'Fil', href: vers + 'feed.html', pages: ['feed', 'post-view', 'profil-feed', 'settings-feed'] },
        { id: 'search', ic: 'fa-search', txt: 'Recherche', href: vers + 'search.html', pages: ['search'] },
        { id: 'msg', ic: 'fa-comment-dots', txt: 'Messages', href: versMsg + 'conversation.html', pages: ['conversation', 'profil-msg', 'settings-msg'] },
        { id: 'notif', ic: 'fa-bell', txt: 'Alertes', href: vers + 'notifications.html', pages: ['notifications'] }
    ];

    function batir() {
        if (document.querySelector('.ac-tabs')) return;
        var nav = document.createElement('nav');
        nav.className = 'ac-tabs';
        nav.setAttribute('aria-label', 'Navigation principale');
        var html = '';
        ONGLETS.forEach(function (o) {
            var actif = o.pages.indexOf(fichier) !== -1;
            html += '<a class="ac-it' + (actif ? ' active' : '') + '" href="' + o.href + '"' + (actif ? ' aria-current="page"' : '') + '>' +
                '<i class="fas ' + o.ic + '"></i><span>' + o.txt + '</span></a>';
        });
        html += '<button type="button" class="ac-it ac-menu" aria-label="Menu"><i class="fas fa-bars"></i><span>Menu</span></button>';
        nav.innerHTML = html;
        document.body.appendChild(nav);
        racine.classList.add('ac-avec-onglets');

        // « Menu » ouvre le menu propre à la page ; à défaut, le profil
        nav.querySelector('.ac-menu').addEventListener('click', function () {
            var t = document.getElementById('menuToggle');
            if (t) { t.click(); return; }
            location.href = vers + 'profil-feed.html';
        });

        // pastille des alertes : reprend celle de la barre du haut quand elle s'affiche
        var badge = document.getElementById('notifBadge');
        if (badge) {
            var cible = nav.querySelector('a[href$="notifications.html"]');
            var maj = function () {
                var n = parseInt(badge.textContent, 10) || 0;
                var p = cible.querySelector('.ac-badge');
                if (n > 0 && badge.style.display !== 'none') {
                    if (!p) { p = document.createElement('b'); p.className = 'ac-badge'; cible.appendChild(p); }
                    p.textContent = n > 9 ? '9+' : n;
                } else if (p) p.remove();
            };
            maj();
            new MutationObserver(maj).observe(badge, { childList: true, characterData: true, subtree: true, attributes: true });
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', batir);
    else batir();
})();

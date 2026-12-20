/* ============================================================
   HUBISOCCER — COQUE « APPLICATION »
   ------------------------------------------------------------
   Ce script entoure chaque page publique d'une navigation de
   type application :
     · téléphone  : barre d'onglets en bas (iPhone / Android)
     · tablette   : rail latéral
     · ordinateur : menu latéral complet + barre du haut

   CE QUI N'EST PAS TOUCHÉ
   · Le sélecteur de langue (#langSelect) est DÉPLACÉ tel quel
     dans la barre du haut : même élément, mêmes écouteurs.
   · #logoutBtn, .user-badge et #userName (pages connectées)
     sont déplacés de la même façon.
   · L'ancienne barre <nav> reste dans la page, simplement
     masquée : aucun script de page ne perd un élément.

   Pour désactiver la coque sur une page : <body data-app="none">.
   Pour tout annuler : retirer les deux balises (app.css, app.js).
   ============================================================ */
(function () {
    'use strict';
    var d = document, h = d.documentElement;
    var me = d.currentScript;
    if (!me || !me.src) return;

    h.classList.add('app');
    var UA = navigator.userAgent || '';
    var iOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
    h.classList.add(iOS ? 'os-ios' : /Android/.test(UA) ? 'os-android' : 'os-web');

    /* racine du site, déduite de l'adresse de ce script : marche
       aussi bien sur hubisoccer.site que sous /hubisoccer/ ou en local */
    var ROOT = new URL('../', me.src).href;
    var ROOT_PATH = new URL(ROOT).pathname;
    var REL = decodeURIComponent(location.pathname.slice(ROOT_PATH.length)).replace(/index\.html$/, '');

    /* ───────── LA CARTE DU SITE (source unique) ───────── */
    // [adresse, libellé, icône FontAwesome, couleur, description]
    var GROUPES = [
        ['Explorer', [
            ['actualites/', 'Actualités', 'newspaper', 'vio', 'Les nouvelles du hub'],
            ['scouting/', 'Scouting', 'search', 'corps', 'Le réseau de détection'],
            ['tournoi/', 'Tournoi', 'trophy', 'or', 'Inscris ton équipe'],
            ['matchs/', 'Matchs', 'futbol', 'ame', 'Calendrier et scores'],
            ['resultats/', 'Résultats', 'poll', 'esprit', 'Les résultats officiels'],
            ['clubs/', 'Nos clubs', 'shield-alt', 'esprit', 'Les clubs partenaires']
        ]],
        ['Rejoindre', [
            ['premier-pas/', 'Premier-Pas', 'seedling', 'esprit', 'Le parcours d’entrée'],
            ['acteurs/', 'Devenir acteur', 'theater-masks', 'ame', 'Coach, agent, parrain…'],
            ['artiste-adhesion/', 'Devenir artiste', 'palette', 'ame', 'Chant, danse, cinéma…'],
            ['affiliation/', 'Affiliation', 'handshake', 'vio', 'Affilie ton club']
        ]],
        ['Créer', [
            ['createur_logo/', 'Studio Logo', 'shapes', 'or', 'Dessine ton logo'],
            ['createur_affiche/', 'Studio Affiche', 'image', 'or', 'Compose ton affiche'],
            ['hubisoccer-designer/', 'Designer', 'pen-nib', 'vio', 'L’espace des créateurs'],
            ['verify/', 'Vérifier une licence', 'id-card', 'vio', 'Contrôle un numéro']
        ]],
        ['Boutique & échanges', [
            ['e-marketing/', 'Marché', 'shopping-bag', 'esprit', 'Maillots et équipements'],
            ['hub-community/', 'Hub Community', 'users', 'corps', 'Le fil de la communauté'],
            ['messagerie-publique/', 'Messagerie', 'comments', 'ame', 'Écris à un membre']
        ]],
        ['Savoir +', [
            ['processus/', 'Processus', 'route', 'vio', 'Comment ça marche'],
            ['esp/', 'Savoir+', 'info-circle', 'ame', 'Pour aller plus loin'],
            ['partenaires/', 'Partenaires', 'handshake', 'corps', 'Ceux qui nous soutiennent'],
            ['faq/', 'Questions fréquentes', 'question-circle', 'or', 'Les réponses rapides'],
            ['contact/', 'Aide & contact', 'life-ring', 'esprit', 'Écris-nous'],
            ['cgu/', 'Conditions d’utilisation', 'file-contract', 'vio', 'Le cadre du service'],
            ['mentions-legales/', 'Mentions légales', 'balance-scale', 'vio', 'Informations légales']
        ]]
    ];
    var MOI = [
        ['Mon compte', [
            ['hubisapp/authprive/users/login.html', 'Me connecter', 'sign-in-alt', 'vio', 'Accède à ton espace'],
            ['hubisapp/authprive/users/signup.html', 'Créer mon compte', 'user-plus', 'or', 'Rejoins le hub']
        ]],
        ['Mes parcours', [
            ['premier-pas-login/', 'Suivi Premier-Pas', 'seedling', 'esprit', 'Où en est ton dossier'],
            ['acteurs-login/', 'Espace acteur', 'theater-masks', 'ame', 'Suivi de ta candidature'],
            ['artistes-login/', 'Espace artiste', 'palette', 'ame', 'Suivi de ton adhésion'],
            ['affilie-login/', 'Espace affilié', 'handshake', 'vio', 'Ton affiliation']
        ]],
        ['Clubs & tournois', [
            ['clubs/gestion/nos-clubs-login.html', 'Espace club', 'shield-alt', 'esprit', 'Coach, parrain, talent'],
            ['tournoi/connexion-tournoi.html', 'Mon équipe de tournoi', 'trophy', 'or', 'Connexion au tournoi'],
            ['portefeuille/', 'Portefeuille', 'wallet', 'esprit', 'Dépôts et retraits']
        ]],
        ['Créer', [
            ['createur_logo/', 'Studio Logo', 'shapes', 'or', 'Dessine ton logo'],
            ['createur_affiche/', 'Studio Affiche', 'image', 'or', 'Compose ton affiche'],
            ['hubisoccer-designer/', 'Espace créateur', 'pen-nib', 'vio', 'Ton tableau de bord']
        ]]
    ];
    // les cinq onglets
    var ONGLETS = [
        ['', 'Accueil', 'home', 'accueil'],
        ['explorer/', 'Explorer', 'compass', 'explorer'],
        ['e-marketing/', 'Marché', 'shopping-bag', 'marche'],
        ['hub-community/', 'Communauté', 'comments', 'communaute'],
        ['moi/', 'Moi', 'user', 'moi']
    ];
    // à quel onglet appartient une page
    function ongletDe(rel) {
        if (rel === '' || rel === 'index.html') return 'accueil';
        if (/^explorer\//.test(rel)) return 'explorer';
        if (/^e-marketing\//.test(rel)) return 'marche';
        if (/^(hub-community|messagerie-publique|messagerie-privee)\//.test(rel)) return 'communaute';
        if (/^(moi|suivi|suivi-acteur|artiste-suivi|portefeuille|premier-pas-login|acteurs-login|artistes-login|affilie-login|clubs\/gestion|tournoi\/(connexion|dashboard|gerer|composer))/.test(rel)) return 'moi';
        return 'explorer';
    }
    var TAB = ongletDe(REL);

    // icône par défaut d'un lien de menu qui n'en a pas, d'après son adresse et son libellé
    function iconePour(t) {
        t = t.toLowerCase();
        var T = [['dash|tableau', 'tachometer-alt'], ['equipe|team|composer|gerer', 'users'], ['match', 'futbol'], ['classement|rank', 'list-ol'],
            ['messag|message', 'comments'], ['portefeuille|wallet', 'wallet'], ['contrat|contract', 'file-signature'], ['presence', 'clipboard-check'],
            ['perform|stat', 'chart-line'], ['mur|club', 'bullhorn'], ['result', 'trophy'], ['profil|profile', 'user'], ['tournoi|tournament', 'trophy'],
            ['aide|help|contact', 'life-ring'], ['accueil|home', 'home'], ['suivi|track', 'search'], ['scouting', 'search'], ['processus|process', 'route'],
            ['affiliation', 'handshake'], ['community|communaut', 'comments'], ['market|marche', 'shopping-bag'], ['clubs', 'shield-alt'], ['acteur|actor', 'theater-masks'],
            ['artiste|artist', 'palette'], ['connexion|login', 'sign-in-alt'], ['premier', 'seedling'], ['esp\\b|savoir', 'info-circle'], ['designer', 'pen-nib']];
        for (var k = 0; k < T.length; k++) if (new RegExp(T[k][0]).test(t)) return T[k][1];
        return 'circle';
    }

    /* ───────── OUTILS ───────── */
    function el(tag, cls, html) { var n = d.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
    function ic(nom) { return '<i class="fas fa-' + nom + '" aria-hidden="true"></i>'; }
    function url(rel) { return ROOT + rel; }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function estIci(rel) { return rel === REL || (rel !== '' && rel.slice(-1) === '/' && REL.indexOf(rel) === 0); }
    function titreCourt() {
        var cherche = null;
        GROUPES.concat(MOI).forEach(function (g) { g[1].forEach(function (p) { if (!cherche && estIci(p[0])) cherche = p[1]; }); });
        if (cherche) return cherche;
        var t = (d.title || 'HubISoccer').split(/\s[–|\-—]\s/)[0].trim();
        return t.length > 28 ? t.slice(0, 26) + '…' : t;
    }
    function fontAwesome() {
        if (d.querySelector('link[href*="font-awesome"], link[href*="fontawesome"]')) return;
        var l = el('link'); l.rel = 'stylesheet';
        l.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0-beta3/css/all.min.css';
        d.head.appendChild(l);
    }
    function logoSrc() { return url('public/img/logo-navbar.png'); }

    /* ───────── LES TUILES DES PAGES « HUB » ───────── */
    function tuile(p) {
        return '<a class="ap-tile" href="' + url(p[0]) + '" data-q="' + esc((p[1] + ' ' + p[4]).toLowerCase()) + '">' +
            '<span class="ap-ico c-' + p[3] + '">' + ic(p[2]) + '</span>' +
            '<span class="ap-tile-tx"><b>' + esc(p[1]) + '</b><small>' + esc(p[4]) + '</small></span></a>';
    }
    function rendreHub(zone, groupes) {
        zone.innerHTML = groupes.map(function (g) {
            return '<section class="ap-hub-group"><h2>' + esc(g[0]) + '</h2><div class="ap-tiles">' + g[1].map(tuile).join('') + '</div></section>';
        }).join('') + '<p class="ap-hub-vide" hidden>Aucune rubrique ne correspond à ta recherche.</p>';
    }
    function filtrerHub(zone, q) {
        q = (q || '').toLowerCase().trim();
        var vu = 0;
        zone.querySelectorAll('.ap-tile').forEach(function (t) {
            var ok = !q || t.getAttribute('data-q').indexOf(q) !== -1;
            t.hidden = !ok; if (ok) vu++;
        });
        zone.querySelectorAll('.ap-hub-group').forEach(function (g) { g.hidden = !g.querySelector('.ap-tile:not([hidden])'); });
        var v = zone.querySelector('.ap-hub-vide'); if (v) v.hidden = vu > 0;
    }

    /* ───────── LA COQUE ───────── */
    function batir() {
        if (d.body.getAttribute('data-app') === 'none') { h.classList.remove('app'); return; }
        fontAwesome();
        var legacy = d.querySelector('body > nav, body > .container > nav') || d.querySelector('nav');
        var langue = d.getElementById('langSelect');
        // page de session : ancienne barre avec ses propres liens ET un bouton de déconnexion
        // (même si elle porte aussi le sélecteur de langue, comme les pages du tournoi)
        var espaceMembre = !!legacy && !!legacy.querySelector('.nav-links') && (!langue || !!legacy.querySelector('#logoutBtn'));
        h.classList.add(espaceMembre ? 'ap-membre' : 'ap-site');
        if (legacy) legacy.classList.add('ap-legacy');

        var racine = (REL === '' || REL === 'index.html');
        var estOnglet = ONGLETS.some(function (o) { return o[0] === REL; });

        /* ---- barre du haut ---- */
        var top = el('header', 'ap-top');
        if (!racine) top.classList.add('ap-sub');
        var gauche = el('div', 'ap-top-l');
        if (!racine && !estOnglet) {
            var retour = el('button', 'ap-back', ic('chevron-left'));
            retour.type = 'button'; retour.setAttribute('aria-label', 'Retour');
            retour.addEventListener('click', function () {
                if (history.length > 1 && d.referrer && d.referrer.indexOf(location.origin) === 0) history.back();
                else location.href = espaceMembre ? url('moi/') : url('explorer/');
            });
            gauche.appendChild(retour);
            top.classList.add('ap-deep');
        }
        var marque = el('a', 'ap-brand', '<img src="' + logoSrc() + '" alt="" width="36" height="36"><span class="ap-brand-t">HubISoccer<small>The Hub of Inspiration</small></span>');
        marque.href = url('');
        gauche.appendChild(marque);
        var titre = el('div', 'ap-title');
        titre.textContent = (legacy && legacy.querySelector('.nav-title')) ? legacy.querySelector('.nav-title').textContent.trim() : titreCourt();
        gauche.appendChild(titre);
        top.appendChild(gauche);

        var recherche = null;
        if (!espaceMembre) {
            recherche = el('form', 'ap-search', ic('search') + '<input type="search" name="q" placeholder="Rechercher une rubrique…" autocomplete="off" aria-label="Rechercher une rubrique">');
            recherche.setAttribute('role', 'search');
            recherche.addEventListener('submit', function (e) {
                e.preventDefault();
                var q = recherche.q.value.trim();
                var zone = d.querySelector('[data-hub]');
                if (zone) filtrerHub(zone, q);
                else location.href = url('explorer/') + (q ? '?q=' + encodeURIComponent(q) : '');
            });
            recherche.q.addEventListener('input', function () { var zone = d.querySelector('[data-hub]'); if (zone) filtrerHub(zone, recherche.q.value); });
            top.appendChild(recherche);
        } else { top.appendChild(el('div', 'ap-sp')); }

        var droite = el('div', 'ap-top-r');
        if (!espaceMembre) {
            var loupe = el('a', 'ap-ic ap-loupe', ic('search')); loupe.href = url('explorer/?focus=1'); loupe.setAttribute('aria-label', 'Rechercher');
            droite.appendChild(loupe);
        }
        if (langue) { langue.classList.add('ap-lang'); droite.appendChild(langue); }
        var badge = legacy && legacy.querySelector('.user-badge'); if (badge) droite.appendChild(badge);
        var sortie = legacy ? legacy.querySelector('#logoutBtn') : null; if (sortie) { sortie.classList.add('ap-logout'); if (sortie.querySelector('i')) sortie.classList.add('ap-lo-icone'); droite.appendChild(sortie); }
        if (!espaceMembre) {
            var cx = el('a', 'ap-cta ap-cta-line', 'Connexion'); cx.href = url('hubisapp/authprive/users/login.html');
            var ins = el('a', 'ap-cta ap-cta-gold', 'S’inscrire'); ins.href = url('hubisapp/authprive/users/signup.html');
            droite.appendChild(cx); droite.appendChild(ins);
        }
        top.appendChild(droite);

        /* ---- éléments de navigation ---- */
        // Les liens que la page masque (ex. « Mon équipe » réservé au responsable) restent
        // masqués ici ; la lecture est refaite si la page les affiche plus tard.
        function lireItems() {
            var res = [];
            legacy.querySelectorAll('.nav-links a').forEach(function (a) {
                if (a.id === 'logoutBtn' || a === sortie) return;
                if (a.hidden || a.style.display === 'none') return;
                var i = a.querySelector('i');
                var label = a.textContent.replace(/\s+/g, ' ').trim();
                var cible = a.getAttribute('href') || '#';
                var abs = new URL(cible, location.href);
                res.push({ href: a.href, label: label,
                    icon: i ? (i.className.match(/fa-([\w-]+)/g) || ['fa-circle']).filter(function (c) { return c !== 'fa-fw'; })[0].slice(3) : iconePour(cible + ' ' + label),
                    on: a.classList.contains('active') || (abs.pathname === location.pathname && cible.charAt(0) !== '#') });
            });
            return res;
        }

        /* ---- barre d'onglets (téléphone) ---- */
        var tabs = el('nav', 'ap-tabs'); tabs.setAttribute('aria-label', 'Navigation principale');
        var rail = el('aside', 'ap-rail'); rail.setAttribute('aria-label', 'Navigation');
        var side = el('aside', 'ap-side'); side.setAttribute('aria-label', 'Menu');

        function lien(cls, href, icone, label, on, i18n) {
            var a = el('a', cls + (on ? ' on' : ''), ic(icone) + '<span>' + esc(label) + '</span>');
            a.href = href; if (on) a.setAttribute('aria-current', 'page'); return a;
        }

        if (!espaceMembre) {
            ONGLETS.forEach(function (o) {
                var on = o[3] === TAB;
                tabs.appendChild(lien('ap-it', url(o[0]), o[2], o[1], on));
                rail.appendChild(lien('ap-it', url(o[0]), o[2], o[1], on));
            });
            // rail : logo en haut, connexion en bas
            var lg = el('a', 'ap-rail-logo', '<img src="' + logoSrc() + '" alt="HubISoccer" width="52" height="52">'); lg.href = url('');
            rail.insertBefore(lg, rail.firstChild);
            rail.appendChild(el('span', 'ap-grow'));
            rail.appendChild(lien('ap-it', url('hubisapp/authprive/users/login.html'), 'user-circle', 'Connexion', false));

            // menu latéral complet
            var sb = el('a', 'ap-side-brand', '<img src="' + logoSrc() + '" alt="" width="46" height="46"><span>HubISoccer<small>The Hub of Inspiration</small></span>'); sb.href = url('');
            side.appendChild(sb);
            side.appendChild(lien('ap-sit', url(''), 'home', 'Accueil', TAB === 'accueil'));
            side.appendChild(lien('ap-sit', url('explorer/'), 'compass', 'Explorer', REL === 'explorer/'));
            GROUPES.slice(0, 4).forEach(function (g) {
                if (g[0] === 'Créer') return;
                side.appendChild(el('h6', '', esc(g[0])));
                g[1].slice(0, 4).forEach(function (p) { side.appendChild(lien('ap-sit', url(p[0]), p[2], p[1], estIci(p[0]))); });
            });
            side.appendChild(el('h6', '', 'Savoir +'));
            [GROUPES[4][1][0], GROUPES[4][1][1], GROUPES[4][1][4]].forEach(function (p) { side.appendChild(lien('ap-sit', url(p[0]), p[2], p[1], estIci(p[0]))); });
            var carte = el('div', 'ap-side-card', '<b>Rejoins le hub</b><a class="ap-cta ap-cta-gold" href="' + url('hubisapp/authprive/users/login.html') + '">Se connecter</a>');
            side.appendChild(carte);
        }
        // espaces connectés : le menu est (re)construit à partir de la page elle-même
        // Signature du menu affiché, et état de la feuille « Plus ».
        // Le menu est reconstruit à chaque modification d'attribut de la page
        // d'origine (observateur plus bas). Or un simple clic dans la page suffit à en
        // provoquer une (ex. le menu mobile d'origine retire sa classe « active » à
        // chaque clic) : la feuille « Plus » s'ouvrait puis était détruite 60 ms plus
        // tard — le bouton semblait ne rien faire. On ne reconstruit donc que si le
        // contenu du menu a réellement changé, et on garde la feuille ouverte si c'est le cas.
        var derniereSignature = null, feuilleOuverte = false;
        function remplirMembre() {
            var items = lireItems();
            var signature = JSON.stringify(items.map(function (it) { return [it.href, it.icon, it.label, !!it.on, it.i18n || '']; }));
            if (signature === derniereSignature && tabs.firstChild) return;
            derniereSignature = signature;
            tabs.innerHTML = ''; rail.innerHTML = ''; side.innerHTML = '';
            var vieille = d.querySelector('.ap-sheet');
            if (vieille) { feuilleOuverte = !vieille.hidden; vieille.parentNode.removeChild(vieille); }
            var enAvant = items.slice(0, 4), reste = items.slice(4);
            // téléphone : 4 entrées + « Plus » quand il y en a davantage, sinon toutes (5 au plus)
            var visibles = items.length <= 5 ? items : enAvant;
            visibles.forEach(function (it) { tabs.appendChild(lien('ap-it', it.href, it.icon, it.label, it.on, it.i18n)); });
            if (items.length > 5) {
                var plus = el('button', 'ap-it ap-plus' + (reste.some(function (r) { return r.on; }) ? ' on' : ''), ic('ellipsis-h') + '<span>Plus</span>');
                plus.type = 'button';
                var feuille = el('div', 'ap-sheet'); feuille.hidden = !feuilleOuverte;
                feuille.innerHTML = '<div class="ap-sheet-bg"></div><div class="ap-sheet-box"><div class="ap-sheet-grip"></div></div>';
                var boite = feuille.querySelector('.ap-sheet-box');
                reste.forEach(function (it) { boite.appendChild(lien('ap-sit', it.href, it.icon, it.label, it.on, it.i18n)); });
                plus.addEventListener('click', function () { feuille.hidden = !feuille.hidden; });
                feuille.querySelector('.ap-sheet-bg').addEventListener('click', function () { feuille.hidden = true; });
                tabs.appendChild(plus); d.body.appendChild(feuille);
            }
            var lg2 = el('a', 'ap-rail-logo', '<img src="' + logoSrc() + '" alt="HubISoccer" width="52" height="52">'); lg2.href = url('');
            rail.appendChild(lg2);
            items.forEach(function (it) { rail.appendChild(lien('ap-it', it.href, it.icon, it.label, it.on, it.i18n)); });
            rail.appendChild(el('span', 'ap-grow'));
            rail.appendChild(lien('ap-it', url(''), 'arrow-left', 'Le site', false));

            var sb2 = el('a', 'ap-side-brand', '<img src="' + logoSrc() + '" alt="" width="46" height="46"><span>' + esc(titre.textContent || 'Mon espace') + '<small>HubISoccer</small></span>'); sb2.href = url('');
            side.appendChild(sb2);
            items.forEach(function (it) { side.appendChild(lien('ap-sit', it.href, it.icon, it.label, it.on, it.i18n)); });
            var retourSite = el('a', 'ap-side-back', ic('arrow-left') + ' Retour au site'); retourSite.href = url('');
            side.appendChild(retourSite);
        }
        if (espaceMembre) {
            remplirMembre();
            var attente = null;
            if (window.MutationObserver) new MutationObserver(function () { clearTimeout(attente); attente = setTimeout(remplirMembre, 60); })
                .observe(legacy, { attributes: true, subtree: true, attributeFilter: ['style', 'hidden', 'class'] });
        }

        d.body.insertBefore(top, d.body.firstChild);
        d.body.appendChild(side); d.body.appendChild(rail); d.body.appendChild(tabs);

        /* ---- pages « hub » : Explorer et Moi ---- */
        var zone = d.querySelector('[data-hub]');
        if (zone) {
            rendreHub(zone, zone.getAttribute('data-hub') === 'moi' ? MOI : GROUPES);
            var p = new URLSearchParams(location.search);
            if (p.get('q') && recherche) { recherche.q.value = p.get('q'); filtrerHub(zone, p.get('q')); }
            if (p.get('focus') && recherche) recherche.q.focus();
        }

        /* ---- la page défile : l'ombre de la barre du haut apparaît ---- */
        var ombre = function () { top.classList.toggle('ap-scrolled', (window.scrollY || h.scrollTop) > 4); };
        window.addEventListener('scroll', ombre, { passive: true }); ombre();

        h.classList.add('ap-ready');
    }


    /* ───────── FORMULAIRES EN ÉTAPES ─────────
       <form data-ap-steps> : le formulaire existant est découpé en
       étapes, une seule visible à la fois, avec « Retour » et
       « Continuer ». RIEN n'est réécrit : mêmes champs, mêmes id,
       même bouton d'envoi (placé dans la dernière étape), mêmes
       écouteurs. Avant de passer à l'étape suivante, les champs de
       l'étape en cours sont contrôlés : l'envoi final ne peut donc
       pas être bloqué par un champ caché et invalide. */
    function poids(n) {
        if (n.nodeType !== 1) return 0;
        if (n.matches('.form-row, .row, .grid-2, .two-cols')) return Math.max(1, n.querySelectorAll('.form-group, input:not([type=hidden]), select, textarea').length);
        if (n.matches('.form-group, .field, .form-field, .checkbox-group, .radio-group, .file-upload-box')) return 1;
        return n.querySelector('input:not([type=hidden]), select, textarea') ? 1 : 0;
    }
    function etapes(form) {
        if (form.__apEtapes) return;
        var soumettre = form.querySelector('[type="submit"], button:not([type])');
        var enfants = [].slice.call(form.children).filter(function (n) { return !(n.tagName === 'INPUT' && n.type === 'hidden') && n.tagName !== 'SCRIPT' && n.tagName !== 'STYLE'; });
        var sections = enfants.filter(function (n) { return n.matches('.form-section, fieldset, .section-title'); });
        var groupes = [];
        if (sections.length >= 2) {
            var courant = null;
            enfants.forEach(function (n) {
                if (n.matches('.form-section, fieldset, .section-title')) { courant = [n]; groupes.push(courant); }
                else if (courant) courant.push(n); else { courant = [n]; groupes.push(courant); }
            });
        } else {
            var total = enfants.reduce(function (a, n) { return a + poids(n); }, 0);
            if (total < 5) return;                          // formulaire court : inutile de le découper
            var nb = Math.min(5, Math.max(2, Math.ceil(total / 4)));
            var cible = Math.ceil(total / nb), acc = 0, cur = [];
            enfants.forEach(function (n) {
                cur.push(n); acc += poids(n);
                if (acc >= cible && groupes.length < nb - 1) { groupes.push(cur); cur = []; acc = 0; }
            });
            if (cur.length) groupes.push(cur);
        }
        if (groupes.length < 2) return;
        // le bouton d'envoi (et ce qui le suit) reste dans la dernière étape
        var dernier = groupes[groupes.length - 1];
        groupes.forEach(function (g, i) { if (i < groupes.length - 1) { var k = g.indexOf(soumettre); if (k > -1) { g.splice(k); } } });
        if (soumettre && dernier.indexOf(soumettre) === -1) dernier.push(soumettre);

        form.__apEtapes = true; form.classList.add('ap-steps-form');
        var barre = el('div', 'ap-stepper'); var nav = el('div', 'ap-steps-nav');
        var prec = el('button', 'ap-prev', ic('arrow-left') + ' Retour'); prec.type = 'button';
        var suiv = el('button', 'ap-next', 'Continuer ' + ic('arrow-right')); suiv.type = 'button';
        nav.appendChild(prec); nav.appendChild(suiv);
        form.insertBefore(barre, form.firstChild); form.appendChild(nav);
        var i = 0;
        function titre(g) { if (g[0].matches && g[0].matches('.section-title')) return g[0].textContent.replace(/\s+/g, ' ').trim(); var t = g[0].querySelector && g[0].querySelector('legend, h3, h4, .section-title'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : ''; }
        function vide(g) { return g.every(function (n) { return n === soumettre ? false : (n.style && n.style.display === 'none'); }); }
        function montrer() {
            groupes.forEach(function (g, k) { g.forEach(function (n) { n.classList.toggle('ap-step-off', k !== i); }); });
            var pts = '';
            groupes.forEach(function (g, k) {
                pts += (k ? '<span class="ln' + (k <= i ? ' done' : '') + '"></span>' : '') +
                    '<span class="s' + (k < i ? ' done' : k === i ? ' on' : '') + '"><i>' + (k < i ? '✓' : (k + 1)) + '</i></span>';
            });
            barre.innerHTML = '<div class="ap-stepper-dots">' + pts + '</div><div class="ap-stepper-lb"><b>Étape ' + (i + 1) + ' sur ' + groupes.length + '</b>' + (titre(groupes[i]) ? ' · ' + esc(titre(groupes[i])) : '') + '</div>';
            prec.style.visibility = i === 0 ? 'hidden' : 'visible';
            suiv.style.display = i === groupes.length - 1 ? 'none' : '';
            if (soumettre) soumettre.classList.toggle('ap-step-off', i !== groupes.length - 1);
        }
        function valide(g) {
            var ok = true;
            g.forEach(function (n) {
                if (!ok || !n.querySelectorAll) return;
                [].slice.call(n.querySelectorAll('input, select, textarea')).forEach(function (f) {
                    if (!ok || f.type === 'hidden' || f.disabled || f.offsetParent === null) return;
                    if (!f.checkValidity()) { f.reportValidity(); ok = false; }
                });
            });
            return ok;
        }
        function aller(delta) {
            var k = i + delta;
            while (k >= 0 && k < groupes.length && vide(groupes[k])) k += delta;
            if (k < 0 || k >= groupes.length) return;
            i = k; montrer();
            var haut = form.getBoundingClientRect().top + window.scrollY - (parseInt(getComputedStyle(h).getPropertyValue('--ap-top')) || 60) - 12;
            if (window.scrollY > haut) window.scrollTo({ top: haut, behavior: 'smooth' });
        }
        suiv.addEventListener('click', function () { if (valide(groupes[i])) aller(1); });
        prec.addEventListener('click', function () { aller(-1); });
        form.addEventListener('reset', function () { setTimeout(function () { i = 0; montrer(); }, 0); });
        // un envoi invalide (champ d'une autre étape) ramène à cette étape
        form.addEventListener('invalid', function (e) {
            groupes.forEach(function (g, k) { if (g.some(function (n) { return n.contains && n.contains(e.target); }) && k !== i) { i = k; montrer(); } });
        }, true);
        montrer();
    }
    function etapesAuChargement() { [].slice.call(d.querySelectorAll('form[data-ap-steps]')).forEach(etapes); }

    function demarrer() { batir(); etapesAuChargement(); }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', demarrer); else demarrer();
    window.HubiApp = { root: ROOT, rel: REL, groupes: GROUPES, moi: MOI, etapes: etapes };
})();

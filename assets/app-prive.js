/* ============================================================
   HUBISOCCER — COQUE « APPLICATION » · ESPACE PRIVÉ
   ------------------------------------------------------------
   Entoure chaque page d'un espace connecté (footballeur, coach,
   parrain, académie, agent, basketteur, staff médical, arbitre,
   gestionnaire de tournoi) d'une navigation de type application :
     · téléphone  : barre d'onglets en bas + tiroir « Menu »
     · tablette   : rail latéral + tiroir « Menu »
     · ordinateur : menu latéral permanent + barre du haut

   CE QUI N'EST PAS RÉÉCRIT
   · Le menu latéral de la page (#leftSidebar), son bouton
     (#menuToggle), son voile (#sidebarOverlay) et leurs écouteurs
     restent EN PLACE : le script de la page continue de l'ouvrir
     et de le fermer. Le bouton « Menu » de la barre d'onglets
     déclenche simplement un clic sur #menuToggle.
   · Les notifications (.notif-wrapper), le menu utilisateur
     (.user-menu) et le sélecteur de langue (#langSelect) sont
     DÉPLACÉS tels quels dans la barre du haut : mêmes éléments,
     mêmes identifiants, mêmes écouteurs.
   · L'ancienne barre <nav class="dashboard-nav"> reste dans la
     page, masquée : aucun script de page ne perd un élément.

   Pour désactiver la coque sur une page : <body data-app="none">.
   Pour tout annuler : retirer les deux balises (app-prive.css,
   app-prive.js).
   ============================================================ */
(function () {
    'use strict';

    /* ---- Données privées du profil (e-mail, téléphones, date de naissance) ----
       Elles sont rangées dans un coffre (supabaseAuthPrive_profile_private) que seul le propriétaire
       et l'administration peuvent lire. HubPrive.complete(client, profil) ajoute ces champs à un
       profil déjà chargé ; si le coffre ne répond pas, le profil reste tel quel. */
    if (!window.HubPrive) {
        (function () {
            var CHAMPS = ['email', 'phone', 'secondary_phone', 'birth_date'];
            var TABLE = 'supabaseAuthPrive_profile_private';
            function fusionner(cible, ligne) { CHAMPS.forEach(function (k) { if (ligne && ligne[k] != null && ligne[k] !== '') cible[k] = ligne[k]; }); return cible; }
            window.HubPrive = {
                complete: function (sb, profil) {
                    if (!sb || !profil || !profil.hubisoccer_id) return Promise.resolve(profil);
                    return Promise.resolve(sb.from(TABLE).select(CHAMPS.join(',')).eq('hubisoccer_id', profil.hubisoccer_id).maybeSingle())
                        .then(function (r) { return r && r.data ? fusionner(profil, r.data) : profil; }, function () { return profil; });
                },
                completeList: function (sb, profils) {
                    if (!sb || !profils || !profils.length) return Promise.resolve(profils);
                    var ids = profils.map(function (p) { return p.hubisoccer_id; }).filter(Boolean);
                    return Promise.resolve(sb.from(TABLE).select('hubisoccer_id,' + CHAMPS.join(',')).in('hubisoccer_id', ids)).then(function (r) {
                        var m = {}; ((r && r.data) || []).forEach(function (x) { m[x.hubisoccer_id] = x; });
                        profils.forEach(function (p) { if (m[p.hubisoccer_id]) fusionner(p, m[p.hubisoccer_id]); });
                        return profils;
                    }, function () { return profils; });
                }
            };
        })();
    }
    var d = document, h = d.documentElement;
    var me = d.currentScript;
    if (!me || !me.src) return;

    // appels entrants sur toutes les pages + notifications d'appel (voir hub-call-global.js)
    try {
        {
            var gs = document.createElement('script');
            gs.src = new URL('hub-call-global.js', me.src).href;
            document.head.appendChild(gs);
        }
    } catch (e) { /* facultatif */ }

    var UA = navigator.userAgent || '';
    var iOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
    var OS = iOS ? 'os-ios' : /Android/.test(UA) ? 'os-android' : 'os-web';

    /* racine du site, déduite de l'adresse de ce script */
    var ROOT = new URL('../', me.src).href;

    function el(tag, cls, html) { var n = d.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
    function ic(nom) { return '<i class="fas fa-' + nom + '" aria-hidden="true"></i>'; }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function texte(n) { return (n.textContent || '').replace(/\s+/g, ' ').trim(); }
    function iconeDe(a, defaut) {
        var i = a.querySelector('i');
        if (!i) return defaut || 'circle';
        var m = (i.className.match(/fa-([a-z0-9-]+)/g) || []).map(function (c) { return c.slice(3); })
            .filter(function (c) { return c !== 'fw' && c !== 'xs' && c !== 'lg' && c !== 'sm'; });
        return m[0] || defaut || 'circle';
    }
    function logoSrc() { return ROOT + 'hubisapp/img/logo-navbar.png'; }

    /* liens du menu latéral de la page, dans leur ordre, avec leurs groupes */
    function lireMenu() {
        var res = [], groupe = '';
        var nav = d.querySelector('#leftSidebar .sidebar-nav') || d.querySelector('.sidebar-nav');
        if (!nav) return res;
        [].slice.call(nav.children).forEach(function (n) {
            if (n.classList.contains('nav-group-label')) { groupe = texte(n); return; }
            if (n.tagName !== 'A') return;
            var cible = n.getAttribute('href') || '#';
            if (cible === '#' || /logout/i.test(n.id) || n.classList.contains('logout-link')) return;
            if (n.hidden || n.style.display === 'none') return;
            var abs = new URL(cible, location.href);
            res.push({
                href: n.href, label: texte(n), icon: iconeDe(n), groupe: groupe,
                on: n.classList.contains('active') || (abs.pathname === location.pathname),
                cle: (cible + ' ' + texte(n)).toLowerCase()
            });
        });
        return res;
    }

    function batir() {
        if (d.body.getAttribute('data-app') === 'none') return;
        var legacy = d.querySelector('nav.dashboard-nav');
        if (!legacy) return;                       // page sans barre d'espace : laissée telle quelle

        h.classList.add('app-p', OS);
        legacy.classList.add('ap-legacy');

        var items = lireMenu();
        var dash = items.filter(function (i) { return /dash|tableau/.test(i.cle); })[0] || items[0];
        var feed = items.filter(function (i) { return /community\/feed|communaut/.test(i.cle); })[0];
        var msg = items.filter(function (i) { return /messagerie|messages?\b/.test(i.cle); })[0];
        // page de profil : celle de l'espace où l'on se trouve (la liste déroulante du compte n'existe que sur certaines pages)
        var PROFILS = {
            footballeur: 'footballeur/profile-edit/foot-profile.html', coach: 'coach/profile-edit/coach-profile.html',
            parrain: 'parrain/profile-edit/parrain-profile.html', academie: 'academie/profile-edit/academie-profile.html',
            agent: 'agent/profile-edit/agent-profile.html', basketteur: 'basketteur/profile-edit/basket-profile.html',
            staff_medical: 'staff_medical/profile-edit/staff-profile.html', corps_arbitral: 'corps_arbitral/profile-edit/arbitre-profile.html',
            gestionnaire_tournoi: 'gestionnaire_tournoi/profile-edit/gt-profile.html'
        };
        var mEspace = location.pathname.match(/\/hubisapp\/([a-z_]+)\//);
        var profLien = [].slice.call(legacy.querySelectorAll('#userDropdown a[href]')).filter(function (a) { return /profil|profile/i.test(a.getAttribute('href') || ''); })[0];
        var profHref = (mEspace && PROFILS[mEspace[1]]) ? ROOT + 'hubisapp/' + PROFILS[mEspace[1]] : (profLien ? profLien.href : '');
        var prof = profHref ? { href: profHref, label: 'Profil', icon: 'user', cle: profHref.toLowerCase() } : null;

        /* page de tâche (profil, paramètres) : barre minimale « Retour + titre », sans menu latéral */
        var solo = items.length === 0;
        var lienRetour = legacy.querySelector('a.btn-back[href], .btn-back a[href]');
        if (solo) h.classList.add('ap-solo');

        var racine = !solo && !!dash && !!dash.on;
        var titreEspace = texte(legacy.querySelector('.dashboard-title') || d.createElement('i')) || 'Mon espace';
        var actif = items.filter(function (i) { return i.on; })[0];

        /* ---- onglets : accueil, communauté, messages, profil + Menu ---- */
        var choix = [];
        function ajouter(it, label, icone) {
            var lib = (label || it && it.label || '').toLowerCase();
            if (!it || choix.some(function (c) { return c.href === it.href || c.label.toLowerCase() === lib; })) return;
            choix.push({ href: it.href, label: label || it.label, icon: icone || it.icon });
        }
        ajouter(dash, 'Accueil', 'home');
        ajouter(feed, 'Communauté', 'users');
        ajouter(msg, 'Messages', 'comment-dots');
        ajouter(prof, 'Profil', 'user');
        // un espace qui n'a pas l'un de ces liens : on complète avec les premières entrées du menu
        for (var k = 0; choix.length < 4 && k < items.length; k++) ajouter(items[k]);
        function estIci(href) { try { return new URL(href, location.href).pathname === location.pathname; } catch (e) { return false; } }

        /* ---- barre du haut ---- */
        var top = el('header', 'ap-top');
        var gauche = el('div', 'ap-top-l');
        var cibleRetour = solo ? (lienRetour ? lienRetour.href : '') : (dash ? dash.href : '');
        if (!racine && (cibleRetour || solo)) {
            var retour = el('button', 'ap-back', ic('chevron-left')); retour.type = 'button'; retour.setAttribute('aria-label', 'Retour');
            retour.addEventListener('click', function () {
                if (history.length > 1 && d.referrer && d.referrer.indexOf(location.origin) === 0) history.back();
                else if (cibleRetour) location.href = cibleRetour;
            });
            gauche.appendChild(retour);
        }
        var logo = el('a', 'ap-brand', '<img src="' + logoSrc() + '" alt="" width="36" height="36">'); logo.href = cibleRetour || (dash ? dash.href : ROOT);
        gauche.appendChild(logo);
        var titre = el('div', 'ap-title');
        var h1 = d.querySelector('main h1'); var h1Txt = h1 ? texte(h1) : '';
        titre.textContent = (racine || solo) ? titreEspace : ((h1Txt && h1Txt.length <= 30) ? h1Txt : (actif ? actif.label : (h1Txt || titreEspace)));
        gauche.appendChild(titre);
        top.appendChild(gauche);

        var droite = el('div', 'ap-top-r');
        var langue = d.getElementById('langSelect'); if (langue) { langue.classList.add('ap-lang'); droite.appendChild(langue); }
        var cloche = legacy.querySelector('.notif-wrapper'); if (cloche) droite.appendChild(cloche);
        var compte = legacy.querySelector('.user-menu'); if (compte) droite.appendChild(compte);
        top.appendChild(droite);

        /* ---- bouton « Menu » : ouvre le menu latéral de la page ---- */
        function ouvrirMenu() {
            var mt = d.getElementById('menuToggle');
            if (mt) { mt.click(); return; }
            var lat = d.getElementById('leftSidebar'), vo = d.getElementById('sidebarOverlay');
            if (lat) lat.classList.add('active'); if (vo) vo.classList.add('active');
        }
        function onglet(cls, it) {
            var a = el('a', cls + (estIci(it.href) ? ' on' : ''), ic(it.icon) + '<span>' + esc(it.label) + '</span>');
            a.href = it.href; if (estIci(it.href)) a.setAttribute('aria-current', 'page'); return a;
        }
        var hors = !choix.some(function (c) { return estIci(c.href); });     // page hors onglets : « Menu » en surbrillance

        var tabs = el('nav', 'ap-tabs'); tabs.setAttribute('aria-label', 'Navigation principale');
        var rail = el('aside', 'ap-rail'); rail.setAttribute('aria-label', 'Navigation');
        var lg = el('a', 'ap-rail-logo', '<img src="' + logoSrc() + '" alt="HubISoccer" width="52" height="52">'); lg.href = dash ? dash.href : ROOT;
        rail.appendChild(lg);
        choix.forEach(function (c) { tabs.appendChild(onglet('ap-it', c)); rail.appendChild(onglet('ap-it', c)); });
        [tabs, rail].forEach(function (zone) {
            var m = el('button', 'ap-it ap-menu' + (hors ? ' on' : ''), ic('bars') + '<span>Menu</span>');
            m.type = 'button'; m.setAttribute('aria-label', 'Ouvrir le menu'); m.addEventListener('click', ouvrirMenu);
            zone.appendChild(m);
        });

        d.body.insertBefore(top, d.body.firstChild);
        if (!solo) { d.body.appendChild(rail); d.body.appendChild(tabs); }

        /* ---- le contenu défile : l'ombre de la barre du haut apparaît ---- */
        var ombre = function () { top.classList.toggle('ap-scrolled', (window.scrollY || h.scrollTop) > 4); };
        window.addEventListener('scroll', ombre, { passive: true }); ombre();

        h.classList.add('ap-ready');
    }

    function demarrer() { try { batir(); } catch (e) { if (window.console) console.error('[HubISoccer] coque privée :', e); } }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();

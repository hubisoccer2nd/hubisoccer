/* ============================================================
   HubISoccer — gt-match-hero.js
   Système Gestion Tournois — le TABLEAU DE SCORE et les ONGLETS,
   partagés par « Rapport de match » et « Détails d'un match ».
   ------------------------------------------------------------
   Aucun accès réseau : la page appelante donne les noms, le score
   et les dates qu'elle a déjà lus. Le même composant sert donc
   quel que soit le compte (organisateur, officiel, simple membre).
   ============================================================ */
window.GTMatchHero = (function () {
    'use strict';

    function echapper(v) {
        if (v === null || v === undefined) return '';
        return String(v).replace(/[&<>"']/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
        });
    }
    function initiales(nom) {
        var m = String(nom || '').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
        if (!m.length) return '?';
        return (m.length === 1 ? m[0].slice(0, 2) : m[0][0] + m[1][0]).toUpperCase();
    }
    function teinte(nom) {
        var h = 0, t = String(nom || '');
        for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 360;
        return h;
    }
    function ecusson(nom) {
        return '<span class="gto-ecusson" style="--teinte:' + teinte(nom) + '" aria-hidden="true">' + echapper(initiales(nom)) + '</span>';
    }

    // opts : { conteneur, equipes: [nomA, nomB], meta: {tournoi, date, lieu},
    //          score: {a, b} | null, puces: [{texte, icone, classe}], cliquable: 'score' }
    function monter(opts) {
        var hote = typeof opts.conteneur === 'string' ? document.getElementById(opts.conteneur) : opts.conteneur;
        if (!hote) return null;
        var a = (opts.equipes && opts.equipes[0]) || 'Équipe A';
        var b = (opts.equipes && opts.equipes[1]) || 'Équipe B';
        var meta = opts.meta || {};
        var cible = opts.cliquable ? ' data-aller="' + echapper(opts.cliquable) + '"' : '';
        var balise = opts.cliquable ? 'button type="button"' : 'div';
        var fin = opts.cliquable ? 'button' : 'div';

        hote.innerHTML =
            '<div class="gto-hero">' +
                '<div class="gto-hero-meta">' +
                    (meta.tournoi ? '<span class="gto-hero-tournoi">' + echapper(meta.tournoi) + '</span>' : '') +
                    '<span>' + echapper([meta.date, meta.lieu].filter(Boolean).join(' · ')) + '</span>' +
                '</div>' +
                '<div class="gto-hero-match">' +
                    '<div class="gto-hero-equipe">' + ecusson(a) + '<b>' + echapper(a) + '</b></div>' +
                    '<' + balise + ' class="gto-hero-score"' + cible + ' aria-label="Score du match">' +
                        '<span id="gtoHeroA">–</span><i>:</i><span id="gtoHeroB">–</span></' + fin + '>' +
                    '<div class="gto-hero-equipe">' + ecusson(b) + '<b>' + echapper(b) + '</b></div>' +
                '</div>' +
                '<div class="gto-hero-etat" id="gtoHeroEtat"></div>' +
            '</div>';
        majHero(hote, opts);
        return hote.firstChild;
    }

    function majHero(hote, opts) {
        var racine = typeof hote === 'string' ? document.getElementById(hote) : hote;
        if (!racine) return;
        var sc = opts.score;
        var ea = racine.querySelector('#gtoHeroA'), eb = racine.querySelector('#gtoHeroB');
        if (ea) ea.textContent = sc && sc.a != null ? sc.a : '–';
        if (eb) eb.textContent = sc && sc.b != null ? sc.b : '–';
        var zone = racine.querySelector('#gtoHeroEtat');
        if (zone && opts.puces) {
            zone.innerHTML = opts.puces.map(function (p) {
                return '<span class="gto-puce' + (p.classe ? ' ' + p.classe : '') + '">' +
                       (p.icone ? '<i class="fas ' + p.icone + '"></i> ' : '') + echapper(p.texte) + '</span>';
            }).join('');
        }
    }

    // Des onglets qui ouvrent un panneau à la fois.
    // opts : { conteneur (où poser la barre), panneaux: [{cle, nom, icone, el, badge}], defaut }
    function onglets(opts) {
        var hote = typeof opts.conteneur === 'string' ? document.getElementById(opts.conteneur) : opts.conteneur;
        if (!hote) return null;
        var panneaux = opts.panneaux.filter(function (p) { return p.el; });
        if (!panneaux.length) return null;

        hote.innerHTML = '<nav class="gto-nav" aria-label="Sections du match"><div class="gto-nav-defile" role="tablist">' +
            panneaux.map(function (p) {
                return '<button type="button" class="gto-pastille" role="tab" data-onglet="' + echapper(p.cle) + '">' +
                       '<i class="fas ' + echapper(p.icone) + '"></i><span>' + echapper(p.nom) + '</span><em class="gto-badge" hidden></em></button>';
            }).join('') + '</div></nav>';

        var nav = hote.querySelector('.gto-nav');
        var actif = null;

        function ouvrir(cle, defiler) {
            if (!panneaux.some(function (p) { return p.cle === cle; })) return;
            actif = cle;
            panneaux.forEach(function (p) { p.el.classList.toggle('gto-masque', p.cle !== cle); });
            Array.prototype.forEach.call(nav.querySelectorAll('.gto-pastille'), function (b) {
                var on = b.dataset.onglet === cle;
                b.classList.toggle('actif', on);
                b.setAttribute('aria-selected', on ? 'true' : 'false');
                if (on) b.parentNode.scrollLeft = b.offsetLeft - (b.parentNode.clientWidth - b.offsetWidth) / 2;
            });
            if (defiler) {
                var haut = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 60;
                var y = nav.getBoundingClientRect().top + window.pageYOffset - haut - 2;
                var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                if (Math.abs(y - window.pageYOffset) > 4) window.scrollTo({ top: Math.max(0, y), behavior: reduit ? 'auto' : 'smooth' });
            }
        }
        nav.addEventListener('click', function (ev) {
            var b = ev.target.closest('.gto-pastille');
            if (b) ouvrir(b.dataset.onglet, true);
        });
        ouvrir(opts.defaut || panneaux[0].cle, false);

        return {
            ouvrir: ouvrir,
            actif: function () { return actif; },
            badge: function (cle, texte, fait) {
                var b = nav.querySelector('.gto-pastille[data-onglet="' + cle + '"] .gto-badge');
                if (!b) return;
                b.hidden = !(texte || fait);
                b.textContent = texte || '✓';
                b.classList.toggle('fait', !texte && !!fait);
            }
        };
    }

    return { monter: monter, majHero: majHero, onglets: onglets };
})();

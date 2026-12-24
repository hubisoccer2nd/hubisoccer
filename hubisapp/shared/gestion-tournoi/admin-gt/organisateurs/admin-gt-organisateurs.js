/* ============================================================
   HubISoccer — Administration des tournois : liste des organisateurs
   Chaque organisateur a son dossier à part (identité, réseaux, signature, ses tournois, paiements, cartes, contrats).
   Rien n'est modifié ici : la liste vient de la fonction serveur admin_gt_organisateurs (rôle vérifié côté base).
   ============================================================ */
(function () {
    'use strict';
    var P = window.Portail, esc = P.esc, sb = P.client();
    var $ = function (id) { return document.getElementById(id); };
    var liste = [], recherche = '', acces = null;

    function initiales(nom) { return String(nom || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); }).join('') || '?'; }
    function urlSure(u) { var s = String(u == null ? '' : u).trim(); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; }
    function montant(v, devise) {
        var d = String(devise || 'XOF').toUpperCase(), cfa = d === 'XOF' || d === 'XAF', n = Number(v) || 0;
        var t = (cfa ? String(Math.round(n)) : n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0').replace('.', ',');
        return t + '\u00A0' + (cfa ? 'F CFA' : d === 'EUR' ? '€' : d);
    }
    function encaisse(o) { var k = Object.keys(o || {}); return k.length ? k.map(function (c) { return montant(o[c], c); }).join(' + ') : '—'; }
    function toast(t, g) { var n = document.createElement('div'); n.className = 'pt-toast ' + (g || ''); n.textContent = t; $('toasts').appendChild(n); setTimeout(function () { n.remove(); }, 7000); }

    function chiffres() {
        var n = liste.length, t = 0, a = 0, c = 0, s = 0;
        liste.forEach(function (o) { t += o.tournois; a += o.a_traiter; c += o.cartes_a_valider; if (o.signature !== 'signee' && o.tournois > 0) s++; });
        $('chiffres').innerHTML =
            '<div class="og-chiffre"><b>' + n + '</b><span>Organisateurs</span></div>' +
            '<div class="og-chiffre"><b>' + t + '</b><span>Tournois</span></div>' +
            '<div class="og-chiffre' + (a ? ' alerte' : '') + '"><b>' + a + '</b><span>Paiements à traiter</span></div>' +
            '<div class="og-chiffre' + (c ? ' alerte' : '') + '"><b>' + c + '</b><span>Cartes à valider</span></div>' +
            '<div class="og-chiffre' + (s ? ' alerte' : '') + '"><b>' + s + '</b><span>Signatures manquantes</span></div>';
    }

    function carte(o) {
        var sig = o.signature === 'signee' ? '<span class="og-puce ok"><i class="fas fa-signature"></i> Signature enregistrée</span>'
            : o.signature === 'effacee' ? '<span class="og-puce bad"><i class="fas fa-eraser"></i> Signature à refaire</span>'
            : '<span class="og-puce att"><i class="fas fa-signature"></i> Pas encore signé</span>';
        var av = urlSure(o.avatar_url);
        return '<a class="og-carte" href="admin-gt-organisateur.html?id=' + encodeURIComponent(o.auth_uuid) + '">' +
            '<div class="og-tete"><span class="og-ini">' + (av ? '<img alt="" src="' + esc(av) + '">' : esc(initiales(o.nom))) + '</span>' +
            '<div><h2>' + esc(o.nom) + '</h2><small>' + esc(o.organisation || o.hubisoccer_id || 'Organisateur') + '</small></div></div>' +
            '<div class="og-puces">' +
              '<span class="og-puce"><i class="fas fa-trophy"></i> ' + o.tournois + ' tournoi' + (o.tournois > 1 ? 's' : '') + (o.tournois_en_cours ? ' (' + o.tournois_en_cours + ' en cours)' : '') + '</span>' +
              '<span class="og-puce"><i class="fas fa-users"></i> ' + o.inscrits + ' inscrit' + (o.inscrits > 1 ? 's' : '') + '</span>' +
              '<span class="og-puce"><i class="fas fa-coins"></i> ' + esc(encaisse(o.encaisse)) + '</span>' +
            '</div>' +
            '<div class="og-puces">' +
              (o.a_traiter ? '<span class="og-puce att"><i class="fas fa-receipt"></i> ' + o.a_traiter + ' paiement' + (o.a_traiter > 1 ? 's' : '') + ' à traiter</span>' : '') +
              (o.cartes_a_valider ? '<span class="og-puce att"><i class="fas fa-id-card"></i> ' + o.cartes_a_valider + ' carte' + (o.cartes_a_valider > 1 ? 's' : '') + ' à valider</span>' : '') +
              sig +
            '</div>' +
            '<span class="og-aller">Ouvrir le dossier <i class="fas fa-arrow-right"></i></span></a>';
    }

    function dessinerListe() {
        var l = liste.filter(function (o) {
            return !recherche || [o.nom, o.organisation, o.hubisoccer_id].join(' ').toLowerCase().indexOf(recherche) >= 0;
        });
        $('grille').innerHTML = l.length ? l.map(carte).join('') : '<div class="pt-vide">' + (liste.length ? 'Aucun organisateur ne correspond à cette recherche.' : 'Aucun organisateur pour le moment.') + '</div>';
    }

    function construire() {
        $('page').innerHTML =
            '<div class="pt-bar">' +
              '<span class="pt-who"><i class="fas fa-user-shield"></i> ' + esc(acces.nom || acces.identifiant || 'Administrateur') + '</span>' +
              '<a class="pt-btn" href="../administration-gt.html"><i class="fas fa-arrow-left"></i> Rubriques</a>' +
              '<button class="pt-btn danger" id="sortir"><i class="fas fa-sign-out-alt"></i> Déconnexion</button>' +
            '</div>' +
            '<div class="pt-container og-large">' +
              '<div class="og-titre"><h1><i class="fas fa-people-roof"></i> Organisateurs de tournoi</h1>' +
              '<p>Chaque organisateur a son <b>dossier à part</b> : son identité et ses réseaux, sa signature, et chacun de ses tournois avec ses paiements, ses cartes et ses contrats.</p></div>' +
              '<div class="og-chiffres" id="chiffres"></div>' +
              '<div class="og-recherche"><input id="cherche" type="search" placeholder="Rechercher un organisateur (nom, organisation, identifiant)…" aria-label="Rechercher"></div>' +
              '<div class="og-grille" id="grille"><div class="pt-vide">Chargement…</div></div>' +
              '<p class="pt-note"><i class="fas fa-info-circle"></i><span>Pour une vue de tous les tournois à la fois, utilisez « Contrats &amp; paiements » (vue générale) depuis les rubriques.</span></p>' +
            '</div>';
        $('sortir').addEventListener('click', function () { P.deconnexion('TOURN_ADMIN'); });
        $('cherche').addEventListener('input', function (ev) { recherche = ev.target.value.trim().toLowerCase(); dessinerListe(); });
    }

    P.garde('TOURN_ADMIN').then(function (a) {
        acces = a; construire();
        return Promise.resolve(sb.rpc('admin_gt_organisateurs')).then(function (r) {
            if (r.error) { $('grille').innerHTML = '<div class="pt-vide">Liste indisponible : ' + esc(r.error.message) + '</div>'; return; }
            liste = r.data || []; chiffres(); dessinerListe();
        });
    }).catch(function (err) { toast('Erreur : ' + String(err && err.message || err), 'err'); });
})();

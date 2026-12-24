/* ============================================================
   HubISoccer — gt-payer.js
   Gestion Tournois — le bouton « Payer ma participation »
   ------------------------------------------------------------
   CE QUE FAIT CE FICHIER

   Une fois inscrit à un tournoi, le footballeur doit pouvoir
   régler sa participation en UN clic, pour CE tournoi-là.
   Ce module affiche, selon sa situation :
     - « Payer ma participation » (+ montant)   : rien de réglé
     - « Paiement en attente de validation »    : preuve envoyée
     - « Participation réglée »                 : paiement validé
   et rien du tout si le tournoi est gratuit.

   Le bouton mène à payment.html?tournament_id=<id> : la page
   de paiement existante, déjà positionnée sur le bon tournoi.

   Usage :
     GTPayer.monter(element, supabaseClient, tournoiId, userId)
     GTPayer.monterTous(conteneur, supabaseClient, userId)
        → remplit chaque <div class="gt-pay-slot" data-tid="…">
   ============================================================ */
window.GTPayer = (function () {
    'use strict';

    var SYMBOLES = { XOF: 'F CFA', XAF: 'F CFA', EUR: '€', USD: '$', GBP: '£', GHS: 'GH₵', NGN: '₦', MAD: 'DH' };

    function lien(id) { return 'payment.html?tournament_id=' + encodeURIComponent(id); }

    function montant(valeur, devise) {
        var code = String(devise || 'XOF').toUpperCase();
        var cfa = code === 'XOF' || code === 'XAF';
        var v = Number(valeur) || 0;
        var t = cfa ? String(Math.round(v)) : v.toFixed(2);
        var p = t.split('.');
        p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
        return p.join(',') + '\u00A0' + (SYMBOLES[code] || code);
    }

    // Situation d'une personne vis-à-vis du paiement d'un tournoi.
    function situation(tournoi, demandes) {
        var prix = Number(tournoi && tournoi.participation_price) || 0;
        if (prix <= 0) return { gratuit: true, prix: 0 };
        var liste = demandes || [];
        var paye = liste.some(function (d) { return d.status === 'validated'; });
        var attente = !paye && liste.some(function (d) { return d.status === 'pending' || d.status === 'proof'; });
        var refuse = !paye && !attente && liste.some(function (d) { return d.status === 'rejected'; });
        return { gratuit: false, prix: prix, devise: tournoi.currency || 'XOF', paye: paye, attente: attente, refuse: refuse };
    }

    function html(s, id) {
        if (s.gratuit) return '';
        if (s.paye) {
            return '<div class="gt-pay gt-pay-ok"><i class="fas fa-circle-check"></i><div><strong>Participation réglée</strong>' +
                   '<small>Votre paiement de ' + montant(s.prix, s.devise) + ' est validé.</small></div></div>';
        }
        if (s.attente) {
            return '<div class="gt-pay gt-pay-att"><i class="fas fa-hourglass-half"></i><div><strong>Paiement en attente de validation</strong>' +
                   '<small>L\'organisateur vérifie votre paiement de ' + montant(s.prix, s.devise) + '.</small></div>' +
                   '<a class="gt-pay-lien" href="' + lien(id) + '">Voir</a></div>';
        }
        return '<div class="gt-pay gt-pay-a-payer"><div class="gt-pay-texte"><strong>' +
               (s.refuse ? 'Votre dernier paiement a été refusé' : 'Il reste à régler votre participation') + '</strong>' +
               '<small>Montant : ' + montant(s.prix, s.devise) + '</small></div>' +
               '<a class="gt-pay-bouton" href="' + lien(id) + '"><i class="fas fa-credit-card"></i> ' +
               (s.refuse ? 'Payer à nouveau' : 'Payer ma participation') + '</a></div>';
    }

    // Les demandes de paiement de la personne, tous tournois demandés.
    async function demandesDe(sb, userId, ids) {
        var r = await sb.from('supabaseAuthPrive_gt_payment_requests')
            .select('tournament_id, status').eq('user_id', userId).in('tournament_id', ids);
        return r && !r.error && r.data ? r.data : [];
    }

    async function monter(zone, sb, tournoiId, userId) {
        if (!zone || !sb || !tournoiId || !userId) return;
        try {
            var id = Number(tournoiId);
            if (!id) { zone.innerHTML = ''; return; }
            var rt = await sb.from('supabaseAuthPrive_gt_tournaments').select('id, participation_price, currency').eq('id', id).maybeSingle();
            if (!rt || rt.error || !rt.data) { zone.innerHTML = ''; return; }
            var dem = (await demandesDe(sb, userId, [id])).filter(function (d) { return Number(d.tournament_id) === id; });
            zone.innerHTML = html(situation(rt.data, dem), id);
        } catch (e) { zone.innerHTML = ''; }
    }

    async function monterTous(conteneur, sb, userId) {
        if (!conteneur || !sb || !userId) return;
        var zones = [].slice.call(conteneur.querySelectorAll('.gt-pay-slot[data-tid]'));
        if (!zones.length) return;
        try {
            var ids = zones.map(function (z) { return Number(z.getAttribute('data-tid')); }).filter(function (n, i, a) { return n && a.indexOf(n) === i; });
            var rt = await sb.from('supabaseAuthPrive_gt_tournaments').select('id, participation_price, currency').in('id', ids);
            var dem = await demandesDe(sb, userId, ids);
            var parId = {};
            ((rt && rt.data) || []).forEach(function (t) { parId[t.id] = t; });
            zones.forEach(function (z) {
                var id = Number(z.getAttribute('data-tid')), t = parId[id];
                z.innerHTML = t ? html(situation(t, dem.filter(function (d) { return Number(d.tournament_id) === id; })), id) : '';
            });
        } catch (e) { zones.forEach(function (z) { z.innerHTML = ''; }); }
    }

    return { monter: monter, monterTous: monterTous, situation: situation, montant: montant, lien: lien };
})();

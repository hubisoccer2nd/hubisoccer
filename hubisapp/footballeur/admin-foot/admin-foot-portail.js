/* ============================================================
   Portail Administration Footballeur — demandes à traiter.
   Chaque module qui a une file d'attente affiche le nombre de demandes
   en attente et depuis combien de temps la plus ancienne attend.
   Les chiffres viennent de la fonction serveur admin_foot_a_traiter,
   réservée à l'administration footballeur.
   ============================================================ */
(function () {
    'use strict';

    var JOUR = 86400000;
    var LIBELLES = {
        verifications: 'Vérifications', certifications: 'Certifications', hubicertif: 'HubiCertif',
        transferts: 'Transferts', videos: 'Vidéos', revenus: 'Revenus & Wallets', cv: 'CV Pro', support: 'Support'
    };

    function nombreDeJours(iso) {
        var t = new Date(iso).getTime();
        if (isNaN(t)) return 0;
        return Math.max(0, Math.floor((Date.now() - t) / JOUR));
    }

    // Niveau d'urgence selon l'attente de la demande la plus ancienne.
    function niveau(nb, jours) {
        if (!nb) return 'ok';
        if (jours >= 14) return 'alerte';
        if (jours >= 3) return 'attention';
        return 'normal';
    }

    function duree(jours) {
        if (jours < 1) return 'depuis aujourd\'hui';
        if (jours === 1) return 'depuis hier';
        if (jours < 60) return 'depuis ' + jours + ' jours';
        var mois = Math.floor(jours / 30);
        return 'depuis ' + mois + ' mois';
    }

    function pluriel(n, mot) {
        return n + ' ' + mot + (n > 1 ? 's' : '');
    }

    function detailTexte(cle, d) {
        if (!d) return '';
        if (cle === 'verifications') {
            return [d.documents ? pluriel(d.documents, 'document') : '', d.licences ? pluriel(d.licences, 'licence') : ''].filter(Boolean).join(' · ');
        }
        if (cle === 'revenus') {
            return [d.depots ? pluriel(d.depots, 'dépôt') : '', d.retraits ? pluriel(d.retraits, 'retrait') : ''].filter(Boolean).join(' · ');
        }
        return '';
    }

    function ajouter(parent, balise, classe, texte) {
        var e = document.createElement(balise);
        e.className = classe;
        e.textContent = texte;
        parent.appendChild(e);
        return e;
    }

    function nettoyer(carte) {
        var vieux = carte.querySelectorAll('.admin-badge, .admin-age, .admin-detail');
        for (var i = 0; i < vieux.length; i++) vieux[i].remove();
    }

    function afficher(donnees) {
        var total = 0;
        var pire = null; // { cle, jours }
        Object.keys(LIBELLES).forEach(function (cle) {
            var carte = document.querySelector('.admin-card[data-cle="' + cle + '"]');
            var d = donnees[cle];
            if (!carte || !d) return;
            nettoyer(carte);
            var nb = d.nb || 0;
            var jours = nb && d.plus_ancien ? nombreDeJours(d.plus_ancien) : 0;
            var n = niveau(nb, jours);
            total += nb;
            if (nb && (!pire || jours > pire.jours)) pire = { cle: cle, jours: jours };
            if (nb) {
                var badge = ajouter(carte, 'b', 'admin-badge ' + n, nb > 999 ? '999+' : String(nb));
                badge.setAttribute('aria-label', pluriel(nb, 'demande') + ' en attente');
                var detail = detailTexte(cle, d.details);
                if (detail) ajouter(carte, 'small', 'admin-detail', detail);
                ajouter(carte, 'small', 'admin-age ' + n, 'la plus ancienne attend ' + duree(jours));
            } else {
                ajouter(carte, 'small', 'admin-age ok', '✓ rien en attente');
            }
        });
        var bandeau = document.getElementById('aTraiter');
        if (!bandeau) return;
        bandeau.hidden = false;
        bandeau.className = 'a-traiter ' + (total ? (pire && pire.jours >= 14 ? 'alerte' : 'attention') : 'ok');
        bandeau.textContent = '';
        if (!total) {
            ajouter(bandeau, 'p', 'a-traiter-titre', 'Tout est à jour : aucune demande en attente.');
        } else {
            ajouter(bandeau, 'p', 'a-traiter-titre', pluriel(total, 'demande') + ' en attente de traitement.');
            if (pire) {
                ajouter(bandeau, 'p', 'a-traiter-sous', 'La plus ancienne attend ' + duree(pire.jours) + ' (' + LIBELLES[pire.cle] + ').');
            }
        }
        var bouton = ajouter(bandeau, 'button', 'a-traiter-actualiser', 'Actualiser');
        bouton.type = 'button';
        bouton.addEventListener('click', charger);
    }

    function indisponible() {
        var bandeau = document.getElementById('aTraiter');
        if (!bandeau) return;
        bandeau.hidden = false;
        bandeau.className = 'a-traiter attention';
        bandeau.textContent = '';
        ajouter(bandeau, 'p', 'a-traiter-titre', 'Les compteurs de demandes ne sont pas disponibles pour le moment.');
        var bouton = ajouter(bandeau, 'button', 'a-traiter-actualiser', 'Réessayer');
        bouton.type = 'button';
        bouton.addEventListener('click', charger);
    }

    async function charger() {
        if (!window.Portail || !window.supabase) return;
        try {
            var r = await window.Portail.client().rpc('admin_foot_a_traiter');
            if (r.error && (r.error.code === '42501' || r.status === 401 || r.status === 403)) return; // la garde de la page s'en occupe
            if (r.error || !r.data) { indisponible(); return; }
            afficher(r.data);
        } catch (e) {
            indisponible();
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', charger);
    else charger();
})();

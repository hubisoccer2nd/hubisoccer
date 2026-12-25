/* ============================================================
   HubISoccer — scouting-recruteur.js
   Côté recruteur (agent, staff médical, parrain…) : quand la fiche d'un
   footballeur s'ouvre, le serveur compte UNE vue par recruteur et par jour
   (jamais deux fois, jamais pour le footballeur lui-même ni pour
   l'administration). Le bouton « Favori » ajoute ou retire le footballeur
   de la liste de favoris ; le footballeur est prévenu la première fois.

   Utilisation :
     HubiScouting.init({ client: supabaseClient, bouton: document.getElementById('btnFavori'), toast: showToast });
     HubiScouting.fiche(hubisoccerIdDuFootballeur);   // à l'ouverture de la fiche
   ============================================================ */
(function (global) {
    'use strict';
    if (global.HubiScouting) return;

    var etat = { client: null, bouton: null, toast: null, hid: null, favori: false, occupe: false };

    function dessiner() {
        var b = etat.bouton;
        if (!b) return;
        b.setAttribute('aria-pressed', etat.favori ? 'true' : 'false');
        b.innerHTML = '';
        var i = document.createElement('i');
        i.className = (etat.favori ? 'fas' : 'far') + ' fa-star';
        b.appendChild(i);
        b.appendChild(document.createTextNode(etat.favori ? ' Dans mes favoris' : ' Ajouter aux favoris'));
        b.disabled = etat.occupe;
    }

    function prevenir(texte, type) {
        if (typeof etat.toast === 'function') etat.toast(texte, type || 'info');
    }

    async function basculer() {
        if (!etat.client || !etat.hid || etat.occupe) return;
        var hid = etat.hid, voulu = !etat.favori;
        etat.occupe = true; dessiner();
        try {
            var rep = await etat.client.rpc('scouting_definir_favori', { p_footballeur: hid, p_actif: voulu });
            if (etat.hid !== hid) return; // la fiche a changé entre-temps
            if (rep.error || !rep.data || rep.data.ok !== true) {
                prevenir((rep.error && rep.error.message) || 'Impossible de modifier vos favoris pour le moment.', 'error');
            } else {
                etat.favori = voulu; // le bouton change d'état : pas de message qui s'empile sur la fiche
            }
        } catch (e) {
            prevenir('Connexion impossible. Réessayez dans un instant.', 'error');
        } finally {
            if (etat.hid === hid) { etat.occupe = false; dessiner(); }
            else etat.occupe = false;
        }
    }

    function init(opts) {
        if (!document.getElementById('hubi-scout-style')) {
            // l'attribut « hidden » doit l'emporter sur le style des boutons de la page
            var st = document.createElement('style');
            st.id = 'hubi-scout-style';
            st.textContent = '#btnFavori[hidden]{display:none !important}';
            document.head.appendChild(st);
        }
        etat.client = opts.client;
        etat.bouton = opts.bouton || null;
        etat.toast = opts.toast || null;
        if (etat.bouton) {
            etat.bouton.type = 'button';
            etat.bouton.addEventListener('click', basculer);
            etat.bouton.hidden = true;
        }
    }

    // À appeler quand la fiche d'un footballeur s'ouvre.
    async function fiche(hid) {
        etat.hid = hid || null;
        etat.favori = false;
        etat.occupe = false;
        if (!etat.client || !hid) return;
        if (etat.bouton) { etat.bouton.hidden = false; etat.occupe = true; dessiner(); }
        try {
            var rep = await etat.client.rpc('scouting_ouvrir_fiche', { p_footballeur: hid });
            if (etat.hid !== hid) return;
            var d = rep && rep.data;
            if (rep.error || !d || d.ok !== true) {
                // la vue n'a pas pu être enregistrée : la fiche reste utilisable, le favori sera refusé par le serveur si besoin
                etat.favori = false;
            } else if (d.recruteur === false) {
                if (etat.bouton) etat.bouton.hidden = true; // compte d'administration : pas de favoris
                etat.occupe = false;
                return;
            } else {
                etat.favori = d.favori === true;
            }
        } catch (e) { /* la fiche reste utilisable */ }
        if (etat.hid === hid) { etat.occupe = false; dessiner(); }
    }

    global.HubiScouting = { init: init, fiche: fiche };
})(window);

/* ============================================================
   HubISoccer — public/admin/admin-garde.js
   ------------------------------------------------------------
   Le portier des pages d'administration.

   Le probleme qu'il regle : administration.html demande bien un
   mot de passe et ouvre une vraie session Supabase. Mais 26 des
   31 pages d'administration ne verifiaient RIEN. Il suffisait de
   connaitre l'adresse pour arriver directement sur la gestion
   des inscriptions, la moderation de la communaute ou l'edition
   des CGU, sans jamais passer par la connexion.

   ATTENTION — une session NE SUFFIT PAS. Les inscriptions sont
   ouvertes sur ce projet Supabase : n'importe qui, avec la cle
   anonyme qui figure dans 87 fichiers du depot public, peut
   appeler /auth/v1/signup et obtenir une session valide.
   La premiere version de ce portier ne verifiait que la presence
   d'une session — elle etait donc contournable en trois minutes.

   On interroge maintenant est_administrateur(), une fonction de
   la base qui compare l'appelant a une liste fermee. Elle ne
   renvoie jamais cette liste, seulement oui ou non.

   Il ne depend d'aucune variable de la page : il cree son propre
   client. La session, elle, est partagee — supabase-js la range
   dans le localStorage du domaine, donc tous les clients de la
   meme origine la voient.
   ============================================================ */

(function () {
    'use strict';

    var SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
    var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';

    // ── Retrouver administration.html depuis n'importe quelle
    //    profondeur : les pages sont tantot dans admin/xxx/,
    //    tantot dans admin/xxx/yyy/. Un « ../ » en dur se
    //    tromperait une fois sur deux.
    function cheminConnexion() {
        var p = window.location.pathname;

        // Cas courant : la page est sous .../admin/...
        var i = p.lastIndexOf('/admin/');
        if (i !== -1) {
            var apres = p.slice(i + '/admin/'.length);
            var profondeur = apres.split('/').length - 1;
            return (profondeur > 0 ? Array(profondeur + 1).join('../') : './') + 'administration.html';
        }

        // Cas du portail, public/index-admin/ : il n'y a pas de
        // segment « /admin/ » dans son chemin. On repart de
        // « /public/ », toujours en RELATIF.
        var j = p.lastIndexOf('/public/');
        if (j !== -1) {
            var apres2 = p.slice(j + '/public/'.length);
            var prof2 = apres2.split('/').length - 1;
            return (prof2 > 0 ? Array(prof2 + 1).join('../') : './') + 'admin/administration.html';
        }

        // Dernier recours seulement. Un chemin absolu part de la
        // racine du DOMAINE : si le site est servi sous un chemin de
        // base — sw.js ecrit « /hubisoccer/... » — il ne mene nulle
        // part. On ne s'en sert donc que faute de mieux.
        return '/public/admin/administration.html';
    }

    // ── Masquer la page tant qu'on ne sait pas ──
    // On n'attend pas le DOM : plus tot le voile est pose, moins
    // il y a de chance qu'un contenu reserve apparaisse une
    // fraction de seconde.
    var voile = document.createElement('style');
    voile.id = 'hubi-garde-voile';
    voile.textContent = 'body > *:not(#hubi-garde-message) { visibility: hidden !important; }';
    (document.head || document.documentElement).appendChild(voile);

    function lever() {
        var v = document.getElementById('hubi-garde-voile');
        if (v) v.remove();
        // Certaines pages ont deja leur propre bascule.
        var a = document.getElementById('authCheck');
        var c = document.getElementById('adminContent');
        if (a) a.style.display = 'none';
        if (c) c.style.display = 'block';
    }

    function renvoyer(motif) {
        console.warn('[HubISoccer] accès administration refusé — ' + motif);
        window.location.replace(cheminConnexion());
    }

    // Poser quelque chose dans le <body>, que le document soit deja
    // pret ou non. C'est le point qui manquait : un ecouteur
    // DOMContentLoaded pose APRES l'evenement ne sert a rien.
    function afficherQuandPret(faire) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', faire);
        } else {
            faire();
        }
    }

    function attendreSupabase(reste) {
        if (window.supabase && window.supabase.createClient) return verifier();
        if (reste <= 0) {
            // La bibliotheque ne s'est pas chargee : on ne peut pas
            // verifier, donc on n'ouvre pas. Mieux vaut une page
            // fermee a tort qu'une page d'administration ouverte a tous.
            // On ne peut PAS se contenter d'attendre DOMContentLoaded :
            // les tentatives durent plusieurs secondes, l'evenement est
            // deja passe quand on arrive ici, et l'ecouteur ne se
            // declencherait jamais. La page restait alors entierement
            // blanche, sans la moindre explication.
            afficherQuandPret(function () {
                var m = document.createElement('div');
                m.id = 'hubi-garde-message';
                m.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;'
                    + 'justify-content:center;padding:24px;text-align:center;'
                    + 'font-family:Poppins,system-ui,sans-serif;font-size:1rem;'
                    + 'background:#FAFAFB;color:#16161F;z-index:99999;';
                m.innerHTML = '<div><p style="font-weight:700;margin-bottom:10px;">'
                    + 'Vérification impossible</p><p style="font-size:.92rem;">'
                    + 'La bibliothèque d\'authentification ne s\'est pas chargée.'
                    + ' Vérifiez votre connexion, puis rechargez la page.</p></div>';
                document.body.appendChild(m);
            });
            return;
        }
        setTimeout(function () { attendreSupabase(reste - 1); }, 100);
    }

    function verifier() {
        var client;
        try {
            client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        } catch (e) {
            return renvoyer('client impossible à créer');
        }
        client.auth.getSession().then(function (r) {
            var session = r && r.data ? r.data.session : null;
            if (!session) { renvoyer('aucune session'); return null; }
            // Deuxieme verrou, le vrai : cette session appartient-elle
            // a un administrateur declare ? Une simple session se
            // fabrique par inscription libre.
            return client.rpc('est_administrateur');
        }).then(function (r) {
            if (r === null) return;              // deja renvoye plus haut
            if (r && r.error) return renvoyer('verification impossible : ' + r.error.message);
            if (r && r.data === true) return lever();
            renvoyer('session valide mais compte non administrateur');
        }).catch(function (e) {
            renvoyer('erreur de vérification : ' + (e && e.message));
        });
    }

    attendreSupabase(50);   // 5 secondes au maximum
})();

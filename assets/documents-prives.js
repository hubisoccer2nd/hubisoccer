/* ============================================================
   HubISoccer — documents-prives.js
   Ouverture des pièces d'identité, diplômes et justificatifs.

   Ces fichiers sont dans un espace de stockage PRIVÉ (« documents-identite ») :
   leur adresse publique ne fonctionne plus. On demande au serveur un lien
   TEMPORAIRE (5 minutes) ; il n'est accordé qu'au propriétaire du document
   et à l'administration de son espace.

   Les adresses déjà enregistrées en base gardent leur forme habituelle
   (…/storage/v1/object/public/<espace>/<chemin>) : l'outil en tire l'espace
   et le chemin, donc rien à convertir dans les tables.

   Utilisation :
     - lien :   <a href="#" data-doc-url="ADRESSE ENREGISTRÉE">Voir</a>
     - image :  <img data-doc-img="ADRESSE ENREGISTRÉE" alt="">
     - cadre :  <iframe data-doc-frame="ADRESSE ENREGISTRÉE"></iframe>
     et, une fois par page :  HubiDocs.brancher(supabaseClient, function (e) { … });
     après avoir affiché des images/cadres :  HubiDocs.hydrater(supabaseClient, conteneur);
   ============================================================ */
(function (global) {
    'use strict';

    var BUCKET = 'documents-identite';
    var DUREE = 300; // secondes

    // Espace + chemin à partir d'une adresse enregistrée (ou null)
    function analyser(url) {
        var m = String(url === null || url === undefined ? '' : url)
            .match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^\/?#]+)\/([^?#]+)/);
        if (!m) return null;
        var chemin = m[2];
        try { chemin = decodeURIComponent(chemin); } catch (e) { /* on garde tel quel */ }
        return { bucket: m[1], path: chemin };
    }

    // Lien temporaire (promesse). Une adresse qui n'est pas une adresse de stockage est renvoyée telle quelle si elle est en http(s).
    function signer(client, url, secondes) {
        var p = analyser(url);
        if (!p) {
            var brut = String(url || '').trim();
            return /^https?:\/\/[^\s"'<>]+$/i.test(brut) ? Promise.resolve(brut) : Promise.reject(new Error('Document introuvable'));
        }
        return client.storage.from(p.bucket).createSignedUrl(p.path, secondes || DUREE).then(function (r) {
            if (r.error || !r.data || !r.data.signedUrl) {
                throw new Error((r.error && r.error.message) || 'Lien indisponible');
            }
            return r.data.signedUrl;
        });
    }

    // Ouvre le document dans un nouvel onglet. L'onglet est ouvert tout de suite (dans le geste de
    // l'utilisateur) puis dirigé vers le lien : sinon les téléphones bloquent la fenêtre.
    function ouvrir(client, url) {
        var fenetre = null;
        try { fenetre = global.open('', '_blank'); } catch (e) { fenetre = null; }
        return signer(client, url).then(function (lien) {
            if (fenetre && !fenetre.closed) { fenetre.location.href = lien; }
            else { global.location.href = lien; }
        }).catch(function (err) {
            if (fenetre && !fenetre.closed) { try { fenetre.close(); } catch (e) { /* rien */ } }
            throw err;
        });
    }

    // Un seul écouteur par page : tout élément [data-doc-url] ouvre son document
    var branche = false;
    function brancher(client, surErreur) {
        if (branche) return;
        branche = true;
        document.addEventListener('click', function (e) {
            var cible = e.target && e.target.closest ? e.target.closest('[data-doc-url]') : null;
            if (!cible) return;
            e.preventDefault();
            var url = cible.getAttribute('data-doc-url');
            if (!url) return;
            ouvrir(client, url).catch(function (err) {
                if (typeof surErreur === 'function') surErreur(err); else if (global.console) console.warn('Document :', err && err.message);
            });
        });
    }

    // Remplit les images et cadres de la zone avec un lien temporaire
    function hydrater(client, racine) {
        var zone = racine || document;
        var els = zone.querySelectorAll('[data-doc-img],[data-doc-frame]');
        Array.prototype.forEach.call(els, function (el) {
            var url = el.getAttribute('data-doc-img') || el.getAttribute('data-doc-frame');
            if (!url) return;
            signer(client, url).then(function (lien) { el.src = lien; }).catch(function () {
                el.removeAttribute('src');
                el.setAttribute('data-doc-erreur', '1');
            });
        });
    }

    global.HubiDocs = { BUCKET: BUCKET, analyser: analyser, signer: signer, ouvrir: ouvrir, brancher: brancher, hydrater: hydrater };
})(window);

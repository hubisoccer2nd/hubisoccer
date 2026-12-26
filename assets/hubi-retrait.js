/* ============================================================
   HubiRetrait — retirer un envoi qui n'a pas encore été validé
   (vidéo, diplôme, pièce d'identité, demande de licence).

   Le membre ne peut pas supprimer lui-même une ligne validée : seule la
   fonction serveur foot_retirer_envoi retire ce qui est en attente ou refusé,
   et seulement s'il lui appartient. Cet outil demande la confirmation,
   appelle la fonction, puis efface les fichiers liés du stockage (au mieux :
   un échec d'effacement n'annule pas le retrait).

   Dépend de : hubi-dialogues.js (hubiConfirmer) ; hubi-outils-admin.js
   (HubiErreurs) est utilisé s'il est chargé.
   ============================================================ */
(function () {
    'use strict';

    var css = document.createElement('style');
    css.textContent =
        '.btn-retirer{display:inline-flex;align-items:center;gap:6px;margin-top:8px;padding:6px 14px;border-radius:9999px;' +
        'border:1.5px solid #c0392b;background:#fff;color:#c0392b;font:inherit;font-size:.8rem;font-weight:600;cursor:pointer}' +
        '.btn-retirer:hover{background:#c0392b;color:#fff}';
    document.head.appendChild(css);

    function cible(url) {
        var m = String(url || '').match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^\/?#]+)\/([^?#]+)/);
        if (!m) return null;
        var chemin = m[2];
        try { chemin = decodeURIComponent(chemin); } catch (e) { /* tel quel */ }
        return { bucket: m[1], path: chemin };
    }

    async function effacerFichiers(client, urls) {
        var gardes = 0;
        for (var i = 0; i < urls.length; i++) {
            var c = cible(urls[i]);
            if (!c) continue;
            try {
                var r = await client.storage.from(c.bucket).remove([c.path]);
                if (r.error) gardes++;
            } catch (e) { gardes++; }
        }
        return gardes;
    }

    // libelle : le nom montré dans la confirmation. afficher(message, type) : le toast de la page.
    // Rend true si l'envoi a été retiré.
    async function retirer(client, type, id, libelle, afficher) {
        var ok = await window.hubiConfirmer(
            'Retirer « ' + (libelle || 'cet envoi') + ' » ?\n\nL\'envoi sera supprimé et l\'administration ne l\'examinera plus. Vous pourrez en envoyer un autre.',
            { titre: 'Retirer cet envoi', ok: 'Retirer', danger: true });
        if (!ok) return false;
        var r = await client.rpc('foot_retirer_envoi', { p_type: type, p_id: id });
        if (r.error) {
            var msg = window.HubiErreurs ? window.HubiErreurs.message(r.error, 'Retrait impossible') : ('Retrait impossible : ' + r.error.message);
            afficher(msg, 'error');
            return false;
        }
        var fichiers = ((r.data && r.data.fichiers) || []).filter(Boolean);
        var gardes = await effacerFichiers(client, fichiers);
        if (gardes) afficher('Envoi retiré. Le fichier n\'a pas pu être effacé du stockage.', 'warning');
        else afficher('Envoi retiré.', 'success');
        return true;
    }

    window.HubiRetrait = { retirer: retirer, cible: cible };
})();

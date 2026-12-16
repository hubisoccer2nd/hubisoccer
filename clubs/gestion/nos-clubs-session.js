// nos-clubs-session.js — session de l'espace club (coach, parrain, talent).
//
// Avant, l'identifiant du club ou du talent voyageait dans l'adresse
// (?id=18) : changer le numéro ouvrait l'espace de quelqu'un d'autre.
// Maintenant la connexion pose la session dans sessionStorage (propre à
// l'onglet, effacée à sa fermeture) et les pages la lisent ici. Une session
// n'est valable que pour SON espace : celle d'un coach n'ouvre pas les pages
// d'un parrain.
(function () {
    var CLE = 'nosclub_session';

    function lire() {
        try {
            var s = JSON.parse(sessionStorage.getItem(CLE));
            return (s && s.espace && s.id) ? s : null;
        } catch (e) {
            return null;    // sessionStorage indisponible ou contenu illisible
        }
    }

    window.NosClubsSession = {
        ouvrir: function (espace, id) {
            try { sessionStorage.setItem(CLE, JSON.stringify({ espace: espace, id: String(id) })); }
            catch (e) { /* navigation privée stricte : la connexion échouera clairement ensuite */ }
        },
        // Renvoie l'identifiant si la session correspond à cet espace, sinon null.
        id: function (espace) {
            var s = lire();
            return (s && s.espace === espace) ? s.id : null;
        },
        fermer: function () {
            try { sessionStorage.removeItem(CLE); } catch (e) { /* rien à faire */ }
        }
    };

    // Une ancienne adresse portant encore ?id= est nettoyée : l'identifiant
    // n'a rien à faire dans l'URL (historique, partage, en-tête Referer).
    try {
        var p = new URLSearchParams(window.location.search);
        if (p.has('id') && window.history && history.replaceState) {
            p.delete('id');
            var q = p.toString();
            history.replaceState(null, '', window.location.pathname + (q ? '?' + q : '') + window.location.hash);
        }
    } catch (e) { /* sans importance */ }
})();

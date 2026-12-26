/* ============================================================
   Deux petits outils partagés par les pages d'administration
   (et les pages membre qui affichent des erreurs de la base).

   HubiPages   — lire une liste COMPLÈTE par tranches. Sans cela, la base
                 coupe en silence à 1000 lignes : une liste trop longue
                 semble simplement incomplète.
   HubiErreurs — transformer une erreur de la base en phrase utile,
                 au lieu d'un « Erreur enregistrement » qui n'explique rien.
   ============================================================ */
(function () {
    'use strict';

    var TAILLE = 1000;

    var HubiPages = {
        // fabrique() doit rendre une NOUVELLE requête à chaque appel, avec un tri :
        //   HubiPages.tout(() => client.from('t').select('*').order('created_at'))
        // Rend { data, error } comme une requête ordinaire.
        tout: async function (fabrique, taille) {
            var pas = taille || TAILLE;
            var tout = [];
            var debut = 0;
            for (var tour = 0; tour < 500; tour++) {
                var r = await fabrique().range(debut, debut + pas - 1);
                if (r.error) return { data: null, error: r.error };
                var lot = r.data || [];
                tout = tout.concat(lot);
                if (lot.length < pas) break;
                debut += pas;
            }
            return { data: tout, error: null };
        },

        // Pour .in('colonne', liste) avec une longue liste : la liste est coupée en
        // paquets pour ne pas dépasser la taille d'adresse acceptée.
        //   HubiPages.enPaquets(ids, (lot) => client.from('t').select('*').in('id', lot))
        enPaquets: async function (liste, fabrique, taille) {
            var pas = taille || 100;
            var sortie = [];
            var propres = (liste || []).filter(function (x, i, t) { return x != null && t.indexOf(x) === i; });
            for (var i = 0; i < propres.length; i += pas) {
                var r = await fabrique(propres.slice(i, i + pas));
                if (r.error) return { data: null, error: r.error };
                sortie = sortie.concat(r.data || []);
            }
            return { data: sortie, error: null };
        }
    };

    var DEJA = {
        '23505': 'Cet élément existe déjà.',
        '23503': 'Cet élément est lié à d\'autres données.',
        '23514': 'Une des valeurs saisies n\'est pas acceptée.',
        '22P02': 'Une des valeurs saisies est invalide.'
    };

    var HubiErreurs = {
        // defaut : la phrase de base (« Erreur mise à jour »). Le détail utile y est ajouté.
        message: function (err, defaut) {
            var base = defaut || 'Une erreur est survenue';
            if (!err) return base;
            var m = String(err.message || err.error_description || '').trim();
            var code = String(err.code || '');
            if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) {
                return base + ' : connexion impossible, vérifiez votre réseau puis réessayez.';
            }
            if (/row-level security|permission denied|not authorized|jwt/i.test(m)) {
                return base + ' : vos droits ne permettent pas cette action.';
            }
            if (DEJA[code]) return base + ' : ' + DEJA[code];
            // Messages écrits en français par la base pour les personnes (« Solde insuffisant »,
            // « Accès réservé aux administrateurs »…) : on les montre tels quels.
            if (m && (code === 'P0001' || code === '42501' || /[àâçéèêëîïôûùüœ]/i.test(m))) {
                return base + ' : ' + m;
            }
            return base + '.';
        }
    };

    window.HubiPages = HubiPages;
    window.HubiErreurs = HubiErreurs;
})();

/* ============================================================
   Petits outils partagés par les pages d'administration
   (et les pages membre qui affichent des erreurs de la base).

   HubiPages   — lire une liste COMPLÈTE par tranches. Sans cela, la base
                 coupe en silence à 1000 lignes : une liste trop longue
                 semble simplement incomplète.
   HubiTri     — classer les demandes à traiter : la plus ancienne d'abord.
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

    // HubiTri — l'ordre des listes de demandes à traiter.
    //   • filtre « en attente »  → la plus ANCIENNE d'abord (celle qui attend depuis le plus longtemps)
    //   • filtre « tous »        → les demandes en attente d'abord (la plus ancienne en tête),
    //                              puis le reste de la plus récente à la plus ancienne
    //   • tout autre filtre      → de la plus récente à la plus ancienne
    var NOTES = {
        attente: 'Du plus ancien au plus récent : celles qui attendent depuis le plus longtemps sont en haut.',
        tout: 'Les demandes en attente sont en haut, de la plus ancienne à la plus récente ; le reste suit, du plus récent au plus ancien.',
        autre: 'Du plus récent au plus ancien.'
    };

    var HubiTri = {
        // valeurAttente : la valeur du filtre qui veut dire « en attente » (ou une liste de valeurs)
        mode: function (valeurFiltre, valeurAttente) {
            var attente = [].concat(valeurAttente);
            if (attente.indexOf(valeurFiltre) !== -1) return 'attente';
            if (!valeurFiltre || valeurFiltre === 'all') return 'tout';
            return 'autre';
        },

        // Trie la liste sur place et la rend.
        //   enAttente(x) → true si la demande attend une décision
        //   date(x)      → la date de la demande (texte ISO ou Date)
        trier: function (liste, enAttente, date, mode) {
            var temps = function (x) { var d = Date.parse(date(x)); return isNaN(d) ? null : d; };
            var rang = function (x) { return mode !== 'autre' && enAttente(x) ? 0 : 1; };
            liste.sort(function (a, b) {
                var ra = rang(a), rb = rang(b);
                if (ra !== rb) return ra - rb;
                var ta = temps(a), tb = temps(b);
                if (ta === tb) return 0;
                if (ta === null) return 1;     // sans date : à la fin
                if (tb === null) return -1;
                return ra === 0 ? ta - tb : tb - ta;
            });
            return liste;
        },

        // Écrit, juste avant la liste, une ligne qui dit dans quel ordre elle est classée.
        // texte (facultatif) : une phrase propre à la liste, à la place de la phrase habituelle.
        note: function (idListe, mode, texte) {
            var liste = document.getElementById(idListe);
            if (!liste || !liste.parentNode) return;
            if (!document.getElementById('hubi-tri-style')) {
                var st = document.createElement('style');
                st.id = 'hubi-tri-style';
                st.textContent = '.tri-note{margin:0 0 12px;font-size:.82rem;line-height:1.35;color:var(--text-muted,#6b6b7b)}' +
                    '.tri-note i{margin-right:6px;color:var(--primary,#551B8C)}';
                document.head.appendChild(st);
            }
            var p = document.querySelector('.tri-note[data-tri-pour="' + idListe + '"]');
            if (!p) {
                p = document.createElement('p');
                p.className = 'tri-note';
                p.setAttribute('data-tri-pour', idListe);
                liste.parentNode.insertBefore(p, liste);
            }
            p.innerHTML = '<i class="fas fa-sort-amount-up-alt" aria-hidden="true"></i>';
            p.appendChild(document.createTextNode(texte || NOTES[mode] || NOTES.autre));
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
    window.HubiTri = HubiTri;
    window.HubiErreurs = HubiErreurs;
})();

/* ============================================================
   HubISoccer — gt-rapport-app.js
   Système Gestion Tournois — le rapport de match « version application »
   ------------------------------------------------------------
   CE QUE FAIT CE MODULE

   gt-officiels.js construit le formulaire du rapport : douze
   blocs posés à plat, 6 500 px de défilement sur un téléphone,
   cinq champs empilés pour inscrire un seul but.

   Ce module ne change RIEN au contenu ni à son enregistrement
   (lire, verifier, extraireEvenements restent ceux de
   gt-officiels.js : mêmes data-cle, mêmes data-col). Il
   habille ce formulaire comme une application de score en direct :

     1. un TABLEAU DE SCORE en tête (équipes, score, état)
     2. des ÉTAPES à pastilles : Match · Score · Événements ·
        Incidents · Notes · Envoi — une seule à l'écran
     3. des COMPTEURS de score (− 2 +) au lieu de champs nombre
     4. un FIL DU MATCH : buts, cartons, remplacements, blessures
        rangés par minute, et cinq boutons pour en ajouter un
     5. une FEUILLE DE SAISIE (bandeau qui monte du bas) : équipe
        en deux touches, minute au pouce, joueur en un toucher
     6. un contrôle de COHÉRENCE : buts saisis ≠ score ?

   Les lignes (buts, cartons…) restent de vrais champs de
   formulaire, simplement masqués : la feuille de saisie les
   remplit, et lire() les lit comme avant.
   ============================================================ */
window.GTRapportApp = (function () {
    'use strict';

    // ═══════════════════════════════════════════════════════
    // 1. LES ÉTAPES ET LES LISTES
    // ═══════════════════════════════════════════════════════
    var ETAPES = [
        { cle: 'match',      nom: 'Match',      icone: 'fa-clipboard-list',       blocs: ['identification'] },
        { cle: 'score',      nom: 'Score',      icone: 'fa-futbol',               blocs: ['resultat', 'tirsAuButDetail', 'tempsAdditionnel'] },
        { cle: 'evenements', nom: 'Événements', icone: 'fa-bolt',                 blocs: ['buts', 'discipline', 'expulsions', 'remplacements', 'blessures'] },
        { cle: 'incidents',  nom: 'Incidents',  icone: 'fa-triangle-exclamation', blocs: ['incidents', 'reserves', 'organisationMatch', 'securite', 'interventionsMedicales', 'antidopage'] },
        { cle: 'notes',      nom: 'Notes',      icone: 'fa-pen-to-square',        blocs: ['observations', 'equipe', 'validation'] }
    ];
    var ETAPE_ENVOI = { cle: 'envoi', nom: 'Envoi', icone: 'fa-signature' };

    // Les lignes répétables : leur pictogramme, ce qui est obligatoire,
    // quelle colonne porte le nom en gras.
    var LISTES = {
        buts:          { icone: '⚽', nom: 'But',          court: 'But',      classe: 'but',   principal: 'buteur',  requis: ['equipe', 'minute', 'buteur'] },
        cartonsJaunes: { icone: '🟨', nom: 'Carton jaune', court: 'Jaune',    classe: 'jaune', principal: 'joueur',  requis: ['equipe', 'joueur'] },
        cartonsRouges: { icone: '🟥', nom: 'Carton rouge', court: 'Rouge',    classe: 'rouge', principal: 'joueur',  requis: ['equipe', 'joueur'] },
        remplacements: { icone: '🔁', nom: 'Remplacement', court: 'Remplac.', classe: 'remp',  principal: 'entrant', requis: ['equipe', 'sortant', 'entrant'] },
        blessures:     { icone: '🚑', nom: 'Blessure',     court: 'Blessure', classe: 'bless', principal: 'joueur',  requis: ['equipe', 'joueur'] },
        tireurs:       { icone: '🎯', nom: 'Tireur',       court: 'Tireur',   classe: 'tab',   principal: 'joueur',  requis: ['equipe', 'joueur', 'issue'] },
        interventions: { icone: '🩺', nom: 'Intervention', court: 'Soin',     classe: 'soin',  principal: 'personne', requis: ['nature'] }
    };
    var FLUX = ['buts', 'cartonsJaunes', 'cartonsRouges', 'remplacements', 'blessures'];
    var PREFIXES = { passeur: 'passe de', sortant: 'remplace' };
    var BLOCS_DU_FLUX = ['buts', 'discipline', 'remplacements', 'blessures'];

    var etat = null;       // l'habillage en cours
    var feuille = null;    // la feuille de saisie (créée une fois)
    var memoire = {};      // dernière équipe choisie, par liste
    var compteurUid = 0;
    var planifie = false;

    // ═══════════════════════════════════════════════════════
    // 2. PETITS OUTILS
    // ═══════════════════════════════════════════════════════
    function echapper(v) {
        if (v === null || v === undefined) return '';
        return String(v).replace(/[&<>"']/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
        });
    }
    function $(sel, racine) { return (racine || document).querySelector(sel); }
    function $$(sel, racine) { return Array.prototype.slice.call((racine || document).querySelectorAll(sel)); }
    function vibrer() { try { if (navigator.vibrate) navigator.vibrate(10); } catch (e) { /* sans effet */ } }
    function reduit() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }

    function equipes() { return (etat && etat.contexte.equipes) || []; }
    function sportifs() { return (etat && etat.contexte.sportifs) || []; }
    function indexEquipe(id) {
        var l = equipes();
        for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return i;
        return -1;
    }
    function nomEquipeParId(id) {
        var i = indexEquipe(id);
        return i === -1 ? '' : equipes()[i].name;
    }
    function sportifParId(id) {
        var l = sportifs();
        for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i];
        return null;
    }
    function etiquetteSportif(id) {
        var s = sportifParId(id);
        if (!s) return '';
        return (s.jersey_number != null && s.jersey_number !== '' ? '#' + s.jersey_number + ' ' : '') + s.nom;
    }
    function initiales(nom) {
        var m = String(nom || '').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
        if (!m.length) return '?';
        return (m.length === 1 ? m[0].slice(0, 2) : m[0][0] + m[1][0]).toUpperCase();
    }
    function teinte(nom) {
        var h = 0, t = String(nom || '');
        for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 360;
        return h;
    }
    function ecusson(nom, classe) {
        return '<span class="gto-ecusson' + (classe ? ' ' + classe : '') + '" style="--teinte:' + teinte(nom) + '" aria-hidden="true">' + echapper(initiales(nom)) + '</span>';
    }
    function libelle(texte) {
        return window.GTOfficiels ? GTOfficiels.libelleTexte(texte) : String(texte);
    }
    function valeurNombre(cle) {
        var el = etat && $('[data-cle="' + cle + '"]', etat.hote);
        if (!el || el.value === '') return null;
        var n = Number(el.value);
        return isNaN(n) ? null : n;
    }
    function coche(cle) {
        var el = etat && $('[data-cle="' + cle + '"]', etat.hote);
        return !!(el && el.checked);
    }

    // ═══════════════════════════════════════════════════════
    // 3. MISE EN PLACE
    // ═══════════════════════════════════════════════════════
    function nettoyer() {
        $$('[data-gto-app]').forEach(function (n) { n.remove(); });
        if (etat && etat.observateur) etat.observateur.disconnect();
        if (etat && etat.zone) etat.zone.classList.remove('gto-app-zone');
        etat = null;
    }

    function habiller(hote, infos) {
        nettoyer();
        var zone = document.getElementById('rapportZone') || hote.parentNode;
        etat = {
            hote: hote, zone: zone, contexte: infos.contexte || { equipes: [], sportifs: [] },
            options: infos.options || {}, etapes: [], actif: null, listes: {}
        };
        document.body.classList.add('gto-rapport-app');
        zone.classList.add('gto-app-zone');
        hote.classList.add('gto-app');

        construireEtapes();
        habillerScores();
        habillerListes();
        construireFlux();
        construireTableau();
        construireNavigation();
        brancher();
        rafraichir();
        activerEtape(etat.etapes[0].cle, true);
    }

    // Les blocs rangés par étape. Un bloc inconnu va dans « Notes ».
    function construireEtapes() {
        var hote = etat.hote;
        var sections = $$(':scope > .gto-bloc[data-bloc]', hote);
        var parEtape = {};
        sections.forEach(function (sec) {
            var nom = sec.dataset.bloc, trouve = 'notes';
            ETAPES.forEach(function (e) { if (e.blocs.indexOf(nom) !== -1) trouve = e.cle; });
            (parEtape[trouve] = parEtape[trouve] || []).push(sec);
        });

        hote.innerHTML = '';
        ETAPES.forEach(function (def) {
            var liste = parEtape[def.cle];
            if (!liste || !liste.length) return;
            var el = document.createElement('div');
            el.className = 'gto-etape gto-masque';
            el.dataset.etape = def.cle;
            liste.forEach(function (sec) { el.appendChild(sec); });
            hote.appendChild(el);
            etat.etapes.push({ cle: def.cle, nom: def.nom, icone: def.icone, el: el });
        });

        if ($('[data-etape="envoi"]', etat.zone)) {
            etat.etapes.push({ cle: ETAPE_ENVOI.cle, nom: ETAPE_ENVOI.nom, icone: ETAPE_ENVOI.icone, el: $('[data-etape="envoi"]', etat.zone) });
        }
    }

    // Les champs de score deviennent des compteurs − 2 +.
    function habillerScores() {
        $$('input[type="number"][data-cle]', etat.hote).forEach(function (inp) {
            if (!/^(scoreMiTemps|scoreFinal|scoreProlongation|tirsAuBut)[AB]$/.test(inp.dataset.cle)) return;
            var champ = inp.closest('.gto-champ');
            if (champ) champ.classList.add('gto-champ-score');
            inp.min = '0'; inp.setAttribute('inputmode', 'numeric');
            var pas = document.createElement('div');
            pas.className = 'gto-pas';
            pas.innerHTML = '<button type="button" class="gto-pas-btn" data-pas="-1" aria-label="Moins un">−</button>' +
                            '<button type="button" class="gto-pas-btn" data-pas="1" aria-label="Plus un">+</button>';
            inp.parentNode.insertBefore(pas, inp);
            pas.insertBefore(inp, pas.lastChild);
        });
    }

    // Les listes : cartes, bouton d'ajout qui ouvre la feuille de saisie.
    function habillerListes() {
        $$('.gto-liste[data-liste]', etat.hote).forEach(function (liste) {
            var cle = liste.dataset.liste;
            var champ = GTOfficiels.trouverChampListe(cle);
            if (!champ) return;
            var meta = LISTES[cle] || { icone: '•', nom: 'Ligne', principal: null, requis: [] };
            var corps = $('[data-corps="' + cle + '"]', liste);

            // Le bouton d'origine ajoutait une ligne vide : on le remplace par un clone, sans écouteur.
            var ancien = $('[data-ajout]', liste);
            if (ancien) {
                var neuf = ancien.cloneNode(true);
                neuf.removeAttribute('data-ajout');
                neuf.dataset.nouveau = cle;
                ancien.parentNode.replaceChild(neuf, ancien);
            }
            if (!$('.gto-liste-vide', liste)) {
                var vide = document.createElement('p');
                vide.className = 'gto-liste-vide';
                vide.textContent = 'Aucune ligne. Utilisez « Ajouter ».';
                liste.appendChild(vide);
            }
            var tete = $('.gto-liste-tete > span', liste);
            if (tete && !$('.gto-compte', tete)) tete.insertAdjacentHTML('beforeend', ' <em class="gto-compte"></em>');

            etat.listes[cle] = { cle: cle, champ: champ, meta: meta, liste: liste, corps: corps };
            $$('.gto-ligne', corps).forEach(function (l) { habillerLigne(l); });
        });

        // Le fil du match remplace les listes d'événements : on les masque (elles restent le stockage).
        if (etat.etapes.some(function (e) { return e.cle === 'evenements'; })) {
            FLUX.forEach(function (cle) {
                var info = etat.listes[cle];
                if (info) info.liste.classList.add('gto-liste-cachee');
            });
            // Ces blocs ne contiennent que les listes du fil : la carte entière disparaît.
            BLOCS_DU_FLUX.forEach(function (nom) {
                var sec = $('[data-bloc="' + nom + '"]', etat.hote);
                if (sec) sec.classList.add('gto-masque');
            });
        }
    }

    function habillerLigne(ligne) {
        if (!ligne.dataset.uid) ligne.dataset.uid = String(++compteurUid);
        if (!$('.gto-carte', ligne)) {
            var carte = document.createElement('button');
            carte.type = 'button';
            carte.className = 'gto-carte';
            carte.dataset.editer = '1';
            ligne.insertBefore(carte, ligne.firstChild);
        }
    }

    // ═══════════════════════════════════════════════════════
    // 4. LIRE / ÉCRIRE UNE LIGNE
    // ═══════════════════════════════════════════════════════
    function lireValeurs(ligne) {
        var v = {};
        $$('[data-col]', ligne).forEach(function (c) {
            if (c.type === 'checkbox') v[c.dataset.col] = c.checked;
            else v[c.dataset.col] = c.value;
        });
        return v;
    }
    function ecrireValeurs(ligne, v) {
        $$('[data-col]', ligne).forEach(function (c) {
            var val = v[c.dataset.col];
            if (c.type === 'checkbox') c.checked = !!val;
            else c.value = (val === null || val === undefined) ? '' : String(val);
        });
    }
    function vide(v) { return v === '' || v === null || v === undefined || v === false; }

    // Ce que dit une ligne, en une phrase courte.
    function resumer(cle, ligne) {
        var info = etat.listes[cle];
        var meta = info.meta, colonnes = info.champ.colonnes;
        var v = lireValeurs(ligne);
        var principal = meta.principal && !vide(v[meta.principal]) ? v[meta.principal] : null;

        var minute = '';
        if (!vide(v.minute)) minute = v.minute + "'";
        else if (!vide(v.ordre)) minute = 'n°' + v.ordre;

        var titre = '';
        if (principal !== null) {
            var col = colonnes.filter(function (c) { return c.cle === meta.principal; })[0];
            titre = col && col.type === 'sportif' ? etiquetteSportif(principal) : String(principal);
        }

        var petits = [];
        colonnes.forEach(function (col) {
            var val = v[col.cle];
            if (col.cle === meta.principal || col.cle === 'minute' || col.cle === 'ordre' || vide(val)) return;
            if (col.type === 'equipe') return;
            if (col.type === 'sportif') petits.push((PREFIXES[col.cle] ? PREFIXES[col.cle] + ' ' : '') + etiquetteSportif(val));
            else if (col.type === 'bool') petits.push(libelle(col.libelle));
            else petits.push(String(val));
        });
        var eq = !vide(v.equipe) ? nomEquipeParId(v.equipe) : '';

        return { minute: minute, minuteNum: vide(v.minute) ? (vide(v.ordre) ? null : Number(v.ordre)) : Number(v.minute),
                 titre: titre, petits: petits, equipe: eq, indexEquipe: vide(v.equipe) ? -1 : indexEquipe(v.equipe) };
    }

    // ═══════════════════════════════════════════════════════
    // 5. LE FIL DU MATCH
    // ═══════════════════════════════════════════════════════
    function construireFlux() {
        var step = $('[data-etape="evenements"]', etat.hote);
        var presentes = FLUX.filter(function (c) { return etat.listes[c]; });
        if (!step || !presentes.length) return;

        var boutons = presentes.map(function (cle) {
            var m = LISTES[cle];
            return '<button type="button" class="gto-rapide gto-rapide-' + m.classe + '" data-nouveau="' + cle + '">' +
                   '<span class="gto-rapide-ico">' + m.icone + '</span><span class="gto-rapide-lib">' + echapper(m.court) + '</span></button>';
        }).join('');

        var zone = document.createElement('div');
        zone.className = 'gto-flux-zone';
        zone.innerHTML =
            '<div class="gto-flux-tete"><h3><i class="fas fa-bolt"></i> Fil du match</h3><span class="gto-flux-compte" id="gtoFluxCompte"></span></div>' +
            '<div class="gto-rapides" role="group" aria-label="Ajouter un événement">' + boutons + '</div>' +
            '<div class="gto-coherence" id="gtoCoherence" hidden></div>' +
            '<ol class="gto-flux" id="gtoFlux"></ol>';
        step.insertBefore(zone, step.firstChild);
        etat.flux = zone;
    }

    function lignesDuFlux() {
        var items = [];
        FLUX.forEach(function (cle) {
            var info = etat.listes[cle];
            if (!info) return;
            $$('.gto-ligne', info.corps).forEach(function (l, idx) {
                var r = resumer(cle, l);
                items.push({ cle: cle, ligne: l, r: r, rang: idx });
            });
        });
        // Par minute ; sans minute en dernier ; à minute égale, l'ordre de saisie.
        items.sort(function (a, b) {
            var ma = a.r.minuteNum == null ? 9999 : a.r.minuteNum, mb = b.r.minuteNum == null ? 9999 : b.r.minuteNum;
            return (ma - mb) || (FLUX.indexOf(a.cle) - FLUX.indexOf(b.cle)) || (a.rang - b.rang);
        });
        return items;
    }

    function rafraichirFlux() {
        if (!etat.flux) return;
        var items = lignesDuFlux();
        var liste = $('#gtoFlux', etat.flux);
        $('#gtoFluxCompte', etat.flux).textContent = items.length ? items.length + (items.length > 1 ? ' événements' : ' événement') : '';

        if (!items.length) {
            liste.innerHTML = '<li class="gto-flux-vide"><i class="fas fa-hand-pointer"></i>' +
                '<b>Rien d\'inscrit pour l\'instant</b><span>Touchez ⚽ pour inscrire le premier but, ou un carton, un remplacement…</span></li>';
            return;
        }

        var avecMiTemps = !etat.options.sport || /foot|futsal|soccer|beach/i.test(etat.options.sport);
        var avant = items.some(function (i) { return i.r.minuteNum != null && i.r.minuteNum <= 45; });
        var html = '', pose = false;
        items.forEach(function (it) {
            if (avecMiTemps && avant && !pose && it.r.minuteNum != null && it.r.minuteNum > 45) {
                html += '<li class="gto-flux-sep"><span>Mi-temps</span></li>';
                pose = true;
            }
            var m = LISTES[it.cle];
            var cote = it.r.indexEquipe === 0 ? 'a' : (it.r.indexEquipe === 1 ? 'b' : 'x');
            html += '<li><button type="button" class="gto-flux-item cote-' + cote + ' gto-type-' + m.classe + '" data-editer="1" data-uid="' + it.ligne.dataset.uid + '" data-liste="' + it.cle + '">' +
                '<span class="gto-flux-min">' + echapper(it.r.minute || '—') + '</span>' +
                '<span class="gto-flux-ico">' + m.icone + '</span>' +
                '<span class="gto-flux-txt"><b>' + echapper(it.r.titre || m.nom) + '</b>' +
                    (it.r.petits.length ? '<small>' + echapper(it.r.petits.join(' · ')) + '</small>' : '') + '</span>' +
                (it.r.equipe ? '<span class="gto-flux-eq">' + echapper(it.r.equipe) + '</span>' : '') +
                '<i class="fas fa-pen gto-flux-edit" aria-hidden="true"></i></button></li>';
        });
        liste.innerHTML = html;
    }

    // ═══════════════════════════════════════════════════════
    // 6. COHÉRENCE BUTS ⇄ SCORE
    // ═══════════════════════════════════════════════════════
    function butsSaisis() {
        var info = etat.listes.buts;
        var total = [0, 0], n = 0;
        if (!info) return null;
        $$('.gto-ligne', info.corps).forEach(function (l) {
            var v = lireValeurs(l);
            var i = vide(v.equipe) ? -1 : indexEquipe(v.equipe);
            if (i === -1) return;
            n++;
            var contre = /contre son camp/i.test(String(v.type || ''));
            total[contre ? 1 - i : i]++;
        });
        return { a: total[0], b: total[1], n: n };
    }

    function scoreDuMatch() {
        var pa = coche('prolongation') ? valeurNombre('scoreProlongationA') : null;
        var pb = coche('prolongation') ? valeurNombre('scoreProlongationB') : null;
        var fa = valeurNombre('scoreFinalA'), fb = valeurNombre('scoreFinalB');
        if (pa != null && pb != null) return { a: pa, b: pb, prolongation: true };
        if (fa != null && fb != null) return { a: fa, b: fb, prolongation: false };
        return null;
    }

    function rafraichirCoherence() {
        var zone = $('#gtoCoherence', etat.hote);
        var buts = butsSaisis();
        var sc = scoreDuMatch();
        var etatCoh = null;                        // null : rien à dire
        if (buts && sc) etatCoh = (buts.a === sc.a && buts.b === sc.b) ? 'ok' : 'ecart';
        else if (buts && buts.n) etatCoh = 'sans-score';
        etat.coherence = etatCoh;
        etat.butsSaisis = buts;

        if (!zone) return;
        if (!etatCoh) { zone.hidden = true; return; }
        zone.hidden = false;
        zone.className = 'gto-coherence ' + etatCoh;
        if (etatCoh === 'ok') {
            zone.innerHTML = '<i class="fas fa-circle-check"></i> Les buts saisis correspondent au score (' + sc.a + ' – ' + sc.b + ').';
        } else if (etatCoh === 'ecart') {
            zone.innerHTML = '<i class="fas fa-triangle-exclamation"></i><span>' + (buts.n
                ? 'Les buts saisis (' + buts.a + ' – ' + buts.b + ') ne correspondent pas au score (' + sc.a + ' – ' + sc.b + ').'
                : 'Le score est ' + sc.a + ' – ' + sc.b + ' mais aucun but n\'est saisi : ajoutez-les avec ⚽.') + '</span>' +
                '<button type="button" data-aller="score">Voir le score</button>';
        } else {
            zone.innerHTML = '<i class="fas fa-circle-info"></i><span>' + buts.n + (buts.n > 1 ? ' buts saisis' : ' but saisi') + ' (' + buts.a + ' – ' + buts.b + '). Renseignez aussi le score à l\'étape « Score ».</span>' +
                '<button type="button" data-aller="score">Saisir le score</button>';
        }
    }

    // ═══════════════════════════════════════════════════════
    // 7. LE TABLEAU DE SCORE
    // ═══════════════════════════════════════════════════════
    function construireTableau() {
        // La page a déjà son tableau de score (monté pour tous les comptes) : on le reprend.
        var existant = document.querySelector('#rapportHeroPage .gto-hero');
        if (existant) {
            etat.tableau = existant;
            var score = $('.gto-hero-score', existant);
            if (score && !score.dataset.aller) {
                score.dataset.aller = 'score';
                score.setAttribute('role', 'button');
                score.tabIndex = 0;
            }
            if (!existant.dataset.gtoBranche) {
                existant.dataset.gtoBranche = '1';
                existant.addEventListener('click', function (ev) {
                    var cible = ev.target.closest('[data-aller]');
                    if (cible && etat) activerEtape(cible.dataset.aller);
                });
            }
            return;
        }

        var eqs = equipes();
        var a = eqs[0] ? eqs[0].name : 'Équipe A', b = eqs[1] ? eqs[1].name : 'Équipe B';
        var meta = etat.options.meta || {};
        var tableau = document.createElement('div');
        tableau.className = 'gto-hero';
        tableau.dataset.gtoApp = '1';
        tableau.innerHTML =
            '<div class="gto-hero-meta">' +
                (meta.tournoi ? '<span class="gto-hero-tournoi">' + echapper(meta.tournoi) + '</span>' : '') +
                '<span>' + echapper([meta.date, meta.lieu].filter(Boolean).join(' · ')) + '</span>' +
            '</div>' +
            '<div class="gto-hero-match">' +
                '<div class="gto-hero-equipe">' + ecusson(a) + '<b>' + echapper(a) + '</b></div>' +
                '<button type="button" class="gto-hero-score" data-aller="score" aria-label="Modifier le score">' +
                    '<span id="gtoHeroA">–</span><i>:</i><span id="gtoHeroB">–</span></button>' +
                '<div class="gto-hero-equipe">' + ecusson(b) + '<b>' + echapper(b) + '</b></div>' +
            '</div>' +
            '<div class="gto-hero-etat" id="gtoHeroEtat"></div>';
        etat.zone.insertBefore(tableau, etat.zone.firstChild);
        etat.tableau = tableau;
    }

    function rafraichirTableau() {
        if (!etat.tableau) return;
        // Ce formulaire n'a pas de bloc « Résultat » (organisateur, médecin…) : le tableau
        // garde le score et l'état du match tels que la page les a posés.
        if (!$('[data-cle="scoreFinalA"]', etat.hote)) return;
        var sc = scoreDuMatch();
        $('#gtoHeroA', etat.tableau).textContent = sc ? sc.a : '–';
        $('#gtoHeroB', etat.tableau).textContent = sc ? sc.b : '–';
        var miniA = $('#gtoMiniA', etat.nav), miniB = $('#gtoMiniB', etat.nav);
        if (miniA) { miniA.textContent = sc ? sc.a : '–'; miniB.textContent = sc ? sc.b : '–'; }

        var puces = [];
        var eqs = equipes();
        if (coche('tirsAuBut')) {
            var ta = valeurNombre('tirsAuButA'), tb = valeurNombre('tirsAuButB');
            if (ta != null && tb != null && ta !== tb && eqs.length === 2) {
                puces.push('<span class="gto-puce tab"><i class="fas fa-bullseye"></i> Tirs au but ' + ta + ' – ' + tb + ' · ' + echapper(ta > tb ? eqs[0].name : eqs[1].name) + ' qualifié</span>');
            } else {
                puces.push('<span class="gto-puce tab"><i class="fas fa-bullseye"></i> Tirs au but à saisir</span>');
            }
        } else if (sc && sc.prolongation) {
            puces.push('<span class="gto-puce"><i class="fas fa-clock"></i> Après prolongation</span>');
        } else if (sc) {
            puces.push('<span class="gto-puce"><i class="fas fa-flag-checkered"></i> Score final</span>');
        } else {
            puces.push('<span class="gto-puce attente"><i class="fas fa-pen"></i> Score à saisir</span>');
        }
        if (etat.coherence === 'ecart') {
            puces.push('<span class="gto-puce alerte"><i class="fas fa-triangle-exclamation"></i> ' +
                (etat.butsSaisis.n ? 'Buts saisis ' + etat.butsSaisis.a + ' – ' + etat.butsSaisis.b : 'Aucun but saisi') + '</span>');
        }
        $('#gtoHeroEtat', etat.tableau).innerHTML = puces.join('');
    }

    // ═══════════════════════════════════════════════════════
    // 8. LES ÉTAPES : NAVIGATION
    // ═══════════════════════════════════════════════════════
    function construireNavigation() {
        var nav = document.createElement('nav');
        nav.className = 'gto-nav';
        nav.dataset.gtoApp = '1';
        nav.setAttribute('aria-label', 'Étapes du rapport');
        var aUneEtapeScore = etat.etapes.some(function (e) { return e.cle === 'score'; });
        nav.innerHTML = (aUneEtapeScore ? '<button type="button" class="gto-mini-score" data-aller="score" aria-label="Score du match : modifier"><b id="gtoMiniA">–</b><i>:</i><b id="gtoMiniB">–</b></button>' : '') +
            '<div class="gto-nav-defile" role="tablist">' + etat.etapes.map(function (e) {
            return '<button type="button" class="gto-pastille" role="tab" data-aller="' + e.cle + '" id="gtoPastille_' + e.cle + '">' +
                   '<i class="fas ' + e.icone + '"></i><span>' + echapper(e.nom) + '</span><em class="gto-badge" hidden></em></button>';
        }).join('') + '</div>';
        etat.zone.insertBefore(nav, etat.hote);
        etat.nav = nav;

        var barre = document.createElement('div');
        barre.className = 'gto-barre';
        barre.dataset.gtoApp = '1';
        barre.innerHTML =
            '<button type="button" class="gto-prec" data-pas-etape="-1"><i class="fas fa-chevron-left"></i><span>Retour</span></button>' +
            '<span class="gto-barre-pos" id="gtoBarrePos"></span>' +
            '<button type="button" class="gto-suiv" data-pas-etape="1"><span id="gtoSuivLib">Suivant</span><i class="fas fa-chevron-right"></i></button>';
        etat.zone.appendChild(barre);
        etat.barre = barre;
    }

    function indexEtape(cle) {
        for (var i = 0; i < etat.etapes.length; i++) if (etat.etapes[i].cle === cle) return i;
        return -1;
    }

    function activerEtape(cle, silencieux) {
        if (!etat) return;
        var i = indexEtape(cle);
        if (i === -1) return;
        etat.actif = cle;

        etat.etapes.forEach(function (e) {
            e.el.classList.toggle('gto-masque', e.cle !== cle);
        });
        $$('.gto-pastille', etat.nav).forEach(function (b) {
            var actif = b.dataset.aller === cle;
            b.classList.toggle('actif', actif);
            b.setAttribute('aria-selected', actif ? 'true' : 'false');
            if (actif) {
                var defile = b.parentNode;
                defile.scrollLeft = b.offsetLeft - (defile.clientWidth - b.offsetWidth) / 2;
            }
        });

        var prec = $('.gto-prec', etat.barre), suiv = $('.gto-suiv', etat.barre);
        prec.disabled = i === 0;
        var dernier = i === etat.etapes.length - 1;
        suiv.classList.toggle('gto-masque', dernier);
        $('#gtoSuivLib', etat.barre).textContent = dernier ? '' : etat.etapes[i + 1].nom;
        $('#gtoBarrePos', etat.barre).textContent = (i + 1) + ' / ' + etat.etapes.length;

        if (!silencieux) {
            var haut = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 60;
            var y = etat.nav.getBoundingClientRect().top + window.pageYOffset - haut - 2;
            if (Math.abs(y - window.pageYOffset) > 4) window.scrollTo({ top: Math.max(0, y), behavior: reduit() ? 'auto' : 'smooth' });
        }
        document.dispatchEvent(new CustomEvent('gto:etape', { detail: { cle: cle } }));
    }

    function etapeDe(element) {
        var s = element.closest('[data-etape]');
        return s ? s.dataset.etape : null;
    }

    // Quel écran montrer quand le dépôt est refusé ?
    function etapeDeLaFaute(f) {
        if (/tirs au but|score/i.test(f)) return 'score';
        if (/but n°|carton|remplacement|expulsion|blessure/i.test(f)) return 'evenements';
        return null;
    }
    function allerAuxFautes(fautes) {
        if (!etat || !fautes || !fautes.length) return;
        effacerFautes();
        var parEtape = {};
        fautes.forEach(function (f) {
            var e = etapeDeLaFaute(f);
            if (e && indexEtape(e) !== -1) (parEtape[e] = parEtape[e] || []).push(f);
        });
        var cles = Object.keys(parEtape);
        etat.etapes.forEach(function (e) {
            var liste = parEtape[e.cle];
            if (!liste) return;
            var boite = document.createElement('div');
            boite.className = 'gto-fautes';
            boite.dataset.gtoApp = '1';
            boite.innerHTML = '<b><i class="fas fa-circle-exclamation"></i> À corriger avant le dépôt</b><ul>' +
                liste.map(function (f) { return '<li>' + echapper(f) + '</li>'; }).join('') + '</ul>';
            e.el.insertBefore(boite, e.el.firstChild);
        });
        $$('.gto-pastille', etat.nav).forEach(function (b) {
            b.classList.toggle('a-faute', cles.indexOf(b.dataset.aller) !== -1);
        });
        if (cles.length && cles.indexOf(etat.actif) === -1) activerEtape(cles[0]);
    }
    function effacerFautes() {
        if (!etat) return;
        $$('.gto-pastille.a-faute', etat.nav).forEach(function (b) { b.classList.remove('a-faute'); });
        $$('.gto-fautes', etat.zone).forEach(function (n) { n.remove(); });
    }

    // ═══════════════════════════════════════════════════════
    // 9. RAFRAÎCHISSEMENT (badges, cartes, fil, tableau)
    // ═══════════════════════════════════════════════════════
    function planifier() {
        if (planifie) return;
        planifie = true;
        (window.requestAnimationFrame || setTimeout)(function () { planifie = false; rafraichir(); });
    }

    function rafraichir() {
        if (!etat) return;

        Object.keys(etat.listes).forEach(function (cle) {
            var info = etat.listes[cle];
            var lignes = $$('.gto-ligne', info.corps);
            lignes.forEach(function (l) {
                habillerLigne(l);
                var r = resumer(cle, l);
                var carte = $('.gto-carte', l);
                carte.innerHTML =
                    '<span class="gto-carte-min">' + echapper(r.minute || '·') + '</span>' +
                    '<span class="gto-carte-ico">' + info.meta.icone + '</span>' +
                    '<span class="gto-carte-txt"><b>' + echapper(r.titre || info.meta.nom) + '</b>' +
                    ((r.petits.length || r.equipe) ? '<small>' + echapper(r.petits.concat(r.equipe ? [r.equipe] : []).join(' · ')) + '</small>' : '') + '</span>';
            });
            info.liste.classList.toggle('a-lignes', lignes.length > 0);
            var compte = $('.gto-compte', info.liste);
            if (compte) compte.textContent = lignes.length ? lignes.length : '';
        });

        // Le récit d'expulsion n'apparaît que s'il y a un carton rouge (ou s'il est déjà rempli).
        var rouges = etat.listes.cartonsRouges ? $$('.gto-ligne', etat.listes.cartonsRouges.corps).length : 0;
        var recit = $('[data-cle="recitExpulsion"]', etat.hote);
        var blocRecit = $('[data-bloc="expulsions"]', etat.hote);
        if (blocRecit && etat.listes.cartonsRouges) {
            blocRecit.classList.toggle('gto-masque', !(rouges || (recit && recit.value.trim())));
            blocRecit.classList.toggle('obligatoire', !!rouges);
        }

        rafraichirCoherence();
        rafraichirFlux();
        rafraichirTableau();
        rafraichirBadges();
    }

    function rafraichirBadges() {
        etat.etapes.forEach(function (e) {
            var badge = $('.gto-pastille[data-aller="' + e.cle + '"] .gto-badge', etat.nav);
            if (!badge) return;
            var texte = '', fait = false;
            if (e.cle === 'evenements') {
                var n = lignesDuFlux().length;
                if (n) texte = String(n);
            } else if (e.cle === 'score') {
                fait = !!scoreDuMatch();
            } else if (e.cle === 'incidents' || e.cle === 'notes') {
                var remplis = $$('input:not([type="checkbox"]):not([type="number"]), textarea, select', e.el).some(function (c) { return String(c.value || '').trim() !== ''; }) ||
                              $$('input[type="checkbox"]', e.el).some(function (c) { return c.checked; }) ||
                              $$('.gto-ligne', e.el).length > 0;
                fait = remplis;
            }
            badge.hidden = !(texte || fait);
            badge.textContent = texte || '✓';
            badge.classList.toggle('fait', !texte && fait);
        });
    }

    // ═══════════════════════════════════════════════════════
    // 10. ÉVÉNEMENTS DE LA PAGE
    // ═══════════════════════════════════════════════════════
    function brancher() {
        var zone = etat.zone;
        if (zone.dataset.gtoBranche) {
            // La zone est la même d'un montage à l'autre : un seul jeu d'écouteurs.
            return;
        }
        zone.dataset.gtoBranche = '1';

        zone.addEventListener('click', function (ev) {
            if (!etat) return;
            var cible = ev.target;
            var aller = cible.closest('[data-aller]');
            if (aller && zone.contains(aller)) { activerEtape(aller.dataset.aller); return; }

            var pasEtape = cible.closest('[data-pas-etape]');
            if (pasEtape) {
                var i = indexEtape(etat.actif) + Number(pasEtape.dataset.pasEtape);
                if (i >= 0 && i < etat.etapes.length) activerEtape(etat.etapes[i].cle);
                return;
            }

            var pas = cible.closest('.gto-pas-btn');
            if (pas && etat.hote.contains(pas)) {
                var inp = $('input', pas.parentNode);
                var n = Math.max(0, (inp.value === '' ? 0 : Number(inp.value)) + Number(pas.dataset.pas));
                inp.value = String(n);
                inp.dispatchEvent(new Event('input', { bubbles: true }));
                inp.dispatchEvent(new Event('change', { bubbles: true }));
                vibrer();
                return;
            }

            var nouveau = cible.closest('[data-nouveau]');
            if (nouveau) { ouvrirFeuille(nouveau.dataset.nouveau, null); return; }

            var retrait = cible.closest('.gto-retrait');
            if (retrait && etat.hote.contains(retrait)) {
                var l = retrait.closest('.gto-ligne');
                if (l) l.remove();
                planifier();
                return;
            }

            var editer = cible.closest('[data-editer]');
            if (editer && etat.hote.contains(editer)) {
                var ligne;
                if (editer.dataset.uid) ligne = $('.gto-ligne[data-uid="' + editer.dataset.uid + '"]', etat.hote);
                else ligne = editer.closest('.gto-ligne');
                if (ligne) {
                    var liste = ligne.closest('[data-liste]');
                    ouvrirFeuille(liste.dataset.liste, ligne);
                }
            }
        });

        zone.addEventListener('input', planifier);
        zone.addEventListener('change', planifier);
    }

    // Les lignes ajoutées ou retirées ailleurs que par la feuille : on suit.
    function observer() {
        if (!window.MutationObserver) return;
        // Seulement l'ajout ou le retrait de LIGNES : observer tout le formulaire
        // (fil, cartes) relancerait le rafraîchissement à chaque rafraîchissement.
        etat.observateur = new MutationObserver(planifier);
        Object.keys(etat.listes).forEach(function (cle) {
            etat.observateur.observe(etat.listes[cle].corps, { childList: true });
        });
    }

    // ═══════════════════════════════════════════════════════
    // 11. LA FEUILLE DE SAISIE
    // ═══════════════════════════════════════════════════════
    function creerFeuille() {
        if (feuille) return feuille;
        var el = document.createElement('div');
        el.className = 'gto-feuille';
        el.innerHTML =
            '<div class="gto-feuille-fond" data-fermer="1"></div>' +
            '<div class="gto-feuille-panneau" role="dialog" aria-modal="true" aria-labelledby="gtoFeuilleTitre" tabindex="-1">' +
                '<div class="gto-feuille-poignee" aria-hidden="true"></div>' +
                '<div class="gto-feuille-tete"><h4 id="gtoFeuilleTitre"></h4>' +
                    '<button type="button" class="gto-feuille-x" data-fermer="1" aria-label="Fermer"><i class="fas fa-xmark"></i></button></div>' +
                '<div class="gto-feuille-corps" id="gtoFeuilleCorps"></div>' +
                '<div class="gto-feuille-pied">' +
                    '<button type="button" class="gto-feuille-suppr" id="gtoFeuilleSuppr" hidden><i class="fas fa-trash"></i> <span>Supprimer</span></button>' +
                    '<button type="button" class="gto-feuille-ok" id="gtoFeuilleOk"><i class="fas fa-check"></i> Valider</button>' +
                '</div>' +
            '</div>';
        document.body.appendChild(el);
        el.addEventListener('click', function (ev) {
            if (ev.target.closest('[data-fermer]')) { fermerFeuille(); return; }
            if (ev.target.closest('#gtoFeuilleOk')) { validerFeuille(); return; }
            if (ev.target.closest('#gtoFeuilleSuppr')) { supprimerDepuisFeuille(); return; }
            retoucherFeuille(ev);
        });
        el.addEventListener('input', function (ev) {
            var c = ev.target.closest('[data-champ]');
            if (!c || !feuille.session) return;
            feuille.session.valeurs[c.dataset.champ] = c.type === 'checkbox' ? c.checked : c.value;
            majValider();
        });
        document.addEventListener('keydown', function (ev) {
            if (ev.key === 'Escape' && feuille && feuille.session) fermerFeuille();
        });
        feuille = { el: el, session: null };
        return feuille;
    }

    function colonnesOrdonnees(champ) {
        return champ.colonnes.map(function (c, i) { return { c: c, i: i }; }).sort(function (x, y) {
            var rang = function (e) { return e.c.type === 'equipe' ? 0 : (e.c.type === 'nombre' ? 1 : 2 + e.i); };
            return rang(x) - rang(y);
        }).map(function (e) { return e.c; });
    }

    function valeursInitiales(cle) {
        var info = etat.listes[cle], v = {};
        info.champ.colonnes.forEach(function (c) { v[c.cle] = c.type === 'bool' ? false : ''; });
        if (memoire[cle] && memoire[cle].equipe && indexEquipe(memoire[cle].equipe) !== -1) v.equipe = memoire[cle].equipe;
        if (v.ordre !== undefined) v.ordre = String($$('.gto-ligne', info.corps).length + 1);
        return v;
    }

    function ouvrirFeuille(cle, ligne) {
        var info = etat.listes[cle];
        if (!info) return;
        var f = creerFeuille();
        f.session = { cle: cle, ligne: ligne, valeurs: ligne ? lireValeurs(ligne) : valeursInitiales(cle), confirmeSuppr: false };
        f.el.dataset.type = info.meta.classe || '';
        $('#gtoFeuilleTitre', f.el).innerHTML = '<span class="gto-feuille-ico">' + info.meta.icone + '</span> ' +
            (ligne ? 'Modifier — ' : 'Nouveau — ') + echapper(info.meta.nom.toLowerCase());
        var suppr = $('#gtoFeuilleSuppr', f.el);
        suppr.hidden = !ligne;
        $('span', suppr).textContent = 'Supprimer';
        suppr.classList.remove('confirme');

        rendreCorpsFeuille();
        f.el.classList.add('ouverte');
        document.documentElement.classList.add('gto-feuille-ouverte');
        f.precedent = document.activeElement;
        setTimeout(function () {
            var cibleFocus = $('input[data-champ="minute"]', f.el) || $('.gto-seg-btn', f.el) || $('.gto-feuille-panneau', f.el);
            if (cibleFocus) cibleFocus.focus({ preventScroll: true });
        }, 60);
    }

    function fermerFeuille() {
        if (!feuille) return;
        feuille.el.classList.remove('ouverte');
        document.documentElement.classList.remove('gto-feuille-ouverte');
        feuille.session = null;
        if (feuille.precedent && feuille.precedent.focus) { try { feuille.precedent.focus({ preventScroll: true }); } catch (e) { /* sans effet */ } }
    }

    function sportifsDeLEquipe(idEquipe) {
        return sportifs().filter(function (s) { return idEquipe === null || String(s.team_id) === String(idEquipe); })
            .sort(function (a, b) {
                var na = a.jersey_number == null || a.jersey_number === '' ? 999 : Number(a.jersey_number);
                var nb = b.jersey_number == null || b.jersey_number === '' ? 999 : Number(b.jersey_number);
                return (na - nb) || String(a.nom).localeCompare(String(b.nom));
            });
    }

    function rendreCorpsFeuille() {
        var f = feuille, s = f.session;
        var info = etat.listes[s.cle], meta = info.meta;
        var corps = $('#gtoFeuilleCorps', f.el);
        var defilement = corps.scrollTop;
        var aEquipe = info.champ.colonnes.some(function (c) { return c.type === 'equipe'; });
        var html = '';

        colonnesOrdonnees(info.champ).forEach(function (col) {
            var lib = echapper(libelle(col.libelle));
            var v = s.valeurs[col.cle];
            var requis = meta.requis.indexOf(col.cle) !== -1;
            var etoile = requis ? '<i class="gto-requis" title="Obligatoire">*</i>' : '';

            if (col.type === 'equipe') {
                html += '<div class="gto-groupe"><span class="gto-groupe-lib">' + lib + etoile + '</span><div class="gto-seg">' +
                    equipes().map(function (e) {
                        return '<button type="button" class="gto-seg-btn' + (String(e.id) === String(v) ? ' actif' : '') + '" data-choix="' + col.cle + '" data-val="' + echapper(e.id) + '" aria-pressed="' + (String(e.id) === String(v)) + '">' +
                               ecusson(e.name, 'mini') + '<span>' + echapper(e.name) + '</span></button>';
                    }).join('') + '</div></div>';

            } else if (col.type === 'nombre') {
                var estMinute = col.cle === 'minute';
                html += '<div class="gto-groupe"><span class="gto-groupe-lib">' + lib + etoile + '</span>' +
                    '<div class="gto-pas gto-pas-grand"><button type="button" class="gto-pas-btn" data-pas-champ="' + col.cle + '" data-delta="-1" aria-label="Moins un">−</button>' +
                    '<input type="number" inputmode="numeric" min="0"' + (estMinute ? ' max="150"' : '') + ' data-champ="' + col.cle + '" value="' + echapper(v) + '"' + (estMinute ? ' placeholder="--"' : '') + '>' +
                    '<button type="button" class="gto-pas-btn" data-pas-champ="' + col.cle + '" data-delta="1" aria-label="Plus un">+</button></div>' +
                    (estMinute ? '<div class="gto-rapides-min">' + [15, 30, 45, 60, 75, 90].map(function (m) {
                        return '<button type="button" class="gto-chip" data-minute="' + m + '">' + m + '\'</button>';
                    }).join('') + '</div>' : '') + '</div>';

            } else if (col.type === 'sportif') {
                var idEq = aEquipe ? (vide(s.valeurs.equipe) ? undefined : s.valeurs.equipe) : null;
                var corpsJoueurs;
                if (idEq === undefined) {
                    corpsJoueurs = '<p class="gto-aide"><i class="fas fa-arrow-up"></i> Choisissez d\'abord l\'équipe.</p>';
                } else {
                    var liste = sportifsDeLEquipe(idEq);
                    corpsJoueurs = liste.length ? '<div class="gto-joueurs">' + liste.map(function (j) {
                        var actif = String(j.id) === String(v);
                        return '<button type="button" class="gto-joueur' + (actif ? ' actif' : '') + '" data-choix="' + col.cle + '" data-val="' + echapper(j.id) + '" aria-pressed="' + actif + '">' +
                               '<b>' + echapper(j.jersey_number != null && j.jersey_number !== '' ? j.jersey_number : '·') + '</b><span>' + echapper(j.nom) + '</span></button>';
                    }).join('') + '</div>' : '<p class="gto-aide">Aucun ' + echapper(GTOfficiels.leSportif()) + ' trouvé pour cette équipe.</p>';
                }
                html += '<div class="gto-groupe"><span class="gto-groupe-lib">' + lib + etoile + (requis ? '' : ' <small>(facultatif)</small>') + '</span>' + corpsJoueurs + '</div>';

            } else if (col.type === 'choix') {
                html += '<div class="gto-groupe"><span class="gto-groupe-lib">' + lib + etoile + (requis ? '' : ' <small>(facultatif)</small>') + '</span><div class="gto-puces">' +
                    col.options.map(function (o) {
                        return '<button type="button" class="gto-chip' + (o === v ? ' actif' : '') + '" data-choix="' + col.cle + '" data-val="' + echapper(o) + '" aria-pressed="' + (o === v) + '">' + echapper(o) + '</button>';
                    }).join('') + '</div></div>';

            } else if (col.type === 'bool') {
                html += '<label class="gto-bascule"><span>' + lib + '</span><input type="checkbox" data-champ="' + col.cle + '"' + (v ? ' checked' : '') + '></label>';

            } else {
                html += '<div class="gto-groupe"><span class="gto-groupe-lib">' + lib + etoile + '</span><input type="text" class="gto-texte" data-champ="' + col.cle + '" value="' + echapper(v) + '"></div>';
            }
        });

        corps.innerHTML = html;
        corps.scrollTop = defilement;
        majValider();
    }

    // Un toucher sur une pastille de la feuille.
    function retoucherFeuille(ev) {
        var f = feuille, s = f.session;
        if (!s) return;
        var info = etat.listes[s.cle];

        var choix = ev.target.closest('[data-choix]');
        if (choix) {
            var col = choix.dataset.choix, val = choix.dataset.val;
            var colonne = info.champ.colonnes.filter(function (c) { return c.cle === col; })[0];
            var requis = info.meta.requis.indexOf(col) !== -1;
            if (String(s.valeurs[col]) === String(val) && !requis && colonne.type !== 'equipe') s.valeurs[col] = '';
            else s.valeurs[col] = val;
            if (colonne.type === 'equipe') {
                // Changer d'équipe : les sportifs choisis n'en font plus partie.
                info.champ.colonnes.forEach(function (c) {
                    if (c.type === 'sportif' && !vide(s.valeurs[c.cle])) {
                        var sp = sportifParId(s.valeurs[c.cle]);
                        if (!sp || String(sp.team_id) !== String(val)) s.valeurs[c.cle] = '';
                    }
                });
            }
            vibrer();
            rendreCorpsFeuille();
            return;
        }

        var minute = ev.target.closest('[data-minute]');
        if (minute) {
            s.valeurs.minute = minute.dataset.minute;
            var champMin = $('input[data-champ="minute"]', f.el);
            if (champMin) champMin.value = s.valeurs.minute;
            vibrer(); majValider();
            return;
        }

        var pas = ev.target.closest('[data-pas-champ]');
        if (pas) {
            var cle = pas.dataset.pasChamp, inp = $('input[data-champ="' + cle + '"]', f.el);
            var max = cle === 'minute' ? 150 : 9999;
            var n = Math.min(max, Math.max(0, (inp.value === '' ? (Number(pas.dataset.delta) > 0 ? 0 : 1) : Number(inp.value)) + Number(pas.dataset.delta)));
            inp.value = String(n);
            s.valeurs[cle] = String(n);
            vibrer(); majValider();
        }
    }

    function majValider() {
        var s = feuille && feuille.session;
        if (!s) return;
        var info = etat.listes[s.cle];
        var manque = info.meta.requis.filter(function (c) { return vide(s.valeurs[c]); });
        var ok = $('#gtoFeuilleOk', feuille.el);
        ok.disabled = manque.length > 0;
        ok.title = manque.length ? 'À renseigner : ' + manque.map(function (c) {
            var col = info.champ.colonnes.filter(function (x) { return x.cle === c; })[0];
            return col ? libelle(col.libelle) : c;
        }).join(', ') : '';
    }

    function validerFeuille() {
        var s = feuille.session;
        if (!s) return;
        var info = etat.listes[s.cle];
        var manque = info.meta.requis.filter(function (c) { return vide(s.valeurs[c]); });
        if (manque.length) return;

        var ligne = s.ligne;
        if (!ligne) {
            info.corps.insertAdjacentHTML('beforeend', GTOfficiels.rendreLigneListe(info.champ, {}, etat.contexte));
            ligne = info.corps.lastElementChild;
            habillerLigne(ligne);
        }
        ecrireValeurs(ligne, s.valeurs);
        trier(info);
        memoire[s.cle] = { equipe: s.valeurs.equipe };

        fermerFeuille();
        ligne.dispatchEvent(new Event('change', { bubbles: true }));
        rafraichir();
        vibrer();
    }

    function supprimerDepuisFeuille() {
        var s = feuille.session;
        if (!s || !s.ligne) return;
        var bouton = $('#gtoFeuilleSuppr', feuille.el);
        if (!s.confirmeSuppr) {
            s.confirmeSuppr = true;
            bouton.classList.add('confirme');
            $('span', bouton).textContent = 'Confirmer la suppression';
            return;
        }
        var ligne = s.ligne;
        fermerFeuille();
        ligne.remove();
        rafraichir();
        vibrer();
    }

    // Les lignes d'une liste rangées par minute (ou par n° de passage).
    function trier(info) {
        var cleTri = info.champ.colonnes.some(function (c) { return c.cle === 'minute'; }) ? 'minute'
                   : (info.champ.colonnes.some(function (c) { return c.cle === 'ordre'; }) ? 'ordre' : null);
        if (!cleTri) return;
        var lignes = $$('.gto-ligne', info.corps).map(function (l, i) {
            var v = lireValeurs(l)[cleTri];
            return { l: l, i: i, n: vide(v) ? 9999 : Number(v) };
        });
        lignes.sort(function (a, b) { return (a.n - b.n) || (a.i - b.i); });
        lignes.forEach(function (e) { info.corps.appendChild(e.l); });
    }

    // ═══════════════════════════════════════════════════════
    // 12. INTERFACE PUBLIQUE
    // ═══════════════════════════════════════════════════════
    return {
        habiller: function (hote, infos) {
            habiller(hote, infos);
            observer();
        },
        activerEtape: activerEtape,
        etapeActive: function () { return etat ? etat.actif : null; },
        allerAuxFautes: allerAuxFautes,
        effacerFautes: effacerFautes,
        rafraichir: rafraichir,
        coherence: function () { return etat ? { etat: etat.coherence, buts: etat.butsSaisis } : null; }
    };

})();

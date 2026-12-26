/* ============================================================
   HubiFiche — la fiche de compétences d'un footballeur, vue par un recruteur
   (agent, staff médical, parrain).

   Les données viennent de la fonction serveur scouting_fiche_footballeur :
   elle applique la confidentialité du footballeur (profil privé ou réservé
   aux recruteurs) et ne transmet ni salaire, ni prêt, ni rapports internes.
   La valeur marchande et la fin de contrat, fixées par l'administration,
   sont transmises quand elles sont renseignées.

   Les notes sont sur 100. Les huit synthèses sont calculées comme sur la
   page « Mon scouting » du footballeur, pour que les deux personnes voient
   les mêmes chiffres.

   Utilisation :  HubiFiche.charger(client, hubisoccerId, conteneur, messageVide)
   ============================================================ */
(function () {
    'use strict';

    var css = document.createElement('style');
    css.textContent =
        '.sf-puces{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}' +
        '.sf-puce{flex:1 1 90px;background:#f4f1f9;border-radius:12px;padding:8px 10px;text-align:center}' +
        '.sf-puce b{display:block;font-size:1.25rem;color:#551B8C;line-height:1.1}' +
        '.sf-puce span{font-size:.7rem;color:#6c757d;text-transform:uppercase;letter-spacing:.03em}' +
        '.sf-titre{font-weight:700;font-size:.85rem;color:#1a1a2e;margin:14px 0 6px}' +
        '.sf-ligne{display:flex;align-items:center;gap:10px;margin:5px 0}' +
        '.sf-ligne .sf-lib{min-width:130px;font-size:.8rem;color:#4a4a6a}' +
        '.sf-ligne .sf-piste{flex:1;height:7px;background:#e8e4f0;border-radius:4px;overflow:hidden}' +
        '.sf-ligne .sf-rempli{height:100%;border-radius:4px;background:#27ae60}' +
        '.sf-ligne .sf-val{min-width:24px;text-align:right;font-weight:700;color:#551B8C;font-size:.8rem}' +
        '.sf-texte{font-size:.85rem;color:#1a1a2e;background:#f9f7fd;border-radius:10px;padding:8px 10px;margin:4px 0;white-space:pre-wrap}' +
        '.sf-detail summary{cursor:pointer;font-weight:600;font-size:.82rem;color:#551B8C;margin:10px 0 4px}' +
        '.sf-info{font-size:.8rem;color:#6c757d}';
    document.head.appendChild(css);

    var LIBELLES = {
        technique_centres: 'Centres', technique_controle_balle: 'Contrôle de balle', technique_corners: 'Corners',
        technique_coups_francs: 'Coups francs', technique_dribbles: 'Dribbles', technique_finition: 'Finition',
        technique_jeu_de_tete: 'Jeu de tête', technique_marquage: 'Marquage', technique_passes: 'Passes',
        technique_penalty: 'Penalty', technique_tactics: 'Tactique', technique_technique: 'Technique pure',
        technique_tirs_de_loin: 'Tirs de loin', technique_touches_longues: 'Touches longues',
        mental_agressivite: 'Agressivité', mental_anticipation: 'Anticipation', mental_appels_de_balle: 'Appels de balle',
        mental_concentration: 'Concentration', mental_courage: 'Courage', mental_decisions: 'Décisions',
        mental_determination: 'Détermination', mental_inspiration: 'Inspiration', mental_jeu_collectif: 'Jeu collectif',
        mental_leadership: 'Leadership', mental_placement: 'Placement', mental_sang_froid: 'Sang-froid',
        mental_vision_du_jeu: 'Vision du jeu', mental_volume_de_jeu: 'Volume de jeu',
        physique_acceleration: 'Accélération', physique_agilite: 'Agilité', physique_detente_verticale: 'Détente verticale',
        physique_endurance: 'Endurance', physique_equilibre: 'Équilibre', physique_puissance: 'Puissance',
        physique_qualites_physiques_nat: 'Qualités naturelles', physique_vitesse: 'Vitesse'
    };

    // La valeur marchande est enregistrée en euros par l'administration ; elle est affichée en F CFA (parité fixe 655,957),
    // arrondie au millier de francs dès 10 000 F, comme sur les pages du footballeur.
    var FCFA_PAR_EURO = 655.957;
    function argent(v) {
        var e = Number(v);
        if (!e || isNaN(e) || e < 0) return null;
        var n = Math.round(e * FCFA_PAR_EURO);
        if (n >= 10000) n = Math.round(n / 1000) * 1000;
        function fr(x, d) { return x.toLocaleString('fr-FR', { maximumFractionDigits: d }); }
        if (n >= 1e9) return fr(n / 1e9, 2) + ' Md F CFA';
        if (n >= 1e6) return fr(n / 1e6, 2) + ' M F CFA';
        if (n >= 1e3) return fr(n / 1e3, 0) + ' K F CFA';
        return fr(n, 0) + ' F CFA';
    }

    // « août 2026 » ; null si la date est absente ou illisible. Une date échue est signalée.
    function moisAnnee(d) {
        if (!d) return null;
        var t = new Date(String(d).slice(0, 10) + 'T12:00:00');
        if (isNaN(t.getTime())) return null;
        return { texte: t.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), echu: t.getTime() < Date.now() };
    }

    function moyenne(valeurs) {
        // comme sur la page du footballeur : une note absente (vide) est ignorée, un 0 compte
        var v = valeurs.filter(function (x) { return x != null && !isNaN(x); });
        if (!v.length) return 0;
        return Math.round(v.reduce(function (a, b) { return a + Number(b); }, 0) / v.length);
    }

    function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); }

    function el(balise, classe, texte) {
        var e = document.createElement(balise);
        if (classe) e.className = classe;
        if (texte != null) e.textContent = texte;
        return e;
    }

    function ligne(libelle, valeur) {
        var l = el('div', 'sf-ligne');
        l.appendChild(el('span', 'sf-lib', libelle));
        var piste = el('div', 'sf-piste');
        var rempli = el('div', 'sf-rempli');
        rempli.style.width = Math.max(0, Math.min(100, Number(valeur) || 0)) + '%';
        piste.appendChild(rempli);
        l.appendChild(piste);
        l.appendChild(el('span', 'sf-val', String(valeur)));
        return l;
    }

    // Les huit synthèses (mêmes formules que « Mon scouting »).
    function syntheses(f) {
        var t = f.technique || {}, m = f.mental || {}, p = f.physique || {};
        return [
            ['Physique', moyenne(Object.keys(p).map(function (k) { return p[k]; }))],
            ['Vitesse', moyenne([p.physique_vitesse, p.physique_acceleration])],
            ['Jeu aérien', moyenne([t.technique_jeu_de_tete, p.physique_detente_verticale])],
            ['Mental', moyenne(Object.keys(m).map(function (k) { return m[k]; }))],
            ['Vision du jeu', moyenne([m.mental_vision_du_jeu, t.technique_passes, t.technique_tactics])],
            ['Défense', moyenne([t.technique_marquage, m.mental_agressivite, m.mental_anticipation, p.physique_puissance])],
            ['Technique', moyenne(Object.keys(t).map(function (k) { return t[k]; }))],
            ['Attaque', moyenne([t.technique_finition, t.technique_dribbles, t.technique_tirs_de_loin])]
        ];
    }

    function rendre(conteneur, f) {
        vider(conteneur);
        // 1) niveau, potentiel, personnalité
        var puces = [['Niveau', f.niveau_actuel], ['Potentiel', f.potentiel], ['Personnalité', f.personnalite]].filter(function (x) { return Number(x[1]) > 0; });
        if (puces.length) {
            var zone = el('div', 'sf-puces');
            puces.forEach(function (x) {
                var c = el('div', 'sf-puce');
                c.appendChild(el('b', null, String(x[1])));
                c.appendChild(el('span', null, x[0]));
                zone.appendChild(c);
            });
            conteneur.appendChild(zone);
        }
        // 2) saison : matchs, buts, passes
        var saison = [['Matchs', f.matchs_joues], ['Buts', f.buts], ['Passes déc.', f.passes_decisives]];
        if (saison.some(function (x) { return Number(x[1]) > 0; })) {
            var z2 = el('div', 'sf-puces');
            saison.forEach(function (x) {
                var c = el('div', 'sf-puce');
                c.appendChild(el('b', null, String(Number(x[1]) || 0)));
                c.appendChild(el('span', null, x[0]));
                z2.appendChild(c);
            });
            conteneur.appendChild(z2);
        }
        // 2 bis) valeur marchande et fin de contrat (renseignées par l'administration)
        var valeur = argent(f.valeur_marche), contrat = moisAnnee(f.fin_contrat);
        if (valeur || contrat) {
            var z3 = el('div', 'sf-puces');
            if (valeur) {
                var cv = el('div', 'sf-puce');
                cv.appendChild(el('b', null, valeur));
                cv.appendChild(el('span', null, 'Valeur marchande'));
                z3.appendChild(cv);
            }
            if (contrat) {
                var cc = el('div', 'sf-puce');
                cc.appendChild(el('b', null, contrat.texte));
                cc.appendChild(el('span', null, contrat.echu ? 'Fin de contrat (échue)' : 'Fin de contrat'));
                z3.appendChild(cc);
            }
            conteneur.appendChild(z3);
        }
        // 3) poste, pied
        var infos = [];
        if (f.poste) infos.push('Poste : ' + f.poste + (f.secondary_positions ? ' (aussi ' + f.secondary_positions + ')' : ''));
        if (f.pied_fort) infos.push('Pied fort : ' + f.pied_fort);
        if (infos.length) conteneur.appendChild(el('p', 'sf-info', infos.join('  ·  ')));
        // 4) synthèses
        var sy = syntheses(f).filter(function (x) { return x[1] > 0; });
        if (sy.length) {
            conteneur.appendChild(el('div', 'sf-titre', 'Synthèse'));
            sy.forEach(function (x) { conteneur.appendChild(ligne(x[0], x[1])); });
        }
        // 5) forces, faiblesses
        if (f.strengths && String(f.strengths).trim()) {
            conteneur.appendChild(el('div', 'sf-titre', 'Points forts'));
            conteneur.appendChild(el('div', 'sf-texte', f.strengths));
        }
        if (f.weaknesses && String(f.weaknesses).trim()) {
            conteneur.appendChild(el('div', 'sf-titre', 'Points à travailler'));
            conteneur.appendChild(el('div', 'sf-texte', f.weaknesses));
        }
        // 6) détail
        [['Technique', f.technique], ['Mental', f.mental], ['Physique', f.physique]].forEach(function (g) {
            var cles = Object.keys(g[1] || {}).filter(function (k) { return Number(g[1][k]) > 0; });
            if (!cles.length) return;
            var d = el('details', 'sf-detail');
            d.appendChild(el('summary', null, 'Détail ' + g[0].toLowerCase() + ' (' + cles.length + ')'));
            cles.forEach(function (k) { d.appendChild(ligne(LIBELLES[k] || k, g[1][k])); });
            conteneur.appendChild(d);
        });
    }

    async function charger(client, hubisoccerId, conteneur, messageVide) {
        if (!conteneur) return;
        vider(conteneur);
        var vide = messageVide;
        function montrerVide(texte) {
            if (vide) {
                vide.style.display = 'flex';
                var t = vide.querySelector('.sf-vide-texte');
                if (!t) {
                    vider(vide);
                    var i = el('i', 'fas fa-info-circle');
                    vide.appendChild(i);
                    vide.appendChild(document.createTextNode(' '));
                    t = el('span', 'sf-vide-texte');
                    vide.appendChild(t);
                }
                t.textContent = texte;
            }
        }
        if (vide) vide.style.display = 'none';
        var r;
        try { r = await client.rpc('scouting_fiche_footballeur', { p_footballeur: hubisoccerId }); }
        catch (e) { montrerVide('Fiche indisponible pour le moment.'); return; }
        if (r.error || !r.data) { montrerVide('Fiche indisponible pour le moment.'); return; }
        if (r.data.acces === false) { montrerVide('Ce footballeur ne partage pas sa fiche avec votre profil.'); return; }
        if (!r.data.evalue) { montrerVide('Évaluation en cours : l\'administration n\'a pas encore noté ce footballeur.'); return; }
        rendre(conteneur, r.data);
    }

    window.HubiFiche = { charger: charger, syntheses: syntheses };
})();

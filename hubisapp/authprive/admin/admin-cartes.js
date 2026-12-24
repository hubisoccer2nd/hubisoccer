/* ============================================================
   HubISoccer — Administration : validation des cartes de tournoi et des licences
   Quand un membre demande sa carte, l'administration la relit, la corrige si besoin, ajoute la signature de
   l'organisateur puis celle de la plateforme (le président), et la valide. Tant que ce n'est pas fait, le membre
   voit un aperçu « en attente » et ne peut ni imprimer ni télécharger sa carte.
   La page ne modifie rien directement : tout passe par les fonctions serveur (rôle vérifié côté base).
   Page de l'administration principale (rôle ADMIN) ; la même page, réservée aux cartes de tournoi, sert l'administration des tournois.
   ============================================================ */
(function () {
    'use strict';
    var P = window.Portail, esc = P.esc, sb = P.client();
    var ESPACE = window.__CARTES_ESPACE || 'ADMIN';
    var $ = function (id) { return document.getElementById(id); };

    var acces = null, plateforme = false;
    var type = 'carte';           /* 'carte' | 'licence' */
    var filtre = 'a_valider';
    var recherche = '';
    var cartes = [], licences = [];
    var selection = {};    /* clés cochées pour une suppression groupée */
    /* Filtre venant du dossier d'un organisateur : ?tournoi=<id> ou ?organisateur=<uuid> (cartes de ses tournois seulement) */
    var params = new URLSearchParams(location.search);
    var fTournoi = (params.get('tournoi') || '').replace(/[^0-9]/g, ''), fOrga = /^[0-9a-f-]{8,40}$/i.test(params.get('organisateur') || '') ? params.get('organisateur') : '';
    var filtreCartes = null;   /* { ids: [], noms: [] } une fois chargé */

    function toast(texte, genre) {
        var t = document.createElement('div');
        t.className = 'pt-toast ' + (genre || '');
        t.textContent = texte;
        $('toasts').appendChild(t);
        setTimeout(function () { t.remove(); }, 7000);
    }
    function jour(d) { return d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
    function urlSure(u) { var s = String(u == null ? '' : u).trim(); return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; }
    function initiales(nom) { return String(nom || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); }).join('') || '?'; }

    /* groupes d'état : « à valider » regroupe l'attente de l'organisateur et celle du président */
    function groupe(x) {
        var s = type === 'carte' ? x.statut : (x.status || x.statut_licence);
        if (s === 'validee' || s === 'approved') return 'validees';
        if (s === 'refusee' || s === 'rejected') return 'refusees';
        return 'a_valider';
    }
    function badge(x) {
        var s = type === 'carte' ? x.statut : (x.status || x.statut_licence);
        if (s === 'validee' || s === 'approved') return '<span class="pt-badge ok">Validée</span>';
        if (s === 'refusee' || s === 'rejected') return '<span class="pt-badge bad">Refusée</span>';
        if (s === 'president' || s === 'president_pending') return '<span class="pt-badge att">Attend le président</span>';
        return '<span class="pt-badge att">À valider</span>';
    }
    function liste() { return type === 'carte' ? cartes : licences; }

    function dessiner() {
        var onglets = ESPACE === 'ADMIN'
            ? '<div class="cv-onglets" id="types"><button type="button" class="cv-onglet" data-t="carte"><i class="fas fa-id-card"></i> Cartes de tournoi <b id="nbCarte"></b></button>' +
              '<button type="button" class="cv-onglet" data-t="licence"><i class="fas fa-certificate"></i> Licences <b id="nbLicence"></b></button></div>'
            : '';
        $('page').innerHTML =
            '<div class="pt-bar">' +
              '<span class="pt-who"><i class="fas fa-user-shield"></i> ' + esc(acces.nom || acces.identifiant || 'Administrateur') + '</span>' +
              '<a class="pt-btn" href="' + (ESPACE === 'ADMIN' ? 'administration.html' : '../administration-gt.html') + '"><i class="fas fa-arrow-left"></i> Rubriques</a>' +
              '<button class="pt-btn danger" id="sortir"><i class="fas fa-sign-out-alt"></i> Déconnexion</button>' +
            '</div>' +
            '<div class="pt-container">' +
              '<div class="pt-header"><h1><i class="fas fa-stamp"></i> Cartes et licences à valider</h1>' +
              '<p>Quand un membre demande sa carte, vous la relisez, corrigez si besoin, ajoutez la signature de l\'<b>organisateur</b> puis celle de la <b>plateforme</b>, et vous validez. Le membre ne peut imprimer sa carte qu\'après cette validation.</p></div>' +
              (fTournoi || fOrga ? '<div class="pt-avis" id="bandeauFiltre"><i class="fas fa-filter"></i><span id="bandeauTexte">Filtre actif : cartes d\'un organisateur…</span> <a class="pt-btn" href="' + location.pathname + '"><i class="fas fa-xmark"></i> Voir toutes les cartes</a>' +
                (fOrga ? ' <a class="pt-btn" href="' + esc(P.url('shared/gestion-tournoi/admin-gt/organisateurs/admin-gt-organisateur.html?id=' + encodeURIComponent(fOrga) + '&onglet=cartes')) + '">Dossier de l\'organisateur</a>' : '') + '</div>' : '') +
              (fTournoi || fOrga ? '' : onglets) +
              '<div class="cv-onglets sous" id="etats"></div>' +
              '<div class="pt-tools"><input id="cherche" type="search" placeholder="Rechercher un nom, un club, un numéro…" aria-label="Rechercher"></div>' +
              '<div class="cv-barre" id="barreSel" hidden><span id="nbSel"></span>' +
                '<button type="button" class="pt-btn danger" id="supprSel"><i class="fas fa-trash"></i> Supprimer la sélection</button>' +
                '<button type="button" class="pt-btn" id="annulSel">Tout décocher</button></div>' +
              '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th class="cv-c"><input type="checkbox" id="cvTout" class="cv-sel" aria-label="Tout sélectionner"></th><th>Titulaire</th><th id="thType"></th><th>Club</th><th>Demandée le</th><th>État</th><th></th></tr></thead><tbody id="lignes"></tbody></table></div>' +
              '<p class="pt-note"><i class="fas fa-info-circle"></i><span>Les signatures peuvent être mémorisées pour les prochaines validations. Chaque décision est inscrite dans le journal.</span></p>' +
            '</div>';
        $('sortir').addEventListener('click', function () { P.deconnexion(ESPACE); });
        $('cherche').addEventListener('input', function (ev) { recherche = ev.target.value.trim().toLowerCase(); selection = {}; lignes(); });
        rafraichir();
    }

    function compter(g, t) {
        var src = t === 'carte' ? cartes : licences, ancien = type; type = t;
        var n = src.filter(function (x) { return groupe(x) === g; }).length; type = ancien; return n;
    }
    function rafraichir() {
        if ($('types')) {
            [].forEach.call($('types').querySelectorAll('.cv-onglet'), function (b) { b.classList.toggle('actif', b.getAttribute('data-t') === type); });
            $('nbCarte').textContent = compter('a_valider', 'carte') ? '(' + compter('a_valider', 'carte') + ' à valider)' : '';
            $('nbLicence').textContent = compter('a_valider', 'licence') ? '(' + compter('a_valider', 'licence') + ' à valider)' : '';
        }
        var defs = [['a_valider', 'À valider'], ['validees', 'Validées'], ['refusees', 'Refusées']];
        $('etats').innerHTML = defs.map(function (d) {
            return '<button type="button" class="cv-onglet' + (filtre === d[0] ? ' actif' : '') + '" data-f="' + d[0] + '">' + d[1] + ' <b>' + compter(d[0], type) + '</b></button>';
        }).join('');
        $('thType').textContent = type === 'carte' ? 'Catégorie' : 'Espace';
        lignes();
    }

    function visiblesCles() {
        return [].map.call($('lignes').querySelectorAll('input.cv-sel[data-k]'), function (i) { return i.getAttribute('data-k'); });
    }
    function majSelection() {
        var cles = Object.keys(selection).filter(function (k) { return selection[k]; });
        $('barreSel').hidden = cles.length === 0;
        $('nbSel').textContent = cles.length + ' sélectionné' + (cles.length > 1 ? 's' : '');
        var vis = visiblesCles();
        $('cvTout').checked = vis.length > 0 && vis.every(function (k) { return selection[k]; });
    }
    function lignes() {
        var l = liste().filter(function (x) {
            if (groupe(x) !== filtre) return false;
            if (!recherche) return true;
            var txt = type === 'carte' ? [x.full_name, x.club, x.tournament_name, x.tracking_code] : [x.prenom, x.nom, x.structure, x.role, x.id];
            return txt.join(' ').toLowerCase().indexOf(recherche) >= 0;
        });
        var corps = $('lignes');
        if (!l.length) { corps.innerHTML = '<tr><td colspan="7" class="pt-vide">' + (filtre === 'a_valider' ? 'Rien à valider pour le moment.' : 'Rien à afficher ici.') + '</td></tr>'; majSelection(); return; }
        var CAT = { public_show: 'Public Show You', public_detection: 'Détection HubISoccer', private_hubisoccer: 'Privé HubISoccer', private_simple: 'Privé Simple' };
        corps.innerHTML = l.map(function (x) {
            var nom = type === 'carte' ? x.full_name : [x.prenom, x.nom].filter(Boolean).join(' ');
            var photo = type === 'carte' ? urlSure(x.photo_url) : '';
            var cle = type === 'licence' && x._src === 'coach' ? 'c:' + x.id : String(x.id);
            return '<tr><td class="cv-c"><input type="checkbox" class="cv-sel" data-k="' + esc(cle) + '"' + (selection[cle] ? ' checked' : '') + ' aria-label="Sélectionner"></td><td><span class="cv-nom"><span class="cv-photo">' + (photo ? '<img src="' + esc(photo) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : esc(initiales(nom))) + '</span>' +
                '<span>' + esc(nom || '—') + (type === 'carte' ? '<br><small>' + esc(x.tracking_code || '') + '</small>' : '<br><small>Demande n° ' + esc(x.id) + (x._src === 'coach' ? ' (coach)' : '') + '</small>') + '</span></span></td>' +
                '<td>' + esc(type === 'carte' ? (CAT[x.category] || x.category || '') : (x.role || '')) + '</td>' +
                '<td>' + esc((type === 'carte' ? x.club : x.structure) || '—') + '</td>' +
                '<td>' + esc(jour(x.created_at)) + '</td>' + '<td>' + badge(x) + '</td>' +
                '<td><button class="pt-btn ' + (groupe(x) === 'a_valider' ? 'plein' : '') + '" data-id="' + esc(x._src === 'coach' ? 'c:' + x.id : x.id) + '">' +
                (groupe(x) === 'a_valider' ? '<i class="fas fa-pen-nib"></i> Examiner' : '<i class="fas fa-eye"></i> Voir') + '</button> ' +
                '<button type="button" class="pt-btn danger cv-suppr" data-k="' + esc(cle) + '" title="Supprimer définitivement" aria-label="Supprimer définitivement"><i class="fas fa-trash"></i></button></td></tr>';
        }).join('');
        majSelection();
    }

    function charger() {
        var q1 = sb.from('supabaseAuthPrive_gt_cartes').select('id, tracking_code, category, full_name, club, tournament_name, tournament_id, photo_url, statut, created_at').order('created_at', { ascending: false });
        var q2 = ESPACE === 'ADMIN'
            ? sb.from('supabaseAuthPrive_license_requests').select('id, role, nom, prenom, structure, status, created_at, user_hubisoccer_id').order('created_at', { ascending: false })
            : Promise.resolve({ data: [] });
        var q3 = ESPACE === 'ADMIN'
            ? sb.from('supabaseAuthPrive_coach_verif').select('id, nom, prenom, structure, statut_licence, date_soumission, coach_id').neq('statut_licence', 'non_soumise').order('date_soumission', { ascending: false })
            : Promise.resolve({ data: [] });
        var qf = fTournoi ? sb.from('supabaseAuthPrive_gt_tournaments').select('id, name').eq('id', fTournoi)
               : fOrga ? sb.from('supabaseAuthPrive_gt_tournaments').select('id, name').eq('created_by', fOrga) : Promise.resolve(null);
        return Promise.all([q1, q2, q3, qf]).then(function (r) {
            if (r[3]) {
                var tl = (r[3].data || []);
                filtreCartes = { ids: tl.map(function (x) { return x.id; }), noms: tl.map(function (x) { return x.name; }) };
            }
            if (r[0].error) { toast(r[0].error.message || 'Chargement des cartes impossible.', 'error'); }
            if (r[1].error) { toast(r[1].error.message || 'Chargement des licences impossible.', 'error'); }
            cartes = r[0].data || [];
            if (filtreCartes) {
                cartes = cartes.filter(function (c) { return filtreCartes.ids.indexOf(c.tournament_id) >= 0; });
                r[1] = { data: [] }; r[2] = { data: [] };   /* vue d'un organisateur : seulement ses cartes de tournoi */
            }
            var coachs = (r[2].data || []).map(function (c) { return { _src: 'coach', id: c.id, role: 'Coach', nom: c.nom, prenom: c.prenom, structure: c.structure, statut_licence: c.statut_licence, created_at: c.date_soumission, coach_id: c.coach_id }; });
            licences = (r[1].data || []).concat(coachs).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
            if ($('lignes')) rafraichir();
            if ($('bandeauTexte') && filtreCartes) {
                $('bandeauTexte').textContent = filtreCartes.ids.length ? 'Filtre actif : cartes ' + (filtreCartes.noms.length === 1 ? 'du tournoi « ' + filtreCartes.noms[0] + ' »' : 'des ' + filtreCartes.noms.length + ' tournois de cet organisateur') + ' (' + cartes.length + ' carte' + (cartes.length > 1 ? 's' : '') + ').' : 'Filtre actif : aucun tournoi trouvé pour cet organisateur.';
            }
        });
    }

    /* Ouvre la fenêtre de validation avec la ligne COMPLÈTE (signatures comprises) */
    function examiner(cle) {
        var coach = String(cle).indexOf('c:') === 0, id = coach ? String(cle).slice(2) : cle;
        var table = type === 'carte' ? 'supabaseAuthPrive_gt_cartes' : (coach ? 'supabaseAuthPrive_coach_verif' : 'supabaseAuthPrive_license_requests');
        sb.from(table).select('*').eq('id', id).maybeSingle().then(function (r) {
            if (r.error || !r.data) { toast((r.error && r.error.message) || 'Demande introuvable.', 'error'); return; }
            window.HubiCartesAdmin.valider({
                sb: sb, type: type === 'carte' ? 'carte' : (coach ? 'coach' : 'licence'), item: r.data, plateforme: plateforme,
                done: function (res) {
                    if (res && res.supprime) { toast('Supprimé définitivement.', 'success'); charger(); return; }
                    toast(res && res.refuse ? 'Demande refusée : le membre est prévenu.' :
                        (res && (res.statut === 'validee' || res.statut === 'approved') ? 'Carte validée : le membre peut maintenant l\'imprimer.' : 'Signature de l\'organisateur enregistrée : en attente du président.'), 'success');
                    charger();
                }
            });
        });
    }

    /* clés → { type: [ids] } : les licences des coachs sont dans leur propre table */
    function repartir(cles) {
        var g = { carte: [], licence: [], coach: [] };
        cles.forEach(function (k) {
            if (type === 'carte') g.carte.push(Number(k));
            else if (String(k).indexOf('c:') === 0) g.coach.push(Number(String(k).slice(2)));
            else g.licence.push(Number(k));
        });
        return g;
    }
    function supprimerCles(cles) {
        if (!cles.length) return;
        var g = repartir(cles), total = cles.length;
        var nom = type === 'carte' ? 'carte(s) de tournoi' : 'licence(s)';
        window.HubiCartesAdmin.confirmer({
            titre: 'Supprimer définitivement ?',
            message: total + ' ' + nom + ' ' + (total > 1 ? 'seront effacées' : 'sera effacée') + ' pour toujours, y compris chez le membre.',
            detail: 'Cette action est irréversible. Pour seulement refuser une demande, ouvrez-la avec « Examiner » puis « Refuser » : le membre est alors prévenu avec le motif.'
        }).then(function (ok) {
            if (!ok) return;
            var etapes = [];
            [['carte', 'admin_carte_supprimer'], ['licence', 'admin_licence_supprimer'], ['coach', 'admin_licence_coach_supprimer']].forEach(function (d) {
                if (g[d[0]].length) etapes.push(function () { return sb.rpc(d[1], { p_ids: g[d[0]] }); });
            });
            var fait = 0, erreur = null;
            return etapes.reduce(function (suite, f) {
                return suite.then(function () { return f().then(function (r) { if (r.error) erreur = erreur || r.error; else fait += (r.data && r.data.supprimees) || 0; }); });
            }, Promise.resolve()).then(function () {
                selection = {};
                if (erreur) toast((fait ? fait + ' supprimé(s), mais : ' : '') + (erreur.message || 'Suppression impossible.'), 'error');
                else toast(fait + ' élément' + (fait > 1 ? 's supprimés' : ' supprimé') + ' définitivement.', 'success');
                return charger();
            });
        });
    }

    document.addEventListener('change', function (ev) {
        var c = ev.target.closest('input.cv-sel');
        if (!c) return;
        if (c.id === 'cvTout') { visiblesCles().forEach(function (k) { selection[k] = c.checked; }); lignes(); return; }
        selection[c.getAttribute('data-k')] = c.checked; majSelection();
    });

    document.addEventListener('click', function (ev) {
        if (ev.target.closest('#supprSel')) { supprimerCles(Object.keys(selection).filter(function (k) { return selection[k]; })); return; }
        if (ev.target.closest('#annulSel')) { selection = {}; lignes(); return; }
        var s = ev.target.closest('#lignes button.cv-suppr');
        if (s) { supprimerCles([s.getAttribute('data-k')]); return; }
        var t = ev.target.closest('#types .cv-onglet');
        if (t) { type = t.getAttribute('data-t'); filtre = 'a_valider'; selection = {}; rafraichir(); return; }
        var f = ev.target.closest('#etats .cv-onglet');
        if (f) { filtre = f.getAttribute('data-f'); selection = {}; rafraichir(); return; }
        var b = ev.target.closest('#lignes button[data-id]');
        if (b) examiner(b.getAttribute('data-id'));
    });

    $('page').innerHTML = '<div class="pt-attente"><i class="fas fa-spinner fa-spin"></i></div>';
    P.garde(ESPACE).then(function (a) {
        acces = a; plateforme = (a.spaces || []).indexOf('ADMIN') >= 0;
        dessiner();
        return charger();
    });
})();

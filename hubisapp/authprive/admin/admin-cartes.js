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
              onglets +
              '<div class="cv-onglets sous" id="etats"></div>' +
              '<div class="pt-tools"><input id="cherche" type="search" placeholder="Rechercher un nom, un club, un numéro…" aria-label="Rechercher"></div>' +
              '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>Titulaire</th><th id="thType"></th><th>Club</th><th>Demandée le</th><th>État</th><th></th></tr></thead><tbody id="lignes"></tbody></table></div>' +
              '<p class="pt-note"><i class="fas fa-info-circle"></i><span>Les signatures peuvent être mémorisées pour les prochaines validations. Chaque décision est inscrite dans le journal.</span></p>' +
            '</div>';
        $('sortir').addEventListener('click', function () { P.deconnexion(ESPACE); });
        $('cherche').addEventListener('input', function (ev) { recherche = ev.target.value.trim().toLowerCase(); lignes(); });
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

    function lignes() {
        var l = liste().filter(function (x) {
            if (groupe(x) !== filtre) return false;
            if (!recherche) return true;
            var txt = type === 'carte' ? [x.full_name, x.club, x.tournament_name, x.tracking_code] : [x.prenom, x.nom, x.structure, x.role, x.id];
            return txt.join(' ').toLowerCase().indexOf(recherche) >= 0;
        });
        var corps = $('lignes');
        if (!l.length) { corps.innerHTML = '<tr><td colspan="6" class="pt-vide">' + (filtre === 'a_valider' ? 'Rien à valider pour le moment.' : 'Rien à afficher ici.') + '</td></tr>'; return; }
        var CAT = { public_show: 'Public Show You', public_detection: 'Détection HubISoccer', private_hubisoccer: 'Privé HubISoccer', private_simple: 'Privé Simple' };
        corps.innerHTML = l.map(function (x) {
            var nom = type === 'carte' ? x.full_name : [x.prenom, x.nom].filter(Boolean).join(' ');
            var photo = type === 'carte' ? urlSure(x.photo_url) : '';
            return '<tr><td><span class="cv-nom"><span class="cv-photo">' + (photo ? '<img src="' + esc(photo) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : esc(initiales(nom))) + '</span>' +
                '<span>' + esc(nom || '—') + (type === 'carte' ? '<br><small>' + esc(x.tracking_code || '') + '</small>' : '<br><small>Demande n° ' + esc(x.id) + (x._src === 'coach' ? ' (coach)' : '') + '</small>') + '</span></span></td>' +
                '<td>' + esc(type === 'carte' ? (CAT[x.category] || x.category || '') : (x.role || '')) + '</td>' +
                '<td>' + esc((type === 'carte' ? x.club : x.structure) || '—') + '</td>' +
                '<td>' + esc(jour(x.created_at)) + '</td>' + '<td>' + badge(x) + '</td>' +
                '<td><button class="pt-btn ' + (groupe(x) === 'a_valider' ? 'plein' : '') + '" data-id="' + esc(x._src === 'coach' ? 'c:' + x.id : x.id) + '">' +
                (groupe(x) === 'a_valider' ? '<i class="fas fa-pen-nib"></i> Examiner' : '<i class="fas fa-eye"></i> Voir') + '</button></td></tr>';
        }).join('');
    }

    function charger() {
        var q1 = sb.from('supabaseAuthPrive_gt_cartes').select('id, tracking_code, category, full_name, club, tournament_name, photo_url, statut, created_at').order('created_at', { ascending: false });
        var q2 = ESPACE === 'ADMIN'
            ? sb.from('supabaseAuthPrive_license_requests').select('id, role, nom, prenom, structure, status, created_at, user_hubisoccer_id').order('created_at', { ascending: false })
            : Promise.resolve({ data: [] });
        var q3 = ESPACE === 'ADMIN'
            ? sb.from('supabaseAuthPrive_coach_verif').select('id, nom, prenom, structure, statut_licence, date_soumission, coach_id').neq('statut_licence', 'non_soumise').order('date_soumission', { ascending: false })
            : Promise.resolve({ data: [] });
        return Promise.all([q1, q2, q3]).then(function (r) {
            if (r[0].error) { toast(r[0].error.message || 'Chargement des cartes impossible.', 'error'); }
            if (r[1].error) { toast(r[1].error.message || 'Chargement des licences impossible.', 'error'); }
            cartes = r[0].data || [];
            var coachs = (r[2].data || []).map(function (c) { return { _src: 'coach', id: c.id, role: 'Coach', nom: c.nom, prenom: c.prenom, structure: c.structure, statut_licence: c.statut_licence, created_at: c.date_soumission, coach_id: c.coach_id }; });
            licences = (r[1].data || []).concat(coachs).sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
            if ($('lignes')) rafraichir();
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
                    toast(res && res.refuse ? 'Demande refusée : le membre est prévenu.' :
                        (res && (res.statut === 'validee' || res.statut === 'approved') ? 'Carte validée : le membre peut maintenant l\'imprimer.' : 'Signature de l\'organisateur enregistrée : en attente du président.'), 'success');
                    charger();
                }
            });
        });
    }

    document.addEventListener('click', function (ev) {
        var t = ev.target.closest('#types .cv-onglet');
        if (t) { type = t.getAttribute('data-t'); filtre = 'a_valider'; rafraichir(); return; }
        var f = ev.target.closest('#etats .cv-onglet');
        if (f) { filtre = f.getAttribute('data-f'); rafraichir(); return; }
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

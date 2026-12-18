/* ============================================================
   HubISoccer — Page « administration » d'un espace (hub)
   La page HTML ne contient que <div id="hub"> et déclare :
     window.__HUB_ESPACE     = 'BASK_ADMIN'
     window.__HUB_RUBRIQUES  = [...]   (facultatif : rubriques propres à l'espace)
   Tout le reste est construit ici : barre de la personne connectée,
   rubriques, chiffres clés et liste des membres (sans e-mail ni téléphone).
   ============================================================ */
(function () {
    'use strict';
    var P = window.Portail, esc = P.esc;
    var code = window.__HUB_ESPACE;
    var sp = P.espace(code);
    var racine = document.getElementById('hub');
    if (!sp || !racine) { return; }

    var PAR_PAGE = 15;
    var page = 0, recherche = '', minuteur = null;

    var RUBRIQUES_PAR_DEFAUT = [
        { icone: 'fa-chart-pie',   nom: 'Chiffres clés',      ancre: '#chiffres' },
        { icone: 'fa-users',       nom: 'Membres',            ancre: '#membres' },
        { icone: 'fa-shield-alt',  nom: 'Vérifications',      bientot: true },
        { icone: 'fa-certificate', nom: 'Certifications',     bientot: true },
        { icone: 'fa-video',       nom: 'Vidéos et contenus', bientot: true },
        { icone: 'fa-coins',       nom: 'Revenus et wallets', bientot: true },
        { icone: 'fa-file-alt',    nom: 'CV Pro',             bientot: true },
        { icone: 'fa-flag',        nom: 'Signalements',       bientot: true }
    ];

    function toast(texte, type) {
        var c = document.getElementById('toasts');
        if (!c) return;
        var t = document.createElement('div');
        t.className = 'pt-toast ' + (type || '');
        t.textContent = texte;
        c.appendChild(t);
        setTimeout(function () { t.remove(); }, 6000);
    }

    function jour(d) { return d ? new Date(d).toLocaleDateString('fr-FR') : '—'; }
    function initiales(nom) {
        var m = String(nom || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); });
        return m.join('') || '?';
    }

    function rubriques() {
        var liste = window.__HUB_RUBRIQUES || RUBRIQUES_PAR_DEFAUT;
        return liste.map(function (r) {
            if (r.bientot) {
                return '<div class="pt-card bientot" aria-disabled="true"><i class="fas ' + esc(r.icone) + '"></i><span>' + esc(r.nom) + '</span><span class="pt-tag">Bientôt</span></div>';
            }
            return '<a class="pt-card" href="' + esc(r.href || r.ancre) + '"><i class="fas ' + esc(r.icone) + '"></i><span>' + esc(r.nom) + '</span></a>';
        }).join('');
    }

    /* Chiffres clés et membres : seulement pour un espace de rôle. */
    function sections() {
        return '<section class="pt-section" id="chiffres"><h2><i class="fas fa-chart-pie"></i> Chiffres clés</h2><div id="stats" class="pt-stats"><div class="pt-vide">Chargement…</div></div><div id="pays" class="pt-pays"></div></section>' +
               '<section class="pt-section" id="membres"><h2><i class="fas fa-users"></i> Membres</h2>' +
                 '<div class="pt-tools"><input type="search" id="q" placeholder="Rechercher un membre (nom ou identifiant HubISoccer)"></div>' +
                 '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>Membre</th><th>Pays / ville</th><th>Statut</th><th>Inscrit le</th><th>Dernière visite</th></tr></thead><tbody id="lignes"><tr><td colspan="5" class="pt-vide">Chargement…</td></tr></tbody></table></div>' +
                 '<div class="pt-pager"><button class="pt-btn" id="prec"><i class="fas fa-chevron-left"></i></button><span id="pagination"></span><button class="pt-btn" id="suiv"><i class="fas fa-chevron-right"></i></button></div>' +
                 '<p class="pt-note"><i class="fas fa-lock"></i><span>Les e-mails, téléphones et dates de naissance ne sont pas affichés ici : ils restent privés.</span></p>' +
               '</section>';
    }

    /* Administration principale : accès à tous les espaces. */
    function espacesListe() {
        return '<section class="pt-section" id="espaces"><h2><i class="fas fa-th-large"></i> Les espaces d\'administration</h2>' +
            P.groupes.map(function (g) {
                var liste = P.espaces.filter(function (s) { return s.groupe === g.id; });
                return '<div class="pt-groupe"><h2>' + esc(g.nom) + '</h2><div class="pt-grid">' +
                    liste.map(function (s) { return '<a class="pt-card" href="' + esc(P.urlHub(s.code)) + '"><i class="fas ' + esc(s.icone) + '"></i><span>' + esc(s.nom) + '</span></a>'; }).join('') +
                    '</div></div>';
            }).join('') + '</section>';
    }

    function construire(a) {
        var avis = P.avisLire();
        var estPrincipal = a.spaces.indexOf('ADMIN') >= 0;
        racine.innerHTML =
            '<div class="pt-bar">' +
              '<span class="pt-who"><i class="fas fa-user-shield"></i> ' + esc(a.nom || a.identifiant || 'Administrateur') + '</span>' +
              (estPrincipal && code !== 'ADMIN' ? '<a class="pt-btn" href="' + esc(P.urlHub('ADMIN')) + '"><i class="fas fa-shield-alt"></i> Administration principale</a>' : '') +
              '<a class="pt-btn" href="' + esc(P.urlPortail()) + '"><i class="fas fa-th-large"></i> Tous les espaces</a>' +
              '<button class="pt-btn danger" id="sortir"><i class="fas fa-sign-out-alt"></i> Déconnexion</button>' +
            '</div>' +
            (avis ? '<div class="pt-avis"><i class="fas fa-info-circle"></i><span>' + esc(avis) + '</span></div>' : '') +
            '<div class="pt-container">' +
              '<div class="pt-header">' +
                '<img src="../../img/logo-navbar.png" alt="HubISoccer" class="logo" onerror="this.style.display=\'none\'">' +
                '<h1><i class="fas ' + esc(sp.icone) + '"></i> ' + (sp.role ? 'Administration ' + esc(sp.nom) : esc(sp.nom)) + '</h1>' +
                '<p>Sélectionnez une rubrique pour gérer cet espace.</p>' +
              '</div>' +
              '<div class="pt-grid" id="rubriques" style="margin-bottom:38px">' + rubriques() + '</div>' +
              (sp.role ? sections() : espacesListe()) +
              '<div class="pt-pied"><p>HubISoccer — administration ' + esc(sp.nom) + '</p><p>&copy; 2026 HubISoccer. Tous droits réservés.</p></div>' +
            '</div>' +
            '<div id="toasts" class="pt-toasts"></div>';

        document.getElementById('sortir').addEventListener('click', function () { P.deconnexion(code); });
        if (sp.role) {
            document.getElementById('q').addEventListener('input', function (ev) {
                clearTimeout(minuteur);
                var v = ev.target.value;
                minuteur = setTimeout(function () { recherche = v; page = 0; chargerMembres(); }, 350);
            });
            document.getElementById('prec').addEventListener('click', function () { if (page > 0) { page--; chargerMembres(); } });
            document.getElementById('suiv').addEventListener('click', function () { page++; chargerMembres(); });
            chargerStats();
            chargerMembres();
        }
    }

    function chargerStats() {
        P.client().rpc('portail_stats_espace', { p_role: sp.role }).then(function (r) {
            var el = document.getElementById('stats');
            if (r.error) { el.innerHTML = '<div class="pt-vide">Chiffres indisponibles pour le moment.</div>'; toast('Chiffres : ' + r.error.message, 'error'); return; }
            var d = r.data || {};
            var cases = [
                ['Membres', d.membres], ['Comptes actifs', d.actifs], ['Nouveaux (7 jours)', d.nouveaux_7j],
                ['Nouveaux (30 jours)', d.nouveaux_30j], ['Vus cette semaine', d.vus_7j],
                ['Comptes certifiés', d.certifies], ['Certifications en attente', d.certif_en_attente]
            ];
            el.innerHTML = cases.map(function (c) { return '<div class="pt-stat"><b>' + esc(c[1] == null ? 0 : c[1]) + '</b><span>' + esc(c[0]) + '</span></div>'; }).join('');
            var pays = (d.pays || []).map(function (p) { return '<span>' + esc(p.pays) + ' <b>' + esc(p.n) + '</b></span>'; }).join('');
            document.getElementById('pays').innerHTML = pays;
        });
    }

    function chargerMembres() {
        P.client().rpc('portail_membres_espace', { p_role: sp.role, p_q: recherche || null, p_limit: PAR_PAGE, p_offset: page * PAR_PAGE }).then(function (r) {
            var corps = document.getElementById('lignes');
            if (r.error) { corps.innerHTML = '<tr><td colspan="5" class="pt-vide">Liste indisponible pour le moment.</td></tr>'; toast('Membres : ' + r.error.message, 'error'); return; }
            var d = r.data || { total: 0, rows: [] };
            if (!d.rows.length) {
                corps.innerHTML = '<tr><td colspan="5" class="pt-vide">' + (recherche ? 'Aucun membre ne correspond à cette recherche.' : 'Aucun membre dans cet espace pour le moment.') + '</td></tr>';
            } else {
                corps.innerHTML = d.rows.map(function (m) {
                    var avatar = m.avatar ? '<img src="' + esc(m.avatar) + '" alt="" onerror="this.remove()">' : '';
                    var lieu = [m.pays, m.ville].filter(Boolean).map(esc).join(' · ') || '—';
                    return '<tr><td><div class="nom"><span class="ini">' + avatar + esc(initiales(m.nom)) + '</span>' + esc(m.nom || m.hubisoccer_id) + '</div></td>' +
                           '<td>' + lieu + '</td>' +
                           '<td><span class="pt-badge ' + (m.actif ? 'ok' : 'no') + '">' + (m.actif ? 'Actif' : 'Inactif') + '</span>' + (m.certifie ? ' <span class="pt-badge att"><i class="fas fa-certificate"></i> Certifié</span>' : '') + '</td>' +
                           '<td>' + esc(jour(m.inscrit_le)) + '</td><td>' + esc(jour(m.vu_le)) + '</td></tr>';
                }).join('');
            }
            var debut = d.total ? page * PAR_PAGE + 1 : 0, fin = Math.min(d.total, (page + 1) * PAR_PAGE);
            document.getElementById('pagination').textContent = debut + '–' + fin + ' sur ' + d.total;
            document.getElementById('prec').disabled = page === 0;
            document.getElementById('suiv').disabled = fin >= d.total;
        });
    }

    racine.innerHTML = '<div class="pt-attente"><i class="fas fa-spinner fa-spin"></i><p style="margin-top:10px">Ouverture de l\'espace…</p></div>';
    P.garde(code).then(construire).catch(function (err) {
        racine.innerHTML = '<div class="pt-attente"><p>Impossible d\'ouvrir cet espace pour le moment.</p><p style="margin-top:12px"><a class="pt-btn plein" href="' + esc(P.urlConnexion(code)) + '">Se connecter</a></p></div>';
        if (window.console) console.error(err);
    });
})();

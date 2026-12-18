/* ============================================================
   HubISoccer — Portail d'administration : noyau partagé
   - la liste des 29 espaces (administration principale + 28 rôles)
   - la connexion par identifiant, l'accès et la garde des pages
   Aucune clé secrète ici : seule la clé publique (anon) est utilisée,
   comme dans toutes les pages du site.
   ============================================================ */
(function (w) {
    'use strict';

    var script = document.currentScript;
    var RACINE = new URL('../../', (script && script.src) || location.href).href;   /* .../hubisapp/ */
    var SB_URL = 'https://niewavngipvowwxxguqu.supabase.co';
    var SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';
    var DOMAINE = 'admin.hubisoccer.com';

    /* ---------- les espaces ---------- */
    var GROUPES = [
        { id: 'sport',  nom: 'Sports' },
        { id: 'art',    nom: 'Arts et spectacle' },
        { id: 'accomp', nom: 'Accompagnement et organisation' }
    ];

    function e(role, nom, icone, groupe, dossier, slug, hub) {
        return {
            code: role + '_ADMIN', role: role, nom: nom, icone: icone, groupe: groupe,
            hub: hub || (dossier + '/admin-' + slug + '/administration-' + slug + '.html')
        };
    }

    var ESPACES = [
        { code: 'ADMIN', role: null, nom: 'Administration principale', icone: 'fa-shield-alt', groupe: 'principal',
          hub: 'authprive/admin/administration.html' },
        e('FOOT',    'Footballeur',      'fa-futbol',          'sport',  'footballeur',   'foot',
          'footballeur/admin-foot/administration-foot.html'),
        e('BASK',    'Basketteur',       'fa-basketball-ball', 'sport',  'basketteur',    'basket'),
        e('TENN',    'Tennisman',        'fa-table-tennis',    'sport',  'tennisman',     'tennis'),
        e('ATHL',    'Athlète',          'fa-running',         'sport',  'athlete',       'athle'),
        e('HANDB',   'Handballeur',      'fa-hand-paper',      'sport',  'handballeur',   'hand'),
        e('VOLL',    'Volleyeur',        'fa-volleyball-ball', 'sport',  'volleyeur',     'volley'),
        e('RUGBY',   'Rugbyman',         'fa-football-ball',   'sport',  'rugbyman',      'rugby'),
        e('NATA',    'Nageur',           'fa-swimmer',         'sport',  'nageur',        'natation'),
        e('ARTSM',   'Arts martiaux',    'fa-fist-raised',     'sport',  'arts_martiaux', 'combat'),
        e('CYCL',    'Cycliste',         'fa-biking',          'sport',  'cycliste',      'cyclo'),
        e('CHAN',    'Chanteur',         'fa-microphone-alt',  'art',    'chanteur',      'chant'),
        e('DANS',    'Danseur',          'fa-music',           'art',    'danseur',       'danse'),
        e('COMP',    'Compositeur',      'fa-guitar',          'art',    'compositeur',   'compo'),
        e('ACIN',    'Acteur de cinéma', 'fa-film',            'art',    'acteur_cinema', 'cinema'),
        e('ATHE',    'Acteur de théâtre','fa-theater-masks',   'art',    'acteur_theatre','theatre'),
        e('HUMO',    'Humoriste',        'fa-laugh-beam',      'art',    'humoriste',     'humoriste'),
        e('SLAM',    'Slameur',          'fa-comment-dots',    'art',    'slameur',       'slam'),
        e('DJ',      'DJ',               'fa-headphones',      'art',    'dj',            'dj'),
        e('CIRQ',    'Artiste de cirque','fa-star',            'art',    'cirque',        'cirque'),
        e('VISU',    'Artiste visuel',   'fa-palette',         'art',    'artiste_visuel','visuel'),
        e('PARRAIN', 'Parrain',          'fa-hands-helping',   'accomp', 'parrain',       'parrain',
          'parrain/admin-parrain/administration-parrain.html'),
        e('AGENT',   'Agent',            'fa-user-tie',        'accomp', 'agent',         'agent'),
        e('COACH',   'Coach',            'fa-chalkboard-teacher','accomp','coach',        'coach'),
        e('MEDIC',   'Staff médical',    'fa-briefcase-medical','accomp','staff_medical', 'staff'),
        e('ARBIT',   'Corps arbitral',   'fa-flag',            'accomp', 'corps_arbitral','arbitre'),
        e('ACAD',    'Académie',         'fa-university',      'accomp', 'academie',      'academie'),
        e('FORM',    'Formateur',        'fa-graduation-cap',  'accomp', 'formateur',     'form'),
        e('TOURN',   'Tournoi',          'fa-trophy',          'accomp', 'shared',        'gt',
          'shared/gestion-tournoi/admin-gt/administration-gt.html')
    ];

    function espace(code) {
        for (var i = 0; i < ESPACES.length; i++) { if (ESPACES[i].code === code) return ESPACES[i]; }
        return null;
    }

    /* ---------- adresses ---------- */
    function url(chemin) { return RACINE + chemin; }
    function urlHub(code) { var s = espace(code); return s ? url(s.hub) : url('authprive/portail/index.html'); }
    function urlConnexion(code, retour) {
        var u = url('authprive/portail/connexion.html') + (code ? '?espace=' + encodeURIComponent(code) : '');
        if (retour) u += (code ? '&' : '?') + 'redirect=' + encodeURIComponent(retour);
        return u;
    }
    function urlPortail() { return url('authprive/portail/index.html'); }

    /* Un retour n'est accepté que s'il reste dans le site (jamais vers l'extérieur). */
    function retourSur(brut) {
        if (!brut) return null;
        try {
            var u = new URL(brut, RACINE);
            if (u.origin !== location.origin) return null;
            if (u.href.indexOf(RACINE) !== 0) return null;
            if (!/\.html$/.test(u.pathname)) return null;
            return u.href;
        } catch (err) { return null; }
    }

    /* ---------- identifiant → adresse technique ---------- */
    function identifiantVersEmail(saisie) {
        var s = String(saisie || '').trim().toLowerCase();
        if (!s) return '';
        return s.indexOf('@') >= 0 ? s : s + '@' + DOMAINE;
    }

    /* ---------- client ---------- */
    function client() {
        if (!w.__SUPABASE_CLIENT) { w.__SUPABASE_CLIENT = w.supabase.createClient(SB_URL, SB_KEY); }
        return w.__SUPABASE_CLIENT;
    }

    /* ---------- accès ---------- */
    /* Retourne null s'il n'y a pas de session, sinon la réponse du serveur
       { ok, spaces[], must_change, identifiant, nom, managed } ou { ok:false, code, message }. */
    async function acces() {
        var sb = client();
        var s = await sb.auth.getSession();
        if (!s.data || !s.data.session) return null;
        var r = await sb.rpc('portail_mon_acces');
        if (r.error) {
            if (/Connexion requise/i.test(r.error.message || '')) return null;
            throw r.error;
        }
        return r.data;
    }

    /* Une personne peut entrer dans l'espace demandé si elle l'a, ou si elle est l'administration principale. */
    function peutEntrer(a, code) {
        if (!a || !a.ok || !a.spaces) return false;
        return a.spaces.indexOf(code) >= 0 || a.spaces.indexOf('ADMIN') >= 0;
    }

    /* Premier espace propre à la personne (hors principal s'il y en a un autre). */
    function monEspace(a) {
        if (!a || !a.spaces || !a.spaces.length) return null;
        return a.spaces.indexOf('ADMIN') >= 0 ? 'ADMIN' : a.spaces[0];
    }

    function avis(texte) { try { sessionStorage.setItem('portail_avis', texte); } catch (err) { /* ignore */ } }
    function avisLire() {
        try { var t = sessionStorage.getItem('portail_avis'); sessionStorage.removeItem('portail_avis'); return t; }
        catch (err) { return null; }
    }

    /* Garde d'une page : renvoie l'accès si tout est en règle, sinon redirige
       (vers la connexion si personne n'est connecté, vers son propre espace sinon).
       Ne se résout jamais en cas de redirection. */
    function garde(code) {
        return acces().then(function (a) {
            if (!a) { location.replace(urlConnexion(code, location.href)); return new Promise(function () {}); }
            if (!a.ok) { location.replace(urlConnexion(code)); return new Promise(function () {}); }
            if (a.must_change) { location.replace(urlConnexion(code, location.href)); return new Promise(function () {}); }
            if (!peutEntrer(a, code)) {
                var mien = monEspace(a);
                avis('Vous avez été dirigé vers votre espace : « ' + (espace(mien) ? espace(mien).nom : mien) + ' ».');
                location.replace(urlHub(mien));
                return new Promise(function () {});
            }
            return a;
        });
    }

    async function deconnexion(code) {
        try { await client().auth.signOut(); } catch (err) { /* ignore */ }
        try { sessionStorage.removeItem('currentRole'); sessionStorage.removeItem('userId'); } catch (err) { /* ignore */ }
        location.href = urlConnexion(code);
    }

    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    w.Portail = {
        racine: RACINE, domaine: DOMAINE, groupes: GROUPES, espaces: ESPACES, espace: espace,
        url: url, urlHub: urlHub, urlConnexion: urlConnexion, urlPortail: urlPortail, retourSur: retourSur,
        identifiantVersEmail: identifiantVersEmail, client: client, acces: acces, peutEntrer: peutEntrer,
        monEspace: monEspace, garde: garde, deconnexion: deconnexion, avis: avis, avisLire: avisLire, esc: esc
    };
})(window);

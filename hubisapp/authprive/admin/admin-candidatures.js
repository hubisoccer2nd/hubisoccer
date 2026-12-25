/* ============================================================
   HubISoccer — Administration principale : candidatures « Nos clubs »
   Les candidatures validées par l'administration PUBLIQUE arrivent ici.
   L'administrateur vérifie les données, génère l'identifiant HubiSoccer,
   le mot de passe et l'adresse e-mail, puis crée le compte et le profil.
   Tout le travail sensible (identifiant réservé, compte, profil, journal)
   est fait par des fonctions serveur réservées à l'administration
   principale ; cette page ne touche jamais une table directement.
   ============================================================ */
(function () {
    'use strict';
    var P = window.Portail, esc = P.esc, sb = P.client();
    var $ = function (id) { return document.getElementById(id); };

    var moi = null;
    var generation = 0;   /* change à chaque ouverture/fermeture de fenêtre : sert à ignorer les réponses tardives */
    var liste = [];
    var filtre = 'recue';
    var recherche = '';

    /* ---------- petits outils ---------- */
    function toast(texte, type) {
        var t = document.createElement('div');
        t.className = 'pt-toast ' + (type || '');
        t.textContent = texte;
        $('toasts').appendChild(t);
        setTimeout(function () { t.remove(); }, 7000);
    }
    function jour(d) { return d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
    function jourHeure(d) { return d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'; }
    function ouvrir(html, large) {
        generation++;
        $('modale').className = 'pt-modale' + (large ? ' large' : '');
        $('modale').innerHTML = html;
        HubiDocs.hydrater(sb, $('modale'));   // photos d'identité : lien temporaire (espace privé)
        $('voile').classList.add('ouvert');
    }
    function fermer() { generation++; $('voile').classList.remove('ouvert'); $('modale').innerHTML = ''; }
    $('voile').addEventListener('click', function (ev) { if (ev.target === $('voile')) fermer(); });

    function urlSure(u) {
        var s = String(u == null ? '' : u).trim();
        return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
    }
    function initiales(nom) {
        var m = String(nom || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); });
        return m.join('') || '?';
    }
    function sansAccent(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function slug(t) { return sansAccent(t).toLowerCase().replace(/[^a-z0-9]/g, ''); }
    function aleatoire(n, alphabet) {
        var b = new Uint32Array(n), s = '';
        window.crypto.getRandomValues(b);
        for (var i = 0; i < n; i++) { s += alphabet.charAt(b[i] % alphabet.length); }
        return s;
    }

    /* Mot de passe : 12 caractères sans signe ambigu, en trois groupes (facile à dicter ou à copier). */
    function genererMotDePasse() {
        var alpha = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
        var g = aleatoire(12, alpha);
        return g.slice(0, 4) + '-' + g.slice(4, 8) + '-' + g.slice(8, 12);
    }

    /* « KOUASSI Jean-Marc » → prénom Jean-Marc, nom KOUASSI.
       Simple proposition : l'administrateur corrige dans les deux champs si besoin. */
    function scinderNom(complet) {
        var mots = String(complet || '').trim().split(/\s+/).filter(Boolean);
        if (!mots.length) return { prenom: '', nom: '' };
        if (mots.length === 1) return { prenom: mots[0], nom: '' };
        var maj = function (m) { return m.length > 1 && m === m.toUpperCase() && m !== m.toLowerCase(); };
        var majs = mots.filter(maj), autres = mots.filter(function (m) { return !maj(m); });
        if (majs.length && autres.length) return { prenom: autres.join(' '), nom: majs.join(' ') };
        if (majs.length === mots.length) return { prenom: mots.slice(1).join(' '), nom: mots[0] };
        return { prenom: mots[0], nom: mots.slice(1).join(' ') };
    }

    /* Domaine d'après le nom du club : « Winners FC » → winnersfc.site */
    function domaineClub(club) {
        var s = slug(club);
        return (s || 'hubisoccer') + '.site';
    }

    /* Suggestions d'adresses : prénom.nom@club.site et variantes */
    function suggestions(c, prenom, nom) {
        var d = domaineClub(c.club_nom), p = slug(prenom), n = slug(nom), res = [];
        function ajouter(local) { if (local && res.indexOf(local + '@' + d) < 0) res.push(local + '@' + d); }
        if (p && n) {
            ajouter(p + '.' + n);
            ajouter(n + '.' + p);
            ajouter(p + n);
            ajouter(p.charAt(0) + '.' + n);
            ajouter(p + '.' + n + aleatoire(2, '0123456789'));
        } else if (p || n) {
            ajouter((p || n));
            ajouter((p || n) + aleatoire(3, '0123456789'));
        }
        return res;
    }

    /* ---------- rôles, états ---------- */
    function etat(c) {
        if (c.statut === 'compte_cree') return '<span class="pt-badge ok">Compte créé</span>';
        if (c.statut === 'ecartee') return '<span class="pt-badge bad">Écartée</span>';
        return '<span class="pt-badge att">À traiter</span>';
    }

    /* ---------- page ---------- */
    function dessiner() {
        $('page').innerHTML =
            '<div class="pt-bar">' +
              '<span class="pt-who"><i class="fas fa-user-shield"></i> ' + esc(moi.nom || moi.identifiant || 'Administrateur') + '</span>' +
              '<a class="pt-btn" href="administration.html"><i class="fas fa-arrow-left"></i> Rubriques</a>' +
              '<button class="pt-btn danger" id="sortir"><i class="fas fa-sign-out-alt"></i> Déconnexion</button>' +
            '</div>' +
            '<div class="pt-container">' +
              '<div class="pt-header"><h1><i class="fas fa-user-plus"></i> Candidatures Nos clubs</h1>' +
              '<p>Candidatures validées par l\'administration publique. Vérifiez les données, générez l\'identifiant HubiSoccer, le mot de passe et l\'e-mail, puis créez le compte : le profil est créé en même temps.</p></div>' +
              '<div class="cd-onglets" id="onglets"></div>' +
              '<div class="pt-tools"><input id="cherche" type="search" placeholder="Rechercher un nom, un club, un téléphone…" aria-label="Rechercher"></div>' +
              '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>Candidat</th><th>Espace</th><th>Club</th><th>Reçue le</th><th>État</th><th></th></tr></thead>' +
              '<tbody id="lignes"></tbody></table></div>' +
              '<p class="pt-note"><i class="fas fa-info-circle"></i><span>Le mot de passe n\'est jamais conservé en clair : il n\'est affiché qu\'une seule fois, après la création du compte.</span></p>' +
            '</div>';
        $('sortir').addEventListener('click', function () { P.deconnexion('ADMIN'); });
        $('cherche').addEventListener('input', function (ev) { recherche = ev.target.value.trim().toLowerCase(); lignes(); });
        onglets();
        lignes();
    }

    function compter(statut) { return liste.filter(function (c) { return c.statut === statut; }).length; }

    function onglets() {
        var defs = [['recue', 'À traiter'], ['compte_cree', 'Comptes créés'], ['ecartee', 'Écartées']];
        $('onglets').innerHTML = defs.map(function (d) {
            return '<button type="button" class="cd-onglet' + (filtre === d[0] ? ' actif' : '') + '" data-f="' + d[0] + '">' + d[1] + ' <b>' + compter(d[0]) + '</b></button>';
        }).join('');
    }

    function visibles() {
        return liste.filter(function (c) {
            if (c.statut !== filtre) return false;
            if (!recherche) return true;
            return [c.nom_complet, c.club_nom, c.telephone, c.role_nom, c.email_connexion].join(' ').toLowerCase().indexOf(recherche) >= 0;
        });
    }

    function lignes() {
        var corps = $('lignes');
        var l = visibles();
        if (!l.length) {
            corps.innerHTML = '<tr><td colspan="6" class="pt-vide">' + (filtre === 'recue' ? 'Aucune candidature à traiter pour le moment.' : 'Rien à afficher ici.') + '</td></tr>';
            return;
        }
        corps.innerHTML = l.map(function (c) {
            var photo = urlSure(c.photo_identite_url);
            var ini = photo ? '<img data-doc-img="' + esc(photo) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : esc(initiales(c.nom_complet));
            return '<tr>' +
              '<td><span class="nom"><span class="ini">' + ini + '</span>' + esc(c.nom_complet) + '</span></td>' +
              '<td>' + esc(c.role_nom || c.role_code) + '</td>' +
              '<td>' + esc(c.club_nom || '—') + '</td>' +
              '<td>' + esc(jour(c.recue_le)) + '</td>' +
              '<td>' + etat(c) + '</td>' +
              '<td><button class="pt-btn ' + (c.statut === 'recue' ? 'plein' : '') + '" data-id="' + esc(c.id) + '">' +
                (c.statut === 'recue' ? '<i class="fas fa-user-check"></i> Traiter' : '<i class="fas fa-eye"></i> Voir') + '</button></td>' +
            '</tr>';
        }).join('');
        HubiDocs.hydrater(sb, corps);
    }

    function recharger() {
        return sb.rpc('admin_candidatures_list').then(function (r) {
            if (r.error) { toast(r.error.message || 'Chargement impossible.', 'error'); return; }
            liste = r.data || [];
            if ($('onglets')) { onglets(); lignes(); }
        });
    }

    /* ---------- fiche de la candidature ---------- */
    function disponibilites(d) {
        if (!d || typeof d !== 'object') return '';
        var jours = [];
        Object.keys(d).forEach(function (k) {
            var v = d[k];
            if (v === true) jours.push(k);
            else if (v && v !== 'non' && v !== 'false') jours.push(k + ' (' + (typeof v === 'object' ? JSON.stringify(v) : v) + ')');
        });
        return jours.join(', ');
    }

    function champs(c) {
        var l = [
            ['Date de naissance', c.date_naissance ? jour(c.date_naissance) : ''],
            ['Téléphone', c.telephone],
            ['E-mail / réseaux', c.email_contact],
            ['Réseaux sociaux', c.reseaux_sociaux],
            ['Ville / quartier', c.ville_quartier],
            ['Poste / spécialité', c.specialite_poste],
            ['Pied / main dominante', c.pied_main_dominante],
            ['Taille', c.taille_cm ? c.taille_cm + ' cm' : ''],
            ['Poids', c.poids_kg ? c.poids_kg + ' kg' : ''],
            ['Niveau d\'études', c.niveau_etudes],
            ['Métier souhaité', c.metier_souhaite],
            ['Situation', c.statut_actuel],
            ['Club actuel', c.nom_club_actuel],
            ['Disponibilités', disponibilites(c.disponibilites)],
            ['Paiement', c.date_paiement ? 'le ' + (isNaN(new Date(c.date_paiement)) ? c.date_paiement : jour(c.date_paiement)) : '']
        ];
        var html = l.filter(function (x) { return x[1]; }).map(function (x) {
            return '<div><span>' + esc(x[0]) + '</span>' + esc(x[1]) + '</div>';
        }).join('');
        var preuve = urlSure(c.preuve_paiement_url);
        if (preuve) html += '<div><span>Preuve de paiement</span><a class="pt-btn" style="padding:3px 12px" href="#" data-doc-url="' + esc(preuve) + '">Ouvrir</a></div>';
        var photo = urlSure(c.photo_identite_url);
        if (photo) html += '<div><span>Photo d\'identité</span><a class="pt-btn" style="padding:3px 12px" href="#" data-doc-url="' + esc(photo) + '">Ouvrir</a></div>';
        return '<div class="cd-grille">' + html + '</div>';
    }

    function tete(c) {
        var photo = urlSure(c.photo_identite_url);
        return '<div class="cd-tete"><div class="cd-photo">' +
            (photo ? '<img data-doc-img="' + esc(photo) + '" alt="" referrerpolicy="no-referrer">' : esc(initiales(c.nom_complet))) +
            '</div><div><h3>' + esc(c.nom_complet) + '</h3><small>' + esc(c.role_nom || c.role_code) + ' · ' + esc(c.club_nom || 'Club inconnu') +
            ' · reçue le ' + esc(jour(c.recue_le)) + '</small></div></div>';
    }

    function fiche(c) {
        if (c.statut === 'recue') { traitement(c); return; }
        var corps;
        if (c.statut === 'compte_cree') {
            corps = '<div class="cd-lecture"><b>Compte créé</b> le ' + esc(jourHeure(c.traitee_le)) + '<br>' +
                'Identifiant HubiSoccer : <code>' + esc(c.hubisoccer_id) + '</code><br>' +
                'E-mail de connexion : <code>' + esc(c.email_connexion) + '</code><br>' +
                '<span style="color:var(--text-muted)">Le mot de passe n\'est plus consultable : il n\'est conservé nulle part en clair.</span></div>';
        } else {
            corps = '<div class="cd-lecture"><b>Candidature écartée</b> le ' + esc(jourHeure(c.traitee_le)) + (c.motif_ecart ? '<br>Motif : ' + esc(c.motif_ecart) : '') + '</div>';
        }
        ouvrir(tete(c) + champs(c) + corps + '<div class="actions"><button class="pt-btn plein" id="ok">Fermer</button></div>', true);
        $('ok').addEventListener('click', fermer);
    }

    /* ---------- traitement d'une candidature à traiter ---------- */
    function traitement(c) {
        var sp = scinderNom(c.nom_complet);
        var etatForm = { pris: {} };
        ouvrir(
            tete(c) + champs(c) +
            '<div class="cd-actions-haut"><button type="button" class="pt-btn or" id="tout"><i class="fas fa-magic"></i> Tout générer (identifiant, mot de passe, e-mail)</button></div>' +

            '<div class="cd-bloc"><h4><i class="fas fa-user"></i> Identité du compte</h4>' +
              '<div class="cd-deux">' +
                '<div class="pt-champ"><label for="fPrenom">Prénom</label><input id="fPrenom" value="' + esc(sp.prenom) + '" autocomplete="off"></div>' +
                '<div class="pt-champ"><label for="fNom">Nom</label><input id="fNom" value="' + esc(sp.nom) + '" autocomplete="off"></div>' +
              '</div><div class="aide" style="font-size:.75rem;color:var(--text-muted);margin:-6px 0 12px">Séparation proposée d\'après le nom saisi : corrigez-la si besoin.</div>' +
            '</div>' +

            '<div class="cd-bloc"><h4><i class="fas fa-id-card"></i> Identifiant HubiSoccer</h4>' +
              '<div class="pt-champ cd-mono"><div class="cd-rang"><input id="fId" maxlength="40" spellcheck="false" autocapitalize="characters" autocomplete="off" placeholder="40 caractères" value="' + esc(c.hubisoccer_id || '') + '">' +
              '<button type="button" class="pt-btn" id="genId"><i class="fas fa-sync-alt"></i> <span id="genIdTxt">' + (c.hubisoccer_id ? 'Nouvel identifiant' : 'Générer l\'identifiant') + '</span></button></div>' +
              '<div class="aide">Réservé à ce candidat pour le rôle « ' + esc(c.role_nom || c.role_code) + ' » dès qu\'il est généré.</div></div>' +
            '</div>' +

            '<div class="cd-bloc"><h4><i class="fas fa-key"></i> Mot de passe</h4>' +
              '<div class="pt-champ cd-mono"><div class="cd-rang"><input id="fMdp" spellcheck="false" autocomplete="off" placeholder="8 caractères minimum">' +
              '<button type="button" class="pt-btn" id="genMdp"><i class="fas fa-sync-alt"></i> Générer</button></div></div>' +
            '</div>' +

            '<div class="cd-bloc"><h4><i class="fas fa-at"></i> Adresse e-mail de connexion</h4>' +
              '<div class="pt-champ"><div class="cd-rang"><input id="fEmail" type="email" spellcheck="false" autocapitalize="none" autocomplete="off" placeholder="prenom.nom@' + esc(domaineClub(c.club_nom)) + '">' +
              '<button type="button" class="pt-btn" id="genEmail"><i class="fas fa-sync-alt"></i> Proposer</button></div>' +
              '<div class="cd-dispo" id="dispo"></div><div class="cd-chips" id="chips"></div>' +
              '<div class="aide">Cliquez une suggestion ou saisissez l\'adresse à la main.</div></div>' +
            '</div>' +

            '<div class="pt-msg" id="msg"></div>' +
            '<div class="actions"><button class="pt-btn danger" id="ecarter"><i class="fas fa-ban"></i> Écarter</button>' +
              '<button class="pt-btn" id="annuler">Annuler</button>' +
              '<button class="pt-btn plein" id="creer"><i class="fas fa-user-plus"></i> Créer le compte et le profil</button></div>',
            true);

        var gen = generation;
        function actif() { return gen === generation && !!$('fEmail'); }
        function msg(texte) { var m = $('msg'); if (!texte) { m.className = 'pt-msg'; m.textContent = ''; return; } m.className = 'pt-msg erreur'; m.textContent = texte; }

        /* disponibilité d'une adresse */
        var minuteur = null;
        function verifierEmail(adresse) {
            var d = $('dispo');
            adresse = String(adresse || '').trim().toLowerCase();
            if (!adresse) { d.className = 'cd-dispo'; d.textContent = ''; return Promise.resolve(null); }
            return sb.rpc('admin_candidature_email_disponible', { p_email: adresse }).then(function (r) {
                if (!actif() || $('fEmail').value.trim().toLowerCase() !== adresse) return null;
                if (r.error || !r.data) { d.className = 'cd-dispo'; d.textContent = ''; return null; }
                if (!r.data.valide) { d.className = 'cd-dispo non'; d.textContent = 'Adresse invalide.'; return false; }
                if (!r.data.disponible) { d.className = 'cd-dispo non'; d.textContent = 'Cette adresse est déjà utilisée.'; return false; }
                d.className = 'cd-dispo ok'; d.textContent = 'Adresse disponible.'; return true;
            });
        }
        function surEmail() { clearTimeout(minuteur); minuteur = setTimeout(function () { if (actif()) verifierEmail($('fEmail').value); }, 400); }
        $('fEmail').addEventListener('input', surEmail);

        /* suggestions : prénom.nom@club.site et variantes, plus l'adresse donnée par le candidat */
        function chips() {
            var prenom = $('fPrenom').value, nom = $('fNom').value;
            var l = suggestions(c, prenom, nom);
            var reel = String(c.email_contact || '').trim().toLowerCase();
            var html = l.map(function (a) {
                return '<button type="button" class="cd-chip' + (etatForm.pris[a] ? ' pris' : '') + '" data-a="' + esc(a) + '">' + esc(a) + '</button>';
            }).join('');
            if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reel)) {
                html += '<button type="button" class="cd-chip reel' + (etatForm.pris[reel] ? ' pris' : '') + '" data-a="' + esc(reel) + '" title="Adresse donnée par le candidat à son inscription">' + esc(reel) + ' (donnée par le candidat)</button>';
                l.push(reel);
            }
            $('chips').innerHTML = html;
            /* on marque d'avance les adresses déjà prises */
            l.forEach(function (a) {
                if (a in etatForm.pris) return;
                sb.rpc('admin_candidature_email_disponible', { p_email: a }).then(function (r) {
                    if (!actif() || r.error || !r.data) return;
                    etatForm.pris[a] = !r.data.disponible;
                    var b = $('chips') && $('chips').querySelector('[data-a="' + a.replace(/"/g, '') + '"]');
                    if (b && etatForm.pris[a]) b.classList.add('pris');
                });
            });
            return l;
        }
        $('chips').addEventListener('click', function (ev) {
            var b = ev.target.closest('.cd-chip');
            if (!b || b.classList.contains('pris')) return;
            $('fEmail').value = b.getAttribute('data-a');
            verifierEmail($('fEmail').value);
        });
        $('fPrenom').addEventListener('change', function () { etatForm.pris = {}; chips(); });
        $('fNom').addEventListener('change', function () { etatForm.pris = {}; chips(); });
        chips();

        /* identifiant : réservé côté serveur */
        /* forcer = true : un nouvel identifiant remplace celui déjà réservé (bouton « Nouvel identifiant »).
           « Tout générer » ne force pas : il garde l'identifiant déjà réservé s'il y en a un. */
        function genererId(forcer) {
            var b = $('genId'); b.disabled = true;
            return sb.rpc('admin_candidature_id_proposer', { p_id: c.id, p_regenerer: forcer === true && !!c.hubisoccer_id }).then(function (r) {
                if (!actif()) return false;
                b.disabled = false;
                if (r.error) { msg(r.error.message); return false; }
                if (!r.data || r.data.ok !== true) { msg((r.data && r.data.error) || 'Génération impossible.'); return false; }
                msg('');
                $('fId').value = r.data.hubisoccer_id;
                c.hubisoccer_id = r.data.hubisoccer_id;
                $('genIdTxt').textContent = 'Nouvel identifiant';
                return true;
            });
        }
        $('genId').addEventListener('click', function () { genererId(true); });

        $('genMdp').addEventListener('click', function () { $('fMdp').value = genererMotDePasse(); msg(''); });

        function proposerEmail() {
            var l = chips();
            /* première adresse libre (les vérifications partent en parallèle) */
            return Promise.all(l.map(function (a) {
                return sb.rpc('admin_candidature_email_disponible', { p_email: a }).then(function (r) { return !r.error && r.data && r.data.disponible ? a : null; });
            })).then(function (res) {
                if (!actif()) return false;
                var a = res.filter(Boolean)[0];
                if (!a) { msg('Aucune suggestion disponible : saisissez une adresse à la main.'); return false; }
                $('fEmail').value = a; verifierEmail(a); return true;
            });
        }
        $('genEmail').addEventListener('click', function () { msg(''); proposerEmail(); });

        $('tout').addEventListener('click', function () {
            var b = $('tout'); b.disabled = true; msg('');
            $('fMdp').value = genererMotDePasse();
            genererId(false).then(function () { return actif() ? proposerEmail() : false; }).then(function () { b.disabled = false; });
        });

        $('annuler').addEventListener('click', fermer);
        $('ecarter').addEventListener('click', function () { formulaireEcart(c); });

        $('creer').addEventListener('click', function () {
            msg('');
            var prenom = $('fPrenom').value.trim(), nom = $('fNom').value.trim();
            var hid = $('fId').value.trim().toUpperCase(), email = $('fEmail').value.trim().toLowerCase(), mdp = $('fMdp').value;
            if (!prenom || !nom) { msg('Le prénom et le nom sont obligatoires.'); return; }
            if (!/^[A-Z0-9]{40}$/.test(hid)) { msg('Générez l\'identifiant HubiSoccer (40 caractères).'); return; }
            if (!email) { msg('Choisissez ou saisissez l\'adresse e-mail.'); return; }
            if (mdp.length < 8) { msg('Le mot de passe doit faire au moins 8 caractères.'); return; }
            var b = $('creer'); b.disabled = true;
            sb.rpc('admin_candidature_creer_compte', { p_id: c.id, p_hubisoccer_id: hid, p_email: email, p_mot_de_passe: mdp, p_prenom: prenom, p_nom: nom }).then(function (r) {
                if (r.error) { msg(r.error.message || 'Création impossible.'); b.disabled = false; return; }
                if (!r.data || r.data.ok !== true) { msg((r.data && r.data.error) || 'Création impossible.'); b.disabled = false; return; }
                remise(c, r.data, mdp);
                recharger();
            });
        });
    }

    /* ---------- écarter ---------- */
    function formulaireEcart(c) {
        ouvrir('<h3>Écarter la candidature</h3><p style="font-size:.9rem">Aucun compte ne sera créé pour <b>' + esc(c.nom_complet) + '</b>. Cette décision est conservée dans la liste « Écartées ».</p>' +
            '<div class="pt-champ" style="margin-top:12px"><label for="motif">Motif (facultatif)</label><input id="motif" maxlength="500" placeholder="ex. dossier incomplet"></div>' +
            '<div class="pt-msg" id="msg"></div>' +
            '<div class="actions"><button class="pt-btn" id="retour">Retour</button><button class="pt-btn danger" id="valider"><i class="fas fa-ban"></i> Écarter</button></div>');
        $('retour').addEventListener('click', function () { traitement(c); });
        $('valider').addEventListener('click', function () {
            $('valider').disabled = true;
            sb.rpc('admin_candidature_ecarter', { p_id: c.id, p_motif: $('motif').value }).then(function (r) {
                if (r.error || !r.data || r.data.ok !== true) {
                    var m = $('msg'); m.className = 'pt-msg erreur'; m.textContent = (r.error && r.error.message) || (r.data && r.data.error) || 'Impossible d\'écarter.';
                    $('valider').disabled = false; return;
                }
                fermer(); toast('Candidature écartée.', 'success'); recharger();
            });
        });
    }

    /* ---------- remise des identifiants (une seule fois) ---------- */
    function numeroWhatsApp(tel) {
        var brut = String(tel || '').trim();
        var chiffres = brut.replace(/\D/g, '');
        if (!chiffres) return '';
        if (chiffres.indexOf('00') === 0) return chiffres.slice(2);
        if (brut.charAt(0) === '+' || chiffres.length >= 11) return chiffres;
        return '229' + chiffres;
    }

    function remise(c, d, mdp) {
        var lien = P.url('authprive/users/login.html?role=' + encodeURIComponent(d.role_code || c.role_code));
        var details = 'Identifiant HubiSoccer : ' + d.hubisoccer_id + '\nE-mail de connexion : ' + d.email + '\nMot de passe : ' + mdp;
        var message = 'Bonjour ' + d.prenom + ',\nVotre compte HubiSoccer est prêt.\n' + details + '\nConnexion : ' + lien;
        var num = numeroWhatsApp(d.telephone || c.telephone);
        var wa = num ? 'https://wa.me/' + num + '?text=' + encodeURIComponent(message) : '';
        ouvrir('<h3><i class="fas fa-check-circle" style="color:var(--success)"></i> Compte créé</h3>' +
            '<p style="font-size:.88rem">Le compte et le profil de <b>' + esc(d.prenom + ' ' + d.nom) + '</b> sont créés dans l\'espace « ' + esc(c.role_nom || d.role_code) + ' ».</p>' +
            '<div class="pt-secret">Identifiant HubiSoccer<b>' + esc(d.hubisoccer_id) + '</b><br>E-mail de connexion<b>' + esc(d.email) + '</b><br>Mot de passe<b>' + esc(mdp) + '</b></div>' +
            '<p class="pt-note"><i class="fas fa-exclamation-triangle"></i><span>Transmettez-les maintenant : le mot de passe ne sera plus affiché.</span></p>' +
            '<div class="actions"><button class="pt-btn" id="copier"><i class="fas fa-copy"></i> Copier</button>' +
            (wa ? '<a class="pt-btn or" id="wa" href="' + esc(wa) + '" target="_blank" rel="noopener"><i class="fab fa-whatsapp"></i> Envoyer par WhatsApp</a>' : '') +
            '<button class="pt-btn plein" id="ok">Terminé</button></div>');
        $('ok').addEventListener('click', fermer);
        $('copier').addEventListener('click', function () {
            var texte = details + '\nConnexion : ' + lien;
            if (navigator.clipboard) navigator.clipboard.writeText(texte).then(function () { toast('Copié.', 'success'); }, function () { toast('Copie impossible : recopiez à la main.', 'error'); });
            else toast('Copie impossible : recopiez à la main.', 'error');
        });
    }

    /* ---------- clics ---------- */
    document.addEventListener('click', function (ev) {
        var o = ev.target.closest('.cd-onglet');
        if (o) { filtre = o.getAttribute('data-f'); onglets(); lignes(); return; }
        var b = ev.target.closest('#lignes button[data-id]');
        if (b) {
            var c = liste.filter(function (x) { return String(x.id) === b.getAttribute('data-id'); })[0];
            if (c) fiche(c);
        }
    });

    HubiDocs.brancher(sb, function (err) { toast('Impossible d\'ouvrir le document : ' + ((err && err.message) || err), 'error'); });
    $('page').innerHTML = '<div class="pt-attente"><i class="fas fa-spinner fa-spin"></i></div>';
    P.garde('ADMIN').then(function (a) {
        moi = { nom: a.nom, identifiant: a.identifiant };
        dessiner();
        return recharger();
    });
})();

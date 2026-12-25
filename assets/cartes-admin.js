/* ============================================================
   HubISoccer — validation des cartes et licences par l'administration
   Utilisation (pages d'administration) :
     HubiCartesAdmin.valider({ sb, type: 'carte' | 'licence', item: <ligne de la base>, plateforme: true|false, done: function (res) {} })
   L'administrateur relit la carte, corrige les informations, ajoute la signature de l'ORGANISATEUR puis celle de la
   PLATEFORME (le président), et valide : seulement alors le membre peut imprimer ou télécharger sa carte.
   Tout passe par des fonctions serveur qui vérifient le rôle de l'appelant (admin_carte_valider, admin_licence_valider…).
   Tout texte est inséré comme TEXTE (jamais comme HTML).
   ============================================================ */
(function () {
    'use strict';
    if (window.HubiCartesAdmin) return;

    function e(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }

    /* Champs corrigeables, par type */
    var CHAMPS = {
        carte: [
            ['full_name', 'Nom complet', 'text'], ['birth_date', 'Date de naissance', 'date'], ['nationality', 'Nationalité', 'text'],
            ['country', 'Pays', 'text'], ['country_code', 'Code pays (2 lettres)', 'text'], ['club', 'Club / équipe', 'text'],
            ['tournament_name', 'Tournoi', 'text'], ['delivery_place', 'Lieu de délivrance', 'text'], ['expiry_date', 'Valable jusqu\'au', 'date'],
            ['club_logo_url', 'Logo du club (adresse https, facultatif)', 'url']
        ],
        coach: [
            ['prenom', 'Prénom', 'text'], ['nom', 'Nom', 'text'], ['date_naissance', 'Date de naissance', 'date'], ['lieu_naissance', 'Lieu de naissance', 'text'],
            ['adresse', 'Adresse', 'text'], ['nationalite', 'Nationalité', 'text'], ['pays', 'Pays', 'text'], ['specialite', 'Spécialité', 'text'], ['structure', 'Club / structure', 'text']
        ],
        licence: [
            ['prenom', 'Prénom', 'text'], ['nom', 'Nom', 'text'], ['date_naissance', 'Date de naissance', 'date'], ['lieu_naissance', 'Lieu de naissance', 'text'],
            ['adresse', 'Adresse', 'text'], ['nationalite', 'Nationalité', 'text'], ['pays', 'Pays', 'text'], ['structure', 'Club / structure', 'text']
        ]
    };

    /* ---------- zone de signature (dessin au doigt, au stylet ou à la souris) ----------
       Dessin calé sur l'affichage (1 point = 1 pixel réel de l'écran) : le trait tombe exactement sous le doigt et reste net.
       Tous les points du geste sont gardés et reliés en courbe lisse. */
    function creerPad(canvas) {
        var ctx = canvas.getContext('2d'), dessine = false, vide = true, dernier = null, milieu = null, densite = 0, onChange = function () {};
        function regler() { ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1a237e'; }
        function taille() {
            var r = canvas.getBoundingClientRect();
            if (r.width < 20 || r.height < 20) return;
            var d = Math.min(3, Math.max(1, window.devicePixelRatio || 1)), w = Math.round(r.width * d), h = Math.round(r.height * d);
            if (canvas.width === w && canvas.height === h && densite === d) return;
            var ancien = null;
            if (!vide) { ancien = document.createElement('canvas'); ancien.width = canvas.width; ancien.height = canvas.height; ancien.getContext('2d').drawImage(canvas, 0, 0); }
            canvas.width = w; canvas.height = h; densite = d;
            ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.scale(d, d); regler();
            if (ancien) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ancien, 0, 0, ancien.width, ancien.height, 0, 0, w, h); ctx.restore(); }
        }
        function pos(ev) { var r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
        function points(ev) { var l = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; return (l && l.length ? l : [ev]).map(pos); }
        canvas.style.touchAction = 'none';
        if (window.ResizeObserver) new ResizeObserver(taille).observe(canvas);
        canvas.addEventListener('pointerdown', function (ev) {
            if (ev.pointerType === 'mouse' && ev.button !== 0) return;
            ev.preventDefault(); taille(); dessine = true; dernier = pos(ev); milieu = dernier;
            try { canvas.setPointerCapture(ev.pointerId); } catch (x) { /* sans conséquence */ }
            ctx.beginPath(); ctx.moveTo(dernier.x, dernier.y); ctx.lineTo(dernier.x + .01, dernier.y + .01); ctx.stroke(); vide = false; onChange();
        });
        canvas.addEventListener('pointermove', function (ev) {
            if (!dessine) return; ev.preventDefault();
            points(ev).forEach(function (p) {
                var m = { x: (dernier.x + p.x) / 2, y: (dernier.y + p.y) / 2 };
                ctx.beginPath(); ctx.moveTo(milieu.x, milieu.y); ctx.quadraticCurveTo(dernier.x, dernier.y, m.x, m.y); ctx.stroke();
                milieu = m; dernier = p;
            });
            vide = false; onChange();
        });
        function fin() {
            if (dessine && dernier && milieu) { ctx.beginPath(); ctx.moveTo(milieu.x, milieu.y); ctx.lineTo(dernier.x, dernier.y); ctx.stroke(); }
            dessine = false;
        }
        canvas.addEventListener('pointerup', fin); canvas.addEventListener('pointercancel', fin);
        function image() {
            if (canvas.width <= 1000) return canvas.toDataURL('image/png');
            var t = document.createElement('canvas'); t.width = 1000; t.height = Math.max(1, Math.round(canvas.height * 1000 / canvas.width));
            var c = t.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(canvas, 0, 0, t.width, t.height);
            return t.toDataURL('image/png');
        }
        return {
            init: taille,
            effacer: function () { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); vide = true; onChange(); },
            estVide: function () { return vide; },
            donnees: function () { return vide ? null : image(); },
            surChangement: function (f) { onChange = f; },
            /* pose une image existante (signature enregistrée) dans la zone */
            poser: function (url) {
                return new Promise(function (ok) {
                    if (!/^data:image\/(png|jpeg|webp);base64,/i.test(String(url || ''))) { ok(false); return; }
                    var im = new Image();
                    im.onload = function () {
                        var r = canvas.getBoundingClientRect(), k = Math.min(r.width / im.width, r.height / im.height, 1);
                        var w = im.width * k, h = im.height * k;
                        ctx.drawImage(im, (r.width - w) / 2, (r.height - h) / 2, w, h); vide = false; onChange(); ok(true);
                    };
                    im.onerror = function () { ok(false); };
                    im.src = url;
                });
            }
        };
    }

    /* Fenêtre de confirmation (jamais de fenêtre native) : renvoie une promesse { true | false } */
    function confirmer(o) {
        return new Promise(function (resolve) {
            var v = el('div', 'hca-voile hca-conf'), m = el('div', 'hca-modale hca-petite');
            m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true');
            m.innerHTML = '<h3 class="hca-titre"><i class="fas fa-exclamation-triangle" style="color:#a01826"></i> ' + e(o.titre || 'Confirmer') + '</h3>' +
                '<p class="hca-sous" style="margin-bottom:6px">' + e(o.message || '') + '</p>' +
                (o.detail ? '<p class="hca-note">' + e(o.detail) + '</p>' : '') +
                '<div class="hca-actions"><button type="button" class="hca-btn" data-r="0">Annuler</button>' +
                '<button type="button" class="hca-btn rouge" data-r="1"><i class="fas fa-trash"></i> ' + e(o.bouton || 'Supprimer définitivement') + '</button></div>';
            v.appendChild(m); document.body.appendChild(v); document.body.classList.add('hca-ouvert');
            function fin(x) {
                document.removeEventListener('keydown', cle, true); v.remove();
                if (!document.querySelector('.hca-voile')) document.body.classList.remove('hca-ouvert');
                resolve(x);
            }
            function cle(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); fin(false); } }
            document.addEventListener('keydown', cle, true);
            v.addEventListener('click', function (ev) {
                var b = ev.target.closest('button[data-r]');
                if (b) fin(b.getAttribute('data-r') === '1'); else if (ev.target === v) fin(false);
            });
            m.querySelector('[data-r="0"]').focus();
        });
    }
    /* Fenêtre qui demande un motif (jamais de fenêtre native) : promesse { texte | null } */
    function demanderMotif(o) {
        return new Promise(function (resolve) {
            var v = el('div', 'hca-voile hca-conf'), m = el('div', 'hca-modale hca-petite');
            m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
            m.innerHTML = '<h3 class="hca-titre"><i class="fas fa-eraser" style="color:#a01826"></i> ' + e(o.titre) + '</h3>' +
                '<p class="hca-sous" style="margin-bottom:8px">' + e(o.message) + '</p>' +
                '<div class="hca-refus"><label for="hcaMotifOrg">' + e(o.libelle) + '</label><textarea id="hcaMotifOrg" maxlength="300" rows="3"></textarea></div>' +
                '<div class="hca-msg err" id="hcaMotifMsg" role="alert"></div>' +
                '<div class="hca-actions"><button type="button" class="hca-btn" data-r="0">Annuler</button><button type="button" class="hca-btn rouge" data-r="1"><i class="fas fa-eraser"></i> ' + e(o.bouton) + '</button></div>';
            v.appendChild(m); document.body.appendChild(v); document.body.classList.add('hca-ouvert');
            var t = m.querySelector('textarea');
            function fin(x) { document.removeEventListener('keydown', cle, true); v.remove(); if (!document.querySelector('.hca-voile')) document.body.classList.remove('hca-ouvert'); resolve(x); }
            function cle(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); fin(null); } }
            document.addEventListener('keydown', cle, true);
            v.addEventListener('click', function (ev) {
                var b = ev.target.closest('button[data-r]');
                if (b && b.getAttribute('data-r') === '1') {
                    var txt = t.value.trim();
                    if (!txt) { m.querySelector('#hcaMotifMsg').textContent = 'Indiquez ce que l\'organisateur doit corriger : il le verra.'; t.focus(); return; }
                    fin(txt);
                } else if (b || ev.target === v) fin(null);
            });
            t.focus();
        });
    }
    var RPC_SUPPR = { carte: 'admin_carte_supprimer', licence: 'admin_licence_supprimer', coach: 'admin_licence_coach_supprimer' };
    var NOMS = { carte: 'carte(s) de tournoi', licence: 'licence(s)', coach: 'licence(s) de coach' };
    /* Suppression définitive d'éléments d'un même type, après confirmation. Renvoie { annule: true } ou la réponse du serveur. */
    function supprimer(o) {
        var type = RPC_SUPPR[o.type] ? o.type : 'carte', ids = o.ids || [];
        return confirmer({
            titre: 'Supprimer définitivement ?',
            message: ids.length + ' ' + NOMS[type] + (o.libelle ? ' (' + o.libelle + ')' : '') + ' ' + (ids.length > 1 ? 'seront effacées' : 'sera effacée') + ' pour toujours, y compris chez le membre.',
            detail: 'Cette action est irréversible. Pour seulement refuser une demande, utilisez « Refuser » : le membre est alors prévenu avec le motif.'
        }).then(function (ok) {
            if (!ok) return { annule: true };
            return Promise.resolve(o.sb.rpc(RPC_SUPPR[type], { p_ids: ids })).then(function (r) {
                if (r.error) throw new Error(r.error.message || 'Suppression impossible.');
                return r.data || { ok: true };
            });
        });
    }

    function valider(o) {
        var sb = o.sb, type = (o.type === 'licence' || o.type === 'coach') ? o.type : 'carte', item = o.item || {}, plateforme = o.plateforme === true;
        var lic = type !== 'carte';
        var RPC = { carte: ['admin_carte_valider', 'admin_carte_refuser'], licence: ['admin_licence_valider', 'admin_licence_refuser'], coach: ['admin_licence_coach_valider', 'admin_licence_coach_refuser'] }[type];
        var hid = item.user_hubisoccer_id || item.coach_id;
        var sel = { photo: '', logo: '' };
        var ph = { nouvelle: '', restaurer: false };   /* photo choisie par l'administration */
        var liee = !lic && !!item.tournament_id;       /* carte d'un tournoi de la plateforme : l'organisateur signe lui-même */
        var orga = { signature: null, auth_uuid: null, nom: '', tournoi: '', motif: '', charge: !liee };
        var voile = el('div', 'hca-voile'), m = el('div', 'hca-modale');
        voile.appendChild(m);
        var titre = lic ? 'Licence' + (type === 'coach' ? ' coach' : '') + ' — ' + [item.prenom, item.nom].filter(Boolean).join(' ') : 'Carte de tournoi — ' + (item.full_name || '');
        var etape = lic ? ((item.status || item.statut_licence) === 'president_pending' ? 2 : 1) : (item.statut === 'president' ? 2 : 1);

        m.innerHTML =
            '<button type="button" class="hca-x" aria-label="Fermer"><i class="fas fa-times"></i></button>' +
            '<h3 class="hca-titre">' + e(titre) + '</h3>' +
            '<p class="hca-sous">' + (liee
                ? (plateforme ? 'Vérifiez la carte, corrigez si besoin, puis ajoutez la signature de la <b>plateforme</b>. Celle de l\'<b>organisateur du tournoi</b> est reprise de son espace.'
                              : 'Vérifiez la carte et corrigez si besoin. La signature de l\'<b>organisateur du tournoi</b> est reprise de son espace ; celle de la plateforme sera ajoutée par l\'administrateur principal.')
                : (plateforme
                ? 'Vérifiez la carte, corrigez si besoin, puis signez : <b>organisateur</b> et <b>plateforme</b>. Le membre pourra ensuite l\'imprimer.'
                : 'Vérifiez la carte, corrigez si besoin et ajoutez la signature de l\'<b>organisateur</b>. La signature de la plateforme sera ajoutée par l\'administrateur principal.')) + '</p>' +
            '<div class="hca-corps"><div class="hca-apercu" id="hcaApercu"></div><div class="hca-formulaire">' +
            '<h4><i class="fas fa-camera"></i> Photo d\'identité</h4>' +
            '<div class="hca-photo"><div class="hca-photo-vue" id="hcaPhotoVue"></div><div class="hca-photo-act">' +
            '<p class="hca-note" id="hcaPhotoNote">La photo du membre convient ? Ne touchez à rien. Sinon, remplacez-la par une photo d\'identité bien cadrée.</p>' +
            '<label class="hca-btn hca-fichier"><i class="fas fa-camera"></i> Remplacer la photo<input type="file" accept="image/*" id="hcaPhotoFichier" hidden></label>' +
            '<button type="button" class="hca-lien" id="hcaPhotoRetour" hidden><i class="fas fa-rotate-left"></i> Rétablir la photo du membre</button></div></div>' +
            '<h4><i class="fas fa-pen"></i> Informations de la carte</h4><div class="hca-grille" id="hcaChamps"></div>' +
            '<div id="hcaRattache"></div>' +
            '<h4><i class="fas fa-signature"></i> Signatures</h4><div id="hcaSignatures"></div>' +
            '<label class="hca-garder"><input type="checkbox" id="hcaGarder"> Mémoriser ces signatures pour les prochaines validations</label>' +
            '<div class="hca-msg" id="hcaMsg" role="alert"></div>' +
            '<div class="hca-refus" id="hcaRefus" hidden><label for="hcaMotif">Motif du refus (le membre le verra)</label><textarea id="hcaMotif" maxlength="500" rows="3"></textarea></div>' +
            '<div class="hca-actions"><button type="button" class="hca-btn danger hca-suppr" id="hcaSupprimer" title="Supprimer définitivement"><i class="fas fa-trash"></i> Supprimer</button>' +
            '<button type="button" class="hca-btn" id="hcaFermer">Fermer</button>' +
            '<button type="button" class="hca-btn danger" id="hcaRefuser"><i class="fas fa-ban"></i> Refuser</button>' +
            '<button type="button" class="hca-btn plein" id="hcaValider"><i class="fas fa-check"></i> ' + (plateforme ? 'Valider et signer' : (etape === 2 ? 'Enregistrer mes modifications' : (liee ? 'Transmettre au président' : 'Signer et transmettre au président'))) + '</button></div>' +
            '</div></div>';
        document.body.appendChild(voile);
        document.body.classList.add('hca-ouvert');
        var $ = function (id) { return m.querySelector('#' + id); };

        /* champs */
        var cont = $('hcaChamps');
        CHAMPS[type].forEach(function (c) {
            var v = item[c[0]] == null ? '' : String(item[c[0]]);
            if (c[2] === 'date' && v) v = v.slice(0, 10);
            var w = el('div', 'hca-champ');
            w.innerHTML = '<label for="hca_' + c[0] + '">' + e(c[1]) + '</label><input id="hca_' + c[0] + '" type="' + (c[2] === 'url' ? 'url' : c[2]) + '" maxlength="200" value="' + e(v) + '" data-k="' + e(c[0]) + '">';
            cont.appendChild(w);
        });

        /* signatures */
        var sig = $('hcaSignatures'), pads = {};
        function blocSignature(cle, libelle, active, note) {
            var b = el('div', 'hca-sign' + (active ? '' : ' hca-inactive'));
            b.innerHTML = '<div class="hca-sign-t"><b>' + e(libelle) + '</b><span>' + e(note || '') + '</span></div>' +
                (active ? '<canvas class="hca-pad" height="150" aria-label="Zone de signature : ' + e(libelle) + '"></canvas>' +
                    '<div class="hca-sign-b"><button type="button" class="hca-lien" data-act="effacer"><i class="fas fa-eraser"></i> Effacer</button>' +
                    '<button type="button" class="hca-lien" data-act="defaut" hidden><i class="fas fa-bookmark"></i> Utiliser la signature enregistrée</button></div>' : '');
            sig.appendChild(b);
            if (!active) return;
            var cv = b.querySelector('canvas'); pads[cle] = { pad: creerPad(cv), cv: cv, b: b };
        }
        if (liee) {
            var bo = el('div', 'hca-sign');
            sig.appendChild(bo);
            var fauxPad = { init: function () {}, effacer: function () {}, estVide: function () { return !orga.signature; }, donnees: function () { return orga.signature; }, surChangement: function () {}, poser: function () { return Promise.resolve(true); } };
            pads.sign_organisateur = { pad: fauxPad, cv: null, b: bo };
            var majOrga = function () {
                var nom = [orga.nom, orga.organisation].filter(Boolean).join(' · ');
                bo.innerHTML = '<div class="hca-sign-t"><b>Signature de l\'organisateur</b><span>' + e(orga.tournoi ? 'Tournoi : ' + orga.tournoi : '') + '</span></div>' +
                    (!orga.charge ? '<p class="hca-note">Chargement de la signature de l\'organisateur…</p>'
                    : (orga.signature
                        ? '<div class="hca-orgsig"><img alt="Signature de l\'organisateur" src="' + e(orga.signature) + '"></div><p class="hca-note">Signée par ' + e(nom || 'l\'organisateur') + (orga.signe_le ? ' le ' + e(new Date(orga.signe_le).toLocaleDateString('fr-FR')) : '') + '.</p>' +
                          '<div class="hca-sign-b"><button type="button" class="hca-lien" data-org="effacer"><i class="fas fa-eraser"></i> Effacer cette signature (demander à l\'organisateur de la refaire)</button></div>'
                        : '<p class="hca-orgmanque"><i class="fas fa-hourglass-half"></i> ' + e((nom || 'L\'organisateur') + ' n\'a pas (ou plus) de signature enregistrée.') + (orga.motif ? ' Motif de l\'effacement : ' + e(orga.motif) + '.' : '') + ' Il doit signer depuis son espace (« Ma signature »). La carte ne pourra être validée qu\'après.</p>'));
            };
            majOrga();
            bo.addEventListener('click', function (ev) {
                var b = ev.target.closest('button[data-org]'); if (!b) return;
                demanderMotif({ titre: 'Effacer la signature de l\'organisateur', message: 'Il sera prévenu et devra signer à nouveau. Toutes les cartes de ses tournois attendront sa nouvelle signature.', libelle: 'Que doit-il corriger ? (il le verra)', bouton: 'Effacer la signature' }).then(function (motif) {
                    if (!motif) return;
                    return Promise.resolve(sb.rpc('admin_organisateur_signature_effacer', { p_auth_uuid: orga.auth_uuid, p_motif: motif })).then(function (r) {
                        if (r.error) { dire(r.error.message || 'Effacement impossible.'); return; }
                        orga.signature = null; orga.motif = motif; majOrga(); replanifier(); dire('Signature effacée : l\'organisateur a été prévenu.', true);
                    });
                });
            });
            orga.maj = majOrga;
        } else {
            blocSignature('sign_organisateur', 'Signature de l\'organisateur', true, etape === 2 ? 'déjà posée — vous pouvez la refaire' : '');
        }
        blocSignature('sign_president', 'Signature de la plateforme (président)', plateforme, plateforme ? '' : 'ajoutée par l\'administrateur principal');
        if (!plateforme) sig.lastChild.appendChild(el('p', 'hca-note', 'Cette carte passera au statut « en attente du président ».'));

        /* tournoi de la carte : rattacher une carte « sans tournoi » au bon tournoi de la plateforme (la signature de son organisateur est alors reprise de son espace) */
        if (!lic && (item.statut === undefined || item.statut === 'en_attente' || item.statut === 'president')) {
            var rz = $('hcaRattache');
            rz.innerHTML = '<div class="hca-ratt' + (liee ? '' : ' hca-ratt-alerte') + '"><b><i class="fas fa-trophy"></i> Tournoi de la plateforme</b>' +
                '<p class="hca-note" style="margin:4px 0 8px">' + (liee
                    ? 'Cette carte est rattachée à un tournoi de la plateforme : la signature de son organisateur est reprise de son espace. Vous pouvez la changer de tournoi ou la détacher.'
                    : 'Cette carte n\'est rattachée à aucun tournoi de la plateforme : vous signez donc à la place de l\'organisateur. Si elle concerne un tournoi de la plateforme, rattachez-la : la signature de son organisateur sera reprise de son espace.') + '</p>' +
                '<div class="hca-ratt-ligne"><select id="hcaTournoi" aria-label="Tournoi de la plateforme"><option value="">Chargement des tournois…</option></select>' +
                '<button type="button" class="hca-btn" id="hcaRattacher">' + (liee ? 'Enregistrer' : 'Rattacher') + '</button></div></div>';
            var st = rz.querySelector('#hcaTournoi');
            Promise.resolve(sb.rpc('admin_carte_tournois', { p_carte_id: item.id })).then(function (r) {
                var d = (r && r.data) || {}, l = Array.isArray(d.tournois) ? d.tournois : [];
                function opt(t) {
                    return '<option value="' + Number(t.id) + '">' + e(t.name) + (t.organisateur ? ' — ' + e(t.organisateur) : '') + (t.signe ? '' : ' (organisateur sans signature)') + '</option>';
                }
                var ins = l.filter(function (t) { return t.inscrit; }), aut = l.filter(function (t) { return !t.inscrit; });
                st.innerHTML = '<option value="">' + (liee ? '— Détacher : tournoi hors plateforme —' : '— Aucun : tournoi hors plateforme —') + '</option>' +
                    (ins.length ? '<optgroup label="Tournois où le membre est inscrit">' + ins.map(opt).join('') + '</optgroup>' : '') +
                    (aut.length ? '<optgroup label="Autres tournois">' + aut.map(opt).join('') + '</optgroup>' : '');
                var present = Number(item.tournament_id) || (ins.length === 1 ? ins[0].id : 0);
                if (present) st.value = String(present);
            }, function () { st.innerHTML = '<option value="">Liste des tournois indisponible</option>'; });
            rz.querySelector('#hcaRattacher').addEventListener('click', function () {
                var v = Number(st.value) || 0;
                if (!liee && !v) { dire('Choisissez le tournoi auquel rattacher la carte.'); return; }
                if (liee && v === Number(item.tournament_id)) { dire('La carte est déjà rattachée à ce tournoi.'); return; }
                dire(''); occupe(true);
                Promise.resolve(sb.rpc('admin_carte_rattacher', { p_carte_id: item.id, p_tournament_id: v || null })).then(function (r) {
                    occupe(false);
                    if (r.error) { dire(r.error.message || 'Rattachement impossible.'); return; }
                    var champs = lireChamps(), res = r.data || {};
                    if (!champs.tournament_name && res.tournament_name) champs.tournament_name = res.tournament_name;
                    fermer();
                    /* la fenêtre se rouvre avec le tournoi (et la signature de son organisateur) ; ce qui était corrigé dans le formulaire est conservé */
                    valider(Object.assign({}, o, { item: Object.assign({}, item, champs, { tournament_id: res.tournament_id || null, tournament_name: res.tournament_name || champs.tournament_name || item.tournament_name }) }));
                }, function (err) { occupe(false); dire(String(err && err.message || err)); });
            });
        }

        /* aperçu en direct */
        var zone = $('hcaApercu'), pending = null;
        function lireChamps() {
            var d = {};
            cont.querySelectorAll('input[data-k]').forEach(function (i) { d[i.getAttribute('data-k')] = i.value.trim(); });
            return d;
        }
        function cfgApercu() {
            var d = lireChamps(), row = Object.assign({}, item, d);
            if (lic) {
                if (type === 'coach') row = window.HubiCartes.normaliserCoach(row);
                row.status = 'approved';
                if (ph.nouvelle) row.photo_url = ph.nouvelle; else if (ph.restaurer) row.photo_url = '';
                var c = window.HubiCartes.cfgLicence(row, { photo: sel.photo, logoClub: sel.logo, clubNom: sel.club });
                c.signOrganisateur = pads.sign_organisateur.pad.donnees() || item.sign_organisateur || '';
                c.signPresident = (pads.sign_president && pads.sign_president.pad.donnees()) || item.sign_president || '';
                return c;
            }
            if (ph.nouvelle) row.photo_url = ph.nouvelle; else if (ph.restaurer) row.photo_url = item.photo_origine || item.photo_url;
            row.statut = 'validee';
            row.country_code = (d.country_code || item.country_code || 'bj');
            var cc = window.HubiCartes.cfgCarte(row);
            cc.signOrganisateur = pads.sign_organisateur.pad.donnees() || item.sign_organisateur || '';
            cc.signPresident = (pads.sign_president && pads.sign_president.pad.donnees()) || item.sign_president || '';
            if (d.club_logo_url === '' && !item.logo_origine) cc.logoClub = '';
            return cc;
        }
        function dessiner() {
            pending = null;
            try { zone.innerHTML = window.HubiCartes.paire(cfgApercu(), true); window.HubiCartes.ajuster(zone); } catch (err) { zone.textContent = 'Aperçu indisponible.'; }
        }
        function replanifier() { if (pending) clearTimeout(pending); pending = setTimeout(dessiner, 250); }
        cont.addEventListener('input', replanifier);
        Object.keys(pads).forEach(function (k) { pads[k].pad.surChangement(function () { replanifier(); var z = m.querySelector('#hcaMsg'); if (z && z.classList.contains('err')) { z.textContent = ''; z.className = 'hca-msg'; } }); });

        function fermer() { if (pending) clearTimeout(pending); voile.remove(); document.body.classList.remove('hca-ouvert'); }
        m.querySelector('.hca-x').addEventListener('click', fermer);
        $('hcaFermer').addEventListener('click', fermer);
        voile.addEventListener('mousedown', function (ev) { if (ev.target === voile) fermer(); });
        function dire(txt, ok) { var z = $('hcaMsg'); z.textContent = txt || ''; z.className = 'hca-msg' + (txt ? (ok ? ' ok' : ' err') : ''); }

        sig.addEventListener('click', function (ev) {
            var b = ev.target.closest('button[data-act]'); if (!b) return;
            var cle = b.closest('.hca-sign') === pads.sign_organisateur.b ? 'sign_organisateur' : 'sign_president';
            if (b.getAttribute('data-act') === 'effacer') { pads[cle].pad.effacer(); return; }
            pads[cle].pad.effacer(); pads[cle].pad.poser(defauts[cle]).then(function (ok) { if (!ok) dire('Signature enregistrée illisible : signez à nouveau.'); });
        });

        /* signatures mémorisées + photo (licence) : chargées ensuite, sans bloquer l'ouverture */
        var defauts = {};
        function ajusterPads() { Object.keys(pads).forEach(function (k) { pads[k].pad.init(); }); }
        ajusterPads();
        var prets = [];
        prets.push(Promise.resolve(sb.rpc('admin_signatures_defaut')).then(function (r) {
            defauts = (r && r.data && typeof r.data === 'object') ? r.data : {};
            Object.keys(pads).forEach(function (k) { var bt = pads[k].b.querySelector('[data-act="defaut"]'); if (defauts[k] && bt) bt.hidden = false; });
        }, function () { /* sans signature mémorisée */ }));
        if (liee) {
            prets.push(Promise.resolve(sb.rpc('admin_organisateur_signature', { p_tournament_id: item.tournament_id })).then(function (r) {
                var d = (r && r.data) || {};
                orga.signature = d.signature || null; orga.auth_uuid = d.auth_uuid || null; orga.nom = d.nom || ''; orga.organisation = d.organisation || '';
                orga.tournoi = d.tournoi || item.tournament_name || ''; orga.signe_le = d.signe_le || null; orga.motif = d.efface_motif || '';
                orga.charge = true; if (orga.maj) orga.maj();
            }, function () { orga.charge = true; if (orga.maj) orga.maj(); }));
        }
        if (lic) {
            prets.push(Promise.resolve(sb.from('supabaseAuthPrive_profiles').select('avatar_url, origine_club_logo_url, origine_club_nom').eq('hubisoccer_id', hid).maybeSingle()).then(function (r) {
                if (r && r.data) { sel.photo = r.data.avatar_url || ''; sel.logo = r.data.origine_club_logo_url || ''; sel.club = r.data.origine_club_nom || ''; }
            }, function () { /* photo facultative */ }));
        }
        Promise.all(prets).then(function () {
            var l = [];
            if (item.sign_organisateur) l.push(pads.sign_organisateur.pad.poser(item.sign_organisateur));
            else if (defauts.sign_organisateur) l.push(pads.sign_organisateur.pad.poser(defauts.sign_organisateur));
            if (pads.sign_president) {
                if (item.sign_president) l.push(pads.sign_president.pad.poser(item.sign_president));
                else if (defauts.sign_president) l.push(pads.sign_president.pad.poser(defauts.sign_president));
            }
            return Promise.all(l);
        }).then(dessiner, dessiner);
        dessiner();

        /* ---------- photo d'identité : remplacement par l'administration ---------- */
        var vueP = $('hcaPhotoVue'), noteP = $('hcaPhotoNote'), retourP = $('hcaPhotoRetour'), fichierP = $('hcaPhotoFichier');
        function photoCourante() {
            if (ph.nouvelle) return ph.nouvelle;
            if (ph.restaurer) return lic ? sel.photo : (item.photo_origine || item.photo_url || '');
            return lic ? (item.photo_url || sel.photo) : (item.photo_url || '');
        }
        function majPhoto() {
            var u = photoCourante();
            vueP.innerHTML = u && /^https:\/\//i.test(u) ? '<img alt="Photo du titulaire" src="' + e(u) + '">' : '<span class="hca-photo-vide"><i class="fas fa-user"></i><small>Pas de photo</small></span>';
            /* « rétablir » n'a de sens que si une photo de l'administration est en place (nouvelle, ou déjà enregistrée) */
            var deja = !ph.restaurer && (lic ? !!item.photo_url : !!item.photo_origine);
            retourP.hidden = !(ph.nouvelle || deja);
            noteP.textContent = ph.nouvelle ? 'Nouvelle photo prête : elle sera enregistrée quand vous validerez.'
                : (deja ? 'Cette photo a déjà été remplacée par l\'administration.' : 'La photo du membre convient ? Ne touchez à rien. Sinon, remplacez-la par une photo d\'identité bien cadrée.');
        }
        majPhoto();
        Promise.all(prets).then(majPhoto, majPhoto);   /* l'avatar du profil (licences) arrive après l'ouverture */
        retourP.addEventListener('click', function () { ph.nouvelle = ''; ph.restaurer = true; majPhoto(); replanifier(); });
        fichierP.addEventListener('change', function () {
            var f = fichierP.files && fichierP.files[0]; fichierP.value = '';
            if (!f) return;
            if (!/^image\//.test(f.type)) { dire('Choisissez un fichier image (JPG, PNG…).'); return; }
            dire('');
            recadrer(f).then(function (blob) {
                if (!blob) return;
                occupe(true); dire('Envoi de la photo…', true);
                var chemin = 'admin/' + type + '_' + item.id + '_' + Date.now() + '.jpg';
                return Promise.resolve(sb.storage.from('gt-cartes-photos').upload(chemin, blob, { contentType: 'image/jpeg', upsert: true })).then(function (r) {
                    if (r && r.error) throw new Error(r.error.message || 'Envoi impossible.');
                    var u = sb.storage.from('gt-cartes-photos').getPublicUrl(chemin);
                    var url = u && u.data && u.data.publicUrl;
                    if (!url) throw new Error('Adresse de la photo introuvable.');
                    ph.nouvelle = url; ph.restaurer = false; occupe(false); dire('Photo envoyée.', true); majPhoto(); replanifier();
                });
            }).then(null, function (err) { occupe(false); dire('Photo non envoyée : ' + String(err && err.message || err)); });
        });

        /* refuser */
        var refusOuvert = false;
        $('hcaRefuser').addEventListener('click', function () {
            if (!refusOuvert) { refusOuvert = true; $('hcaRefus').hidden = false; $('hcaMotif').focus(); $('hcaRefuser').innerHTML = '<i class="fas fa-ban"></i> Confirmer le refus'; return; }
            var motif = $('hcaMotif').value.trim();
            if (!motif) { dire('Indiquez le motif du refus : le membre le verra.'); return; }
            occupe(true);
            Promise.resolve(sb.rpc(RPC[1], { p_id: item.id, p_motif: motif })).then(function (r) {
                occupe(false);
                if (r.error) { dire(r.error.message || 'Refus impossible.'); return; }
                fermer(); if (o.done) o.done({ ok: true, statut: lic ? 'rejected' : 'refusee', refuse: true });
            }, function (err) { occupe(false); dire(String(err && err.message || err)); });
        });

        function occupe(v) { ['hcaValider', 'hcaRefuser', 'hcaFermer', 'hcaSupprimer'].forEach(function (id) { $(id).disabled = v; }); }
        $('hcaSupprimer').addEventListener('click', function () {
            occupe(true);
            supprimer({ sb: sb, type: type, ids: [item.id], libelle: lic ? [item.prenom, item.nom].filter(Boolean).join(' ') : item.full_name }).then(function (res) {
                occupe(false);
                if (res && res.annule) return;
                fermer(); if (o.done) o.done({ ok: true, supprime: true, supprimees: res && res.supprimees });
            }, function (err) { occupe(false); dire(String(err && err.message || err)); });
        });

        /* valider */
        $('hcaValider').addEventListener('click', function () {
            dire('');
            var d = lireChamps(), data = {};
            Object.keys(d).forEach(function (k) {
                if (lic) { if (d[k] !== '') data[k] = d[k]; } else { data[k] = d[k]; }
            });
            if (!lic) { ['full_name', 'birth_date', 'nationality', 'country', 'country_code', 'delivery_place', 'expiry_date'].forEach(function (k) { if (data[k] === '') delete data[k]; }); }
            var org = pads.sign_organisateur.pad.donnees(), pre = pads.sign_president ? pads.sign_president.pad.donnees() : null;
            if (liee && !org) { dire('L\'organisateur du tournoi n\'a pas encore signé : demandez-lui de signer depuis son espace (« Ma signature »).'); return; }
            if (!org && !item.sign_organisateur) { dire('La signature de l\'organisateur est obligatoire.'); return; }
            if (plateforme && !pre && !item.sign_president) { dire('La signature de la plateforme (président) est obligatoire.'); return; }
            if (org) data.sign_organisateur = org;
            if (pre) data.sign_president = pre;
            if (ph.nouvelle) data.photo_url = ph.nouvelle;
            else if (ph.restaurer) { if (lic) data.photo_url = ''; else data.photo_restaurer = true; }
            data.garder_signatures = $('hcaGarder').checked;
            occupe(true);
            Promise.resolve(sb.rpc(RPC[0], { p_id: item.id, p_data: data })).then(function (r) {
                occupe(false);
                if (r.error) { dire(r.error.message || 'Validation impossible.'); return; }
                fermer(); if (o.done) o.done(r.data || { ok: true });
            }, function (err) { occupe(false); dire(String(err && err.message || err)); });
        });
        return { fermer: fermer };
    }

    /* Recadrage « photo d'identité » 3:4 : on déplace et on agrandit, le visage doit être centré. Renvoie une promesse { Blob JPEG | null }. */
    function recadrer(fichier) {
        return new Promise(function (resolve) {
            var L = 600, H = 800, url = URL.createObjectURL(fichier), img = new Image();
            img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
            img.onload = function () {
                var v = el('div', 'hca-voile hca-conf'), m = el('div', 'hca-modale hca-petite');
                m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
                m.innerHTML = '<h3 class="hca-titre"><i class="fas fa-crop-simple" style="color:#551B8C"></i> Cadrer la photo</h3>' +
                    '<p class="hca-sous" style="margin-bottom:8px">Glissez la photo pour placer le visage dans l\'ovale, puis ajustez le zoom.</p>' +
                    '<div class="hca-cadre"><canvas width="' + L + '" height="' + H + '"></canvas><span class="hca-ovale" aria-hidden="true"></span></div>' +
                    '<label class="hca-zoom"><i class="fas fa-magnifying-glass-minus"></i><input type="range" min="1" max="3" step="0.01" value="1" aria-label="Zoom"><i class="fas fa-magnifying-glass-plus"></i></label>' +
                    '<div class="hca-actions"><button type="button" class="hca-btn" data-r="0">Annuler</button><button type="button" class="hca-btn plein" data-r="1"><i class="fas fa-check"></i> Utiliser cette photo</button></div>';
                v.appendChild(m); document.body.appendChild(v); document.body.classList.add('hca-ouvert');
                var cv = m.querySelector('canvas'), cx = cv.getContext('2d'), zoom = m.querySelector('input[type=range]');
                var base = Math.max(L / img.width, H / img.height), z = 1, ox = (L - img.width * base) / 2, oy = (H - img.height * base) / 2;
                function borner() {
                    var w = img.width * base * z, h = img.height * base * z;
                    ox = Math.min(0, Math.max(L - w, ox)); oy = Math.min(0, Math.max(H - h, oy));
                }
                function dessin() { borner(); cx.fillStyle = '#fff'; cx.fillRect(0, 0, L, H); cx.drawImage(img, ox, oy, img.width * base * z, img.height * base * z); }
                dessin();
                zoom.addEventListener('input', function () {
                    var nz = parseFloat(zoom.value) || 1, cxc = L / 2, cyc = H / 2;
                    ox = cxc - (cxc - ox) * (nz / z); oy = cyc - (cyc - oy) * (nz / z); z = nz; dessin();
                });
                var drag = null;
                cv.style.touchAction = 'none';
                cv.addEventListener('pointerdown', function (ev) { drag = { x: ev.clientX, y: ev.clientY, ox: ox, oy: oy }; try { cv.setPointerCapture(ev.pointerId); } catch (x) { /* sans conséquence */ } });
                cv.addEventListener('pointermove', function (ev) {
                    if (!drag) return; var k = L / cv.getBoundingClientRect().width;
                    ox = drag.ox + (ev.clientX - drag.x) * k; oy = drag.oy + (ev.clientY - drag.y) * k; dessin();
                });
                function finDrag() { drag = null; }
                cv.addEventListener('pointerup', finDrag); cv.addEventListener('pointercancel', finDrag);
                function fin(blob) { document.removeEventListener('keydown', cle, true); v.remove(); URL.revokeObjectURL(url); if (!document.querySelector('.hca-voile')) document.body.classList.remove('hca-ouvert'); resolve(blob); }
                function cle(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); fin(null); } }
                document.addEventListener('keydown', cle, true);
                v.addEventListener('click', function (ev) {
                    var b = ev.target.closest('button[data-r]');
                    if (b && b.getAttribute('data-r') === '1') cv.toBlob(function (bl) { fin(bl); }, 'image/jpeg', 0.9);
                    else if (b || ev.target === v) fin(null);
                });
            };
            img.src = url;
        });
    }

    window.HubiCartesAdmin = { valider: valider, supprimer: supprimer, confirmer: confirmer, demanderMotif: demanderMotif };
})();

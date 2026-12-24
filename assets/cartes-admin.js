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

    /* ---------- zone de signature (dessin au doigt ou à la souris) ---------- */
    function creerPad(canvas) {
        var ctx = canvas.getContext('2d'), dessine = false, vide = true, dernier = null, onChange = function () {};
        function taille() {
            var r = canvas.getBoundingClientRect(), d = Math.max(1, window.devicePixelRatio || 1);
            canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d);
            ctx.setTransform(d, 0, 0, d, 0, 0); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1a237e';
            vide = true;
        }
        function pos(ev) { var r = canvas.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
        canvas.style.touchAction = 'none';
        canvas.addEventListener('pointerdown', function (ev) {
            ev.preventDefault(); dessine = true; dernier = pos(ev);
            try { canvas.setPointerCapture(ev.pointerId); } catch (x) { /* sans conséquence */ }
            ctx.beginPath(); ctx.moveTo(dernier.x, dernier.y); ctx.lineTo(dernier.x + .01, dernier.y + .01); ctx.stroke(); vide = false; onChange();
        });
        canvas.addEventListener('pointermove', function (ev) {
            if (!dessine) return; ev.preventDefault();
            var p = pos(ev); ctx.beginPath(); ctx.moveTo(dernier.x, dernier.y); ctx.lineTo(p.x, p.y); ctx.stroke(); dernier = p; vide = false; onChange();
        });
        function fin() { dessine = false; }
        canvas.addEventListener('pointerup', fin); canvas.addEventListener('pointercancel', fin); canvas.addEventListener('pointerleave', fin);
        return {
            init: taille,
            effacer: function () { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore(); vide = true; onChange(); },
            estVide: function () { return vide; },
            donnees: function () { return vide ? null : canvas.toDataURL('image/png'); },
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
        var voile = el('div', 'hca-voile'), m = el('div', 'hca-modale');
        voile.appendChild(m);
        var titre = lic ? 'Licence' + (type === 'coach' ? ' coach' : '') + ' — ' + [item.prenom, item.nom].filter(Boolean).join(' ') : 'Carte de tournoi — ' + (item.full_name || '');
        var etape = lic ? ((item.status || item.statut_licence) === 'president_pending' ? 2 : 1) : (item.statut === 'president' ? 2 : 1);

        m.innerHTML =
            '<button type="button" class="hca-x" aria-label="Fermer"><i class="fas fa-times"></i></button>' +
            '<h3 class="hca-titre">' + e(titre) + '</h3>' +
            '<p class="hca-sous">' + (plateforme
                ? 'Vérifiez la carte, corrigez si besoin, puis signez : <b>organisateur</b> et <b>plateforme</b>. Le membre pourra ensuite l\'imprimer.'
                : 'Vérifiez la carte, corrigez si besoin et ajoutez la signature de l\'<b>organisateur</b>. La signature de la plateforme sera ajoutée par l\'administrateur principal.') + '</p>' +
            '<div class="hca-corps"><div class="hca-apercu" id="hcaApercu"></div><div class="hca-formulaire">' +
            '<h4><i class="fas fa-pen"></i> Informations de la carte</h4><div class="hca-grille" id="hcaChamps"></div>' +
            '<h4><i class="fas fa-signature"></i> Signatures</h4><div id="hcaSignatures"></div>' +
            '<label class="hca-garder"><input type="checkbox" id="hcaGarder"> Mémoriser ces signatures pour les prochaines validations</label>' +
            '<div class="hca-msg" id="hcaMsg" role="alert"></div>' +
            '<div class="hca-refus" id="hcaRefus" hidden><label for="hcaMotif">Motif du refus (le membre le verra)</label><textarea id="hcaMotif" maxlength="500" rows="3"></textarea></div>' +
            '<div class="hca-actions"><button type="button" class="hca-btn danger hca-suppr" id="hcaSupprimer" title="Supprimer définitivement"><i class="fas fa-trash"></i> Supprimer</button>' +
            '<button type="button" class="hca-btn" id="hcaFermer">Fermer</button>' +
            '<button type="button" class="hca-btn danger" id="hcaRefuser"><i class="fas fa-ban"></i> Refuser</button>' +
            '<button type="button" class="hca-btn plein" id="hcaValider"><i class="fas fa-check"></i> ' + (plateforme ? 'Valider et signer' : (etape === 2 ? 'Enregistrer mes modifications' : 'Signer et transmettre au président')) + '</button></div>' +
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
        blocSignature('sign_organisateur', 'Signature de l\'organisateur', true, etape === 2 ? 'déjà posée — vous pouvez la refaire' : '');
        blocSignature('sign_president', 'Signature de la plateforme (président)', plateforme, plateforme ? '' : 'ajoutée par l\'administrateur principal');
        if (!plateforme) sig.lastChild.appendChild(el('p', 'hca-note', 'Cette carte passera au statut « en attente du président ».'));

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
                var c = window.HubiCartes.cfgLicence(row, { photo: sel.photo, logoClub: sel.logo, clubNom: sel.club });
                c.signOrganisateur = pads.sign_organisateur.pad.donnees() || item.sign_organisateur || '';
                c.signPresident = (pads.sign_president && pads.sign_president.pad.donnees()) || item.sign_president || '';
                return c;
            }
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
            Object.keys(pads).forEach(function (k) { if (defauts[k]) pads[k].b.querySelector('[data-act="defaut"]').hidden = false; });
        }, function () { /* sans signature mémorisée */ }));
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
            if (!org && !item.sign_organisateur) { dire('La signature de l\'organisateur est obligatoire.'); return; }
            if (plateforme && !pre && !item.sign_president) { dire('La signature de la plateforme (président) est obligatoire.'); return; }
            if (org) data.sign_organisateur = org;
            if (pre) data.sign_president = pre;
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

    window.HubiCartesAdmin = { valider: valider, supprimer: supprimer, confirmer: confirmer };
})();

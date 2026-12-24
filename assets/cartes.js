/* ============================================================
   HubISoccer — cartes et licences (recto / verso)
   Utilisation :
     HubiCartes.paire(cfg)   → HTML du recto + verso (un bloc « .hc-paire »)
     HubiCartes.recto(cfg) / HubiCartes.verso(cfg)
     HubiCartes.ajuster(racine)  → réduit les noms trop longs (à appeler après insertion)
   Tout texte est inséré comme TEXTE (jamais comme HTML).
   cfg.genre : 'tournoi' | 'licence' | 'publique'
   ============================================================ */
(function () {
    'use strict';
    if (window.HubiCartes) return;

    // Le logo est cherché à côté du script (assets/cartes.js → img/logo-carte.webp) : même chemin depuis toutes les pages.
    var SCRIPT = (document.currentScript && document.currentScript.src) || '';
    var LOGO = window.HUBI_LOGO_CARTE || SCRIPT.replace(/assets\/cartes\.js.*$/, 'img/logo-carte.webp');
    var CATEGORIES = {
        public_show:        { nom: 'Public Show You',      classe: 'hc-t-show',   pastille: 'Ouvert à tous' },
        public_detection:   { nom: 'Détection HubISoccer', classe: 'hc-t-detect', pastille: 'Détection' },
        private_hubisoccer: { nom: 'Privé HubISoccer',     classe: 'hc-t-prive',  pastille: 'Membres' },
        private_simple:     { nom: 'Privé Simple',         classe: 'hc-t-simple', pastille: 'Tournoi privé' }
    };

    function e(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function sure(u) { u = String(u || ''); return /^(https:\/\/|data:image\/(png|jpe?g|webp|gif|svg\+xml);|blob:|\.{0,2}\/)/i.test(u) ? u : ''; }
    function dash(v) { return (v == null || String(v).trim() === '') ? '—' : String(v); }

    // Le code QR est dessiné dans un <canvas> puis posé comme IMAGE PNG : c'est le seul format que l'impression, la capture
    // pour le PDF (html2canvas) et tous les navigateurs mobiles rendent à l'identique.
    function qr(texte) {
        try {
            var q = window.qrcode(0, 'M'); q.addData(String(texte)); q.make();
            var n = q.getModuleCount(), marge = 2, px = 12, c = document.createElement('canvas');
            c.width = c.height = (n + 2 * marge) * px;
            var x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#1a0b2e';
            for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + marge) * px, (r + marge) * px, px, px);
            return '<img src="' + c.toDataURL('image/png') + '" alt="Code QR de vérification" style="image-rendering:pixelated">';
        } catch (err) { return '<span style="display:block;width:100%;height:100%;background:#eee"></span>'; }
    }

    function photo(cfg) {
        var u = sure(cfg.photo);
        return '<figure class="hc-photo">' + (u ? '<img src="' + e(u) + '" alt="Photo du titulaire" crossorigin="anonymous">' : silhouette()) + '</figure>';
    }
    function silhouette() {
        return '<svg viewBox="0 0 120 160" width="100%" height="100%" aria-label="Photo absente"><rect width="120" height="160" fill="#e9e1f5"/><circle cx="60" cy="62" r="24" fill="#b9a6d6"/><path d="M14 160c2-34 22-52 46-52s44 18 46 52z" fill="#b9a6d6"/></svg>';
    }
    function tete(titre, sous, cfg) {
        var fl = sure(cfg.drapeau);
        return '<header class="hc-tete"><span class="hc-medaillon"><img src="' + e(LOGO) + '" alt="HubISoccer"></span>' +
               '<span class="hc-titres"><b class="hc-titre" data-ajuste>' + e(titre) + '</b><span class="hc-sous" data-ajuste>' + e(sous) + '</span></span>' +
               (fl ? '<span class="hc-drapeau"><img src="' + e(fl) + '" alt="" crossorigin="anonymous"></span>' : '') + '</header>';
    }
    function sign(img, libelle) {
        var u = sure(img);
        var ext = u && /^https:/i.test(u);
        return '<div class="hc-sign"><div class="hc-cadre">' + (u ? '<img src="' + e(u) + '" alt=""' + (ext ? ' crossorigin="anonymous"' : '') + '>' : '<i>—</i>') + '</div><span class="hc-et">' + e(libelle) + '</span></div>';
    }
    function nomPrenom(cfg) {
        return '<p class="hc-nom" data-ajuste>' + e(dash(cfg.nom)) + '</p>' + (String(cfg.prenom || '').trim() ? '<p class="hc-prenom" data-ajuste>' + e(cfg.prenom) + '</p>' : '');
    }
    // Ligne « Club » avec son logo : le logo du club d'origine, à défaut celui de la plateforme (membre libre).
    function logoClub(cfg) {
        var u = sure(cfg.logoClub);
        return '<span class="hc-clublogo"><img src="' + e(u || LOGO) + '" alt="' + (u ? 'Logo du club' : 'HubISoccer') + '"' + (u ? ' crossorigin="anonymous"' : '') + '></span>';
    }
    function itemClub(et, v, cfg) {
        return '<div class="hc-large hc-club">' + logoClub(cfg) + '<div class="hc-club-t"><dt>' + e(et) + '</dt><dd data-ajuste>' + e(dash(v)) + '</dd></div></div>';
    }
    function item(et, v, large, mono) { return '<div' + (large ? ' class="hc-large"' : '') + '><dt>' + e(et) + '</dt><dd data-ajuste' + (mono ? ' class="hc-mono hc-dd-mono"' : '') + '>' + e(dash(v)) + '</dd></div>'; }
    function classeFace(cfg) {
        if (cfg.genre === 'tournoi') return (CATEGORIES[cfg.categorie] || CATEGORIES.public_show).classe;
        return cfg.genre === 'publique' ? 'hc-pub' : 'hc-lic';
    }
    // Tampon posé sur une carte pas encore validée par l'administration : elle ne peut ni être imprimée ni téléchargée.
    function tampon(cfg) { return cfg.attente ? '<div class="hc-tampon"><span>' + e(cfg.attente === true ? 'En attente de validation' : cfg.attente) + '</span></div>' : ''; }
    function filigrane() { return '<img class="hc-filigrane" src="' + e(LOGO) + '" alt="">'; }

    /* ---------- recto ---------- */
    function recto(cfg) {
        var g = cfg.genre, h = '', cat = CATEGORIES[cfg.categorie] || CATEGORIES.public_show;
        if (g === 'tournoi') {
            h = tete('Carte de tournoi', cat.nom, cfg) +
                '<div class="hc-corps">' + photo(cfg) + '<div class="hc-champs">' + nomPrenom(cfg) +
                '<dl class="hc-grille">' + item('Né(e) le', cfg.naissance) + item('Nationalité', cfg.nationalite) +
                itemClub('Club / équipe', cfg.club, cfg) + item('Tournoi', cfg.tournoi, true) + '</dl></div></div>' +
                '<div class="hc-pied"><div class="hc-num"><span class="hc-et">N° de carte</span><span class="hc-val hc-mono">' + e(dash(cfg.numero)) + '</span></div>' +
                '<div><span class="hc-et">Valable jusqu\'au</span><span class="hc-val">' + e(dash(cfg.valideAu)) + '</span></div>' +
                '<span class="hc-pastille">' + e(cat.pastille) + '</span></div>';
        } else if (g === 'licence') {
            h = tete('Licence HubISoccer', cfg.corps || 'Corps · Âme · Esprit', cfg) +
                '<div class="hc-corps">' + photo(cfg) + '<div class="hc-champs">' + nomPrenom(cfg) +
                '<dl class="hc-grille">' + item('Né(e) le', cfg.naissance) + item('Nationalité', cfg.nationalite) +
                (cfg.taille ? item('Taille', cfg.taille) : '') + (cfg.specialite ? item(cfg.etiquetteSpecialite || 'Spécialité', cfg.specialite, !cfg.taille) : '') +
                itemClub('Club', cfg.club, cfg) + '</dl></div>' +
                '<span class="hc-role">' + e(cfg.role || '') + '</span></div>' +
                '<div class="hc-pied"><div class="hc-num"><span class="hc-et">ID HubISoccer</span><span class="hc-hid hc-mono" data-ajuste>' + e(dash(cfg.hid)) + '</span></div></div>';
        } else {
            var et = { ok: ['ok', 'Valide'], attente: ['attente', 'En attente'], refus: ['refus', 'Refusée'], expire: ['refus', 'Expirée'] }[cfg.etat || 'ok'] || ['ok', 'Valide'];
            h = tete('Licence', cfg.discipline ? 'Licence ' + cfg.discipline : 'HubISoccer', cfg) +
                '<div class="hc-corps">' + photo(cfg) + '<div class="hc-champs">' + nomPrenom(cfg) +
                '<dl class="hc-grille">' + item('Né(e) le', cfg.naissance) + item('Nationalité', cfg.nationalite) +
                itemClub('Club', cfg.club, cfg) + item('Discipline', cfg.discipline) + item('Saison', cfg.saison) + '</dl></div></div>' +
                '<div class="hc-pied"><div class="hc-num"><span class="hc-et">N° de licence</span><span class="hc-val hc-mono" data-ajuste>' + e(dash(cfg.numero)) + '</span></div>' +
                '<div><span class="hc-et">Valide du — au</span><span class="hc-val">' + e(dash(cfg.valideDu)) + ' – ' + e(dash(cfg.valideAu)) + '</span></div>' +
                '<span class="hc-etat ' + et[0] + '">' + e(et[1]) + '</span></div>';
        }
        return '<div class="hc-boite"><div class="hc-face hc-recto ' + classeFace(cfg) + (cfg.attente ? ' hc-apercu' : '') + '">' + '<div class="hc-haut" aria-hidden="true"></div>' + filigrane() + '<div class="hc-int">' + h + '</div>' + tampon(cfg) + '</div></div>';
    }

    /* ---------- verso ---------- */
    function verso(cfg) {
        var g = cfg.genre, liste = '', sig = '', lib = 'Scannez pour vérifier', pied = '';
        if (g === 'tournoi') {
            liste = item('Délivrée par', 'HubISoccer') + item('Lieu de délivrance', cfg.lieu) + item('Date de délivrance', cfg.delivre) + item('Valable jusqu\'au', cfg.valideAu) + item('Pays', cfg.pays) + item('N° de carte', cfg.numero);
            sig = sign(cfg.signTitulaire, 'Titulaire') + sign(cfg.signOrganisateur, 'Organisateur') + sign(cfg.signPresident, 'Président');
            pied = 'Carte personnelle et non cessible · propriété de HubISoccer · en cas de perte : thehubisoccer@gmail.com';
        } else if (g === 'licence') {
            liste = item('Structure', cfg.structure, true) + item('Adresse', cfg.adresse, true) + item('N° de référence', cfg.reference) + item('Délivrée le', cfg.delivre);
            sig = sign(cfg.signTitulaire, 'Titulaire') + sign(cfg.signOrganisateur, 'Organisateur') + sign(cfg.signPresident, 'Président');
            pied = 'Licence personnelle et non cessible · Triple Projet Sport · Étude · Carrière · thehubisoccer@gmail.com';
        } else {
            liste = item('Lieu de naissance', cfg.lieuNaissance) + item('Pays', cfg.pays) + item('ID HubISoccer', cfg.hid, true, true) + item('Délivrée le', cfg.delivre) + item('Valide jusqu\'au', cfg.valideAu);
            sig = sign(cfg.cachet, 'Cachet officiel HubISoccer') + sign(cfg.signPresident, 'Le président');
            lib = 'Scannez pour vérifier la validité';
            pied = 'Seul le lien de vérification fait foi · hubisoccer.site/verify · thehubisoccer@gmail.com';
        }
        var l = '<dl class="hc-liste">' + liste + '</dl>';
        return '<div class="hc-boite"><div class="hc-face hc-verso ' + classeFace(cfg) + (cfg.attente ? ' hc-apercu' : '') + '">' + '<div class="hc-haut" aria-hidden="true"></div>' + filigrane() + tampon(cfg) +
               '<div class="hc-bande"><img src="' + e(LOGO) + '" alt=""><span>HubISoccer · The Hub of Inspiration of Soccer</span></div>' +
               '<div class="hc-verso-int"><div class="hc-verso-haut"><div class="hc-verso-g">' + l + '<div class="hc-signatures">' + sig + '</div></div>' +
               '<div class="hc-verso-d"><div class="hc-qr">' + qr(cfg.lienVerif || 'https://hubisoccer.site/verify/') + '</div><p class="hc-qr-lib">' + e(lib) + '</p></div></div>' +
               '<p class="hc-legal">' + e(pied) + '</p></div></div></div>';
    }

    function paire(cfg, legendes) {
        return '<div class="hc-paire"><div>' + recto(cfg) + (legendes ? '<p class="hc-legende">Recto</p>' : '') + '</div><div>' + verso(cfg) + (legendes ? '<p class="hc-legende">Verso</p>' : '') + '</div></div>';
    }

    /* réduit un texte trop long (jusqu'à 60 % de sa taille) avant de laisser « … » le couper.
       La taille de départ est celle de la feuille de style ; on la réduit en « em » (donc la carte reste proportionnelle quand elle change de largeur). */
    function ajuster(racine) {
        var els = (racine || document).querySelectorAll('[data-ajuste]');
        for (var i = 0; i < els.length; i++) {
            var el = els[i]; el.style.fontSize = '';
            if (el.scrollWidth <= el.clientWidth + 1) continue;
            var parent = el.parentNode;
            var base = parseFloat(getComputedStyle(el).fontSize) / (parseFloat(getComputedStyle(parent).fontSize) || 1);
            var pct = 100;
            while (el.scrollWidth > el.clientWidth + 1 && pct > 60) { pct -= 4; el.style.fontSize = (base * pct / 100).toFixed(3) + 'em'; }
        }
    }

    /* ---------- feuille A4 (impression / PDF) : recto et verso EN GRAND, l'un sous l'autre.
       Toutes les mesures de la feuille sont des fractions de sa largeur (voir cartes.css) : elle garde les mêmes proportions
       quelle que soit la largeur de mise en page utilisée par le navigateur (téléphone compris) et ne rapetisse plus. ---------- */
    function feuille(cfg, titre, sousTitre) {
        return '<div class="hc-feuille"><div class="hc-f-int">' +
            '<div class="hc-f-tete"><img src="' + e(LOGO) + '" alt=""><div><div class="hc-f-h1">' + e(titre || 'Carte HubISoccer') + '</div><div class="hc-f-sous">' + e(sousTitre || '') + '</div></div></div>' +
            '<div class="hc-f-planche">' +
            '<div class="hc-f-bloc"><span class="hc-f-etiq">Recto</span>' + recto(cfg) + '</div>' +
            '<div class="hc-f-bloc"><span class="hc-f-etiq">Verso</span>' + verso(cfg) + '</div></div>' +
            '<div class="hc-f-notice"><div class="hc-f-h2">À savoir</div><ol>' +
            '<li>Imprimez en <b>A4</b>, sans « ajuster à la page » : la carte est agrandie pour rester lisible.</li>' +
            '<li>Pour un format carte bancaire : imprimez à <b>57 %</b> et découpez le long des pointillés.</li></ol></div>' +
            '<div class="hc-f-pied"><span>HubISoccer — The Hub of Inspiration of Soccer · RCCM RB/ABC/24 A 111814 · IFU 0201910800236</span><span>thehubisoccer@gmail.com</span></div></div></div>';
    }
    function refuser(cfg) {
        if (!cfg || !cfg.attente) return false;
        var msg = 'Cette carte doit d\'abord être validée et signée par l\'administration : l\'impression et le PDF seront alors disponibles.';
        if (typeof window.showToast === 'function') window.showToast(msg, 'warning');
        else if (typeof window.hubiMessage === 'function') window.hubiMessage(msg, 'warning');
        else window.alert(msg);
        return true;
    }
    function imprimer(cfg, titre, sousTitre) {
        if (refuser(cfg)) return;
        var zone = document.getElementById('hc-impression');
        if (zone) zone.remove();
        zone = document.createElement('div'); zone.id = 'hc-impression'; zone.className = 'hc-hote'; zone.innerHTML = feuille(cfg, titre, sousTitre);
        document.body.appendChild(zone); document.body.classList.add('hc-impr');
        ajuster(zone);
        var fin = function () { document.body.classList.remove('hc-impr'); if (zone.parentNode) zone.remove(); window.removeEventListener('afterprint', fin); };
        window.addEventListener('afterprint', fin);
        var imgs = zone.querySelectorAll('img'), pend = [];
        imgs.forEach(function (i) { if (!i.complete) pend.push(new Promise(function (r) { i.onload = i.onerror = r; })); });
        Promise.all(pend).then(function () { setTimeout(function () { window.print(); }, 50); });
    }

    /* ---------- téléchargement direct en PDF (html2pdf) ; sinon on retombe sur l'impression ---------- */
    function pret(zone) {
        var pend = [];
        zone.querySelectorAll('img').forEach(function (i) { if (!i.complete) pend.push(new Promise(function (r) { i.onload = i.onerror = r; })); });
        var f = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
        return Promise.all(pend.concat([f]));
    }
    function telechargerPdf(cfg, nomFichier, titre, sousTitre) {
        if (refuser(cfg)) return Promise.resolve(false);
        if (!window.html2pdf) { imprimer(cfg, titre, sousTitre); return Promise.resolve(false); }
        var hote = document.createElement('div');
        hote.className = 'hc-hote';
        hote.style.cssText = 'position:fixed;left:-12000px;top:0;width:210mm;background:#fff;';
        hote.innerHTML = feuille(cfg, titre, sousTitre);
        hote.firstChild.classList.add('hc-pdf');   // html2canvas ne clone que cette feuille : la classe doit être sur elle
        document.body.appendChild(hote);
        ajuster(hote);
        return pret(hote).then(function () {
            return window.html2pdf().set({
                margin: 0, filename: nomFichier || 'carte-hubisoccer.pdf',
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 3, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: { mode: ['avoid-all'] }
            }).from(hote.firstChild).save();
        }).then(function () { hote.remove(); return true; }, function (err) { hote.remove(); throw err; });
    }

    /* « Kossi Éric AGBODJAN » → { prenom: 'Kossi Éric', nom: 'AGBODJAN' } (les mots tout en majuscules sont le nom ; sinon le dernier mot) */
    function separerNom(complet) {
        var mots = String(complet || '').trim().split(/\s+/).filter(Boolean);
        if (mots.length < 2) return { prenom: '', nom: mots[0] || '' };
        var maj = mots.filter(function (m) { return m.length > 1 && m === m.toUpperCase() && m !== m.toLowerCase(); });
        if (maj.length && maj.length < mots.length) return { nom: maj.join(' '), prenom: mots.filter(function (m) { return maj.indexOf(m) === -1; }).join(' ') };
        return { nom: mots[mots.length - 1], prenom: mots.slice(0, -1).join(' ') };
    }

    /* nom de fichier sûr : sans accents ni signes (« carte_Kossi_Eric_AGBODJAN.pdf ») */
    function nomFichier(prefixe, texte) {
        var t = String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return (prefixe || 'carte') + (t ? '_' + t : '') + '.pdf';
    }

    /* ---------- état de validation d'une carte / d'une licence ----------
       Renvoie { attente: false | « texte du tampon », message } : tant que `attente` est vrai, ni l'impression ni le PDF ne sont possibles. */
    function etatValidation(type, statut, motif) {
        var s = String(statut || '');
        if (type === 'carte') {
            if (s === 'validee') return { attente: false, message: '' };
            if (s === 'president') return { attente: 'En attente du président', message: 'Votre carte a été vérifiée par l\'organisateur : il ne manque plus que la signature du président de la plateforme.' };
            if (s === 'refusee') return { attente: 'Refusée', message: 'Demande refusée' + (motif ? ' : ' + motif : '.') };
            return { attente: 'En attente de validation', message: 'Votre demande est en cours de vérification par l\'administration. L\'impression sera disponible une fois la carte validée et signée.' };
        }
        if (s === 'approved') return { attente: false, message: '' };
        if (s === 'president_pending') return { attente: 'En attente du président', message: 'Votre demande a été vérifiée par l\'organisateur : il ne manque plus que la signature du président de la plateforme.' };
        if (s === 'rejected') return { attente: 'Refusée', message: 'Demande refusée' + (motif ? ' : ' + motif : '.') };
        return { attente: 'En attente de validation', message: 'Votre demande est en cours de vérification par l\'administration. L\'impression sera disponible une fois la licence validée et signée.' };
    }
    /* Carte de tournoi : ligne de supabaseAuthPrive_gt_cartes → configuration de carte */
    function cfgCarte(row) {
        var id = separerNom(row.full_name), et = etatValidation('carte', row.statut, row.motif_refus);
        return {
            genre: 'tournoi', categorie: row.category, photo: row.photo_url,
            drapeau: 'https://flagcdn.com/64x48/' + String(row.country_code || 'bj').toLowerCase() + '.png',
            nom: id.nom, prenom: id.prenom, naissance: dateFr(row.birth_date), nationalite: row.nationality, pays: row.country,
            club: row.club, tournoi: row.tournament_name, numero: row.tracking_code, valideAu: dateFr(row.expiry_date), delivre: dateFr(row.issue_date), lieu: row.delivery_place,
            logoClub: row.club_logo_url || row.logo_origine || '',
            signTitulaire: row.owner_signature, signOrganisateur: row.sign_organisateur, signPresident: row.sign_president,
            attente: et.attente, lienVerif: 'https://hubisoccer.site/verify/?c=' + encodeURIComponent(row.tracking_code || '')
        };
    }
    /* Licence : ligne de supabaseAuthPrive_license_requests → configuration de carte (extra : photo, logoClub, role) */
    var SPEC = { Footballeur: ['Pied fort', 'pied_fort'], Basketteur: ['Main forte', 'pied_fort'], Coach: ['Spécialité', 'pied_fort'], Parrain: ['Engagement', 'type_engagement'] };
    function cfgLicence(row, extra) {
        extra = extra || {};
        var et = etatValidation('licence', row.status, row.motif_refus);
        return {
            genre: 'licence', role: extra.role || row.role || '', photo: row.photo_url || extra.photo || '', drapeau: drapeauPays(row.pays),
            nom: row.nom, prenom: row.prenom, naissance: dateFr(row.date_naissance), nationalite: row.nationalite,
            taille: row.taille ? row.taille + ' cm' : '', etiquetteSpecialite: (SPEC[row.role] || SPEC.Footballeur)[0], specialite: row[(SPEC[row.role] || SPEC.Footballeur)[1]],
            hid: row.hubisoccer_id, structure: row.structure, club: row.structure || row.club || extra.clubNom || '', adresse: row.adresse, pays: row.pays,
            reference: row.id, delivre: dateFr(row.valide_le || row.created_at),
            logoClub: row.logo_origine || extra.logoClub || '',
            signTitulaire: row.signature_url, signOrganisateur: row.sign_organisateur, signPresident: row.sign_president,
            attente: et.attente, lienVerif: 'https://hubisoccer.site/verify/?r=' + (row.role === 'Coach' ? 'C' : '') + encodeURIComponent(row.id || '')
        };
    }

    /* Licence du coach : sa table (coach_verif) a d'autres noms de colonnes ; on la ramène à la forme d'une demande de licence. */
    function normaliserCoach(r) {
        if (!r || !r.statut_licence || r.statut_licence === 'non_soumise') return null;   /* rien d'envoyé : pas de demande */
        return { id: r.id, status: r.statut_licence, role: 'Coach', nom: r.nom, prenom: r.prenom, date_naissance: r.date_naissance, lieu_naissance: r.lieu_naissance,
            adresse: r.adresse, nationalite: r.nationalite, pays: r.pays, taille: r.taille, pied_fort: r.specialite, specialite: r.specialite, structure: r.structure,
            hubisoccer_id: r.coach_id, user_hubisoccer_id: r.coach_id, signature_url: r.signature_url, sign_organisateur: r.sign_organisateur, sign_president: r.sign_president,
            motif_refus: r.motif_refus, created_at: r.date_soumission || r.created_at, valide_le: r.valide_le, logo_origine: r.logo_origine, photo_url: r.photo_url };
    }

    /* Page de licence d'un membre : carte VALIDÉE (reconstruite à partir de la demande enregistrée, avec les signatures de
       l'administration) ou simple aperçu « en attente » (issu du formulaire). Renvoie { cfg, message }.
       extra : photo, logoClub (club d'origine), specialiteCle (colonne de la demande qui porte la spécialité). */
    function licenceMembre(cfgForm, request, extra) {
        extra = extra || {};
        if (request && request.status === 'approved') {
            var c = cfgLicence(request, { photo: extra.photo || cfgForm.photo, logoClub: extra.logoClub, clubNom: extra.clubNom, role: cfgForm.role });
            c.etiquetteSpecialite = cfgForm.etiquetteSpecialite;
            c.specialite = request[extra.specialiteCle || 'pied_fort'] || cfgForm.specialite;
            if (cfgForm.taille === undefined) c.taille = '';
            if (cfgForm.corps) c.corps = cfgForm.corps;
            return { cfg: c, message: '' };
        }
        var et = request ? etatValidation('licence', request.status, request.motif_refus)
            : { attente: 'Aperçu', message: 'Aperçu : envoyez votre demande. L\'administration la vérifiera et la signera ; vous pourrez alors imprimer votre licence.' };
        cfgForm.attente = et.attente;
        cfgForm.club = cfgForm.club || cfgForm.structure || extra.clubNom || '';
        cfgForm.logoClub = extra.logoClub || '';
        return { cfg: cfgForm, message: et.message };
    }

    /* ---------- aides pour les pages de licence ---------- */
    var DRAPEAUX = { 'benin': 'bj', 'bénin': 'bj', 'togo': 'tg', 'nigeria': 'ng', 'nigéria': 'ng', 'ghana': 'gh', 'côte d\'ivoire': 'ci', 'cote d\'ivoire': 'ci', 'sénégal': 'sn', 'senegal': 'sn', 'cameroun': 'cm',
        'mali': 'ml', 'burkina faso': 'bf', 'niger': 'ne', 'gabon': 'ga', 'congo': 'cg', 'rd congo': 'cd', 'france': 'fr', 'maroc': 'ma', 'algérie': 'dz', 'algerie': 'dz', 'tunisie': 'tn', 'égypte': 'eg', 'egypte': 'eg',
        'guinée': 'gn', 'guinee': 'gn', 'belgique': 'be', 'suisse': 'ch', 'canada': 'ca', 'portugal': 'pt', 'espagne': 'es', 'italie': 'it', 'allemagne': 'de', 'royaume-uni': 'gb', 'états-unis': 'us', 'etats-unis': 'us' };
    function drapeauPays(nom) {
        var c = DRAPEAUX[String(nom || '').trim().toLowerCase()];
        return c ? 'https://flagcdn.com/64x48/' + c + '.png' : '';
    }
    function dateFr(v) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
        return m ? m[3] + '/' + m[2] + '/' + m[1] : String(v || '');
    }
    /* Pose la paire recto/verso dans `zone` et garde la config pour imprimer / télécharger. */
    function apercu(zone, cfg, info) {
        if (!zone) return;
        info = info || {};
        var avis = cfg.attente ? '<p class="hc-avis"><i class="fas fa-hourglass-half" aria-hidden="true"></i> ' + e(info.message || 'Aperçu : la carte sera imprimable une fois validée et signée par l\'administration.') + '</p>' : '';
        zone.innerHTML = avis + paire(cfg, true);
        ajuster(zone);
        zone.__hc = { cfg: cfg, info: info };
        etatBoutons(zone);
    }
    /* Boutons « Imprimer » / « PDF » : bloqués (et le dit) tant que la carte n'est pas validée. */
    function etatBoutons(zone) {
        var b = zone && zone.__btns, a = zone && zone.__hc;
        if (!b || !a) return;
        var bloque = !!a.cfg.attente;
        [b.imp, b.pdf].forEach(function (btn) {
            if (!btn) return;
            btn.classList.toggle('hc-bloque', bloque);
            btn.setAttribute('aria-disabled', bloque ? 'true' : 'false');
            btn.title = bloque ? 'Disponible après validation par l\'administration' : '';
            if (bloque) btn.setAttribute('data-bloque', '1'); else btn.removeAttribute('data-bloque');
        });
    }
    /* Relie deux boutons (imprimer / PDF) à l'aperçu posé dans `zone`. */
    function brancher(zone, btnImprimer, btnPdf) {
        zone.__btns = { imp: btnImprimer, pdf: btnPdf };
        etatBoutons(zone);
        if (btnImprimer) btnImprimer.addEventListener('click', function () {
            var a = zone.__hc; if (!a) return; imprimer(a.cfg, a.info.titre, a.info.sous);
        });
        if (btnPdf) btnPdf.addEventListener('click', function () {
            var a = zone.__hc; if (!a) return;
            btnPdf.disabled = true;
            telechargerPdf(a.cfg, a.info.fichier, a.info.titre, a.info.sous).then(function () { btnPdf.disabled = false; }, function (err) {
                btnPdf.disabled = false;
                var msg = 'Le PDF n\'a pas pu être créé : ' + (err && err.message ? err.message : err);
                if (typeof window.showToast === 'function') window.showToast(msg, 'error');
                else if (typeof window.hubiMessage === 'function') window.hubiMessage(msg, 'error');
                else console.error(msg);
            });
        });
    }

    window.HubiCartes = { normaliserCoach: normaliserCoach, licenceMembre: licenceMembre, cfgCarte: cfgCarte, cfgLicence: cfgLicence, etatValidation: etatValidation, apercu: apercu, brancher: brancher, drapeauPays: drapeauPays, dateFr: dateFr, nomFichier: nomFichier, separerNom: separerNom, telechargerPdf: telechargerPdf, feuille: feuille, imprimer: imprimer, recto: recto, verso: verso, paire: paire, ajuster: ajuster, categories: CATEGORIES, qr: qr };
})();

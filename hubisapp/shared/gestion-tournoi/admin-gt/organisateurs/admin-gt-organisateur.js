/* ============================================================
   HubISoccer — Administration des tournois : le dossier d'UN organisateur
   Identité et réseaux, signature, puis ses tournois — chacun à part — avec leurs paiements, leurs cartes et leurs contrats.
   Les données viennent de la fonction serveur admin_gt_organisateur_dossier (rôle vérifié côté base).
   Tout texte venant de la base est inséré comme TEXTE.
   ============================================================ */
(function () {
    'use strict';
    var P = window.Portail, esc = P.esc, sb = P.client();
    var $ = function (id) { return document.getElementById(id); };
    var params = new URLSearchParams(location.search);
    var uid = params.get('id') || '';
    var acces = null, d = null, onglet = params.get('onglet') || 'tournois', filtre = params.get('tournoi') || '';

    var MOYENS = { card: 'Carte HubIS', wallet: 'Compte HubIS', compte_bancaire_profil: 'Compte bancaire du profil', mtn_momo: 'MTN MoMo', moov_money: 'Moov Money', celtiis_cash: 'Celtiis Cash',
        wave: 'Wave', virement_bancaire: 'Virement bancaire', lien_paiement: 'Lien de paiement', especes: 'Espèces', fedapay: 'FedaPay' };
    var STATUT_PAIE = { validated: ['Validé', 'ok'], pending: ['À traiter', 'att'], proof: ['Preuve à vérifier', 'att'], rejected: ['Refusé', 'bad'], cancelled: ['Annulé', 'no'], refunded: ['Remboursé', 'no'] };
    var STATUT_CARTE = { en_attente: ['À valider', 'att'], president: ['Attend la plateforme', 'att'], validee: ['Validée', 'ok'], refusee: ['Refusée', 'bad'] };
    var STATUT_TOURNOI = { published: ['Publié', 'ok'], draft: ['Brouillon', 'no'], closed: ['Terminé', 'no'], cancelled: ['Annulé', 'bad'] };

    function toast(t, g) { var n = document.createElement('div'); n.className = 'pt-toast ' + (g || ''); n.textContent = t; $('toasts').appendChild(n); setTimeout(function () { n.remove(); }, 7000); }
    function initiales(nom) { return String(nom || '?').trim().split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0).toUpperCase(); }).join('') || '?'; }
    function urlSure(u) { var s = String(u == null ? '' : u).trim(); return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; }
    function jour(v) { return v ? new Date(v).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
    function montant(v, devise) {
        var dv = String(devise || 'XOF').toUpperCase(), cfa = dv === 'XOF' || dv === 'XAF', n = Number(v) || 0;
        var t = (cfa ? String(Math.round(n)) : n.toFixed(2)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0').replace('.', ',');
        return t + '\u00A0' + (cfa ? 'F CFA' : dv === 'EUR' ? '€' : dv);
    }
    function badge(paire) { return '<span class="pt-badge ' + paire[1] + '">' + esc(paire[0]) + '</span>'; }
    function nomMoyen(k) { return MOYENS[k] || k || '—'; }
    function tournoi(id) { return (d.tournois || []).filter(function (t) { return t.id === id; })[0]; }

    /* ---------- liens vers les réseaux (jamais autre chose que https / mailto) ---------- */
    function pseudo(v) { var s = String(v || '').trim().replace(/^@/, ''); return /^[A-Za-z0-9._-]{1,60}$/.test(s) ? s : ''; }
    function https(v) { var s = String(v || '').trim(); if (!s) return ''; if (!/^https?:\/\//i.test(s)) s = 'https://' + s; return /^https?:\/\/[^\s"'<>]+$/i.test(s) ? s : ''; }
    function reseaux(o) {
        var l = [];
        if (o.public_email && /^[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]+$/.test(o.public_email)) l.push(['fa-envelope', 'E-mail', 'mailto:' + o.public_email]);
        var wa = String(o.whatsapp || '').replace(/\D/g, ''); if (wa.length >= 8 && wa.length <= 15) l.push(['fa-whatsapp', 'WhatsApp', 'https://wa.me/' + wa, 'b']);
        if (o.website && https(o.website)) l.push(['fa-globe', 'Site web', https(o.website)]);
        [['facebook', 'fa-facebook', 'Facebook', 'https://facebook.com/'], ['instagram', 'fa-instagram', 'Instagram', 'https://instagram.com/'], ['tiktok', 'fa-tiktok', 'TikTok', 'https://www.tiktok.com/@'], ['youtube', 'fa-youtube', 'YouTube', 'https://youtube.com/@']].forEach(function (r) {
            var v = o[r[0]]; if (!v) return;
            var u = /^https?:\/\//i.test(String(v).trim()) ? https(v) : (pseudo(v) ? r[3] + pseudo(v) : '');
            if (u) l.push([r[1], r[2], u, 'b']);
        });
        return l;
    }

    /* ---------- blocs ---------- */
    function blocIdentite() {
        var pr = d.profil || {}, o = d.organisation || {}, av = urlSure(pr.avatar_url);
        var champs = [['Organisation', o.organisation_name], ['Type', o.organisation_type], ['Fonction', o.function_title], ['Enregistrement légal', o.legal_registration],
            ['Expérience', o.years_experience != null ? o.years_experience + ' an(s)' : ''], ['Tournois déjà organisés', o.tournaments_organized], ['Disciplines', o.disciplines], ['Régions', o.regions],
            ['Lieu habituel', o.venue_address], ['Identifiant HubISoccer', pr.hubisoccer_id], ['Téléphone', pr.telephone], ['E-mail du compte', pr.email], ['Pays / ville', [pr.pays, pr.ville].filter(Boolean).join(' · ')], ['Inscrit le', pr.inscrit_le ? jour(pr.inscrit_le) : '']]
            .filter(function (c) { return c[1] !== null && c[1] !== undefined && String(c[1]).trim() !== ''; });
        var liens = reseaux(o);
        return '<div class="og-bloc"><div class="og-id-tete"><span class="og-ini">' + (av ? '<img alt="" src="' + esc(av) + '">' : esc(initiales(pr.nom))) + '</span>' +
            '<div><h2>' + esc(pr.nom || 'Organisateur') + '</h2><small>' + esc(o.organisation_name || 'Organisateur de tournoi') + '</small></div></div>' +
            (champs.length ? '<dl class="og-infos">' + champs.map(function (c) { return '<div><dt>' + esc(c[0]) + '</dt><dd>' + esc(c[1]) + '</dd></div>'; }).join('') + '</dl>' : '<p class="og-sig-note">Aucune information d\'organisation renseignée.</p>') +
            (liens.length ? '<h2 style="margin-top:6px"><i class="fas fa-share-nodes"></i> Réseaux et contacts</h2><div class="og-reseaux">' + liens.map(function (l) {
                return '<a class="og-reseau" target="_blank" rel="noopener noreferrer" href="' + esc(l[2]) + '"><i class="fa' + (l[3] ? 'b' : 's') + ' ' + esc(l[0]) + '"></i> ' + esc(l[1]) + '</a>';
            }).join('') + '</div>' : '<p class="og-sig-note">Aucun réseau social ni contact public renseigné.</p>') + '</div>';
    }

    function blocSignature() {
        var s = d.signature || { etat: 'absente' };
        var etat = s.etat === 'signee' ? '<span class="pt-badge ok">Signée le ' + esc(jour(s.signe_le)) + '</span>'
            : s.etat === 'effacee' ? '<span class="pt-badge bad">À refaire</span>' : '<span class="pt-badge att">Pas encore signée</span>';
        var vue = s.etat === 'signee' && /^data:image\/png;base64,/.test(s.image || '') ? '<img alt="Signature de l\'organisateur" src="' + esc(s.image) + '">'
            : '<span>' + (s.etat === 'effacee' ? 'Signature effacée' + (s.efface_motif ? ' — ' + esc(s.efface_motif) : '') : 'L\'organisateur n\'a pas encore signé.') + '</span>';
        return '<div class="og-bloc"><h2><i class="fas fa-signature"></i> Signature d\'organisateur ' + etat + '</h2>' +
            '<div class="og-sig-vue">' + vue + '</div>' +
            '<p class="og-sig-note">Cette signature figure sur les cartes de ses tournois. Si elle est illisible, effacez-la : l\'organisateur est prévenu et doit signer à nouveau. Il ne reste alors que votre signature, celle de la plateforme.</p>' +
            (s.etat === 'signee' ? '<div class="og-actions" style="margin-top:10px"><button type="button" class="pt-btn danger" id="effacerSig"><i class="fas fa-eraser"></i> Effacer, demander de refaire</button></div>' : '') + '</div>';
    }

    function ongletTournois() {
        var l = d.tournois || [];
        if (!l.length) return '<div class="pt-vide">Cet organisateur n\'a encore créé aucun tournoi.</div>';
        return '<div class="og-tournois">' + l.map(function (t) {
            var lg = urlSure(t.logo), st = STATUT_TOURNOI[t.statut] || [t.statut || '—', 'no'];
            return '<div class="og-tournoi"><div class="og-tournoi-tete"><span class="og-ini">' + (lg ? '<img alt="" src="' + esc(lg) + '">' : esc(initiales(t.nom))) + '</span>' +
                '<div><h3>' + esc(t.nom) + '</h3><small>' + esc(jour(t.debut)) + ' → ' + esc(jour(t.fin)) + (t.lieu ? ' · ' + esc(t.lieu) : '') + '</small></div></div>' +
                '<div class="og-puces">' + badge(st) + '<span class="og-puce"><i class="fas fa-tag"></i> ' + (Number(t.prix) > 0 ? esc(montant(t.prix, t.devise)) : 'Gratuit') + '</span></div>' +
                '<div class="og-stats"><div><b>' + t.equipes + '</b><span>Équipes</span></div><div><b>' + t.inscrits + '</b><span>Inscrits</span></div><div><b>' + esc(montant(t.encaisse, t.devise)) + '</b><span>Encaissé</span></div></div>' +
                '<div class="og-puces"><span class="og-puce moy-titre"><i class="fas fa-credit-card"></i> Paiements :</span>' +
                  ((t.moyens || []).length ? t.moyens.map(function (k) { return '<span class="og-puce og-moy">' + esc(nomMoyen(k)) + '</span>'; }).join('') : '<span class="og-puce att og-moy">aucun moyen activé</span>') + '</div>' +
                '<div class="og-puces">' + (t.a_traiter ? '<span class="og-puce att"><i class="fas fa-receipt"></i> ' + t.a_traiter + ' à traiter</span>' : '') +
                  (t.cartes_a_valider ? '<span class="og-puce att"><i class="fas fa-id-card"></i> ' + t.cartes_a_valider + ' carte(s) à valider</span>' : '') + '</div>' +
                '<div class="og-actions"><button type="button" class="pt-btn" data-voir="paiements" data-t="' + t.id + '"><i class="fas fa-receipt"></i> Paiements</button>' +
                '<button type="button" class="pt-btn" data-voir="cartes" data-t="' + t.id + '"><i class="fas fa-id-card"></i> Cartes (' + t.cartes_total + ')</button>' +
                '<a class="pt-btn" href="../contrats-paiements/admin-gt-paiements.html?organisateur=' + encodeURIComponent(uid) + '&tournoi=' + t.id + '"><i class="fas fa-file-contract"></i> Contrats</a></div></div>';
        }).join('') + '</div>';
    }

    function optionsTournois() {
        return '<select class="og-select" id="filtreTournoi" aria-label="Filtrer par tournoi"><option value="">Tous ses tournois</option>' +
            (d.tournois || []).map(function (t) { return '<option value="' + t.id + '"' + (String(filtre) === String(t.id) ? ' selected' : '') + '>' + esc(t.nom) + '</option>'; }).join('') + '</select>';
    }
    function ongletPaiements() {
        var l = (d.paiements || []).filter(function (p) { return !filtre || String(p.tournoi_id) === String(filtre); });
        return '<div class="og-barre">' + optionsTournois() + '<a class="pt-btn" href="../contrats-paiements/admin-gt-paiements.html?organisateur=' + encodeURIComponent(uid) + (filtre ? '&tournoi=' + encodeURIComponent(filtre) : '') + '&onglet=demandes"><i class="fas fa-up-right-from-square"></i> Traiter les demandes</a></div>' +
            (l.length ? '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>Date</th><th>Tournoi</th><th>Payeur</th><th>Moyen</th><th>Montant</th><th>Statut</th></tr></thead><tbody>' +
            l.map(function (p) { var t = tournoi(p.tournoi_id); return '<tr><td>' + esc(jour(p.cree_le)) + '</td><td>' + esc(t ? t.nom : '—') + '</td><td>' + esc(p.payeur || '—') + '</td><td>' + esc(nomMoyen(p.moyen)) + '</td><td>' + esc(montant(p.montant, p.devise)) + '</td><td>' + badge(STATUT_PAIE[p.statut] || [p.statut || '—', 'no']) + '</td></tr>'; }).join('') +
            '</tbody></table></div>' : '<div class="pt-vide">Aucun paiement pour cette sélection.</div>');
    }
    function ongletCartes() {
        var l = (d.cartes || []).filter(function (c) { return !filtre || String(c.tournoi_id) === String(filtre); });
        return '<div class="og-barre">' + optionsTournois() + '</div>' +
            (l.length ? '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>Titulaire</th><th>Tournoi</th><th>N° de carte</th><th>Demandée le</th><th>Statut</th><th></th></tr></thead><tbody>' +
            l.map(function (c) { var t = tournoi(c.tournoi_id), att = c.statut === 'en_attente' || c.statut === 'president';
                return '<tr><td>' + esc(c.nom || '—') + '</td><td>' + esc(t ? t.nom : '—') + '</td><td>' + esc(c.numero || '') + '</td><td>' + esc(jour(c.cree_le)) + '</td><td>' + badge(STATUT_CARTE[c.statut] || [c.statut || '—', 'no']) + '</td>' +
                    '<td><button type="button" class="pt-btn ' + (att ? 'plein' : '') + '" data-carte="' + c.id + '">' + (att ? '<i class="fas fa-pen-nib"></i> Examiner' : '<i class="fas fa-eye"></i> Voir') + '</button></td></tr>'; }).join('') +
            '</tbody></table></div>' : '<div class="pt-vide">Aucune carte demandée pour cette sélection. Les cartes apparaissent ici quand le membre choisit le tournoi dans sa demande.</div>');
    }
    function ongletContrats() {
        var l = d.accords || [];
        return '<div class="og-barre"><a class="pt-btn" href="../contrats-paiements/admin-gt-paiements.html?organisateur=' + encodeURIComponent(uid) + '&onglet=accords"><i class="fas fa-up-right-from-square"></i> Gérer les accords</a></div>' +
            (l.length ? '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>Portée</th><th>Type</th><th>Commission</th><th>Frais</th><th>Référence</th><th>Signé le</th><th>État</th></tr></thead><tbody>' +
            l.map(function (a) { var t = a.tournoi_id ? tournoi(a.tournoi_id) : null;
                return '<tr><td>' + esc(a.tournoi_id ? (t ? t.nom : 'Tournoi n° ' + a.tournoi_id) : 'Tous ses tournois') + '</td><td>' + esc(a.type || '—') + '</td><td>' + esc(a.commission != null ? a.commission + ' %' : '—') + '</td><td>' + esc(a.frais != null ? montant(a.frais, a.devise) : '—') + '</td><td>' + esc(a.reference || '—') + '</td><td>' + esc(jour(a.signe_le)) + '</td><td>' + badge(a.actif ? ['Actif', 'ok'] : ['Inactif', 'no']) + '</td></tr>'; }).join('') +
            '</tbody></table></div>' : '<div class="pt-vide">Aucun accord enregistré pour cet organisateur : le taux par défaut de la plateforme s\'applique.</div>');
    }

    function aTraiterPaie() { return (d.paiements || []).filter(function (p) { return p.statut === 'pending' || p.statut === 'proof'; }).length; }
    function aTraiterCartes() { return (d.cartes || []).filter(function (c) { return c.statut === 'en_attente' || c.statut === 'president'; }).length; }

    function dessiner() {
        var pr = d.profil || {};
        var defs = [['tournois', 'fa-trophy', 'Tournois', (d.tournois || []).length, 0], ['paiements', 'fa-receipt', 'Paiements', aTraiterPaie(), 1], ['cartes', 'fa-id-card', 'Cartes', aTraiterCartes(), 1], ['contrats', 'fa-file-contract', 'Contrats', (d.accords || []).length, 0]];
        var contenu = onglet === 'paiements' ? ongletPaiements() : onglet === 'cartes' ? ongletCartes() : onglet === 'contrats' ? ongletContrats() : ongletTournois();
        $('page').innerHTML =
            '<div class="pt-bar"><span class="pt-who"><i class="fas fa-user-shield"></i> ' + esc(acces.nom || acces.identifiant || 'Administrateur') + '</span>' +
              '<a class="pt-btn" href="admin-gt-organisateurs.html"><i class="fas fa-arrow-left"></i> Organisateurs</a>' +
              '<button class="pt-btn danger" id="sortir"><i class="fas fa-sign-out-alt"></i> Déconnexion</button></div>' +
            '<div class="pt-container og-large">' +
              '<div class="og-fil"><a href="../administration-gt.html">Rubriques</a> <i class="fas fa-chevron-right"></i> <a href="admin-gt-organisateurs.html">Organisateurs</a> <i class="fas fa-chevron-right"></i> <span>' + esc(pr.nom || 'Dossier') + '</span></div>' +
              '<div class="og-identite">' + blocIdentite() + blocSignature() + '</div>' +
              '<div class="og-onglets" role="tablist">' + defs.map(function (o) {
                  return '<button type="button" class="og-onglet' + (onglet === o[0] ? ' actif' : '') + '" role="tab" data-o="' + o[0] + '"><i class="fas ' + o[1] + '"></i> ' + o[2] + ' ' + (o[4] ? (o[3] ? '<b>' + o[3] + ' à traiter</b>' : '') : '<b style="background:var(--primary-xlight);color:var(--primary)">' + o[3] + '</b>') + '</button>'; }).join('') + '</div>' +
              '<div id="contenu">' + contenu + '</div>' +
            '</div>';
        $('sortir').addEventListener('click', function () { P.deconnexion('TOURN_ADMIN'); });
        [].forEach.call(document.querySelectorAll('.og-onglet'), function (b) { b.addEventListener('click', function () { onglet = b.getAttribute('data-o'); if (onglet === 'tournois' || onglet === 'contrats') filtre = ''; dessiner(); }); });
        var f = $('filtreTournoi'); if (f) f.addEventListener('change', function () { filtre = f.value; dessiner(); });
        [].forEach.call(document.querySelectorAll('[data-voir]'), function (b) { b.addEventListener('click', function () { onglet = b.getAttribute('data-voir'); filtre = b.getAttribute('data-t'); dessiner(); window.scrollTo({ top: 0, behavior: 'smooth' }); }); });
        [].forEach.call(document.querySelectorAll('[data-carte]'), function (b) { b.addEventListener('click', function () { examiner(b.getAttribute('data-carte')); }); });
        var e = $('effacerSig'); if (e) e.addEventListener('click', effacerSignature);
    }

    function examiner(id) {
        Promise.resolve(sb.from('supabaseAuthPrive_gt_cartes').select('*').eq('id', id).maybeSingle()).then(function (r) {
            if (!r || r.error || !r.data) { toast('Carte introuvable.', 'err'); return; }
            window.HubiCartesAdmin.valider({ sb: sb, type: 'carte', item: r.data, plateforme: acces.spaces.indexOf('ADMIN') >= 0, done: function () { charger(); } });
        });
    }
    function effacerSignature() {
        window.HubiCartesAdmin.demanderMotif({ titre: 'Effacer la signature de l\'organisateur', message: 'Il sera prévenu et devra signer à nouveau. Les cartes de ses tournois attendront sa nouvelle signature.', libelle: 'Que doit-il corriger ? (il le verra)', bouton: 'Effacer la signature' }).then(function (motif) {
            if (!motif) return;
            return Promise.resolve(sb.rpc('admin_organisateur_signature_effacer', { p_auth_uuid: uid, p_motif: motif })).then(function (r) {
                if (r.error) { toast(r.error.message || 'Effacement impossible.', 'err'); return; }
                toast('Signature effacée : l\'organisateur a été prévenu.', 'ok'); charger();
            });
        });
    }

    function charger() {
        return Promise.resolve(sb.rpc('admin_gt_organisateur_dossier', { p_auth_uuid: uid })).then(function (r) {
            if (r.error || !r.data) { $('page').innerHTML = '<div class="pt-container"><div class="pt-vide">Dossier introuvable' + (r.error ? ' : ' + esc(r.error.message) : '') + '. <a href="admin-gt-organisateurs.html" style="color:var(--primary);font-weight:700">Retour à la liste</a></div></div>'; return; }
            d = r.data; dessiner();
        });
    }

    if (!/^[0-9a-f-]{8,40}$/i.test(uid) && !/^[A-Za-z0-9_-]{3,60}$/.test(uid)) { document.getElementById('page').innerHTML = '<div class="pt-container"><div class="pt-vide">Organisateur inconnu. <a href="admin-gt-organisateurs.html" style="color:var(--primary);font-weight:700">Voir la liste</a></div></div>'; return; }
    P.garde('TOURN_ADMIN').then(function (a) { acces = a; return charger(); }).catch(function (err) { toast('Erreur : ' + String(err && err.message || err), 'err'); });
})();

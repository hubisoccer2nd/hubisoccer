/* ============================================================
   HubISoccer — fenêtres de dialogue dans la page
   Remplacent confirm(), prompt() et alert() du navigateur, que de
   nombreux navigateurs mobiles bloquent ou referment d'office
   (navigateur intégré d'une application, mode application installé,
   « ne plus afficher de boîtes de dialogue ») : le bouton semblait
   alors ne rien faire. Ici, tout se passe dans la page.

     await hubiConfirmer('Supprimer ce message ?')      → true | false
     await hubiDemander('Motif du refus :', 'valeur')   → texte (peut être vide) | null si annulé
     hubiMessage('Article ajouté')                      → petit message qui disparaît seul

   Aucune dépendance : la feuille de style est posée par le script.
   Le texte est toujours inséré comme TEXTE (jamais comme HTML).
   ============================================================ */
(function () {
    'use strict';
    if (window.hubiConfirmer) return;

    var CSS = [
        '.hubi-dlg-voile{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,10,35,.55);font-family:"Poppins",system-ui,-apple-system,"Segoe UI",sans-serif}',
        '.hubi-dlg-boite{width:100%;max-width:440px;max-height:90vh;overflow-y:auto;padding:22px 20px 18px;border-radius:22px;background:#fff;color:#1a1a2e;box-shadow:0 18px 50px rgba(30,6,55,.35);box-sizing:border-box}',
        '.hubi-dlg-boite h3{margin:0 0 8px;font-size:17px;font-weight:800;color:#551B8C;line-height:1.3}',
        '.hubi-dlg-msg{margin:0 0 14px;font-size:14px;line-height:1.55;color:#3d3d4e;white-space:pre-line;overflow-wrap:anywhere}',
        '.hubi-dlg-champ{display:block;width:100%;box-sizing:border-box;min-height:46px;padding:10px 14px;border:2px solid #DAD4E6;border-radius:14px;font-family:inherit;font-size:15px;color:#1a1a2e;outline:none;background:#fff}',
        'textarea.hubi-dlg-champ{min-height:96px;resize:vertical;line-height:1.45}',
        '.hubi-dlg-champ:focus{border-color:#551B8C}',
        '.hubi-dlg-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:16px;flex-wrap:wrap}',
        '.hubi-dlg-actions button{min-height:44px;padding:0 20px;border:0;border-radius:9999px;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer}',
        '.hubi-dlg-annuler{background:#efeaf6;color:#551B8C}',
        '.hubi-dlg-ok{background:#551B8C;color:#fff}',
        '.hubi-dlg-ok.danger{background:#dc3545}',
        '.hubi-dlg-actions button:focus-visible{outline:3px solid #FFCC00;outline-offset:2px}',
        '@media (max-width:520px){.hubi-dlg-voile{align-items:flex-end;padding:0}.hubi-dlg-boite{max-width:none;border-radius:22px 22px 0 0;padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))}.hubi-dlg-actions button{flex:1}}',
        '.hubi-toasts{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:100001;display:flex;flex-direction:column;gap:8px;width:calc(100% - 28px);max-width:420px;pointer-events:none;font-family:"Poppins",system-ui,-apple-system,"Segoe UI",sans-serif}',
        '.hubi-toast{pointer-events:auto;padding:12px 16px;border-radius:14px;background:#fff;color:#1a1a2e;font-size:14px;line-height:1.45;box-shadow:0 8px 26px rgba(30,6,55,.28);border-left:5px solid #551B8C;cursor:pointer;white-space:pre-line;overflow-wrap:anywhere}',
        '.hubi-toast.success{border-left-color:#28a745}',
        '.hubi-toast.error{border-left-color:#dc3545}',
        '.hubi-toast.warning{border-left-color:#FFCC00}'
    ].join('\n');

    function poserStyle() {
        if (document.getElementById('hubi-dlg-css')) return;
        var s = document.createElement('style');
        s.id = 'hubi-dlg-css';
        s.textContent = CSS;
        (document.head || document.documentElement).appendChild(s);
    }

    // Une seule fenêtre à la fois : les suivantes attendent leur tour.
    var file = Promise.resolve();
    function enfiler(fabrique) {
        var p = file.then(fabrique);
        file = p.then(function () {}, function () {});
        return p;
    }

    function dialogue(opts) {
        return new Promise(function (resolve) {
            poserStyle();
            var precedent = document.activeElement;
            var voile = document.createElement('div');
            voile.className = 'hubi-dlg-voile';
            var boite = document.createElement('div');
            boite.className = 'hubi-dlg-boite';
            boite.setAttribute('role', 'dialog');
            boite.setAttribute('aria-modal', 'true');
            var titre = document.createElement('h3');
            titre.textContent = opts.titre;
            titre.id = 'hubiDlgTitre' + Date.now();
            boite.setAttribute('aria-labelledby', titre.id);
            boite.appendChild(titre);
            if (opts.message) {
                var msg = document.createElement('p');
                msg.className = 'hubi-dlg-msg';
                msg.textContent = opts.message;
                boite.appendChild(msg);
            }
            var champ = null;
            if (opts.champ) {
                champ = document.createElement(opts.champ.multiligne ? 'textarea' : 'input');
                if (!opts.champ.multiligne) {
                    champ.type = 'text';
                    if (opts.champ.inputmode) champ.setAttribute('inputmode', opts.champ.inputmode);
                    champ.autocomplete = 'off';
                } else {
                    champ.rows = 3;
                }
                champ.className = 'hubi-dlg-champ';
                champ.value = opts.champ.valeur == null ? '' : String(opts.champ.valeur);
                champ.setAttribute('aria-label', opts.titre);
                boite.appendChild(champ);
            }
            var actions = document.createElement('div');
            actions.className = 'hubi-dlg-actions';
            var annuler = document.createElement('button');
            annuler.type = 'button';
            annuler.className = 'hubi-dlg-annuler';
            annuler.textContent = 'Annuler';
            var ok = document.createElement('button');
            ok.type = 'button';
            ok.className = 'hubi-dlg-ok' + (opts.danger ? ' danger' : '');
            ok.textContent = opts.ok;
            actions.appendChild(annuler);
            actions.appendChild(ok);
            boite.appendChild(actions);
            voile.appendChild(boite);
            document.body.appendChild(voile);

            var fini = false;
            function fermer(valeur) {
                if (fini) return;
                fini = true;
                document.removeEventListener('keydown', touche, true);
                if (voile.parentNode) voile.parentNode.removeChild(voile);
                if (precedent && precedent.focus) { try { precedent.focus(); } catch (e) { /* ignore */ } }
                resolve(valeur);
            }
            var annule = champ ? null : false;
            function valider() { fermer(champ ? champ.value : true); }
            function touche(ev) {
                if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fermer(annule); return; }
                if (ev.key === 'Enter' && (!champ || (champ.tagName === 'INPUT' && document.activeElement === champ) || ev.ctrlKey || ev.metaKey)) {
                    ev.preventDefault(); ev.stopPropagation(); valider(); return;
                }
                if (ev.key === 'Tab') {
                    var f = boite.querySelectorAll('input,textarea,button');
                    if (!f.length) return;
                    var premier = f[0], dernier = f[f.length - 1];
                    if (ev.shiftKey && document.activeElement === premier) { ev.preventDefault(); dernier.focus(); }
                    else if (!ev.shiftKey && document.activeElement === dernier) { ev.preventDefault(); premier.focus(); }
                }
            }
            document.addEventListener('keydown', touche, true);
            voile.addEventListener('mousedown', function (ev) { if (ev.target === voile) fermer(annule); });
            annuler.addEventListener('click', function () { fermer(annule); });
            ok.addEventListener('click', valider);
            var cible = champ || ok;
            try { cible.focus(); if (champ && champ.select) champ.select(); } catch (e) { /* ignore */ }
        });
    }

    window.hubiConfirmer = function (message, opts) {
        opts = opts || {};
        var texte = String(message == null ? '' : message);
        var danger = opts.danger !== undefined ? !!opts.danger : /supprim|bloquer|irr[ée]versible|d[ée]finitiv|d[ée]sactiver|(^|[^a-zéè])archiver/i.test(texte);
        return enfiler(function () {
            return dialogue({
                titre: opts.titre || (/supprim/i.test(texte) ? 'Supprimer ?' : 'Confirmation'),
                message: texte,
                ok: opts.ok || (/supprim/i.test(texte) ? 'Supprimer' : 'Confirmer'),
                danger: danger
            });
        });
    };

    // Second argument : valeur par défaut (comme prompt) ou objet d'options { valeur, titre, ok, multiligne, inputmode }.
    window.hubiDemander = function (message, valeurOuOptions) {
        var o = (valeurOuOptions && typeof valeurOuOptions === 'object') ? valeurOuOptions : { valeur: valeurOuOptions };
        var texte = String(message == null ? '' : message);
        var multiligne = o.multiligne !== undefined ? !!o.multiligne : /commentaire|motif|note\b/i.test(texte);
        return enfiler(function () {
            return dialogue({
                titre: o.titre || 'Saisie',
                message: texte,
                ok: o.ok || 'Valider',
                champ: { valeur: o.valeur, multiligne: multiligne, inputmode: o.inputmode }
            });
        });
    };

    window.hubiMessage = function (message, type) {
        poserStyle();
        var texte = String(message == null ? '' : message);
        var t = type || (/^(erreur|[ée]chec|impossible|refus)/i.test(texte) ? 'error'
            : /(ajout|modifi|supprim|enregistr|envoy|valid|bloqu|approuv|refus|cr[ée][ée]|copi|mis [àa] jour)/i.test(texte) ? 'success' : 'info');
        var zone = document.getElementById('hubi-toasts');
        if (!zone) {
            zone = document.createElement('div');
            zone.id = 'hubi-toasts';
            zone.className = 'hubi-toasts';
            zone.setAttribute('aria-live', 'polite');
            document.body.appendChild(zone);
        }
        var el = document.createElement('div');
        el.className = 'hubi-toast ' + t;
        el.textContent = texte;
        el.setAttribute('role', t === 'error' ? 'alert' : 'status');
        zone.appendChild(el);
        var retirer = function () { if (el.parentNode) el.parentNode.removeChild(el); };
        el.addEventListener('click', retirer);
        setTimeout(retirer, t === 'error' ? 9000 : 5500);
    };
})();

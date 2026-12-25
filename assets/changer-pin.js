/* ============================================================
   HubISoccer — changer-pin.js
   Fenêtre « Changer le PIN » du HubIS Wallet (même fenêtre pour tous les espaces).

   Le serveur vérifie l'ancien PIN (5 erreurs = blocage de 15 minutes),
   enregistre le nouveau (6 chiffres) et prévient le membre par notification.
   Aucune boîte de dialogue du navigateur : tout se passe dans la page.

   Utilisation :  HubiPin.ouvrir(supabaseClient)
   ============================================================ */
(function (global) {
    'use strict';
    if (global.HubiPin) return;

    var CSS = [
        '.hpc-voile{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,10,35,.55);font-family:"Poppins",system-ui,-apple-system,"Segoe UI",sans-serif}',
        '.hpc-boite{width:100%;max-width:440px;max-height:92vh;overflow-y:auto;padding:22px 20px 18px;border-radius:22px;background:#fff;color:#1a1a2e;box-shadow:0 18px 50px rgba(30,6,55,.35);box-sizing:border-box}',
        '.hpc-boite h3{margin:0 0 4px;font-size:18px;font-weight:800;color:#551B8C;line-height:1.3}',
        '.hpc-sous{margin:0 0 14px;font-size:13px;line-height:1.5;color:#5a5a6e}',
        '.hpc-groupe{margin:0 0 14px}',
        '.hpc-groupe label{display:block;margin:0 0 6px;font-size:13px;font-weight:600;color:#3d3d4e}',
        '.hpc-ligne{display:flex;align-items:center;justify-content:center;gap:6px}',
        '.hpc-case{width:42px;height:48px;box-sizing:border-box;padding:0;border:2px solid #DAD4E6;border-radius:10px;background:#fff;color:#1a1a2e;font-family:inherit;font-size:20px;font-weight:700;text-align:center;outline:none;-webkit-appearance:none;appearance:none}',
        '.hpc-case:focus{border-color:#551B8C}',
        '.hpc-case.plein{border-color:#551B8C;background:#f6f1fb}',
        '.hpc-case.err{border-color:#dc3545;background:#fdf0f1}',
        '.hpc-sep{color:#9a94ab;font-weight:700}',
        '.hpc-msg{min-height:20px;margin:2px 0 0;font-size:13px;line-height:1.45;color:#b02a37;font-weight:600}',
        '.hpc-msg:empty{display:none}',
        '.hpc-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:14px;flex-wrap:wrap}',
        '.hpc-actions button{min-height:44px;padding:0 20px;border:0;border-radius:9999px;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer}',
        '.hpc-annuler{background:#efeaf6;color:#551B8C}',
        '.hpc-ok{background:#551B8C;color:#fff}',
        '.hpc-actions button[disabled]{opacity:.6;cursor:default}',
        '.hpc-actions button:focus-visible{outline:3px solid #FFCC00;outline-offset:2px}',
        '@media (max-width:520px){.hpc-voile{align-items:flex-end;padding:0}.hpc-boite{max-width:none;border-radius:22px 22px 0 0;padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))}.hpc-actions button{flex:1}.hpc-case{width:40px;height:46px}}',
        '@media (max-width:360px){.hpc-case{width:35px;height:42px;font-size:18px}.hpc-ligne{gap:4px}}'
    ].join('\n');

    var GROUPES = [
        { cle: 'ancien', titre: 'Ancien PIN' },
        { cle: 'nouveau', titre: 'Nouveau PIN (6 chiffres)' },
        { cle: 'confirme', titre: 'Confirmer le nouveau PIN' }
    ];

    var voile = null;

    function el(tag, cls, txt) {
        var e = document.createElement(tag);
        if (cls) e.className = cls;
        if (txt !== undefined) e.textContent = txt;
        return e;
    }

    function poserStyle() {
        if (document.getElementById('hpc-style')) return;
        var s = document.createElement('style');
        s.id = 'hpc-style';
        s.textContent = CSS;
        document.head.appendChild(s);
    }

    function prevenir(texte, type) {
        if (typeof global.showToast === 'function') { global.showToast(texte, type || 'info'); return; }
        if (typeof global.hubiMessage === 'function') { global.hubiMessage(texte, type); }
    }

    function valeur(cases) {
        return cases.map(function (c) { return c.value; }).join('');
    }

    function fermer() {
        if (!voile) return;
        document.removeEventListener('keydown', surTouche, true);
        if (voile.parentNode) voile.parentNode.removeChild(voile);
        voile = null;
    }

    function surTouche(e) {
        if (e.key === 'Escape') { e.stopPropagation(); fermer(); }
    }

    function brancherCases(cases) {
        cases.forEach(function (c, i) {
            c.addEventListener('input', function () {
                var v = (c.value || '').replace(/\D/g, '');
                if (v.length > 1) {
                    // plusieurs chiffres d'un coup (collage, saisie automatique) : on répartit
                    for (var k = 0; k < v.length && i + k < cases.length; k++) {
                        cases[i + k].value = v.charAt(k);
                        cases[i + k].classList.add('plein');
                    }
                    var fin = Math.min(i + v.length, cases.length - 1);
                    cases[fin].focus();
                    return;
                }
                c.value = v;
                c.classList.toggle('plein', v !== '');
                if (v && i < cases.length - 1) cases[i + 1].focus();
            });
            c.addEventListener('keydown', function (e) {
                if (e.key === 'Backspace' && !c.value && i > 0) {
                    cases[i - 1].value = '';
                    cases[i - 1].classList.remove('plein');
                    cases[i - 1].focus();
                    e.preventDefault();
                } else if (e.key === 'ArrowLeft' && i > 0) {
                    cases[i - 1].focus(); e.preventDefault();
                } else if (e.key === 'ArrowRight' && i < cases.length - 1) {
                    cases[i + 1].focus(); e.preventDefault();
                }
            });
            c.addEventListener('focus', function () { try { c.select(); } catch (x) { /* rien */ } });
        });
    }

    function ouvrir(client) {
        if (voile) return;
        poserStyle();

        voile = el('div', 'hpc-voile');
        voile.setAttribute('role', 'dialog');
        voile.setAttribute('aria-modal', 'true');
        voile.setAttribute('aria-labelledby', 'hpcTitre');
        voile.id = 'hubiPinModal';
        var boite = el('div', 'hpc-boite');
        var titre = el('h3', '', 'Changer le PIN');
        titre.id = 'hpcTitre';
        boite.appendChild(titre);
        boite.appendChild(el('p', 'hpc-sous', 'Saisissez votre PIN actuel, puis choisissez un nouveau code de 6 chiffres. Ne le partagez avec personne.'));

        var champs = {};
        GROUPES.forEach(function (g) {
            var bloc = el('div', 'hpc-groupe');
            var lab = el('label', '', g.titre);
            bloc.appendChild(lab);
            var ligne = el('div', 'hpc-ligne');
            ligne.setAttribute('data-hpc', g.cle);
            var cases = [];
            for (var i = 0; i < 6; i++) {
                if (i === 3) ligne.appendChild(el('span', 'hpc-sep', '—'));
                var c = el('input', 'hpc-case');
                c.type = 'password';
                c.maxLength = 6;
                c.setAttribute('inputmode', 'numeric');
                c.setAttribute('autocomplete', 'off');
                c.setAttribute('aria-label', g.titre + ', chiffre ' + (i + 1));
                cases.push(c);
                ligne.appendChild(c);
            }
            brancherCases(cases);
            champs[g.cle] = cases;
            bloc.appendChild(ligne);
            boite.appendChild(bloc);
        });

        var msg = el('p', 'hpc-msg');
        msg.setAttribute('role', 'alert');
        boite.appendChild(msg);

        var actions = el('div', 'hpc-actions');
        var bAnnuler = el('button', 'hpc-annuler', 'Annuler');
        bAnnuler.type = 'button';
        var bOk = el('button', 'hpc-ok', 'Enregistrer');
        bOk.type = 'button';
        actions.appendChild(bAnnuler);
        actions.appendChild(bOk);
        boite.appendChild(actions);
        voile.appendChild(boite);

        function erreur(texte, cle) {
            msg.textContent = texte || '';
            if (cle) {
                champs[cle].forEach(function (c) { c.classList.add('err'); });
                setTimeout(function () { champs[cle].forEach(function (c) { c.classList.remove('err'); }); }, 700);
                champs[cle][0].focus();
            }
        }

        function vider(cle) {
            champs[cle].forEach(function (c) { c.value = ''; c.classList.remove('plein'); });
        }

        async function enregistrer() {
            msg.textContent = '';
            var a = valeur(champs.ancien), n = valeur(champs.nouveau), k = valeur(champs.confirme);
            if (!/^\d{6}$/.test(a)) { erreur('Saisissez votre PIN actuel (6 chiffres).', 'ancien'); return; }
            if (!/^\d{6}$/.test(n)) { erreur('Le nouveau PIN doit contenir exactement 6 chiffres.', 'nouveau'); return; }
            if (n === a) { erreur('Le nouveau PIN doit être différent de l\'ancien.', 'nouveau'); return; }
            if (k !== n) { erreur('La confirmation ne correspond pas au nouveau PIN.', 'confirme'); return; }
            bOk.disabled = true; bAnnuler.disabled = true;
            bOk.textContent = 'Enregistrement…';
            try {
                var rep = await client.rpc('wallet_pin_changer', { p_ancien: a, p_nouveau: n });
                if (rep.error) { erreur(rep.error.message || 'Changement impossible pour le moment.'); return; }
                var d = rep.data;
                if (!d || d.ok !== true) {
                    var enCause = (d && d.code === 'PIN_INVALID') ? 'ancien' : null;
                    erreur((d && d.message) || 'Changement impossible pour le moment.', enCause);
                    if (enCause) vider('ancien');
                    return;
                }
                fermer();
                prevenir('Votre PIN a été modifié', 'success');
            } catch (e) {
                erreur('Connexion impossible. Vérifiez votre réseau et réessayez.');
            } finally {
                if (voile) { bOk.disabled = false; bAnnuler.disabled = false; bOk.textContent = 'Enregistrer'; }
            }
        }

        bAnnuler.addEventListener('click', fermer);
        bOk.addEventListener('click', enregistrer);
        voile.addEventListener('mousedown', function (e) { if (e.target === voile) fermer(); });
        boite.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); enregistrer(); }
        });
        document.addEventListener('keydown', surTouche, true);
        document.body.appendChild(voile);
        champs.ancien[0].focus();
    }

    global.HubiPin = { ouvrir: ouvrir };
})(window);

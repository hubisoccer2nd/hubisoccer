/* ============================================================
   HubISoccer — garde des pages « administration » déjà dessinées à la main
   (football, tournoi). La page déclare window.__HUB_ESPACE = 'FOOT_ADMIN'
   puis charge portail.js et ce fichier : la personne est vérifiée, redirigée
   vers sa connexion ou vers son propre espace, et une petite barre
   (nom, déconnexion) apparaît en haut de la page.
   ============================================================ */
(function () {
    'use strict';
    var P = window.Portail, esc = P.esc;
    var code = window.__HUB_ESPACE;
    if (!P || !code) { return; }

    var css = document.createElement('style');
    css.textContent =
        '.ptg-bar{position:fixed;top:10px;right:10px;z-index:900;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:flex-end;max-width:calc(100% - 20px);font-family:Poppins,sans-serif}' +
        '.ptg-who{background:#fff;border:1px solid #e8e4f0;border-radius:9999px;padding:6px 14px;font-size:.8rem;font-weight:600;color:#1a1a2e;box-shadow:0 2px 8px rgba(85,27,140,.08)}' +
        '.ptg-who i{color:#551B8C;margin-right:6px}' +
        '.ptg-btn{border:1.5px solid #551B8C;background:#fff;color:#551B8C;border-radius:9999px;padding:6px 14px;font-size:.8rem;font-weight:600;cursor:pointer;font-family:inherit;text-decoration:none}' +
        '.ptg-btn:hover{background:#551B8C;color:#fff}' +
        '.ptg-avis{max-width:1000px;margin:60px auto 0;padding:12px 18px;border-radius:14px;background:rgba(255,204,0,.15);border:1px solid #FFCC00;font-size:.9rem;font-family:Poppins,sans-serif}';
    document.head.appendChild(css);

    P.garde(code).then(function (a) {
        var avis = P.avisLire();
        var barre = document.createElement('div');
        barre.className = 'ptg-bar';
        barre.innerHTML =
            '<span class="ptg-who"><i class="fas fa-user-shield"></i>' + esc(a.nom || a.identifiant || 'Administrateur') + '</span>' +
            '<a class="ptg-btn" href="' + esc(P.urlPortail()) + '"><i class="fas fa-th-large"></i> Tous les espaces</a>' +
            '<button class="ptg-btn" id="ptgSortir"><i class="fas fa-sign-out-alt"></i> Déconnexion</button>';
        document.body.insertBefore(barre, document.body.firstChild);
        document.getElementById('ptgSortir').addEventListener('click', function () { P.deconnexion(code); });
        if (avis) {
            var n = document.createElement('div');
            n.className = 'ptg-avis';
            n.textContent = avis;
            document.body.insertBefore(n, barre.nextSibling);
        }
    }).catch(function (err) { if (window.console) console.error(err); });
})();

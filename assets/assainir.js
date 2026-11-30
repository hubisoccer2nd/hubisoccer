/* ============================================================
   HUBISOCCER — ASSAINISSEMENT DU HTML DE LA BASE
   ------------------------------------------------------------
   Quatorze colonnes de la base contiennent du HTML VOULU : les
   titres de tournoi écrits à la main avec la charte du projet
   (Poppins, #4B0082), les messages rédigés dans un éditeur de
   texte riche, les missions et philosophies des 394 clubs, les
   contrats. Les échapper afficherait « <div style=… » en clair
   sur la page : ce n'est pas la bonne réponse.

   La bonne réponse est d'ASSAINIR : garder ce qui met en forme,
   retirer ce qui exécute.

   POURQUOI PAS L'ANCIENNE VERSION
   -------------------------------
   Le dépôt contenait déjà un sanitizeHtml, dupliqué dans neuf
   fichiers. C'était une LISTE NOIRE :

       html.replace(/<script…<\/script>/gi, '')
           .replace(/ on\w+="[^"]*"/gi, '')
           .replace(/ on\w+='[^']*'/gi, '')

   Elle exige des guillemets autour du gestionnaire. Donc tout
   ceci passait intact :

       <img src=x onerror=alert(1)>        (sans guillemets)
       <svg onload=alert(1)>
       <a href="javascript:alert(1)">      (pas un on*)
       <iframe src="javascript:alert(1)">

   Une liste noire doit prévoir toutes les attaques. Une LISTE
   BLANCHE n'autorise que ce qu'elle connaît : tout le reste
   tombe, y compris ce qui n'a pas encore été inventé. C'est le
   seul sens qui tienne.

   COMMENT
   -------
   On confie l'analyse à DOMParser, qui construit l'arbre SANS
   exécuter quoi que ce soit — ni script, ni onerror, ni
   chargement d'image. On parcourt ensuite cet arbre :

     · une balise hors liste est remplacée par son TEXTE. Ainsi
       <script>alert(1)</script> devient le texte « alert(1) » :
       visible, inoffensif, et on voit qu'il y avait quelque chose.
     · un attribut hors liste est retiré. Aucun on* n'est dans la
       liste, donc tous tombent, avec ou sans guillemets.
     · une adresse dans href ou src doit être http(s), mailto,
       une ancre, une image en data: ou un chemin relatif sans
       deux-points. « javascript: » n'entre dans aucun de ces cas.
     · un style contenant javascript: ou expression() est retiré,
       mais le reste du style est gardé — c'est lui qui porte la
       charte des titres écrits à la main.

   Ce fichier est chargé AVANT le script de la page, et les neuf
   anciennes copies ont été retirées. Une fonction de sécurité
   dupliquée neuf fois, c'est neuf endroits à corriger le jour où
   l'on trouve un trou.
   ============================================================ */
(function () {
    'use strict';

    var BALISES = {
        P:1, BR:1, HR:1, DIV:1, SPAN:1, SECTION:1, ARTICLE:1,
        B:1, STRONG:1, I:1, EM:1, U:1, S:1, SMALL:1, MARK:1,
        SUB:1, SUP:1, CODE:1, PRE:1, BLOCKQUOTE:1, CENTER:1, FONT:1,
        H1:1, H2:1, H3:1, H4:1, H5:1, H6:1,
        UL:1, OL:1, LI:1, DL:1, DT:1, DD:1,
        TABLE:1, THEAD:1, TBODY:1, TFOOT:1, TR:1, TD:1, TH:1, CAPTION:1,
        A:1, IMG:1
    };

    // Ces balises ne sont pas seulement interdites : leur CONTENU
    // doit disparaitre avec elles. Ailleurs on deballe (on garde le
    // texte, on jette la balise), ce qui est juste pour un <marquee>
    // mais laisserait fuir le code d'un <script> en clair.
    var SANS_CONTENU = {
        SCRIPT:1, STYLE:1, IFRAME:1, OBJECT:1, EMBED:1, APPLET:1,
        NOSCRIPT:1, TEMPLATE:1, FRAME:1, FRAMESET:1, BASE:1, LINK:1,
        META:1, TITLE:1, HEAD:1, CANVAS:1, SVG:1, MATH:1,
        FORM:1, INPUT:1, BUTTON:1, SELECT:1, OPTION:1, TEXTAREA:1
    };

    // Attributs permis partout, puis par balise.
    var PARTOUT = { style:1, class:1, align:1, title:1, dir:1 };
    var PAR_BALISE = {
        A:   { href:1, target:1, rel:1 },
        IMG: { src:1, alt:1, width:1, height:1, loading:1 },
        TD:  { colspan:1, rowspan:1 },
        TH:  { colspan:1, rowspan:1, scope:1 },
        FONT:{ color:1, face:1, size:1 },
        TABLE:{ border:1, cellpadding:1, cellspacing:1 }
    };

    function adresseSure(v) {
        var s = String(v || '').trim();
        if (!s) return false;
        return /^https?:\/\//i.test(s)
            || /^mailto:/i.test(s)
            || /^tel:/i.test(s)
            || s.charAt(0) === '#'
            || /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)
            // un chemin relatif ne contient pas de deux-points,
            // donc il ne peut pas porter de schema.
            // « //evil.example.com » n'a pas de schema et passait ce
        // filtre : c'est une adresse RELATIVE AU PROTOCOLE, le
        // navigateur y ajoute https: et part sur un autre domaine.
        || (s.slice(0, 2) !== '//' && /^[A-Za-z0-9_\-.\/]+$/.test(s));
    }

    function nettoyer(noeud, doc) {
        var enfants = [].slice.call(noeud.children);
        for (var i = 0; i < enfants.length; i++) {
            var el = enfants[i];

            if (!BALISES[el.tagName]) {
                // Pour la plupart des balises inconnues, on garde le
                // texte et on jette l'enveloppe : un <marquee> doit
                // laisser son contenu lisible.
                //
                // Mais pour celles-ci, le CONTENU est du code, pas du
                // texte a lire. Mesure du 30/11 : une description
                // contenant <script>window.__xss=1</script> affichait
                // « window.__xss=1 » en clair sous l'article. Rien ne
                // s'executait — DOMParser n'execute pas — mais du
                // code fuyait dans la page.
                if (SANS_CONTENU[el.tagName]) {
                    el.parentNode.removeChild(el);
                    continue;
                }
                el.parentNode.replaceChild(
                    doc.createTextNode(el.textContent || ''), el);
                continue;
            }

            var attrs = [].slice.call(el.attributes);
            for (var j = 0; j < attrs.length; j++) {
                var nom = attrs[j].name.toLowerCase();
                var val = attrs[j].value;
                var permis = PARTOUT[nom]
                    || (PAR_BALISE[el.tagName] && PAR_BALISE[el.tagName][nom]);

                if (!permis) { el.removeAttribute(attrs[j].name); continue; }

                if ((nom === 'href' || nom === 'src') && !adresseSure(val)) {
                    el.removeAttribute(attrs[j].name);
                    continue;
                }
                if (nom === 'style' && /javascript\s*:|expression\s*\(/i.test(val)) {
                    el.removeAttribute(attrs[j].name);
                }
            }

            // Un lien qui s'ouvre ailleurs doit couper l'accès a
            // window.opener, sinon la page ouverte peut rediriger
            // celle d'origine.
            if (el.tagName === 'A' && el.getAttribute('target')) {
                el.setAttribute('rel', 'noopener noreferrer');
            }

            nettoyer(el, doc);
        }
    }

    function sanitizeHtml(html) {
        if (html === null || html === undefined || html === '') return '';
        var texte = String(html);
        // DOMParser n'execute rien : il construit l'arbre, point.
        var doc = new DOMParser().parseFromString(
            '<div id="__racine">' + texte + '</div>', 'text/html');
        var racine = doc.getElementById('__racine');
        if (!racine) return '';
        nettoyer(racine, doc);
        return racine.innerHTML;
    }

    window.sanitizeHtml = sanitizeHtml;
})();

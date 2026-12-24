/* ============================================================
   HubISoccer — signature-confort.js
   Zones de signature plus grandes et plus précises, sur toutes les pages qui en ont une.

   POURQUOI
   - Les cadres étaient petits (150 à 200 px de haut, parfois 110 px dans une fenêtre étroite sur téléphone) : on signait à l'étroit.
   - Le dessin n'était pas calé sur l'affichage : une zone de 600 × 200 points étirée ou réduite à l'écran faisait tomber le trait
     à côté du doigt, et l'image était floue sur les écrans fins.

   CE QUE FAIT CE FICHIER (à charger APRÈS la bibliothèque signature_pad, avant le script de la page)
   1. Il agrandit les cadres : toute la largeur disponible, 230 à 400 px de haut selon l'écran ; les fenêtres de signature
      prennent presque toute la largeur d'un téléphone.
   2. Il cale le dessin sur l'affichage (1 point de dessin = 1 pixel réel de l'écran) : le trait se pose exactement sous le doigt
      ou le stylet, net même sur un écran fin. Un changement de taille (rotation, clavier) conserve le trace.
   3. Il capte tous les points du geste (pas d'échantillonnage) : le trait est plus fidèle, sans « escaliers ».
   4. L'image enregistrée reste légère : plafonnée à 1000 points de large.
   Pour les pages qui dessinent elles-mêmes (sans signature_pad), HubiSignature.ajuster(canvas) fait l'étape 2.
   ============================================================ */
(function () {
    'use strict';
    if (window.HubiSignature) return;

    var CADRES = 'canvas#signatureCanvas, canvas#signatureCanvasModal, canvas.signature-canvas, canvas#rapportSignature, canvas.gto-signature-zone';
    var LARGEUR_MAX_IMAGE = 1000;

    /* ---------- 1. Taille des cadres ---------- */
    function injecterStyle() {
        if (document.getElementById('hubi-signature-confort')) return;
        var s = document.createElement('style');
        s.id = 'hubi-signature-confort';
        s.textContent =
            ':root{--hs-h:clamp(230px,42vh,400px)}' +
            CADRES.split(', ').join(',') + '{display:block!important;box-sizing:border-box!important;width:100%!important;max-width:100%!important;' +
                'height:var(--hs-h)!important;min-height:230px!important;touch-action:none!important;cursor:crosshair;' +
                '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;background:#fff}' +
            '#signatureModal .modal-content,#signatureModal .signature-modal-content,#signatureModal .cv-modal-content{' +
                'width:min(96vw,980px)!important;max-width:none!important}' +
            '@media(max-width:600px){#signatureModal{padding:8px!important}' +
                '#signatureModal .modal-content,#signatureModal .signature-modal-content,#signatureModal .cv-modal-content{padding-left:12px!important;padding-right:12px!important}' +
                '#signatureModal .modal-body,#signatureModal .cv-modal-body,#signatureModal .signature-modal-body{padding-left:12px!important;padding-right:12px!important}' +
                'canvas#signatureCanvas.sig-debord{margin-left:-10px!important;margin-right:-10px!important;width:calc(100% + 20px)!important;max-width:none!important}}';
        (document.head || document.documentElement).appendChild(s);
    }
    injecterStyle();

    /* ---------- 2. Dessin calé sur l'affichage ---------- */
    function densite() { return Math.min(3, Math.max(1, window.devicePixelRatio || 1)); }

    // Règle la résolution du dessin sur la taille affichée. Renvoie la densité utilisée, ou 0 si le cadre n'est pas visible.
    // Le contenu déjà dessiné est conservé (redimensionné) pour une page qui dessine elle-même.
    function ajuster(canvas, options) {
        options = options || {};
        var r = canvas.getBoundingClientRect();
        if (r.width < 20 || r.height < 20) return 0;
        var d = densite(), w = Math.round(r.width * d), h = Math.round(r.height * d);
        if (canvas.width === w && canvas.height === h && canvas.__hsDensite === d) return d;
        var ancien = null;
        if (options.conserver && canvas.width > 1 && canvas.height > 1) {
            ancien = document.createElement('canvas'); ancien.width = canvas.width; ancien.height = canvas.height;
            ancien.getContext('2d').drawImage(canvas, 0, 0);
        }
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(d, d);
        canvas.__hsDensite = d;
        if (ancien) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(ancien, 0, 0, ancien.width, ancien.height, 0, 0, w, h); ctx.restore(); }
        return d;
    }

    function observer(canvas, rappel) {
        var largeur = 0, hauteur = 0;
        function changement() {
            var r = canvas.getBoundingClientRect();
            if (Math.abs(r.width - largeur) < 1 && Math.abs(r.height - hauteur) < 1) return;
            largeur = r.width; hauteur = r.height;
            rappel();
        }
        if (window.ResizeObserver) new ResizeObserver(changement).observe(canvas);
        else window.addEventListener('resize', changement);
    }

    /* ---------- 4. Image enregistrée plafonnée ---------- */
    function exporter(canvas, type, qualite, natif) {
        if (canvas.width <= LARGEUR_MAX_IMAGE) return natif(type, qualite);
        var k = LARGEUR_MAX_IMAGE / canvas.width, t = document.createElement('canvas');
        t.width = LARGEUR_MAX_IMAGE; t.height = Math.max(1, Math.round(canvas.height * k));
        var c = t.getContext('2d');
        c.imageSmoothingQuality = 'high';
        c.drawImage(canvas, 0, 0, t.width, t.height);
        return t.toDataURL(type || 'image/png', qualite);
    }

    /* ---------- 2 + 3 + 4 pour signature_pad ---------- */
    function confort(pad, canvas) {
        if (!canvas.matches || !canvas.matches(CADRES)) return;
        function caler() {
            var r = canvas.getBoundingClientRect();
            if (r.width < 20 || r.height < 20) return;
            var d = densite();
            if (canvas.width === Math.round(r.width * d) && canvas.height === Math.round(r.height * d) && canvas.__hsDensite === d) return;
            var trace = null;
            try { if (!pad.isEmpty()) trace = pad.toData(); } catch (e) { /* on repart d'une page blanche */ }
            ajuster(canvas);
            pad.clear();
            try { if (trace) pad.fromData(trace); } catch (e) { /* le trace ne peut pas être rejoué : page blanche */ }
        }
        caler();
        observer(canvas, caler);
        var natif = pad.toDataURL.bind(pad);
        pad.toDataURL = function (type, qualite) { return exporter(canvas, type, qualite, natif); };
    }

    function envelopper() {
        var Orig = window.SignaturePad;
        if (!Orig || Orig.__hubi) return;
        function SignaturePadConfort(canvas, options) {
            var o = {};
            if (options) for (var k in options) if (Object.prototype.hasOwnProperty.call(options, k)) o[k] = options[k];
            o.throttle = 0; o.minDistance = 0;                // tous les points du geste
            var pad = new Orig(canvas, o);
            confort(pad, canvas);
            return pad;
        }
        SignaturePadConfort.prototype = Orig.prototype;
        SignaturePadConfort.__hubi = true;
        window.SignaturePad = SignaturePadConfort;
    }
    envelopper();

    window.HubiSignature = { ajuster: ajuster, observer: observer, exporter: exporter, densite: densite, cadres: CADRES };
})();

// ============================================================
//  HUBISOCCER — HUB-AVATAR.JS
//  Avatars : jamais d'image cassée.
// ------------------------------------------------------------
//  Un membre sans photo, ou dont la photo a été supprimée, laissait
//  une icône d'image cassée dans les listes (suggestions, abonnés,
//  bloqués, lives...). Ce fichier fournit deux choses :
//
//   1. HubAvatar.src(url, nom) : l'adresse de la photo si elle existe,
//      sinon une pastille aux initiales du membre (image SVG intégrée,
//      donc toujours affichable).
//
//   2. Un filet de sécurité : si une image d'avatar ne se charge pas
//      (adresse vide, fichier supprimé, réseau coupé), elle est
//      remplacée par la même pastille. Les images qui gèrent déjà leur
//      repli (attribut onerror) ou qui sont masquées par la page
//      (style display:none) ne sont pas touchées.
//
//  Chargé par les pages de la communauté et de la messagerie.
// ============================================================
(function () {
    'use strict';
    if (window.HubAvatar) return;

    var DATA = /^data:image\/svg\+xml/i;

    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // « Kossi Adjovi » -> « KA » ; « Académie Étoile » -> « AÉ » ; vide -> ''
    function initialsOf(name) {
        var n = String(name == null ? '' : name).replace(/^@+/, '').trim();
        if (!n) return '';
        var parts = n.split(/\s+/).filter(Boolean);
        var a = Array.from(parts[0])[0] || '';
        var b = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] || '') : '';
        return (a + b).toUpperCase();
    }

    // Pastille SVG : initiales blanches sur le dégradé violet de la charte,
    // ou silhouette de personne quand on ne connaît pas le nom.
    function fallback(name) {
        var t = initialsOf(name);
        var inner = t
            ? "<text x='32' y='42' text-anchor='middle' font-family='Poppins,Arial,sans-serif' font-size='" + (t.length > 1 ? 26 : 30) + "' font-weight='700' fill='#fff'>" + esc(t) + "</text>"
            : "<circle cx='32' cy='24' r='11' fill='#fff' fill-opacity='.9'/><path d='M10 58c2-13 11-20 22-20s20 7 22 20z' fill='#fff' fill-opacity='.9'/>";
        var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>" +
            "<defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#551B8C'/><stop offset='1' stop-color='#7B2FBF'/></linearGradient></defs>" +
            "<rect width='64' height='64' fill='url(#g)'/>" + inner + "</svg>";
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    // À utiliser dans les gabarits : src="${escapeAttr(HubAvatar.src(url, nom))}"
    function src(url, name) {
        var u = (url == null) ? '' : String(url).trim();
        if (u && u !== 'null' && u !== 'undefined') return u;
        return fallback(name);
    }

    // Cherche un nom affiché à côté de l'image (liste d'abonnés, suggestions...).
    function nearbyName(img) {
        var el = img.parentElement, depth = 0;
        while (el && depth < 3) {
            var n = el.querySelector('[class*="name"]');
            if (n && !n.contains(img)) {
                var t = (n.textContent || '').trim();
                if (t) return t.slice(0, 60);
            }
            el = el.parentElement; depth++;
        }
        return '';
    }

    function looksLikeAvatar(img) {
        if (img.getAttribute('data-hub-avatar') === 'off') return false;
        if (img.hasAttribute('onerror')) return false;                 // gère déjà son repli
        if (img.style && img.style.display === 'none') return false;   // masquée par la page (initiales à côté)
        var el = img, depth = 0;
        while (el && depth < 3) {
            var c = (typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '');
            if (/avatar/i.test(c)) return true;
            el = el.parentElement; depth++;
        }
        try {
            var cs = getComputedStyle(img);
            var w = img.getBoundingClientRect().width || parseFloat(cs.width) || 0;
            var rs = cs.borderTopLeftRadius || '';
            var r = parseFloat(rs) || 0;
            var pct = rs.indexOf('%') > -1;
            if (w > 0 && w <= 120 && ((pct && r >= 40) || (!pct && r >= w / 2 - 1))) return true;
        } catch (e) { /* style illisible : on ne touche pas */ }
        return false;
    }

    function repair(img) {
        var cur = img.getAttribute('src') || '';
        if (DATA.test(cur)) return;                                    // déjà une pastille : pas de boucle
        if (!looksLikeAvatar(img)) return;
        var name = img.getAttribute('data-name') || img.getAttribute('alt') || img.getAttribute('title') || nearbyName(img);
        img.removeAttribute('srcset');
        img.src = fallback(name);
    }

    // Une image qui ne se charge pas (adresse vide, 404, réseau) déclenche « error ».
    document.addEventListener('error', function (e) {
        var t = e.target;
        if (t && t.tagName === 'IMG') repair(t);
    }, true);

    // Images déjà en échec avant que ce fichier soit chargé.
    function scan() {
        var imgs = document.images;
        for (var i = 0; i < imgs.length; i++) {
            var im = imgs[i];
            if (im.complete && im.naturalWidth === 0 && im.hasAttribute('src')) repair(im);
        }
    }
    scan();
    document.addEventListener('DOMContentLoaded', scan);
    window.addEventListener('load', scan);

    window.HubAvatar = { src: src, fallback: fallback, initials: initialsOf };
})();

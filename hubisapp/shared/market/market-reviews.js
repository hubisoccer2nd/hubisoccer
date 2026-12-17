// ============================================================
//  HUBISOCCER — HUBIMARKET · avis (market-reviews.js)
//  Étend MK : fenêtre « Donner mon avis » (étoiles, commentaire, 3 photos), carte d'avis, agrandissement d'une photo.
//  Chargé après market-cart.js. Les avis ne se donnent que sur une commande livrée (vérifié par le serveur).
// ============================================================
'use strict';

(function () {
    const M = window.MK;
    const LIB = ['', 'Très déçu', 'Décevant', 'Correct', 'Bien', 'Excellent'];
    let built = false, cur = null, rating = 0, photos = [], busy = false;
    const h = escapeHtml, at = escapeAttr;

    M.RATING_LIB = LIB;
    M.dateCourte = function (iso) {
        const d = new Date(iso); if (!iso || isNaN(d)) return '';
        try { return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (e) { return d.toISOString().slice(0, 10); }
    };

    // ----- Agrandir une photo -----
    M.lightbox = function (url) {
        if (!M.mediaOk(url)) return;
        let box = document.getElementById('mkLightbox');
        if (!box) { box = document.createElement('div'); box.id = 'mkLightbox'; box.className = 'mk-lightbox'; box.innerHTML = '<button aria-label="Fermer"><i class="fas fa-xmark"></i></button><img alt="">'; document.body.appendChild(box); box.addEventListener('click', () => { box.classList.remove('show'); }); }
        box.querySelector('img').src = url; box.classList.add('show');
    };

    // ----- Carte d'un avis (liste publique ou espace vendeur) -----
    M.reviewCard = function (r, o) {
        o = o || {};
        const ph = (r.photos || []).filter(M.mediaOk);
        return '<div class="mk-rv" data-id="' + at(r.id) + '"><div class="mk-rv-head"><b>' + h(r.author || 'Acheteur') + '</b>' + (r.mine ? ' <span class="mk-chip member">Votre avis</span>' : '') + '<span class="mk-muted">' + h(M.dateCourte(r.created_at)) + '</span></div>' +
            '<div class="mk-rv-stars">' + M.stars(r.rating) + (r.option_label ? '<span class="mk-rv-opt">' + h(r.option_label) + '</span>' : '') + '</div>' +
            (o.title ? '<div class="mk-rv-prod">' + (M.img(o.image) ? '<img src="' + at(M.img(o.image)) + '" alt="">' : '') + '<span>' + h(o.title) + '</span></div>' : '') +
            (r.comment ? '<p class="mk-rv-text">' + h(r.comment) + '</p>' : '') +
            (ph.length ? '<div class="mk-rv-photos">' + ph.map(u => '<button type="button" data-zoom="' + at(u) + '"><img src="' + at(u) + '" alt="Photo de l\'avis" loading="lazy"></button>').join('') + '</div>' : '') +
            (r.seller_reply ? '<div class="mk-rv-reply"><b><i class="fas fa-store"></i> Réponse de la boutique</b><p>' + h(r.seller_reply) + '</p></div>' : '') + (o.extra || '') + '</div>';
    };
    document.addEventListener('click', function (e) { const z = e.target.closest('[data-zoom]'); if (z) { e.preventDefault(); M.lightbox(z.dataset.zoom); } });

    // ----- Fenêtre « Donner mon avis » -----
    function build() {
        if (built) return; built = true;
        document.body.insertAdjacentHTML('beforeend',
            '<div class="mk-modal" id="modalReview"><div class="mk-sheet"><h3><i class="fas fa-star"></i> <span id="rvTitle">Donner mon avis</span></h3>' +
            '<div class="mk-rv-prod" id="rvProd"></div>' +
            '<div class="mk-field"><label>Votre note</label><div class="mk-pick-stars" id="rvStars" role="radiogroup" aria-label="Note de 1 à 5">' +
            [1, 2, 3, 4, 5].map(n => '<button type="button" data-v="' + n + '" role="radio" aria-checked="false" aria-label="' + n + ' étoile' + (n > 1 ? 's' : '') + '"><i class="fas fa-star"></i></button>').join('') + '</div><div class="mk-hint" id="rvLib">Touchez une étoile</div></div>' +
            '<div class="mk-field"><label for="rvText">Votre commentaire (facultatif)</label><textarea class="mk-textarea" id="rvText" maxlength="1000" style="min-height:90px" placeholder="Qualité, taille, livraison… aidez les autres acheteurs"></textarea></div>' +
            '<div class="mk-field"><label>Photos (3 au maximum, facultatif)</label><div class="mk-rv-up" id="rvPhotos"></div><input type="file" id="rvFile" accept="image/*" multiple hidden></div>' +
            '<div class="mk-note err" id="rvErr" hidden></div>' +
            '<div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="rvCancel" type="button">Annuler</button><button class="mk-btn primary" id="rvSend" type="button"><i class="fas fa-paper-plane"></i> Publier</button></div></div></div>');
        document.getElementById('rvStars').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setRating(Number(b.dataset.v)); });
        document.getElementById('rvCancel').addEventListener('click', () => closeModal('modalReview'));
        document.getElementById('rvSend').addEventListener('click', send);
        document.getElementById('rvFile').addEventListener('change', addFiles);
        document.getElementById('rvPhotos').addEventListener('click', e => {
            if (e.target.closest('[data-add]')) return document.getElementById('rvFile').click();
            const d = e.target.closest('[data-del]'); if (d) { const u = photos.splice(Number(d.dataset.del), 1)[0]; M.removeFiles([u]); paintPhotos(); }
        });
    }
    function err(msg) { const e = document.getElementById('rvErr'); e.hidden = !msg; e.textContent = msg || ''; }
    function setRating(n) {
        rating = n;
        document.querySelectorAll('#rvStars button').forEach(b => { const on = Number(b.dataset.v) <= n; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(Number(b.dataset.v) === n)); });
        document.getElementById('rvLib').textContent = n ? n + '/5 — ' + LIB[n] : 'Touchez une étoile';
    }
    function paintPhotos() {
        document.getElementById('rvPhotos').innerHTML = photos.map((u, i) => '<div class="mk-rv-ph"><img src="' + at(u) + '" alt=""><button type="button" data-del="' + i + '" aria-label="Retirer la photo"><i class="fas fa-xmark"></i></button></div>').join('') +
            (photos.length < 3 ? '<button type="button" class="mk-rv-add" data-add><i class="fas fa-camera"></i><span>Ajouter</span></button>' : '');
    }
    async function addFiles(e) {
        const files = [...e.target.files]; e.target.value = ''; err('');
        for (const f of files) {
            if (photos.length >= 3) break;
            if (M.kindOf(f) !== 'image') { err('Seules les photos sont acceptées.'); continue; }
            try { const r = await M.upload(f); photos.push(r.url); paintPhotos(); } catch (ex) { err(ex.message || 'Envoi impossible'); }
        }
    }
    async function send() {
        if (busy) return; err('');
        if (!rating) return err('Choisissez une note de 1 à 5 étoiles.');
        busy = true; const b = document.getElementById('rvSend'); b.disabled = true;
        const { data, error } = await sb.rpc('mk_review_submit', { p_order_item_id: cur.orderItemId, p_rating: rating, p_comment: document.getElementById('rvText').value.trim() || null, p_photos: photos });
        busy = false; b.disabled = false;
        if (error) return err(M.errMsg(error));
        closeModal('modalReview'); toast(data && data.created ? 'Merci ! Votre avis est publié.' : 'Votre avis a été modifié.', 'success');
        if (cur.onSaved) cur.onSaved(data);
    }
    M.reviewModal = {
        open: function (o) {
            build(); cur = o; busy = false; const e = o.existing || {};
            document.getElementById('rvTitle').textContent = e.id ? 'Modifier mon avis' : 'Donner mon avis';
            document.getElementById('rvProd').innerHTML = (M.img(o.image) ? '<img src="' + at(M.img(o.image)) + '" alt="">' : '') + '<span>' + h(o.title || '') + '</span>';
            photos = (e.photos || []).filter(M.mediaOk).slice(0, 3);
            document.getElementById('rvText').value = e.comment || '';
            setRating(Number(e.rating) || 0); paintPhotos(); err('');
            openModal('modalReview');
        }
    };
})();

// ============================================================
//  HUBISOCCER — HUBIMARKET · outils communs (vendeur, administration, vitrine)
//  Chargé après utils.js et session.js de la communauté (sb, toast, escapeHtml…).
// ============================================================
'use strict';

const MK = (function () {
    const BUCKET = 'market_media';
    const SUPABASE_PUBLIC = 'https://niewavngipvowwxxguqu.supabase.co/storage/v1/object/public/' + BUCKET + '/';

    // ----- Argent -----
    const SANS_DECIMALES = { XOF: 1, XAF: 1 };
    function money(amount, currency) {
        const n = Number(amount);
        if (!isFinite(n)) return '—';
        const cur = String(currency || 'XOF').toUpperCase();
        try {
            return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur, maximumFractionDigits: SANS_DECIMALES[cur] ? 0 : 2, minimumFractionDigits: SANS_DECIMALES[cur] ? 0 : (n % 1 ? 2 : 0) }).format(n);
        } catch (e) { return n + ' ' + cur; }
    }

    // ----- Libellés d'état d'un article / d'une boutique -----
    const ETATS_ARTICLE = {
        draft: ['Brouillon', 'fa-pen'], pending: ['En validation', 'fa-hourglass-half'], active: ['En ligne', 'fa-circle-check'],
        paused: ['En pause', 'fa-pause'], rejected: ['Refusé', 'fa-circle-xmark'], removed: ['Retiré', 'fa-ban']
    };
    const ETATS_BOUTIQUE = { pending: 'En cours d\'examen', active: 'Ouverte', rejected: 'Refusée', suspended: 'Suspendue' };
    function chipArticle(status) {
        const e = ETATS_ARTICLE[status] || [status, 'fa-circle'];
        return '<span class="mk-chip ' + escapeAttr(status) + '"><i class="fas ' + e[1] + '"></i> ' + escapeHtml(e[0]) + '</span>';
    }
    function chipNiveau(kind) {
        if (kind === 'hubiseller') return '<span class="mk-chip hubiseller"><i class="fas fa-medal"></i> HubISeller</span>';
        if (kind === 'platform') return '<span class="mk-chip platform"><i class="fas fa-shield-halved"></i> Officiel</span>';
        return '<span class="mk-chip member"><i class="fas fa-store"></i> Vendeur</span>';
    }

    // ----- Adresses de médias : seulement celles de l'espace HubiMarket (http/https) -----
    function mediaOk(url) { return typeof url === 'string' && url.indexOf(SUPABASE_PUBLIC) === 0; }
    function img(url) { return mediaOk(url) ? url : ''; }

    // ----- Téléversement depuis l'appareil vers l'espace de stockage -----
    const LIMITE_IMAGE = 12 * 1024 * 1024, LIMITE_VIDEO = 50 * 1024 * 1024;
    const TYPES_IMAGE = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const TYPES_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];

    function kindOf(file) {
        if (TYPES_IMAGE.indexOf(file.type) !== -1) return 'image';
        if (TYPES_VIDEO.indexOf(file.type) !== -1) return 'video';
        return null;
    }
    function checkFile(file) {
        const k = kindOf(file);
        if (!k) return 'Format non accepté (photos JPG, PNG, WebP, GIF — vidéos MP4, WebM, MOV).';
        if (k === 'image' && file.size > LIMITE_IMAGE) return 'Photo trop lourde (12 Mo au plus).';
        if (k === 'video' && file.size > LIMITE_VIDEO) return 'Vidéo trop lourde (50 Mo au plus).';
        return null;
    }
    // Réduit les photos (1600 px, JPEG) : envoi plus rapide sur réseau mobile
    function compress(file, maxSide, quality) {
        maxSide = maxSide || 1600; quality = quality || 0.86;
        if (file.type === 'image/gif' || file.type === 'image/webp' && file.size < 300 * 1024) return Promise.resolve(file);
        return new Promise(function (resolve) {
            const url = URL.createObjectURL(file);
            const im = new Image();
            im.onload = function () {
                URL.revokeObjectURL(url);
                let w = im.naturalWidth, h = im.naturalHeight;
                if (!w || !h) return resolve(file);
                const k = Math.min(1, maxSide / Math.max(w, h));
                if (k === 1 && file.size < 900 * 1024) return resolve(file);
                const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
                const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
                c.toBlob(function (b) { resolve(b && b.size < file.size ? b : file); }, 'image/jpeg', quality);
            };
            im.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
            im.src = url;
        });
    }
    function extOf(file, blob) {
        const t = (blob && blob.type) || file.type;
        return { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }[t] || 'bin';
    }
    // Envoie dans « <mon identifiant>/<nom unique> » : seul son propre dossier est autorisé par le serveur
    async function upload(file) {
        const err = checkFile(file);
        if (err) throw new Error(err);
        const { data: { user } } = await sb.auth.getUser();
        if (!user) throw new Error('Session expirée : reconnectez-vous.');
        const kind = kindOf(file);
        const blob = kind === 'image' ? await compress(file) : file;
        const ext = extOf(file, blob);
        const path = user.id + '/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
        const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || file.type, cacheControl: '31536000', upsert: false });
        if (error) throw new Error(error.message || 'Envoi impossible');
        const { data } = sb.storage.from(BUCKET).getPublicUrl(path);
        return { url: data.publicUrl, kind: kind, path: path };
    }
    function pathOfUrl(url) { return mediaOk(url) ? decodeURIComponent(url.slice(SUPABASE_PUBLIC.length).split('?')[0]) : null; }
    async function removeFiles(urls) {
        const { data: { user } } = await sb.auth.getUser();
        const paths = (urls || []).map(pathOfUrl).filter(function (p) { return p && user && p.indexOf(user.id + '/') === 0; });
        if (!paths.length) return;
        try { await sb.storage.from(BUCKET).remove(paths); } catch (e) { /* le nettoyage est facultatif */ }
    }

    // ----- Données de référence -----
    async function loadRefs() {
        const [c, d] = await Promise.all([
            sb.from('supabaseAuthPrive_mk_categories').select('id,parent_id,name,slug,icon,sort_order').order('sort_order'),
            sb.from('supabaseAuthPrive_mk_currencies').select('code,name,symbol,is_active').eq('is_active', true).order('code')
        ]);
        if (c.error) throw c.error;
        if (d.error) throw d.error;
        return { categories: c.data || [], currencies: d.data || [] };
    }
    function categoryOptions(categories, selected) {
        const top = categories.filter(function (x) { return !x.parent_id; });
        let html = '<option value="">— Choisir une catégorie —</option>';
        top.forEach(function (p) {
            const kids = categories.filter(function (x) { return x.parent_id === p.id; });
            if (!kids.length) { html += '<option value="' + p.id + '"' + (String(selected) === String(p.id) ? ' selected' : '') + '>' + escapeHtml(p.name) + '</option>'; return; }
            html += '<optgroup label="' + escapeAttr(p.name) + '">';
            html += '<option value="' + p.id + '"' + (String(selected) === String(p.id) ? ' selected' : '') + '>' + escapeHtml(p.name) + ' (général)</option>';
            kids.forEach(function (k) { html += '<option value="' + k.id + '"' + (String(selected) === String(k.id) ? ' selected' : '') + '>' + escapeHtml(k.name) + '</option>'; });
            html += '</optgroup>';
        });
        return html;
    }

    // ----- Publier un article dans son fil (communauté) -----
    let feedTarget = null;
    function shareToFeed(product) {
        if (!product) return;
        feedTarget = product;
        if (!document.getElementById('modalFeed')) {
            document.body.insertAdjacentHTML('beforeend', '<div class="mk-modal" id="modalFeed"><div class="mk-sheet"><h3><i class="fas fa-share-nodes"></i> Publier dans mon fil</h3>' +
                '<p class="mk-muted" id="fdTitle" style="margin-bottom:10px"></p>' +
                '<div class="mk-field"><label for="fdText">Votre message (facultatif)</label><textarea class="mk-textarea" id="fdText" maxlength="500" placeholder="Dites pourquoi vous aimez cet article…"></textarea></div>' +
                '<div class="mk-note" style="margin-bottom:10px">Une carte de l\'article apparaîtra dans le fil de votre communauté. Les membres pourront l\'ouvrir et l\'acheter sur HubiMarket.</div>' +
                '<div class="mk-note err" id="fdErr" hidden></div><div class="mk-row" style="justify-content:flex-end"><button class="mk-btn ghost" id="fdNo" type="button">Annuler</button><button class="mk-btn primary" id="fdYes" type="button"><i class="fas fa-paper-plane"></i> Publier</button></div></div></div>');
            document.getElementById('fdNo').onclick = function () { closeModal('modalFeed'); };
            document.getElementById('fdYes').onclick = sendToFeed;
        }
        document.getElementById('fdTitle').textContent = product.title;
        document.getElementById('fdText').value = ''; document.getElementById('fdErr').hidden = true;
        openModal('modalFeed');
    }
    async function sendToFeed() {
        const e = document.getElementById('fdErr'), b = document.getElementById('fdYes'); e.hidden = true; b.disabled = true;
        const r = await sb.rpc('mk_share_product', { p_product_id: feedTarget.id, p_text: document.getElementById('fdText').value.trim() || null });
        b.disabled = false;
        if (r.error) { e.hidden = false; e.textContent = errMsg(r.error); return; }
        closeModal('modalFeed');
        toast('Article publié dans votre fil ✅', 'success');
    }

    // ----- Taux de change : conversion indicative dans la devise du compte HubIS -----
    let ratesCache = null;
    async function loadRates() {
        if (ratesCache) return ratesCache;
        try { const r = await sb.rpc('mk_rates_get'); ratesCache = (r.error || !r.data) ? { base: 'EUR', mine: null, rates: {} } : r.data; }
        catch (e) { ratesCache = { base: 'EUR', mine: null, rates: {} }; }
        return ratesCache;
    }
    function ratesNow() { return ratesCache; }
    function convert(amount, from, to) {
        const f = String(from || '').toUpperCase(), t = String(to || '').toUpperCase(), n = Number(amount);
        if (!isFinite(n) || !f || !t) return null;
        if (f === t) return n;
        if ((f === 'XOF' || f === 'XAF') && (t === 'XOF' || t === 'XAF')) return n;
        const R = (ratesCache && ratesCache.rates) || {};
        const rf = Number(R[f]), rt = Number(R[t]);
        if (!(rf > 0) || !(rt > 0)) return null;
        return Math.floor(n / rf * rt * 100) / 100;
    }

    function errMsg(e) { return (e && (e.message || e.error_description)) || 'Erreur inconnue'; }

    return { BUCKET: BUCKET, money: money, chipArticle: chipArticle, chipNiveau: chipNiveau, ETATS_ARTICLE: ETATS_ARTICLE, ETATS_BOUTIQUE: ETATS_BOUTIQUE,
             mediaOk: mediaOk, img: img, checkFile: checkFile, kindOf: kindOf, upload: upload, compress: compress, removeFiles: removeFiles, pathOfUrl: pathOfUrl,
             loadRefs: loadRefs, categoryOptions: categoryOptions, errMsg: errMsg, shareToFeed: shareToFeed, loadRates: loadRates, ratesNow: ratesNow, convert: convert };
})();
window.MK = MK;

// Les pages de la boutique sont dans un autre dossier que la communauté : sans profil, on renvoie
// vers l'assistant de création de la communauté (le chemin relatif de session.js serait introuvable ici).
window.requireAuth = async function () {
    const user = await checkSession();
    if (!user) return null;
    const profile = await loadProfile(user.id);
    if (!profile) { window.location.href = '../community/feed-setup.html'; return null; }
    return { user, profile };
};

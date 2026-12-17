// ============================================================
//  HUBISOCCER — POST-VIEW.JS (VERSION FINALE CORRIGÉE)
// ============================================================

'use strict';

let currentPost       = null;
let isLiked           = false;
let isDisliked        = false;
let isSaved           = false;
let comments          = [];
let commentOffset     = 0;
const COMMENT_PAGE    = 15;
let hasMoreComments   = false;
let commentMediaFile  = null;
let commentSubscription = null;

// ========== DEBUT : LIENS VERS LES ESPACES PRIVES ==========
//
// La table « role_code -> tableau de bord » qui se trouvait ici a ete
// supprimee : c'etait la troisieme copie divergente du module, et elle
// pointait vers des dossiers absents du depot (agent_fifa, tennisman,
// athlete, handballeur...). Son repli '../../index.html' n'existe pas
// non plus, donc meme l'echec renvoyait un 404.
//
// role-nav.js, charge par post-view.html juste avant ce fichier,
// fournit les liens verifies :  getRoleHome / getRoleLabel /
// getRoleMenu / applyRoleLinks.
//
// ========== FIN : LIENS VERS LES ESPACES PRIVES ==========

async function initSessionAndProfile() {
    const auth = await requireAuth();
    if (!auth) return false;

    document.getElementById('userName').textContent = currentProfile.full_name || currentProfile.display_name || 'Utilisateur';
    updateAvatarDisplay(currentProfile.avatar_url, currentProfile.full_name || currentProfile.display_name, 'user');
    updateAvatarDisplay(currentProfile.avatar_url, currentProfile.full_name || currentProfile.display_name, 'composer');

    // Liens vers l'espace prive du role : logo, « Tableau de bord »,
    // bouton de retour. Chemins verifies par role-nav.js.
    if (typeof applyRoleLinks === 'function') {
        applyRoleLinks(currentProfile.role_code);
    } else {
        const fallback = '../construction.html';
        const dd = document.getElementById('dropDashboard');
        if (dd) dd.href = fallback;
        console.warn('[post-view] role-nav.js absent : navigation de repli utilisee.');
    }

    const backBtn = document.getElementById('backBtn');
    if (backBtn) {
        backBtn.addEventListener('click', function () {
            // Retour au fil plutot qu'a l'historique quand la page a ete
            // ouverte directement par un lien partage : history.back()
            // sortait alors du site.
            if (document.referrer && document.referrer.indexOf(window.location.host) !== -1
                && window.history.length > 1) {
                window.history.back();
            } else {
                window.location.href = 'feed.html';
            }
        });
    }

    return true;
}

function updateAvatarDisplay(avatarUrl, fullName, type) {
    const avatar = document.getElementById(type === 'user' ? 'userAvatar' : 'composerAvatar');
    const initials = document.getElementById(type === 'user' ? 'userAvatarInitials' : 'composerAvatarInitials');
    if (!avatar || !initials) return;
    const text = getInitials(fullName);
    if (avatarUrl && avatarUrl !== '') {
        avatar.src = avatarUrl;
        avatar.style.display = 'block';
        initials.style.display = 'none';
    } else {
        avatar.style.display = 'none';
        initials.style.display = 'flex';
        initials.textContent = text;
    }
}

async function loadPost(postId) {
    // LOT A — filet sous la jointure : sans lui, une clé étrangère
    // manquante et la publication entière devenait introuvable.
    const { data, error } = await HubJointure.avecFilet(sb, {
        requete: () => sb
            .from('supabaseAuthPrive_posts')
            .select(`
                *,
                author:supabaseAuthPrive_profiles!author_hubisoccer_id(hubisoccer_id, full_name, display_name, avatar_url, role_code, feed_id, certified, bio),
                community:supabaseAuthPrive_communities!community_id(name, feed_id, avatar_url, followers_count, posts_count)
            `)
            .eq('id', postId)
            .maybeSingle(),
        requeteSansJointure: () => sb
            .from('supabaseAuthPrive_posts')
            .select('*')
            .eq('id', postId)
            .maybeSingle(),
        liens: [
            HubJointure.profil('author', 'author_hubisoccer_id',
                'hubisoccer_id, full_name, display_name, avatar_url, role_code, feed_id, certified, bio'),
            HubJointure.vers('community', 'supabaseAuthPrive_communities', 'community_id', 'id',
                'id, name, feed_id, avatar_url, followers_count, posts_count')
        ]
    });

    if (error || !data) {
        document.getElementById('postFullCard').innerHTML = `<div class="c-empty"><h3>Publication introuvable</h3></div>`;
        return null;
    }
    currentPost = data;
    document.title = `${data.author?.full_name || 'Publication'} | HubISoccer`;

    const [likeRes, dislikeRes, saveRes] = await Promise.all([
        sb.from('supabaseAuthPrive_post_likes').select('id').eq('post_id', postId).eq('user_hubisoccer_id', currentProfile.hubisoccer_id).maybeSingle(),
        sb.from('supabaseAuthPrive_post_dislikes').select('id').eq('post_id', postId).eq('user_hubisoccer_id', currentProfile.hubisoccer_id).maybeSingle(),
        sb.from('supabaseAuthPrive_saved_posts').select('id').eq('post_id', postId).eq('user_hubisoccer_id', currentProfile.hubisoccer_id).maybeSingle()
    ]);
    isLiked = !!likeRes.data;
    isDisliked = !!dislikeRes.data;
    isSaved = !!saveRes.data;

    renderPost(data);
    loadAuthorCard(data.author, data.community);
    loadRelatedPosts(data.author_hubisoccer_id, postId);

    await sb.from('supabaseAuthPrive_post_views').upsert({
        post_id: postId,
        user_hubisoccer_id: currentProfile.hubisoccer_id,
        viewed_at: new Date().toISOString()
    }, { onConflict: 'post_id, user_hubisoccer_id' });

    return data;
}

function renderPost(post) {
    const isOwn = post.author_hubisoccer_id === currentProfile.hubisoccer_id;
    const author = post.author || {};
    const authorName = author.full_name || author.display_name || 'Utilisateur';
    const authorHandle = author.feed_id ? '@' + author.feed_id : '';
    const authorRole = author.role_code || '';
    const certified = author.certified ? '<i class="fas fa-check-circle" style="color:var(--primary);margin-left:4px;"></i>' : '';

    let mediaHtml = '';
    if (post.media_url) {
        if (post.media_type === 'video') {
            mediaHtml = `<div class="pv-media"><video src="${escapeAttr(post.media_url)}" controls preload="metadata"></video></div>`;
        } else {
            mediaHtml = `<div class="pv-media"><img src="${escapeAttr(post.media_url)}" alt="Media" loading="lazy" onclick="openMediaZoom('${escapeHtml(post.media_url)}','image')"></div>`;
        }
    }

    let pollHtml = '';
    if (post.poll_data) {
        const poll = typeof post.poll_data === 'string' ? JSON.parse(post.poll_data) : post.poll_data;
        const total = Object.values(poll.votes || {}).reduce((a, b) => a + b, 0);
        const voted = poll.voted_by?.includes(currentProfile.hubisoccer_id);
        const expired = poll.ends_at && new Date(poll.ends_at) < new Date();
        pollHtml = `
            <div class="pv-poll">
                <div class="pv-poll-q"><i class="fas fa-chart-pie" style="color:var(--primary);margin-right:8px"></i>${escapeHtml(poll.question)}</div>
                ${poll.options.map((opt, i) => {
                    const v = poll.votes?.[i] || 0;
                    const pct = total > 0 ? Math.round(v / total * 100) : 0;
                    const isMyVote = voted && poll.my_vote === i;
                    return `
                        <div class="pv-poll-opt ${voted || expired ? 'voted' : ''} ${isMyVote ? 'my-vote' : ''}" data-opt="${i}" onclick="${!voted && !expired ? `votePoll(${i})` : ''}">
                            <div class="pv-poll-bar" style="width:${voted || expired ? pct : 0}%"></div>
                            <span class="pv-poll-txt">${escapeHtml(opt)}</span>
                            ${voted || expired ? `<span class="pv-poll-pct">${pct}%</span>` : ''}
                            <i class="fas fa-check pv-poll-check"></i>
                        </div>
                    `;
                }).join('')}
                <div class="pv-poll-meta">
                    <span><i class="fas fa-users"></i> ${total} vote${total !== 1 ? 's' : ''}</span>
                    ${poll.ends_at ? `<span><i class="fas fa-clock"></i> ${expired ? 'Terminé' : new Date(poll.ends_at).toLocaleDateString()}</span>` : ''}
                </div>
            </div>
        `;
    }

    let eventHtml = '';
    if (post.event_data) {
        const evt = typeof post.event_data === 'string' ? JSON.parse(post.event_data) : post.event_data;

        // CHANTIER 18 — meme carte que dans le fil, pour qu'une
        // publication de tournoi ouverte en pleine page ne perde
        // pas son bouton « Suivre le tournoi ».
        const carteTournoi = (typeof carteDeTournoiHtml === 'function')
            ? carteDeTournoiHtml(evt) : '';

        if (carteTournoi) {
            eventHtml = carteTournoi;
        } else {
        const d = new Date(evt.date);
        eventHtml = `
            <div class="pv-event">
                <div class="pv-event-card">
                    <div class="pv-event-date">
                        <div class="pv-event-day">${d.getDate()}</div>
                        <div class="pv-event-month">${d.toLocaleString('fr-FR', { month: 'short' })}</div>
                    </div>
                    <div class="pv-event-info">
                        <h4>${escapeHtml(evt.title)}</h4>
                        <div class="pv-event-detail"><i class="fas fa-clock"></i>${d.toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' })}</div>
                        ${evt.location ? `<div class="pv-event-detail"><i class="fas fa-map-marker-alt"></i>${escapeHtml(evt.location)}</div>` : ''}
                        ${evt.description ? `<div class="pv-event-desc">${escapeHtml(evt.description)}</div>` : ''}
                    </div>
                </div>
            </div>
        `;
        }
    }

    const authorInitials = getInitials(authorName);
    const authorAvatarHtml = author.avatar_url
        ? `<img class="pv-avatar" src="${escapeAttr(author.avatar_url)}" alt="" onclick="openUserProfile('${escapeAttr(post.author_hubisoccer_id)}')" style="display:block;">`
        : `<div class="pv-avatar-initials" onclick="openUserProfile('${escapeAttr(post.author_hubisoccer_id)}')">${authorInitials}</div>`;

    document.getElementById('postFullCard').innerHTML = `
        <div class="pv-post-header">
            ${authorAvatarHtml}
            <div class="pv-meta">
                <div class="pv-author" onclick="openUserProfile('${escapeAttr(post.author_hubisoccer_id)}')">
                    ${escapeHtml(authorName)}${certified}
                </div>
                <div class="pv-author-sub">
                    ${authorRole ? `<span class="pv-role-badge">${escapeHtml(authorRole)}</span>` : ''}
                    ${authorHandle ? `<span class="pv-handle">${authorHandle}</span>` : ''}
                    <span class="pv-time">${new Date(post.created_at).toLocaleString('fr-FR', { day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' })}</span>
                    ${post.edited ? '<span class="pv-edited">(modifié)</span>' : ''}
                    ${post.pinned ? '<span class="pv-pinned-icon"><i class="fas fa-thumbtack"></i></span>' : ''}
                </div>
            </div>
            <div class="pv-menu-wrap">
                <button class="pv-menu-btn" onclick="togglePostMenu(this)"><i class="fas fa-ellipsis-h"></i></button>
                <div class="pv-dropdown" id="pvDropdown">
                    ${isOwn ? `<button class="pv-drop-item" onclick="editCurrentPost()"><i class="fas fa-pen"></i> Modifier</button>` : ''}
                    ${isOwn ? `<button class="pv-drop-item danger" onclick="deleteCurrentPost()"><i class="fas fa-trash-alt"></i> Supprimer</button>` : ''}
                    <button class="pv-drop-item" onclick="openModal('modalShare')"><i class="fas fa-share-alt"></i> Partager</button>
                    ${!isOwn ? `<button class="pv-drop-item danger" onclick="openModal('modalReport')"><i class="fas fa-flag"></i> Signaler</button>` : ''}
                </div>
            </div>
        </div>

        ${post.content ? `<div class="pv-body"><div class="pv-text">${formatText(post.content)}</div></div>` : ''}
        ${mediaHtml}
        ${pollHtml}
        ${eventHtml}
        ${typeof MarketCards !== 'undefined' ? MarketCards.html(post) : ''}

        <div class="pv-stats-bar">
            <button class="pv-stat-btn" onclick="showLikes()"><strong id="pvLikeCount">${escapeHtml(post.likes_count || 0)}</strong> J'aime</button>
            <button class="pv-stat-btn" onclick="showDislikes()"><strong id="pvDislikeCount">${escapeHtml(post.dislikes_count || 0)}</strong> Je n'aime pas</button>
            <span><strong>${escapeHtml(post.comments_count || 0)}</strong> commentaire${escapeHtml((post.comments_count || 0) !== 1 ? 's' : '')}</span>
            <span><strong>${escapeHtml(post.shares_count || 0)}</strong> partage${escapeHtml((post.shares_count || 0) !== 1 ? 's' : '')}</span>
            <span><strong>${escapeHtml(post.reposts_count || 0)}</strong> repost${escapeHtml((post.reposts_count || 0) !== 1 ? 's' : '')}</span>
        </div>

        <div class="pv-actions">
            <button class="pv-action ${isLiked ? 'liked' : ''}" id="pvLikeBtn" onclick="toggleLike()">
                <i class="fa${isLiked ? 's' : 'r'} fa-heart"></i> <span>J'aime</span>
            </button>
            <button class="pv-action ${isDisliked ? 'disliked' : ''}" id="pvDislikeBtn" onclick="toggleDislike()">
                <i class="fa${isDisliked ? 's' : 'r'} fa-heart-broken"></i> <span>Je n'aime pas</span>
            </button>
            <button class="pv-action" onclick="focusCommentInput()">
                <i class="far fa-comment"></i> <span>Commenter</span>
            </button>
            <button class="pv-action" onclick="openModal('modalShare')">
                <i class="fas fa-share"></i> <span>Partager</span>
            </button>
            <button class="pv-action ${isSaved ? 'saved' : ''}" id="pvSaveBtn" onclick="toggleSave()">
                <i class="fa${isSaved ? 's' : 'r'} fa-bookmark"></i> <span>Enregistrer</span>
            </button>
        </div>
    `;

    document.getElementById('commentsSection').style.display = 'block';
    if (typeof MarketCards !== 'undefined') MarketCards.hydrate([post], document.getElementById('postFullCard'));
}

function togglePostMenu(btn) {
    const menu = document.getElementById('pvDropdown');
    menu.classList.toggle('show');
    document.addEventListener('click', () => menu.classList.remove('show'), { once: true });
}

// ========== DEBUT : COMPTEURS FIABLES ==========
//
// PROBLEME CORRIGE ICI.
// Les compteurs de cette page etaient calcules en memoire puis
// reecrits en base :
//     currentPost.likes_count = valeur_lue_au_chargement + 1;
//     update({ likes_count: currentPost.likes_count })
//
// Deux personnes qui aiment la meme publication en meme temps
// lisent toutes les deux la meme valeur de depart et ecrivent
// toutes les deux « depart + 1 » : un like est perdu, et il ne
// revient jamais puisque rien ne recompte.
//
// syncPostCounter() compte les lignes REELLES dans la table de
// reactions, puis ecrit ce total. Le resultat est exact quel que
// soit le nombre de personnes qui agissent simultanement.
//
async function syncPostCounter(table, column, filterColumn, filterValue) {
    try {
        const { count, error } = await sb
            .from(table)
            .select('id', { count: 'exact', head: true })
            .eq(filterColumn, filterValue);

        if (error) throw error;
        return count || 0;
    } catch (err) {
        console.warn('[post-view] recomptage de ' + column + ' impossible :', err.message);
        return null;
    }
}

//
// Recompte une reaction sur la publication courante, met a jour la
// base et l'affichage. Renvoie le total exact, ou null en cas
// d'echec (l'affichage reste alors sur la valeur optimiste).
//
async function refreshPostCount(table, column, elementId) {
    const total = await syncPostCounter(
        table, column, 'post_id', currentPost.id
    );
    if (total === null) {
        // LOT A — le recomptage a échoué : le chiffre affiché est
        // l'estimation optimiste, pas la vérité. On le dit.
        marquerCompteurNonVerifie(document.getElementById(elementId), 'recomptage impossible');
        return null;
    }

    currentPost[column] = total;

    const el = document.getElementById(elementId);
    if (el) el.textContent = total;

    await sb.from('supabaseAuthPrive_posts')
        .update({ [column]: total })
        .eq('id', currentPost.id);

    return total;
}

//
// Recompte les commentaires de la publication courante.
//
async function refreshCommentsCount() {
    const total = await syncPostCounter(
        'supabaseAuthPrive_comments', 'comments_count', 'post_id', currentPost.id
    );
    if (total === null) return null;

    currentPost.comments_count = total;

    const el = document.getElementById('commentCount');
    if (el) el.textContent = total;

    // Le compteur de commentaires est tenu à jour par le serveur : on ne l'écrit plus d'ici.
    return total;
}
// ========== FIN : COMPTEURS FIABLES ==========

async function toggleLike() {
    const btn = document.getElementById('pvLikeBtn');
    const countEl = document.getElementById('pvLikeCount');
    if (isLiked) {
        isLiked = false; btn.classList.remove('liked'); btn.querySelector('i').className = 'far fa-heart';
        currentPost.likes_count = Math.max(0, (currentPost.likes_count || 1) - 1);
        await sb.from('supabaseAuthPrive_post_likes').delete().eq('post_id', currentPost.id).eq('user_hubisoccer_id', currentProfile.hubisoccer_id);
    } else {
        isLiked = true; btn.classList.add('liked'); btn.querySelector('i').className = 'fas fa-heart';
        currentPost.likes_count = (currentPost.likes_count || 0) + 1;
        await sb.from('supabaseAuthPrive_post_likes').insert({ post_id: currentPost.id, user_hubisoccer_id: currentProfile.hubisoccer_id });
        if (currentPost.author_hubisoccer_id !== currentProfile.hubisoccer_id) {
            await sb.from('supabaseAuthPrive_notifications').insert({
                recipient_hubisoccer_id: currentPost.author_hubisoccer_id, type: 'like',
                title: 'Nouveau J\'aime', message: `${currentProfile.full_name} a aimé votre publication.`,
                data: { link: `post-view.html?id=${currentPost.id}` }
            });
        }
    }
    // Affichage optimiste immediat, puis recomptage exact en base.
    countEl.textContent = currentPost.likes_count;
    await refreshPostCount('supabaseAuthPrive_post_likes', 'likes_count', 'pvLikeCount');
}

async function toggleDislike() {
    const btn = document.getElementById('pvDislikeBtn');
    const countEl = document.getElementById('pvDislikeCount');
    if (isDisliked) {
        isDisliked = false; btn.classList.remove('disliked'); btn.querySelector('i').className = 'far fa-heart-broken';
        currentPost.dislikes_count = Math.max(0, (currentPost.dislikes_count || 1) - 1);
        await sb.from('supabaseAuthPrive_post_dislikes').delete().eq('post_id', currentPost.id).eq('user_hubisoccer_id', currentProfile.hubisoccer_id);
    } else {
        isDisliked = true; btn.classList.add('disliked'); btn.querySelector('i').className = 'fas fa-heart-broken';
        currentPost.dislikes_count = (currentPost.dislikes_count || 0) + 1;
        await sb.from('supabaseAuthPrive_post_dislikes').insert({ post_id: currentPost.id, user_hubisoccer_id: currentProfile.hubisoccer_id });
    }
    // Affichage optimiste immediat, puis recomptage exact en base.
    countEl.textContent = currentPost.dislikes_count;
    await refreshPostCount('supabaseAuthPrive_post_dislikes', 'dislikes_count', 'pvDislikeCount');
}

async function toggleSave() {
    const btn = document.getElementById('pvSaveBtn');
    if (isSaved) {
        isSaved = false; btn.classList.remove('saved'); btn.querySelector('i').className = 'far fa-bookmark';
        await sb.from('supabaseAuthPrive_saved_posts').delete().eq('post_id', currentPost.id).eq('user_hubisoccer_id', currentProfile.hubisoccer_id);
        toast('Publication retirée', 'info');
    } else {
        isSaved = true; btn.classList.add('saved'); btn.querySelector('i').className = 'fas fa-bookmark';
        await sb.from('supabaseAuthPrive_saved_posts').insert({ post_id: currentPost.id, user_hubisoccer_id: currentProfile.hubisoccer_id });
        toast('Publication enregistrée ✅', 'success');
    }
}

async function votePoll(optionIdx) {
    if (!currentPost.poll_data) return;
    const poll = typeof currentPost.poll_data === 'string' ? JSON.parse(currentPost.poll_data) : currentPost.poll_data;
    if (poll.voted_by?.includes(currentProfile.hubisoccer_id)) return;
    poll.votes = poll.votes || {};
    poll.votes[optionIdx] = (poll.votes[optionIdx] || 0) + 1;
    poll.voted_by = [...(poll.voted_by || []), currentProfile.hubisoccer_id];
    poll.my_vote = optionIdx;
    currentPost.poll_data = poll;
    await sb.from('supabaseAuthPrive_posts').update({ poll_data: poll }).eq('id', currentPost.id);
    renderPost(currentPost);
}

async function loadComments(append = false) {
    const sort = document.getElementById('commentSort').value;
    // LOT A — la fabrique construit les deux versions, pour que
    // le tri s'applique aux deux de la même façon.
    const faireCommentaires = (avecJointure) => {
        let r = sb.from('supabaseAuthPrive_comments')
            .select(avecJointure
                ? '*, author:supabaseAuthPrive_profiles!author_hubisoccer_id(full_name, display_name, avatar_url, role_code)'
                : '*')
            .eq('post_id', currentPost.id)
            .is('parent_id', null)
            .range(commentOffset, commentOffset + COMMENT_PAGE - 1);
        if (sort === 'popular') r = r.order('likes_count', { ascending: false });
        else                    r = r.order('created_at', { ascending: true });
        return r;
    };
    let query = faireCommentaires(true);

    const { data, error } = await query;
    if (error) { toast('Erreur commentaires', 'error'); return; }

    hasMoreComments = data.length === COMMENT_PAGE;
    commentOffset += data.length;

    if (append) comments = [...comments, ...(data || [])];
    else comments = data || [];

    document.getElementById('commentCount').textContent = currentPost.comments_count || 0;

    const feed = document.getElementById('commentsFeed');
    if (!append) feed.innerHTML = '';

    for (const c of data || []) {
        const { data: replies } = await HubJointure.avecFilet(sb, {
            requete: () => sb.from('supabaseAuthPrive_comments')
                .select('*, author:supabaseAuthPrive_profiles!author_hubisoccer_id(full_name, display_name, avatar_url)')
                .eq('parent_id', c.id)
                .order('created_at', { ascending: true })
                .limit(3),
            requeteSansJointure: () => sb.from('supabaseAuthPrive_comments')
                .select('*')
                .eq('parent_id', c.id)
                .order('created_at', { ascending: true })
                .limit(3),
            liens: [HubJointure.profil('author', 'author_hubisoccer_id', 'hubisoccer_id, full_name, display_name, avatar_url')]
        });
        feed.insertAdjacentHTML('beforeend', makeCommentCard(c, replies || []));
    }

    if (comments.length === 0 && !append) {
        feed.innerHTML = `<div class="c-empty"><p>Aucun commentaire. Soyez le premier !</p></div>`;
    }

    document.getElementById('loadMoreCommentsWrap').style.display = hasMoreComments ? 'block' : 'none';
}

function makeCommentCard(c, replies = []) {
    const author = c.author || {};
    const authorName = author.full_name || author.display_name || 'Utilisateur';
    const isOwn = c.author_hubisoccer_id === currentProfile.hubisoccer_id;
    const avatarUrl = author.avatar_url;
    const initials = getInitials(authorName);

    const avatarBlock = avatarUrl
        ? `<img class="cm-avatar" src="${escapeAttr(avatarUrl)}" alt="" onclick="openUserProfile('${escapeAttr(c.author_hubisoccer_id)}')" style="display:block;">`
        : `<div class="cm-avatar-initials" onclick="openUserProfile('${escapeAttr(c.author_hubisoccer_id)}')">${initials}</div>`;

    return `
        <div class="comment-card" id="cm_${escapeHtml(c.id)}">
            ${avatarBlock}
            <div class="cm-body">
                <div class="cm-bubble">
                    <div class="cm-author">
                        ${escapeHtml(authorName)}
                        ${author.role_code ? `<span class="cm-role-badge">${escapeHtml(author.role_code)}</span>` : ''}
                    </div>
                    <div class="cm-text">${formatText(c.content)}</div>
                    ${c.media_url ? `<div class="cm-media"><img src="${escapeAttr(c.media_url)}" alt="" onclick="openMediaZoom('${escapeHtml(c.media_url)}','image')"></div>` : ''}
                    ${c.audio_url ? `<div class="cm-audio"><audio controls src="${escapeAttr(c.audio_url)}"></audio></div>` : ''}
                </div>
                <div class="cm-footer">
                    <button class="cm-action-btn ${escapeHtml(c.liked_by_me ? 'liked' : '')}" onclick="likeComment('${escapeHtml(c.id)}', this)">
                        <i class="fa${escapeHtml(c.liked_by_me ? 's' : 'r')} fa-heart"></i> <span id="cmLike_${escapeHtml(c.id)}">${escapeHtml(c.likes_count || 0)}</span>
                    </button>
                    <button class="cm-action-btn" onclick="toggleReplyCompose('${escapeHtml(c.id)}')"><i class="fas fa-reply"></i> Répondre</button>
                    ${isOwn ? `<button class="cm-action-btn" style="color:var(--danger)" onclick="deleteComment('${escapeHtml(c.id)}')"><i class="fas fa-trash-alt"></i> Supprimer</button>` : ''}
                    <span class="cm-time">${timeSince(c.created_at)}</span>
                    ${c.edited ? '<span class="cm-edited">(modifié)</span>' : ''}
                </div>
                ${replies.length ? `<div class="cm-replies" id="replies_${escapeHtml(c.id)}">${replies.map(r => makeReplyCard(r)).join('')}</div>` : `<div class="cm-replies" id="replies_${escapeHtml(c.id)}"></div>`}
                <div id="replyCompose_${escapeHtml(c.id)}" style="display:none; margin-top:8px;">
                    <div class="cm-reply-compose">
                        <div class="cm-reply-avatar-initials">${getInitials(currentProfile.full_name || '')}</div>
                        <img src="${escapeAttr(currentProfile.avatar_url || '')}" alt="" style="display:${escapeHtml(currentProfile.avatar_url ? 'block' : 'none')}; width:26px;height:26px;border-radius:50%;">
                        <textarea rows="1" id="replyInput_${escapeHtml(c.id)}" placeholder="Répondre à ${escapeHtml(authorName)}..."></textarea>
                        <button onclick="sendReply('${escapeHtml(c.id)}')"><i class="fas fa-paper-plane"></i></button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function makeReplyCard(r) {
    const author = r.author || {};
    const authorName = author.full_name || author.display_name || 'Utilisateur';
    const avatarUrl = author.avatar_url;
    const initials = getInitials(authorName);
    return `
        <div class="cm-reply-card" id="cm_${escapeHtml(r.id)}">
            <div class="cm-reply-avatar-initials" onclick="openUserProfile('${escapeAttr(r.author_hubisoccer_id)}')" style="display:${avatarUrl ? 'none' : 'flex'};">
                ${initials}
            </div>
            <img class="cm-reply-avatar" src="${escapeAttr(avatarUrl || '')}" alt="" onclick="openUserProfile('${escapeAttr(r.author_hubisoccer_id)}')" style="display:${avatarUrl ? 'block' : 'none'};">
            <div class="cm-reply-bubble">
                <div class="cm-reply-author">${escapeHtml(authorName)}</div>
                <div class="cm-reply-text">${formatText(r.content)}</div>
                <div class="cm-footer">
                    <button class="cm-action-btn" onclick="likeComment('${escapeHtml(r.id)}', this)"><i class="far fa-heart"></i> ${escapeHtml(r.likes_count || 0)}</button>
                    <span class="cm-time">${timeSince(r.created_at)}</span>
                </div>
            </div>
        </div>
    `;
}

function toggleReplyCompose(commentId) {
    const el = document.getElementById(`replyCompose_${commentId}`);
    if (!el) return;
    const isOpen = el.style.display !== 'none';
    document.querySelectorAll('[id^="replyCompose_"]').forEach(e => e.style.display = 'none');
    if (!isOpen) { el.style.display = 'block'; document.getElementById(`replyInput_${commentId}`)?.focus(); }
}

async function sendReply(parentId) {
    const input = document.getElementById(`replyInput_${parentId}`);
    const content = input?.value.trim();
    if (!content) return;
    input.value = '';

    const { data, error } = await sb.from('supabaseAuthPrive_comments').insert({
        post_id: currentPost.id,
        author_hubisoccer_id: currentProfile.hubisoccer_id,
        content,
        parent_id: parentId
    // LOT A — ATTENTION : ici on N'UTILISE PAS avecFilet.
    //
    // Rejouer une INSERTION créerait un deuxième commentaire. On
    // insère donc sans jointure, et on rattache l'auteur — qu'on
    // connaît déjà, puisque c'est nous.
    }).select('*').single();

    if (error) { toast('Erreur envoi réponse : ' + error.message, 'error'); return; }
    if (data) data.author = currentProfile;

    const repliesContainer = document.getElementById(`replies_${parentId}`);
    if (repliesContainer) repliesContainer.insertAdjacentHTML('beforeend', makeReplyCard(data));
    document.getElementById(`replyCompose_${parentId}`).style.display = 'none';
    toast('Réponse envoyée ✅', 'success');

    const parentComment = comments.find(c => c.id === parentId);
    if (parentComment && parentComment.author_hubisoccer_id !== currentProfile.hubisoccer_id) {
        await sb.from('supabaseAuthPrive_notifications').insert({
            recipient_hubisoccer_id: parentComment.author_hubisoccer_id, type: 'reply',
            title: 'Nouvelle réponse', message: `${currentProfile.full_name} a répondu à votre commentaire.`,
            data: { link: `post-view.html?id=${currentPost.id}` }
        });
    }
}


// ========== DEBUT : ÉMOJIS & AUDIO DES COMMENTAIRES ==========
const PV_EMOJIS = ['😊','😂','❤️','👍','🔥','⚽','👏','🎉','🙏','😮','💪','🏆','🥳','🌟','😢','😡','🎯','🚀'];
let pvAudioRecorder = null;
let pvAudioChunks = [];
let pvAudioBlob = null;
let pvRecSeconds = 0;
let pvRecInterval = null;

function pvToggleEmojiPicker() {
    let picker = document.getElementById('pvEmojiPicker');
    if (picker) { picker.remove(); return; }

    picker = document.createElement('div');
    picker.id = 'pvEmojiPicker';
    picker.className = 'pv-emoji-picker';
    picker.innerHTML = PV_EMOJIS.map(e => `<span>${e}</span>`).join('');

    const anchor = document.getElementById('commentEmojiBtn');
    anchor.parentElement.appendChild(picker);

    picker.querySelectorAll('span').forEach(el => {
        el.addEventListener('click', () => {
            const input = document.getElementById('mainCommentInput');
            input.value += el.textContent;
            input.focus();
            picker.remove();
        });
    });

    setTimeout(() => {
        document.addEventListener('click', function hide(ev) {
            if (!picker.contains(ev.target) && ev.target !== anchor) {
                picker.remove();
                document.removeEventListener('click', hide);
            }
        });
    }, 10);
}

// Choisit un format d'enregistrement réellement lisible par l'appareil
function pvPickAudioFormat() {
    const candidates = [
        { mime: 'audio/mp4', ext: 'm4a' },
        { mime: 'audio/webm;codecs=opus', ext: 'webm' },
        { mime: 'audio/webm', ext: 'webm' },
        { mime: 'audio/ogg;codecs=opus', ext: 'ogg' }
    ];
    if (window.MediaRecorder && MediaRecorder.isTypeSupported) {
        for (const c of candidates) if (MediaRecorder.isTypeSupported(c.mime)) return c;
    }
    return { mime: '', ext: 'webm' };
}

async function pvStartAudio() {
    if (pvAudioRecorder && pvAudioRecorder.state === 'recording') { pvStopAudio(); return; }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const fmt = pvPickAudioFormat();
        try {
            pvAudioRecorder = fmt.mime ? new MediaRecorder(stream, { mimeType: fmt.mime }) : new MediaRecorder(stream);
        } catch (e) {
            pvAudioRecorder = new MediaRecorder(stream);
        }
        pvAudioChunks = [];
        pvRecSeconds = 0;
        pvAudioRecorder.ondataavailable = e => pvAudioChunks.push(e.data);
        pvAudioRecorder.onstop = () => {
            const realMime = (pvAudioRecorder.mimeType || fmt.mime || 'audio/webm').split(';')[0];
            pvAudioBlob = new Blob(pvAudioChunks, { type: realMime });
            stream.getTracks().forEach(t => t.stop());
            pvShowAudioPreview();
        };
        pvAudioRecorder.start();

        const btn = document.getElementById('commentAudioBtn');
        btn.classList.add('recording');
        btn.innerHTML = '<i class="fas fa-stop"></i>';
        pvRecInterval = setInterval(() => {
            pvRecSeconds++;
            btn.title = `Enregistrement ${pvRecSeconds}s — cliquer pour arrêter`;
            if (pvRecSeconds >= 120) pvStopAudio();
        }, 1000);
        toast('Enregistrement en cours…', 'info');
    } catch (err) {
        toast('Micro non disponible', 'error');
    }
}

function pvStopAudio() {
    if (pvAudioRecorder && pvAudioRecorder.state !== 'inactive') pvAudioRecorder.stop();
    clearInterval(pvRecInterval);
    const btn = document.getElementById('commentAudioBtn');
    btn.classList.remove('recording');
    btn.innerHTML = '<i class="fas fa-microphone"></i>';
    btn.title = 'Commentaire audio';
}

function pvShowAudioPreview() {
    const preview = document.getElementById('commentMediaPreview');
    const url = URL.createObjectURL(pvAudioBlob);
    preview.innerHTML = `
        <div class="pv-audio-preview">
            <audio controls src="${escapeAttr(url)}"></audio>
            <button class="remove-comment-media" onclick="pvDiscardAudio()" title="Supprimer"><i class="fas fa-trash-alt"></i></button>
        </div>`;
    preview.style.display = 'block';
}

function pvDiscardAudio() {
    pvAudioBlob = null;
    const preview = document.getElementById('commentMediaPreview');
    preview.innerHTML = '';
    preview.style.display = 'none';
}
window.pvDiscardAudio = pvDiscardAudio;
// ========== FIN : ÉMOJIS & AUDIO DES COMMENTAIRES ==========

async function sendComment() {
    const input = document.getElementById('mainCommentInput');
    const content = input.value.trim();
    if (!content && !commentMediaFile && !pvAudioBlob) { toast('Écris un commentaire', 'warning'); return; }

    const btn = document.getElementById('sendCommentBtn');
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    try {
        let mediaUrl = null;
        if (commentMediaFile) {
            const ext = commentMediaFile.name.split('.').pop();
            const path = `comments/${currentProfile.hubisoccer_id}/${Date.now()}.${ext}`;
            const { error: upErr } = await sb.storage.from('post_media').upload(path, commentMediaFile);
            if (!upErr) {
                const { data: urlData } = sb.storage.from('post_media').getPublicUrl(path);
                mediaUrl = urlData.publicUrl;
            }
            commentMediaFile = null;
            document.getElementById('commentMediaPreview').style.display = 'none';
        }

        let audioUrl = null;
        if (pvAudioBlob) {
            const mime = pvAudioBlob.type || 'audio/webm';
            const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
            const path = `comments/${currentProfile.hubisoccer_id}/audio_${Date.now()}.${ext}`;
            const { error: aErr } = await sb.storage.from('post_media').upload(path, pvAudioBlob, { contentType: mime });
            if (!aErr) {
                const { data: aUrl } = sb.storage.from('post_media').getPublicUrl(path);
                audioUrl = aUrl.publicUrl;
            }
            pvDiscardAudio();
        }

        const { data, error } = await sb.from('supabaseAuthPrive_comments').insert({
            post_id: currentPost.id,
            author_hubisoccer_id: currentProfile.hubisoccer_id,
            content: content || null,
            media_url: mediaUrl,
            audio_url: audioUrl,
            parent_id: null
        // LOT A — même raison qu'au-dessus : pas de filet sur une
        // insertion, sinon le commentaire partirait en double.
        }).select('*').single();

        if (error) throw error;
        if (data) data.author = currentProfile;

        document.getElementById('commentsFeed').insertAdjacentHTML('afterbegin', makeCommentCard(data, []));
        input.value = ''; input.style.height = 'auto';
        // Affichage optimiste, puis recomptage exact.
        currentPost.comments_count = (currentPost.comments_count || 0) + 1;
        document.getElementById('commentCount').textContent = currentPost.comments_count;
        await refreshCommentsCount();

        if (currentPost.author_hubisoccer_id !== currentProfile.hubisoccer_id) {
            await sb.from('supabaseAuthPrive_notifications').insert({
                recipient_hubisoccer_id: currentPost.author_hubisoccer_id, type: 'comment',
                title: 'Nouveau commentaire', message: `${currentProfile.full_name} a commenté votre publication.`,
                data: { link: `post-view.html?id=${currentPost.id}` }
            });
        }
    } catch (err) {
        toast('Erreur commentaire : ' + err.message, 'error');
    } finally {
        btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Commenter';
    }
}

async function likeComment(commentId, btn) {
    const liked = btn.classList.contains('liked');
    const countEl = btn.querySelector('span');
    const comment = comments.find(c => c.id === commentId);
    if (!comment) return;

    if (liked) {
        btn.classList.remove('liked'); btn.querySelector('i').className = 'far fa-heart';
        if (countEl) countEl.textContent = Math.max(0, (comment.likes_count || 1) - 1);
        await sb.from('supabaseAuthPrive_comment_likes').delete().eq('comment_id', commentId).eq('user_hubisoccer_id', currentProfile.hubisoccer_id);
    } else {
        btn.classList.add('liked'); btn.querySelector('i').className = 'fas fa-heart';
        if (countEl) countEl.textContent = (comment.likes_count || 0) + 1;
        await sb.from('supabaseAuthPrive_comment_likes').insert({ comment_id: commentId, user_hubisoccer_id: currentProfile.hubisoccer_id });
    }
    // Recomptage exact du nombre de « j'aime » du commentaire.
    //
    // Avant, le total ecrit en base etait relu depuis le TEXTE du
    // bouton (parseInt sur le contenu affiche). Si deux personnes
    // aimaient le meme commentaire au meme moment, chacune ecrivait
    // sa propre valeur d'ecran et un like disparaissait. Pire : si
    // l'affichage etait vide, parseInt renvoyait NaN et le compteur
    // passait a null en base.
    const total = await syncPostCounter(
        'supabaseAuthPrive_comment_likes', 'likes_count', 'comment_id', commentId
    );

    if (total === null) return;

    comment.likes_count = total;
    if (countEl) countEl.textContent = total;

    await sb.from('supabaseAuthPrive_comments')
        .update({ likes_count: total })
        .eq('id', commentId);
}

async function deleteComment(commentId) {
    if (!confirm('Supprimer ce commentaire ?')) return;
    await sb.from('supabaseAuthPrive_comments').delete().eq('id', commentId);
    document.getElementById(`cm_${commentId}`)?.remove();
    currentPost.comments_count = Math.max(0, (currentPost.comments_count || 1) - 1);
    document.getElementById('commentCount').textContent = currentPost.comments_count;
    await refreshCommentsCount();
    toast('Commentaire supprimé', 'success');
}

function focusCommentInput() {
    document.getElementById('mainCommentInput')?.focus();
    window.scrollTo({ top: document.getElementById('commentsSection').offsetTop - 80, behavior: 'smooth' });
}

async function loadAuthorCard(author, community) {
    if (!author) return;
    const isOwn = author.hubisoccer_id === currentProfile.hubisoccer_id;

    document.getElementById('authorName').textContent = author.full_name || author.display_name || 'Utilisateur';
    document.getElementById('authorHandle').textContent = author.feed_id ? '@' + author.feed_id : '';
    document.getElementById('authorRole').textContent = author.role_code || '';
    document.getElementById('authorBio').textContent = author.bio || '';
    document.getElementById('authorFollowers').textContent = community?.followers_count || 0;
    document.getElementById('authorPosts').textContent = community?.posts_count || 0;

    const avatarUrl = author.avatar_url;
    const avatar = document.getElementById('authorAvatar');
    const initials = document.getElementById('authorAvatarInitials');
    if (avatarUrl && avatarUrl !== '') {
        avatar.src = avatarUrl;
        avatar.style.display = 'block';
        initials.style.display = 'none';
    } else {
        avatar.style.display = 'none';
        initials.style.display = 'flex';
        initials.textContent = getInitials(author.full_name || '');
    }

    document.getElementById('authorActions').innerHTML = isOwn
        ? `<a class="btn-outline" href="feed.html" style="flex:1;text-align:center"><i class="fas fa-edit"></i> Mon feed</a>`
        : `<button class="btn-primary" id="authorFollowBtn" onclick="toggleFollow('${escapeHtml(author.hubisoccer_id)}', this)" style="flex:1"><i class="fas fa-user-plus"></i> S'abonner</button>
           <a class="btn-outline" href="../messagerie/conversation.html?to=${urlSure(author.hubisoccer_id)}"><i class="fas fa-envelope"></i></a>`;

    const { data: follow } = await sb.from('supabaseAuthPrive_follows')
        .select('id').eq('follower_hubisoccer_id', currentProfile.hubisoccer_id)
        .eq('following_hubisoccer_id', author.hubisoccer_id).maybeSingle();
    if (follow) {
        const fb = document.getElementById('authorFollowBtn');
        if (fb) { fb.innerHTML = '<i class="fas fa-user-check"></i> Abonné'; fb.classList.remove('btn-primary'); fb.classList.add('btn-outline'); }
    }

    document.getElementById('authorCard').style.display = 'block';
}

async function loadRelatedPosts(userId, excludeId) {
    const { data } = await sb.from('supabaseAuthPrive_posts')
        .select('id, content, media_url, created_at, likes_count')
        .eq('author_hubisoccer_id', userId)
        .neq('id', excludeId)
        .order('created_at', { ascending: false })
        .limit(4);

    if (!data || data.length === 0) return;
    document.getElementById('relatedPosts').innerHTML = data.map(p => `
        <div class="related-post-item" onclick="window.location.href='post-view.html?id=${escapeHtml(p.id)}'">
            ${p.media_url && p.media_url.match(/\.(jpg|jpeg|png|gif|webp)$/i)
                ? `<img class="related-thumb" src="${escapeAttr(p.media_url)}" alt="" onerror="this.style.display='none'">`
                : `<div class="related-thumb" style="display:flex;align-items:center;justify-content:center;font-size:1.2rem">📝</div>`}
            <div class="related-info">
                <h5>${escapeHtml(p.content?.substring(0, 80) || 'Publication')}</h5>
                <div class="related-meta"><i class="fas fa-heart" style="color:var(--danger)"></i> ${escapeHtml(p.likes_count || 0)} · ${timeSince(p.created_at)}</div>
            </div>
        </div>
    `).join('');
    document.getElementById('relatedCard').style.display = 'block';
}

async function toggleFollow(userId, btn) {
    const { data: existing } = await sb.from('supabaseAuthPrive_follows')
        .select('id').eq('follower_hubisoccer_id', currentProfile.hubisoccer_id)
        .eq('following_hubisoccer_id', userId).maybeSingle();

    if (existing) {
        await sb.from('supabaseAuthPrive_follows').delete().eq('id', existing.id);
        btn.innerHTML = '<i class="fas fa-user-plus"></i> S\'abonner';
        btn.classList.remove('btn-outline'); btn.classList.add('btn-primary');
    } else {
        await sb.from('supabaseAuthPrive_follows').insert({ follower_hubisoccer_id: currentProfile.hubisoccer_id, following_hubisoccer_id: userId });
        btn.innerHTML = '<i class="fas fa-user-check"></i> Abonné';
        btn.classList.remove('btn-primary'); btn.classList.add('btn-outline');
        await sb.from('supabaseAuthPrive_notifications').insert({
            recipient_hubisoccer_id: userId, type: 'follow',
            title: 'Nouvel abonné', message: `${currentProfile.full_name} s'est abonné à votre communauté.`,
            data: { link: `profil-feed.html?id=${currentProfile.hubisoccer_id}` }
        });
    }
}

function showLikes() {
    const list = document.getElementById('likesList');
    list.innerHTML = '<li style="padding:16px;color:var(--gray);text-align:center">Chargement...</li>';
    openModal('modalLikes');
    HubJointure.avecFilet(sb, {
        requete: () => sb.from('supabaseAuthPrive_post_likes')
            .select('user_hubisoccer_id, profiles:supabaseAuthPrive_profiles!user_hubisoccer_id(full_name, display_name, avatar_url)')
            .eq('post_id', currentPost.id)
            .limit(30),
        requeteSansJointure: () => sb.from('supabaseAuthPrive_post_likes')
            .select('user_hubisoccer_id')
            .eq('post_id', currentPost.id)
            .limit(30),
        liens: [HubJointure.profil('profiles', 'user_hubisoccer_id', 'hubisoccer_id, full_name, display_name, avatar_url')]
    })
        .then(({ data }) => {
            list.innerHTML = (data || []).map(l => {
                const p = l.profiles || {};
                const name = p.full_name || p.display_name || 'Utilisateur';
                const avatarUrl = p.avatar_url;
                return `<li class="pv-user-item" onclick="openUserProfile('${escapeAttr(l.user_hubisoccer_id)}')">
                    ${avatarUrl ? `<img src="${escapeAttr(avatarUrl)}" alt="">` : `<div class="pv-user-avatar-initials">${getInitials(name)}</div>`}
                    <span class="pv-user-item-name">${escapeHtml(name)}</span>
                </li>`;
            }).join('') || '<li style="padding:16px;color:var(--gray);text-align:center">Aucun j\'aime</li>';
        });
}

function showDislikes() {
    const list = document.getElementById('dislikesList');
    list.innerHTML = '<li style="padding:16px;color:var(--gray);text-align:center">Chargement...</li>';
    openModal('modalDislikes');
    HubJointure.avecFilet(sb, {
        requete: () => sb.from('supabaseAuthPrive_post_dislikes')
            .select('user_hubisoccer_id, profiles:supabaseAuthPrive_profiles!user_hubisoccer_id(full_name, display_name, avatar_url)')
            .eq('post_id', currentPost.id)
            .limit(30),
        requeteSansJointure: () => sb.from('supabaseAuthPrive_post_dislikes')
            .select('user_hubisoccer_id')
            .eq('post_id', currentPost.id)
            .limit(30),
        liens: [HubJointure.profil('profiles', 'user_hubisoccer_id', 'hubisoccer_id, full_name, display_name, avatar_url')]
    })
        .then(({ data }) => {
            list.innerHTML = (data || []).map(l => {
                const p = l.profiles || {};
                const name = p.full_name || p.display_name || 'Utilisateur';
                const avatarUrl = p.avatar_url;
                return `<li class="pv-user-item" onclick="openUserProfile('${escapeAttr(l.user_hubisoccer_id)}')">
                    ${avatarUrl ? `<img src="${escapeAttr(avatarUrl)}" alt="">` : `<div class="pv-user-avatar-initials">${getInitials(name)}</div>`}
                    <span class="pv-user-item-name">${escapeHtml(name)}</span>
                </li>`;
            }).join('') || '<li style="padding:16px;color:var(--gray);text-align:center">Aucun dislike</li>';
        });
}

async function editCurrentPost() {
    document.getElementById('pvDropdown').classList.remove('show');
    const newContent = prompt('Modifier la publication :', currentPost.content || '');
    if (newContent === null) return;
    await sb.from('supabaseAuthPrive_posts').update({ content: newContent, edited: true }).eq('id', currentPost.id);
    currentPost.content = newContent; currentPost.edited = true;
    renderPost(currentPost);
    toast('Publication modifiée ✅', 'success');
}

async function deleteCurrentPost() {
    document.getElementById('pvDropdown').classList.remove('show');
    document.getElementById('confirmTitle').textContent = 'Supprimer la publication';
    document.getElementById('confirmDesc').textContent = 'Cette action est irréversible.';
    document.getElementById('confirmActionBtn').onclick = async function() {
        await sb.from('supabaseAuthPrive_posts').delete().eq('id', currentPost.id);
        closeModal('modalConfirm');
        toast('Publication supprimée', 'success');
        setTimeout(() => window.location.href = 'feed.html', 1000);
    };
    openModal('modalConfirm');
}

function sharePost(network) {
    const url = `${window.location.origin}/hubisoccer/hubisapp/shared/community/post-view.html?id=${currentPost.id}`;
    const text = currentPost.content?.substring(0, 100) || 'Découvrez cette publication sur HubISoccer';
    const shareUrls = {
        facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
        twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
        whatsapp: `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`
    };
    if (network === 'copy') { navigator.clipboard.writeText(url); toast('Lien copié !', 'success'); }
    else { window.open(shareUrls[network], '_blank'); }
    closeModal('modalShare');
    sb.from('supabaseAuthPrive_posts').update({ shares_count: (currentPost.shares_count || 0) + 1 }).eq('id', currentPost.id);
}

async function submitReport() {
    const reason = document.querySelector('input[name="reportReason"]:checked')?.value;
    if (!reason) { toast('Sélectionne une raison', 'warning'); return; }
    const details = document.getElementById('reportDetails').value.trim();
    const { error } = await sb.from('supabaseAuthPrive_reports').insert({
        post_id: currentPost.id,
        reporter_hubisoccer_id: currentProfile.hubisoccer_id,
        reason,
        details
    });
    if (error) { toast('Signalement non envoyé — ' + describeDbError(error), 'error'); return; }
    closeModal('modalReport');
    toast('Signalement envoyé. Merci !', 'success');
}

function openMediaZoom(url, type) {
    const viewer = document.getElementById('mediaViewer');
    viewer.innerHTML = type === 'video'
        ? `<video src="${escapeAttr(url)}" controls autoplay style="max-width:90vw;max-height:80vh;border-radius:8px"></video>`
        : `<img src="${escapeAttr(url)}" alt="" style="max-width:90vw;max-height:80vh;border-radius:8px">`;
    openModal('modalMedia');
}

function openUserProfile(userId) {
    window.location.href = `profil-feed.html?id=${userId}`;
}

function removeCommentMedia() {
    commentMediaFile = null;
    document.getElementById('commentMediaPreview').style.display = 'none';
}

async function init() {
    setLoader(true, 'Chargement du profil...', 20);
    const sessionOk = await initSessionAndProfile();
    if (!sessionOk) return;

    const params = new URLSearchParams(window.location.search);
    const postId = params.get('id');
    if (!postId) { window.location.href = 'feed.html'; return; }

    setLoader(true, 'Chargement de la publication...', 60);
    const post = await loadPost(postId);
    setLoader(false);
    if (!post) return;

    await loadComments();
    subscribeComments();

    const ta = document.getElementById('mainCommentInput');
    ta.addEventListener('input', function() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; });
    ta.addEventListener('keydown', function(e) { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); sendComment(); } });

    document.getElementById('sendCommentBtn').addEventListener('click', sendComment);
    document.getElementById('loadMoreCommentsBtn').addEventListener('click', function() { loadComments(true); });
    document.getElementById('commentSort').addEventListener('change', function() { commentOffset = 0; comments = []; loadComments(false); });

    document.getElementById('commentMediaBtn').addEventListener('click', function() { document.getElementById('commentMediaInput').click(); });
    document.getElementById('commentEmojiBtn')?.addEventListener('click', function(e) { e.stopPropagation(); pvToggleEmojiPicker(); });
    document.getElementById('commentAudioBtn')?.addEventListener('click', pvStartAudio);
    document.getElementById('menuToggle')?.addEventListener('click', function() { window.location.href = 'feed.html'; });
    document.getElementById('commentMediaInput').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (!file) return;
        commentMediaFile = file;
        const url = URL.createObjectURL(file);
        const preview = document.getElementById('commentMediaPreview');
        preview.innerHTML = `<div style="position:relative"><img src="${escapeAttr(url)}" style="max-height:120px;border-radius:8px"><button class="remove-comment-media" onclick="removeCommentMedia()"><i class="fas fa-times"></i></button></div>`;
        preview.style.display = 'block';
    });

    document.querySelectorAll('.share-btn-pv').forEach(function(btn) { btn.addEventListener('click', function() { sharePost(btn.dataset.network); }); });
    document.getElementById('submitReportBtn').addEventListener('click', submitReport);

    document.getElementById('userMenu').addEventListener('click', function(e) { e.stopPropagation(); document.getElementById('userDropdown').classList.toggle('show'); });
    document.addEventListener('click', function() { const dd = document.getElementById('userDropdown'); if (dd) dd.classList.remove('show'); });
    document.getElementById('dropLogout').addEventListener('click', logout);

    document.querySelectorAll('.c-modal').forEach(function(m) { m.addEventListener('click', function(e) { if (e.target === m) closeModal(m.id); }); });
}

function subscribeComments() {
    commentSubscription = sb.channel(`post_comments_${currentPost.id}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'supabaseAuthPrive_comments', filter: `post_id=eq.${currentPost.id}` }, async function(payload) {
            const c = payload.new;
            if (c.author_hubisoccer_id === currentProfile.hubisoccer_id) return;
            if (!c.parent_id) {
                const { data: author } = await sb.from('supabaseAuthPrive_profiles').select('full_name, display_name, avatar_url, role_code').eq('hubisoccer_id', c.author_hubisoccer_id).single();
                document.getElementById('commentsFeed').insertAdjacentHTML('afterbegin', makeCommentCard({ ...c, author }, []));
                // Recomptage exact plutot qu'un increment en memoire :
                // si plusieurs commentaires arrivent en rafale pendant
                // que la page est ouverte, le total reste juste.
                await refreshCommentsCount();
            }
        })
        .subscribe();
}

window.openUserProfile = openUserProfile;
window.toggleFollow = toggleFollow;
window.toggleLike = toggleLike;
window.toggleDislike = toggleDislike;
window.toggleSave = toggleSave;
window.togglePostMenu = togglePostMenu;
window.toggleReplyCompose = toggleReplyCompose;
window.sendReply = sendReply;
window.likeComment = likeComment;
window.deleteComment = deleteComment;
window.editCurrentPost = editCurrentPost;
window.deleteCurrentPost = deleteCurrentPost;
window.votePoll = votePoll;
window.openMediaZoom = openMediaZoom;
window.showLikes = showLikes;
window.showDislikes = showDislikes;
window.removeCommentMedia = removeCommentMedia;

document.addEventListener('DOMContentLoaded', init);

// ========== DEBUT : ECHAPPEMENT ==========
// Du texte venu de la base ne doit jamais entrer dans innerHTML
// tel quel : un champ valant « <img src=x onerror=...> »
// s'executerait chez celui qui consulte la page.
function escapeHtml(v) {
    return String(v === null || v === undefined ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// ========== FIN : ECHAPPEMENT ==========

// ========== DEBUT : ADRESSE SURE ==========
// Dans un href= ou un src=, echapper les guillemets ne suffit pas :
// « javascript:alert(1) » s'execute SANS sortir de l'attribut. On
// n'accepte donc que http(s), une image en data:, ou un chemin
// relatif sans deux-points — donc sans schema possible.
function urlSure(u) {
    const s = String(u === null || u === undefined ? '' : u).trim();
    const accepte =
        /^https?:\/\/[^\s"'<>]+$/i.test(s)
        || /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+\/=]+$/i.test(s)
        // « //evil.example.com » n'a pas de schema et passait ce
        // filtre : c'est une adresse RELATIVE AU PROTOCOLE, le
        // navigateur y ajoute https: et part sur un autre domaine.
        || (s.slice(0, 2) !== '//' && /^[A-Za-z0-9_\-.\/]+$/.test(s));
    return accepte ? s.replace(/"/g, '&quot;') : '';
}
// ========== FIN : ADRESSE SURE ==========
// ========== DEBUT : tournoi/gerer-equipe.js (version intégrale et définitive, sans aucune troncature) ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabasePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ============================================================
   TRADUCTIONS
   ============================================================ */
const translations = {
    fr: {
        'loader.message': 'Chargement...',
        'gerer.logout': 'Déconnexion',
        'gerer.dashboard': 'Tableau de bord',
        'gerer.title': 'Mon équipe',
        'gerer.composer': 'Composer l\'équipe',
        'gerer.matchs': 'Matchs',
        'gerer.classement': 'Classement',
        'gerer.messagerie': 'Messages',
        'gerer.portefeuille': 'Portefeuille',
        'gerer.importer': 'Importer les inscrits',
        'gerer.creer_equipe': 'Nouvelle équipe',
        'gerer.enregistrer_tout': 'Enregistrer tout',
        'gerer.disponibles': 'Joueurs disponibles',
        'gerer.mes_equipes': 'Mes équipes',
        'gerer.repartition_groupes': 'Répartition en groupes',
        'gerer.info_disponibles': 'Touchez « Ajouter » (ou glissez le joueur) pour le placer dans une équipe. Pour le retirer : glissez-le ici ou touchez ✕ dans l\'équipe.',
        'gerer.renommer': 'Renommer',
        'gerer.supprimer_equipe': 'Supprimer l\'équipe',
        'gerer.places_restantes': '{count} place(s) restante(s)',
        'gerer.complet': 'Complet',
        'gerer.ajouter': 'Ajouter',
        'gerer.ajouter_titre': 'Ajouter à quelle équipe ?',
        'gerer.groupe': 'Groupe',
        'gerer.sans_groupe': 'Sans groupe',
        'gerer.nom_nouvelle_equipe': 'Nom de la nouvelle équipe',
        'gerer.nouveau_nom': 'Nouveau nom de l\'équipe',
        'gerer.confirmer_suppression': 'Les joueurs de cette équipe redeviendront disponibles.',
        'gerer.valider': 'Valider',
        'gerer.annuler': 'Annuler',
        'gerer.supprimer': 'Supprimer',
        'gerer.joueur_ajoute': 'Joueur ajouté à l\'équipe',
        'gerer.joueur_retire': 'Joueur retiré de l\'équipe',
        'gerer.groupe_ok': 'Groupe mis à jour',
        'gerer.nom_requis': 'Saisissez un nom.',
        'gerer.aucun_inscrit': 'Aucun inscrit trouvé pour ce code.',
        'gerer.aucune_equipe': 'Aucune équipe créée.',
        'gerer.aucun_disponible': 'Tous les joueurs sont assignés.',
        'gerer.sauvegarde_ok': 'Composition enregistrée avec succès.',
        'gerer.sauvegarde_erreur': 'Erreur lors de la sauvegarde.',
        'gerer.equipe_non_trouvee': 'Équipe non trouvée',
        'gerer.non_autorise': 'Vous n\'êtes pas autorisé à gérer cette équipe.',
        'footer.badge1': 'Conformité APDP Bénin',
        'footer.badge2': 'Règlementation FIFA',
        'footer.badge3': 'Triple Projet Sport-Études-Carrière',
        'footer.tel': '📞 +229 01 95 97 31 57',
        'footer.email': '📧 contacthubisoccer@gmail.com',
        'footer.rccm': 'RCCM : RB/ABC/24 A 111814 | IFU : 0201910800236',
        'footer.copyright': '© 2026 HubISoccer - Ozawa. Tous droits réservés.'
    },
    en: {
        'loader.message': 'Loading...',
        'gerer.logout': 'Logout',
        'gerer.dashboard': 'Dashboard',
        'gerer.title': 'My team',
        'gerer.composer': 'Compose team',
        'gerer.matchs': 'Matches',
        'gerer.classement': 'Ranking',
        'gerer.messagerie': 'Messages',
        'gerer.portefeuille': 'Wallet',
        'gerer.importer': 'Import registered',
        'gerer.creer_equipe': 'New team',
        'gerer.enregistrer_tout': 'Save all',
        'gerer.disponibles': 'Available players',
        'gerer.mes_equipes': 'My teams',
        'gerer.repartition_groupes': 'Group distribution',
        'gerer.info_disponibles': 'Tap “Add” (or drag the player) to place them in a team. To remove: drag them here or tap ✕ in the team.',
        'gerer.renommer': 'Rename',
        'gerer.supprimer_equipe': 'Delete team',
        'gerer.places_restantes': '{count} spot(s) left',
        'gerer.complet': 'Full',
        'gerer.ajouter': 'Add',
        'gerer.ajouter_titre': 'Add to which team?',
        'gerer.groupe': 'Group',
        'gerer.sans_groupe': 'No group',
        'gerer.nom_nouvelle_equipe': 'Name of the new team',
        'gerer.nouveau_nom': 'New team name',
        'gerer.confirmer_suppression': 'The players of this team will become available again.',
        'gerer.valider': 'OK',
        'gerer.annuler': 'Cancel',
        'gerer.supprimer': 'Delete',
        'gerer.joueur_ajoute': 'Player added to the team',
        'gerer.joueur_retire': 'Player removed from the team',
        'gerer.groupe_ok': 'Group updated',
        'gerer.nom_requis': 'Enter a name.',
        'gerer.aucun_inscrit': 'No registered found for this code.',
        'gerer.aucune_equipe': 'No team created.',
        'gerer.aucun_disponible': 'All players are assigned.',
        'gerer.sauvegarde_ok': 'Composition saved successfully.',
        'gerer.sauvegarde_erreur': 'Error during save.',
        'gerer.equipe_non_trouvee': 'Team not found',
        'gerer.non_autorise': 'You are not authorized to manage this team.',
        'footer.badge1': 'APDP Benin Compliance',
        'footer.badge2': 'FIFA Regulations',
        'footer.badge3': 'Triple Project Sport-Studies-Career',
        'footer.tel': '📞 +229 01 95 97 31 57',
        'footer.email': '📧 contacthubisoccer@gmail.com',
        'footer.rccm': 'RCCM : RB/ABC/24 A 111814 | IFU : 0201910800236',
        'footer.copyright': '© 2026 HubISoccer - Ozawa. All rights reserved.'
    }
};

let currentLang = localStorage.getItem('gerer_lang') || navigator.language.split('-')[0];
if (!translations[currentLang]) currentLang = 'fr';

function t(key, params = {}) {
    let text = translations[currentLang]?.[key] || translations.fr[key] || key;
    for (const [k, v] of Object.entries(params)) text = text.replace(`{${k}}`, v);
    return text;
}

function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (key) {
            if (el.tagName === 'INPUT' && el.getAttribute('data-i18n-placeholder')) el.placeholder = t(key);
            else el.innerHTML = t(key);
        }
    });
}

function changeLanguage(lang) {
    if (translations[lang]) {
        currentLang = lang;
        localStorage.setItem('gerer_lang', lang);
        applyTranslations();
        chargerInterface();
    }
}
/* FIN TRADUCTIONS */

/* ============================================================
   SESSION
   ============================================================ */
const userId = sessionStorage.getItem('tournoi_user_id');
const userToken = sessionStorage.getItem('tournoi_token');
const userRole = sessionStorage.getItem('tournoi_role');
const userNom = sessionStorage.getItem('tournoi_nom');
const tournoiId = sessionStorage.getItem('tournoi_tournoi_id');

if (!userId || !userToken) {
    sessionStorage.clear();
    // replace et non href : une page a moitie construite ne doit pas
    // rester dans l'historique, sinon le bouton Retour y ramene.
    window.location.replace('connexion-tournoi.html');
    // ARRETER le script. Sans cela il continuait de s'executer pendant
    // que le navigateur demonte le document : les lignes suivantes
    // trouvaient null et levaient une TypeError, ce qui faisait croire
    // a un defaut de la page alors qu'il s'agissait d'une simple
    // absence de session.
    throw new Error('Session absente : redirection vers la connexion.');
}
document.getElementById('userName').textContent = userNom || sessionStorage.getItem('tournoi_login');

if (userRole !== 'capitaine') {
    document.body.innerHTML = '<main><div class="acces-refuse"><i class="fas fa-lock"></i><h2>' + t('gerer.non_autorise') + '</h2></div></main>';
    // ARRETER le script : le corps de la page vient d'etre remplace, donc
    // les elements utilises plus bas (boutons, listes...) n'existent plus
    // et leur recherche renverrait null. Sans cet arret, chaque visiteur
    // qui n'est pas capitaine provoquait une TypeError dans la console.
    throw new Error('Role non autorise : arret du script.');
}
/* FIN SESSION */

/* ============================================================
   VARIABLES GLOBALES
   ============================================================ */
let equipeCapitaine = null;
let tousInscrits = [];
let toutesEquipes = [];
let groupesActuels = { A: [], B: [], C: [], D: [] };
let joueursMaxParEquipe = 10;
/* FIN VARIABLES */

/* ============================================================
   UTILITAIRES
   ============================================================ */
function showToast(message, type = 'info', duration = 20000) {
    let container = document.getElementById('toastContainer');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toastContainer';
        container.className = 'toast-container';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<div class="toast-content">${escapeHtml(message)}</div><button class="toast-close">×</button>`;
    container.appendChild(toast);
    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    setTimeout(() => toast.remove(), duration);
}

function escapeHtml(str) {
    // Converti AVANT d'echapper : un nombre — un prix, une
    // quantite, un identifiant — ferait lever
    // « .replace is not a function », et l'exception remonte
    // dans le try qui entoure le chargement : la page annonce
    // une erreur alors que les donnees sont bien arrivees.
    str = (str === null || str === undefined) ? '' : String(str);
    if (!str) return '';
    // Le guillemet et l'apostrophe sont indispensables : sans
    // eux, une valeur venue de la base SORT de l'attribut.
    // Mesure du 30/11 : « " onerror="..." » injectait un vrai
    // attribut onerror, et le code s'executait.
    return str.replace(/[&<>"']/g, function (c) {
        if (c === '&') return '&amp;';
        if (c === '<') return '&lt;';
        if (c === '>') return '&gt;';
        if (c === '"') return '&quot;';
        return '&#39;';
    });
}

function showLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'flex'; }
function hideLoader() { const l = document.getElementById('globalLoader'); if (l) l.style.display = 'none'; }
/* FIN UTILITAIRES */

/* ============================================================
   FENÊTRES DANS LA PAGE
   Remplacent prompt() et confirm() : ces fenêtres du navigateur sont
   bloquées ou refermées d'office par de nombreux navigateurs mobiles
   (navigateur intégré, mode application, « ne plus afficher de
   boîtes de dialogue ») ; le bouton semblait alors ne rien faire.
   ============================================================ */
function dialogue(opts) {
    return new Promise(resolve => {
        const precedent = document.activeElement;
        const voile = document.createElement('div');
        voile.className = 'dlg-voile';
        voile.innerHTML = `<div class="dlg-boite" role="dialog" aria-modal="true" aria-labelledby="dlgTitre">
            <h3 id="dlgTitre">${escapeHtml(opts.titre)}</h3>
            ${opts.message ? `<p class="dlg-msg">${escapeHtml(opts.message)}</p>` : ''}
            ${opts.champ ? `<input class="dlg-champ" type="text" maxlength="${Number(opts.champ.max) || 80}" value="${escapeHtml(opts.champ.valeur || '')}" autocomplete="off" aria-label="${escapeHtml(opts.titre)}">
                <div class="dlg-erreur" aria-live="polite"></div>` : ''}
            ${opts.choix ? `<div class="dlg-choix">${opts.choix.map((c, i) => `<button type="button" class="dlg-option" data-i="${i}"${c.desactive ? ' disabled' : ''}><span>${escapeHtml(c.libelle)}</span><small>${escapeHtml(c.detail || '')}</small></button>`).join('')}</div>` : ''}
            <div class="dlg-actions">
                <button type="button" class="dlg-annuler">${escapeHtml(t('gerer.annuler'))}</button>
                ${opts.choix ? '' : `<button type="button" class="dlg-ok${opts.danger ? ' danger' : ''}">${escapeHtml(opts.ok || t('gerer.valider'))}</button>`}
            </div>
        </div>`;
        document.body.appendChild(voile);
        const champ = voile.querySelector('.dlg-champ');
        const annule = champ || opts.choix ? null : false;
        let fini = false;
        const fermer = (val) => {
            if (fini) return; fini = true;
            document.removeEventListener('keydown', cle, true);
            voile.remove();
            if (precedent && precedent.focus) { try { precedent.focus(); } catch (e) { /* ignore */ } }
            resolve(val);
        };
        const valider = () => {
            if (!champ) { fermer(true); return; }
            const v = champ.value.trim();
            if (!v) {
                voile.querySelector('.dlg-erreur').textContent = t('gerer.nom_requis');
                champ.classList.add('invalide'); champ.focus(); return;
            }
            fermer(v);
        };
        const cle = (ev) => {
            if (ev.key === 'Escape') { ev.preventDefault(); fermer(annule); }
            else if (ev.key === 'Enter' && champ && document.activeElement === champ) { ev.preventDefault(); valider(); }
        };
        document.addEventListener('keydown', cle, true);
        voile.addEventListener('click', (ev) => { if (ev.target === voile) fermer(annule); });
        voile.querySelector('.dlg-annuler').addEventListener('click', () => fermer(annule));
        const ok = voile.querySelector('.dlg-ok');
        if (ok) ok.addEventListener('click', valider);
        voile.querySelectorAll('.dlg-option').forEach(b => b.addEventListener('click', () => fermer(opts.choix[Number(b.dataset.i)].valeur)));
        const premier = champ || voile.querySelector('.dlg-option:not([disabled])') || ok || voile.querySelector('.dlg-annuler');
        if (premier) { premier.focus(); if (champ) champ.select(); }
    });
}
function demanderTexte(titre, valeur) { return dialogue({ titre, champ: { valeur: valeur || '', max: 80 } }); }
function demanderConfirmation(titre, message, libelleOk) { return dialogue({ titre, message, ok: libelleOk, danger: true }); }
function demanderChoix(titre, choix) { return dialogue({ titre, choix }); }

/* ============================================================
   CHARGEMENT INITIAL
   ============================================================ */
// Un appel serveur rend tout ce dont la page a besoin (equipe du capitaine,
// joueurs inscrits avec son code, equipes du tournoi et leurs joueurs). Les
// inscriptions ne sont plus lisibles directement par le navigateur.
function messageDeRefus(motif) {
    const textes = {
        non_autorise: 'Action non autorisée.',
        equipe_non_autorisee: 'Cette équipe ne vous appartient pas.',
        joueur_non_autorise: 'Ce joueur n\'est pas rattaché à votre inscription.',
        equipe_complete: 'Cette équipe est complète.',
        equipe_utilisee: 'Cette équipe a déjà des matchs : elle ne peut pas être supprimée.',
        nom_invalide: 'Nom d\'équipe invalide.',
        groupe_invalide: 'Groupe invalide.',
        session_invalide: 'Votre session a expiré, reconnectez-vous.'
    };
    return textes[motif] || null;
}
function sessionExpiree(motif) {
    if (motif === 'session_invalide' || motif === 'non_autorise') {
        sessionStorage.clear();
        window.location.replace('connexion-tournoi.html');
        return true;
    }
    return false;
}
function estMonEquipe(eq) {
    return eq && String(eq.capitaine_id) === String(userId);
}
// Groupe actuel d'une équipe (A, B, C, D) ou null
function groupeDe(eq) {
    for (const [g, ids] of Object.entries(groupesActuels)) {
        if (ids.includes(eq.id)) return g;
    }
    return null;
}

async function chargerInterface() {
    showLoader();
    try {
        const { data, error } = await supabasePublic.rpc('tournoi_mon_equipe', { p_token: userToken });
        if (error) throw error;
        if (!data || !data.ok) {
            if (data && sessionExpiree(data.motif)) return;
            document.getElementById('equipeInfo').innerHTML = '<p>' + t('gerer.equipe_non_trouvee') + '</p>';
            return;
        }
        joueursMaxParEquipe = data.format_equipe || 10;

        const equipe = data.equipe;
        equipeCapitaine = equipe;
        document.getElementById('equipeInfo').innerHTML = `<h2>${escapeHtml(equipe.nom_equipe)}</h2><p>Type : ${escapeHtml(equipe.type_equipe === 'club' ? 'Club' : 'Fan club')}</p>`;

        if (!data.code_id) {
            showToast('Impossible de récupérer le code d\'inscription du capitaine.', 'error');
            return;
        }
        tousInscrits = data.inscrits || [];

        const equipes = data.equipes || [];
        const miennes = equipes.filter(e => e.id === equipeCapitaine.id);
        const autresEquipes = equipes.filter(e => e.id !== equipeCapitaine.id);
        toutesEquipes = [...(miennes.length ? miennes : [equipeCapitaine]), ...autresEquipes];
        toutesEquipes.forEach(eq => { if (!eq.joueurs) eq.joueurs = []; });

        groupesActuels = { A: [], B: [], C: [], D: [] };
        toutesEquipes.forEach(e => {
            if (e.groupe && groupesActuels[e.groupe]) {
                groupesActuels[e.groupe].push(e.id);
            }
        });

        renderDisponibles();
        renderEquipes();
        renderGroupes();
    } catch (err) {
        console.error(err);
        showToast('Erreur de chargement', 'error');
    } finally {
        hideLoader();
    }
}

/* ============================================================
   RENDU DES JOUEURS DISPONIBLES
   ============================================================ */
function renderDisponibles() {
    const container = document.getElementById('disponiblesList');
    const assignes = toutesEquipes.flatMap(e => (e.joueurs || []).map(j => j.inscription_id));
    const disponibles = tousInscrits.filter(ins => !assignes.includes(ins.id));

    if (!disponibles.length) {
        container.innerHTML = '<p class="empty-message">' + t('gerer.aucun_disponible') + '</p>';
        return;
    }

    let html = '';
    disponibles.forEach(ins => {
        html += `
            <div class="joueur-card disponible" draggable="true" data-inscription-id="${escapeHtml(ins.id)}" ondragstart="dragJoueur(event, ${escapeHtml(ins.id)})">
                <span class="joueur-nom">${escapeHtml(ins.nom_complet)}</span>
                <button type="button" class="btn-ajouter" data-inscription-id="${escapeHtml(ins.id)}" aria-label="${escapeHtml(t('gerer.ajouter'))} : ${escapeHtml(ins.nom_complet)}"><i class="fas fa-plus"></i> <span>${escapeHtml(t('gerer.ajouter'))}</span></button>
            </div>
        `;
    });
    container.innerHTML = html;
}

/* ============================================================
   RENDU DES ÉQUIPES (avec poignée de drag pour les groupes)
   ============================================================ */
function renderEquipes() {
    const container = document.getElementById('equipesList');
    if (!toutesEquipes.length) {
        container.innerHTML = '<p class="empty-message">' + t('gerer.aucune_equipe') + '</p>';
        return;
    }

    let html = '';
    toutesEquipes.forEach(eq => {
        const nbJoueurs = (eq.joueurs || []).length;
        const places = joueursMaxParEquipe - nbJoueurs;
        const placesText = places > 0 ? t('gerer.places_restantes', { count: places }) : t('gerer.complet');
        // Seules les equipes du capitaine se modifient ; celles des autres
        // restent visibles (nom, places, joueurs) sans actions.
        const mienne = estMonEquipe(eq);

        html += `
            <div class="equipe-card" data-equipe-id="${escapeHtml(eq.id)}"
                 ondragover="allowDrop(event)" ondrop="dropOnEquipe(event, ${escapeHtml(eq.id)})">
                <div class="equipe-header">
                    ${mienne ? `<span class="drag-handle" draggable="true" ondragstart="dragEquipe(event, ${escapeHtml(eq.id)})" title="Glisser pour déplacer l'équipe">
                        <i class="fas fa-grip-vertical"></i>
                    </span>` : ''}
                    <h3 class="equipe-nom">${escapeHtml(eq.nom_equipe)}</h3>
                    <span class="equipe-places">${nbJoueurs}/${joueursMaxParEquipe} - ${placesText}</span>
                </div>
                ${mienne ? `<div class="equipe-actions">
                    <button type="button" class="btn-renommer" data-equipe-id="${escapeHtml(eq.id)}"><i class="fas fa-pen"></i> ${t('gerer.renommer')}</button>
                    <button type="button" class="btn-supprimer-equipe" data-equipe-id="${escapeHtml(eq.id)}"><i class="fas fa-trash"></i> ${t('gerer.supprimer_equipe')}</button>
                </div>
                <div class="equipe-groupe" role="group" aria-label="${escapeHtml(t('gerer.groupe'))}">
                    <span class="equipe-groupe-lib">${t('gerer.groupe')}</span>
                    ${['A', 'B', 'C', 'D'].map(g => `<button type="button" class="btn-groupe${groupeDe(eq) === g ? ' actif' : ''}" data-equipe-id="${escapeHtml(eq.id)}" data-groupe="${g}" aria-pressed="${groupeDe(eq) === g}">${g}</button>`).join('')}
                    <button type="button" class="btn-groupe btn-groupe-aucun${groupeDe(eq) ? '' : ' actif'}" data-equipe-id="${escapeHtml(eq.id)}" data-groupe="" aria-pressed="${!groupeDe(eq)}" title="${escapeHtml(t('gerer.sans_groupe'))}">—</button>
                </div>` : ''}
                <ul class="equipe-joueurs">
                    ${(eq.joueurs || []).map(j => `
                        <li>
                            <span>${escapeHtml(j.nom)}</span>
                            ${mienne ? `<button type="button" class="btn-retirer" aria-label="Retirer" data-inscription-id="${escapeHtml(j.inscription_id)}"><i class="fas fa-times"></i></button>` : ''}
                        </li>
                    `).join('')}
                </ul>
            </div>
        `;
    });
    container.innerHTML = html;

    container.querySelectorAll('.btn-renommer').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const equipeId = parseInt(btn.dataset.equipeId);
            const eq = toutesEquipes.find(x => x.id == equipeId);
            const nouveauNom = await demanderTexte(t('gerer.nouveau_nom'), eq ? eq.nom_equipe : '');
            if (nouveauNom) renommerEquipe(equipeId, nouveauNom);
        });
    });

    container.querySelectorAll('.btn-supprimer-equipe').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const equipeId = parseInt(btn.dataset.equipeId);
            const eq = toutesEquipes.find(x => x.id == equipeId);
            const ok = await demanderConfirmation(t('gerer.supprimer_equipe') + (eq ? ' : ' + eq.nom_equipe : ''), t('gerer.confirmer_suppression'), t('gerer.supprimer'));
            if (ok) supprimerEquipe(equipeId);
        });
    });

    container.querySelectorAll('.btn-groupe').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            assignerGroupe(parseInt(btn.dataset.equipeId), btn.dataset.groupe || null, true);
        });
    });

    container.querySelectorAll('.btn-retirer').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const inscriptionId = parseInt(btn.dataset.inscriptionId);
            retirerJoueur(inscriptionId);
        });
    });
}

/* ============================================================
   RENDU DES GROUPES
   ============================================================ */
function renderGroupes() {
    ['A', 'B', 'C', 'D'].forEach(groupe => {
        const container = document.getElementById('groupe-' + groupe);
        if (!container) return;
        const ids = groupesActuels[groupe] || [];
        const equipesDuGroupe = toutesEquipes.filter(eq => ids.includes(eq.id));
        container.innerHTML = equipesDuGroupe.map(eq => `
            <div class="groupe-equipe-item">
                <span>${escapeHtml(eq.nom_equipe)}</span>
                ${estMonEquipe(eq) ? `<button class="btn-retirer-groupe" data-equipe-id="${escapeHtml(eq.id)}"><i class="fas fa-times"></i></button>` : ''}
            </div>
        `).join('');
    });

    document.querySelectorAll('.btn-retirer-groupe').forEach(btn => {
        btn.addEventListener('click', () => {
            const equipeId = parseInt(btn.dataset.equipeId);
            assignerGroupe(equipeId, null);
        });
    });
}

/* ============================================================
   ACTIONS SUR LES JOUEURS / ÉQUIPES
   ============================================================ */
// Appel d'une action serveur : le jeton prouve qui agit, le serveur verifie
// que l'equipe et le joueur appartiennent bien au capitaine.
async function actionServeur(fonction, args, erreurDefaut) {
    const { data, error } = await supabasePublic.rpc(fonction, Object.assign({ p_token: userToken }, args));
    if (error) {
        console.error(error);
        showToast(erreurDefaut, 'error');
        return null;
    }
    if (!data || !data.ok) {
        if (data && sessionExpiree(data.motif)) return null;
        showToast((data && messageDeRefus(data.motif)) || erreurDefaut, 'error');
        return null;
    }
    return data;
}

async function ajouterJoueurAEquipe(inscriptionId, equipeId) {
    const equipe = toutesEquipes.find(e => e.id == equipeId);
    if (equipe && (equipe.joueurs || []).length >= joueursMaxParEquipe) {
        showToast(`Cette équipe est complète (${joueursMaxParEquipe} joueurs max).`, 'warning');
        return;
    }
    const r = await actionServeur('tournoi_equipe_affecter',
        { p_inscription_id: inscriptionId, p_equipe_id: equipeId }, 'Erreur ajout');
    if (r) {
        await chargerInterface();
        showToast(t('gerer.joueur_ajoute'), 'success', 4000);
    }
}

// Ajout par simple appui (sans glisser) : une seule équipe → directement ;
// plusieurs → une fenêtre pour choisir laquelle.
async function ajouterParAppui(inscriptionId) {
    const miennes = toutesEquipes.filter(estMonEquipe);
    if (!miennes.length) { showToast(t('gerer.equipe_non_trouvee'), 'error'); return; }
    const plein = e => (e.joueurs || []).length >= joueursMaxParEquipe;
    const libres = miennes.filter(e => !plein(e));
    if (!libres.length) {
        showToast(`Vos équipes sont complètes (${joueursMaxParEquipe} joueurs max).`, 'warning');
        return;
    }
    let cible = libres[0];
    if (miennes.length > 1) {
        const choisie = await demanderChoix(t('gerer.ajouter_titre'), miennes.map(e => ({
            valeur: e.id, libelle: e.nom_equipe,
            detail: `${(e.joueurs || []).length}/${joueursMaxParEquipe}`, desactive: plein(e)
        })));
        if (choisie === null || choisie === undefined) return;
        cible = miennes.find(e => e.id == choisie);
        if (!cible) return;
    }
    await ajouterJoueurAEquipe(inscriptionId, cible.id);
}

async function retirerJoueur(inscriptionId) {
    const r = await actionServeur('tournoi_equipe_affecter',
        { p_inscription_id: inscriptionId, p_equipe_id: null }, 'Erreur retrait');
    if (r) {
        await chargerInterface();
        showToast(t('gerer.joueur_retire'), 'success', 4000);
    }
}

async function renommerEquipe(equipeId, nouveauNom) {
    const r = await actionServeur('tournoi_equipe_renommer',
        { p_equipe_id: equipeId, p_nom: nouveauNom }, 'Erreur renommage');
    if (r) {
        showToast('Équipe renommée', 'success');
        await chargerInterface();
    }
}

async function supprimerEquipe(equipeId) {
    // Le serveur remet les joueurs a disposition puis supprime l'equipe.
    const r = await actionServeur('tournoi_equipe_supprimer',
        { p_equipe_id: equipeId }, 'Erreur suppression');
    if (r) {
        showToast('Équipe supprimée', 'success');
        await chargerInterface();
    }
}

async function assignerGroupe(equipeId, groupe, avecMessage) {
    const r = await actionServeur('tournoi_equipe_groupe',
        { p_equipe_id: equipeId, p_groupe: groupe }, 'Erreur assignation groupe');
    if (r) {
        await chargerInterface();
        if (avecMessage) showToast(t('gerer.groupe_ok'), 'success', 3000);
    }
}

async function creerNouvelleEquipe() {
    const nom = await demanderTexte(t('gerer.nom_nouvelle_equipe'), '');
    if (!nom) return;
    const r = await actionServeur('tournoi_equipe_creer',
        { p_nom: nom }, 'Erreur création équipe');
    if (r) {
        showToast('Équipe créée', 'success');
        await chargerInterface();
    }
}

async function enregistrerTout() {
    showLoader();
    try {
        const groupes = toutesEquipes.map(eq => {
            let groupe = null;
            for (const [g, ids] of Object.entries(groupesActuels)) {
                if (ids.includes(eq.id)) {
                    groupe = g;
                    break;
                }
            }
            return { id: eq.id, groupe: groupe };
        });
        // Le serveur n'applique que les equipes du capitaine.
        const { data, error } = await supabasePublic.rpc('tournoi_groupes_enregistrer',
            { p_token: userToken, p_groupes: groupes });
        if (error) throw error;
        if (!data || !data.ok) {
            if (data && sessionExpiree(data.motif)) return;
            throw new Error((data && data.motif) || 'refus');
        }
        showToast(t('gerer.sauvegarde_ok'), 'success');
    } catch (err) {
        console.error(err);
        showToast(t('gerer.sauvegarde_erreur'), 'error');
    } finally {
        hideLoader();
    }
}

/* ============================================================
   DRAG & DROP
   ============================================================ */
function allowDrop(ev) { ev.preventDefault(); }

function dragJoueur(ev, inscriptionId) {
    ev.dataTransfer.setData("text/plain", inscriptionId);
    ev.dataTransfer.effectAllowed = "move";
}

function dropOnDisponibles(ev) {
    ev.preventDefault();
    const inscriptionId = parseInt(ev.dataTransfer.getData("text/plain"));
    if (!inscriptionId) return;
    retirerJoueur(inscriptionId);
}

function dropOnEquipe(ev, equipeId) {
    ev.preventDefault();
    const inscriptionId = parseInt(ev.dataTransfer.getData("text/plain"));
    if (!inscriptionId) return;
    ajouterJoueurAEquipe(inscriptionId, equipeId);
}

function dragEquipe(ev, equipeId) {
    ev.dataTransfer.setData("text/plain", equipeId);
    ev.dataTransfer.effectAllowed = "move";
}

function dropOnGroupe(ev, groupe) {
    ev.preventDefault();
    const equipeId = parseInt(ev.dataTransfer.getData("text/plain"));
    if (!equipeId) return;
    assignerGroupe(equipeId, groupe);
}

/* ============================================================
   ÉVÉNEMENTS BOUTONS PRINCIPAUX
   ============================================================ */
document.getElementById('importerInscritsBtn').addEventListener('click', async () => {
    showLoader();
    try {
        await chargerInterface();
        showToast('Inscrits chargés.', 'success');
    } catch (err) {
        showToast('Erreur importation', 'error');
    } finally {
        hideLoader();
    }
});
document.getElementById('creerEquipeBtn').addEventListener('click', creerNouvelleEquipe);
// « Ajouter » sur un joueur disponible (la liste est redessinée à chaque chargement : écoute posée une fois sur le conteneur)
document.getElementById('disponiblesList').addEventListener('click', (e) => {
    const b = e.target.closest('.btn-ajouter');
    if (!b) return;
    e.stopPropagation();
    ajouterParAppui(parseInt(b.dataset.inscriptionId));
});
document.getElementById('enregistrerToutBtn').addEventListener('click', enregistrerTout);

/* ============================================================
   DÉCONNEXION
   ============================================================ */
document.getElementById('logoutBtn').addEventListener('click', async () => {
    // Ferme aussi la session cote serveur (sans bloquer si le reseau tarde).
    try {
        await Promise.race([
            supabasePublic.rpc('fermer_session_tournoi', { p_token: userToken }),
            new Promise(r => setTimeout(r, 1500))
        ]);
    } catch (e) { /* la session expire de toute facon */ }
    sessionStorage.clear();
    window.location.href = 'connexion-tournoi.html';
});

/* ============================================================
   MENU MOBILE & LANGUE
   ============================================================ */
function initMenuMobile() {
    const menuToggle = document.getElementById('menuToggle');
    const navLinks = document.getElementById('navLinks');
    if (menuToggle && navLinks) {
        menuToggle.addEventListener('click', () => {
            navLinks.classList.toggle('active');
            menuToggle.classList.toggle('open');
        });
        document.addEventListener('click', (e) => {
            if (!navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
                navLinks.classList.remove('active');
                menuToggle.classList.remove('open');
            }
        });
    }
}
function initLangSelector() {
    const langSelect = document.getElementById('langSelect');
    if (langSelect) {
        langSelect.value = currentLang;
        langSelect.addEventListener('change', (e) => changeLanguage(e.target.value));
    }
}

/* ============================================================
   INITIALISATION
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
    applyTranslations();
    initLangSelector();
    initMenuMobile();
    chargerInterface();
});
// ========== FIN : tournoi/gerer-equipe.js ==========
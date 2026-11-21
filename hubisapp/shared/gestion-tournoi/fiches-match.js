/* ============================================================
   HubISoccer — fiches-match.js
   Les fiches de match à imprimer et à remplir au stylo.
   ------------------------------------------------------------
   Deux états, et les deux doivent marcher :

   1. AUCUN match choisi  -> les fiches s'impriment VIERGES.
      C'est l'état par défaut, écrit en dur dans le HTML. Si ce
      fichier ne se charge pas du tout, l'organisateur peut
      toujours imprimer ses fiches et les remplir à la main.

   2. UN match choisi     -> on pré-remplit le tournoi, la date,
      le lieu, la phase et les deux équipes. Rien d'autre : tout
      ce qui se passe PENDANT le match s'écrit au stylo.

   Règles de ce module :
   - select('*') partout. Une seule colonne inconnue dans une
     liste de colonnes fait échouer TOUTE la requête.
   - Aucune jointure imbriquée. Requêtes séparées, comme le
     reste du module.
   - Un échec se VOIT. Jamais un console.warn() silencieux
     pendant que la fiche s'imprime avec des trous.
   ============================================================ */

(function () {
'use strict';

// ═══════════════════════════════════════════════════════════
// 1. CONNEXION
// ═══════════════════════════════════════════════════════════
const SUPABASE_URL = 'https://niewavngipvowwxxguqu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5pZXdhdm5naXB2b3d3eHhndXF1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2NDI1OTAsImV4cCI6MjA5MTIxODU5MH0._UdeCuHW9IgVqDOGTddr3yqP6HTjxU5XNo4MMMGEcmU';

const TBL_MATCHES     = 'supabaseAuthPrive_gt_matches';
const TBL_TEAMS       = 'supabaseAuthPrive_gt_teams';
const TBL_TOURNAMENTS = 'supabaseAuthPrive_gt_tournaments';

let sb = null;
try {
    if (window.supabase && window.supabase.createClient) {
        sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
} catch (e) {
    sb = null;
}

// ═══════════════════════════════════════════════════════════
// 2. DIRE CE QUI NE VA PAS
//    Reprise de signalerEchec() du chantier 20 : un échec
//    s'affiche, il ne se range pas dans la console.
// ═══════════════════════════════════════════════════════════
function avis(texte, grave) {
    const zone = document.getElementById('avis');
    if (!zone) return;
    zone.textContent = texte;
    zone.className = 'fm-avis fm-nonimprime' + (grave ? ' erreur' : '');
    zone.style.display = 'block';
}

function signalerEchec(quoi, erreur) {
    const motif = erreur
        ? ((erreur.message || String(erreur)) + (erreur.code ? ' (' + erreur.code + ')' : ''))
        : 'motif inconnu';
    console.warn('[HubISoccer] ' + quoi + ' — ' + motif, erreur);

    let quoiFaire = '';
    if (erreur && (erreur.code === '42703' || erreur.code === '42P01')) {
        quoiFaire = ' Une colonne ou une table manque dans la base :'
                  + ' ouvre gt-diagnostic.html pour voir laquelle.';
    }
    avis(quoi + ' — ' + motif + '.' + quoiFaire
         + ' Les fiches restent imprimables en vierge : remplis-les au stylo.', true);
}

// ═══════════════════════════════════════════════════════════
// 3. OUTILS
// ═══════════════════════════════════════════════════════════
function texteDe(valeur) {
    if (valeur === null || valeur === undefined) return '';
    return String(valeur);
}

// On écrit par textContent, jamais par innerHTML : le nom d'une
// équipe vient de la base et peut contenir n'importe quoi.
function poser(champ, valeur) {
    const cibles = document.querySelectorAll('[data-champ="' + champ + '"]');
    const t = texteDe(valeur).trim();
    if (!t) return;
    cibles.forEach(function (el) {
        if (el.classList.contains('fm-soustitre')) {
            el.textContent = (champ === 'tournoi' ? 'Tournoi : ' : '') + t;
        } else {
            el.textContent = t;
            el.classList.add('rempli');
        }
    });
}

function dateLisible(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('fr-FR', {
        weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
    });
}

function heureLisible(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    // Si l'heure est pile minuit, c'est presque toujours une date
    // sans heure saisie : on laisse la ligne vierge plutôt que
    // d'imprimer « 00:00 » et de faire croire à un coup d'envoi.
    if (d.getHours() === 0 && d.getMinutes() === 0) return '';
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function phaseLisible(match) {
    if (!match) return '';
    if (match.round_code) return texteDe(match.round_code);
    if (match.group_name) return 'Poule ' + texteDe(match.group_name);
    return '';
}

// ═══════════════════════════════════════════════════════════
// 4. LE VOCABULAIRE DU SPORT
//    Un tournoi de basket ne parle pas de footballeurs.
// ═══════════════════════════════════════════════════════════
function appliquerLexique(sport) {
    if (!window.GTLexique || typeof GTLexique.appliquer !== 'function') return;
    try {
        GTLexique.appliquer(sport, document);
    } catch (e) {
        console.warn('[HubISoccer] lexique non appliqué', e);
    }
}

// ═══════════════════════════════════════════════════════════
// 5. LA LISTE DES MATCHS
// ═══════════════════════════════════════════════════════════
async function chargerLesMatchs() {
    const choix = document.getElementById('choixMatch');
    if (!choix) return;
    if (!sb) {
        avis('La connexion à la base n\'est pas disponible.'
           + ' Les fiches restent imprimables en vierge.', true);
        return;
    }

    const { data: matchs, error } = await sb
        .from(TBL_MATCHES)
        .select('*')
        .order('match_date', { ascending: false })
        .limit(300);

    if (error) { signalerEchec('Chargement des matchs impossible', error); return; }
    if (!matchs || !matchs.length) {
        avis('Aucun match enregistré pour le moment.'
           + ' Imprime les fiches en vierge et remplis-les au stylo.', false);
        return;
    }

    // Les noms d'équipes, en UNE requête et sans jointure.
    const idsEquipes = [];
    matchs.forEach(function (m) {
        if (m.team_a_id != null) idsEquipes.push(m.team_a_id);
        if (m.team_b_id != null) idsEquipes.push(m.team_b_id);
    });
    const nomsEquipes = {};
    if (idsEquipes.length) {
        const uniques = Array.from(new Set(idsEquipes));
        const { data: equipes, error: errEq } = await sb
            .from(TBL_TEAMS).select('*').in('id', uniques);
        if (errEq) {
            signalerEchec('Noms des équipes indisponibles', errEq);
        } else if (equipes) {
            equipes.forEach(function (e) { nomsEquipes[e.id] = e.name; });
        }
    }

    matchs.forEach(function (m) {
        const a = nomsEquipes[m.team_a_id] || 'Équipe A';
        const b = nomsEquipes[m.team_b_id] || 'Équipe B';
        const d = m.match_date ? new Date(m.match_date).toLocaleDateString('fr-FR') : 'date à fixer';
        const o = document.createElement('option');
        o.value = String(m.id);
        o.textContent = a + ' – ' + b + '  (' + d + ')';
        choix.appendChild(o);
    });

    // Si l'URL porte déjà un match, on le sélectionne.
    const params = new URLSearchParams(window.location.search);
    const voulu = params.get('match_id');
    if (voulu) {
        choix.value = voulu;
        if (choix.value === voulu) await remplirPour(voulu, nomsEquipes);
    }

    choix.addEventListener('change', function () {
        if (choix.value) remplirPour(choix.value, nomsEquipes);
        else window.location.search = '';
    });
}

// ═══════════════════════════════════════════════════════════
// 6. LE PRÉ-REMPLISSAGE
//    Uniquement ce qui est connu AVANT le match. Tout ce qui
//    se passe pendant s'écrit au stylo.
// ═══════════════════════════════════════════════════════════
async function remplirPour(matchId, nomsDejaConnus) {
    if (!sb) return;

    const { data: match, error } = await sb
        .from(TBL_MATCHES).select('*').eq('id', matchId).maybeSingle();

    if (error) { signalerEchec('Match introuvable', error); return; }
    if (!match) { avis('Ce match n\'existe plus dans la base.', true); return; }

    let a = (nomsDejaConnus || {})[match.team_a_id];
    let b = (nomsDejaConnus || {})[match.team_b_id];

    if (!a && match.team_a_id != null) {
        const r = await sb.from(TBL_TEAMS).select('*').eq('id', match.team_a_id).maybeSingle();
        if (r.error) signalerEchec('Nom de l\'équipe qui reçoit indisponible', r.error);
        else if (r.data) a = r.data.name;
    }
    if (!b && match.team_b_id != null) {
        const r = await sb.from(TBL_TEAMS).select('*').eq('id', match.team_b_id).maybeSingle();
        if (r.error) signalerEchec('Nom de l\'équipe qui se déplace indisponible', r.error);
        else if (r.data) b = r.data.name;
    }
    a = a || 'Équipe A';
    b = b || 'Équipe B';

    let nomTournoi = '', sport = null;
    if (match.tournament_id != null) {
        const r = await sb.from(TBL_TOURNAMENTS).select('*')
                          .eq('id', match.tournament_id).maybeSingle();
        if (r.error) signalerEchec('Nom du tournoi indisponible', r.error);
        else if (r.data) {
            nomTournoi = r.data.name || '';
            sport = r.data.sport_id || r.data.sport || null;
            if (!match.location && r.data.location) match.location = r.data.location;
        }
    }

    poser('tournoi',   nomTournoi);
    poser('date',      dateLisible(match.match_date));
    poser('heure',     heureLisible(match.match_date));
    poser('lieu',      match.location || match.venue || '');
    poser('phase',     phaseLisible(match));
    poser('equipeA',   a);
    poser('equipeB',   b);
    poser('rencontre', a + ' – ' + b);

    appliquerLexique(sport);

    avis('Fiches pré-remplies pour ' + a + ' – ' + b + '.'
       + ' Imprime en A4 à 100 %, recto simple.', false);
}

// ═══════════════════════════════════════════════════════════
// 7. LES BOUTONS
// ═══════════════════════════════════════════════════════════
function brancherLesBoutons() {
    const imp = document.getElementById('btnImprimer');
    if (imp) imp.addEventListener('click', function () { window.print(); });

    const ret = document.getElementById('btnRetour');
    if (ret) ret.addEventListener('click', function () {
        if (window.history.length > 1) window.history.back();
        else window.location.href = 'manage-tournament.html';
    });
}

// ═══════════════════════════════════════════════════════════
// 8. DÉMARRAGE
// ═══════════════════════════════════════════════════════════
function demarrer() {
    brancherLesBoutons();
    appliquerLexique(null);
    chargerLesMatchs().catch(function (e) {
        signalerEchec('Préparation des fiches interrompue', e);
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', demarrer);
} else {
    demarrer();
}

})();

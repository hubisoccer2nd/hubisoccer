/* ============================================================
   HubiConfidentialite — les réglages de confidentialité d'un
   membre (Paramètres → Confidentialité) appliqués quand un AUTRE
   membre regarde son profil.

   Réglages lus (colonnes de supabaseAuthPrive_profiles) :
     profile_visibility : 'public' | 'recruiters' | 'private'
     show_location      : false = ville et pays cachés
     show_club          : false = club caché

   Qui voit quoi :
     - le membre lui-même et l'administration voient tout ;
     - 'public'      : tout le monde voit le profil complet ;
     - 'recruiters'  : profil complet pour les recruteurs seulement
                       (agent, académie, coach, parrain, staff médical),
                       les autres ne voient que l'identité ;
     - 'private'     : seule l'identité (nom, photo) reste visible.

   La liste des recruteurs (fonction serveur scouting_footballeurs)
   applique la même règle côté base. Ici c'est l'affichage de la
   page de profil de la communauté.
   ============================================================ */
(function () {
    'use strict';

    var RECRUTEURS = ['AGENT', 'ACAD', 'COACH', 'PARRAIN', 'MEDIC'];

    // Ce qui reste visible quand le profil est restreint.
    var IDENTITE = ['hubisoccer_id', 'full_name', 'display_name', 'avatar_url', 'role_code',
        'created_at', 'feed_id', 'community_avatar', 'community_cover', 'last_seen',
        'certified', 'pseudo', 'discipline', 'profile_visibility', 'show_location', 'show_club'];

    function estAdmin(role) {
        return /^(ADMIN|[A-Z]+_ADMIN)$/.test(String(role || ''));
    }

    function estRecruteur(role) {
        return RECRUTEURS.indexOf(String(role || '')) !== -1;
    }

    // true si le voyeur n'a droit qu'à l'identité.
    function estRestreint(profil, roleVoyeur, estMoi) {
        if (estMoi || estAdmin(roleVoyeur)) return false;
        var v = (profil && profil.profile_visibility) || 'public';
        if (v === 'private') return true;
        if (v === 'recruiters' && !estRecruteur(roleVoyeur)) return true;
        return false;
    }

    // Rend { profil, limite, localisationMasquee, clubMasque } : une COPIE du profil,
    // les champs interdits étant vidés. Le profil d'origine n'est pas modifié.
    function appliquer(profil, roleVoyeur, estMoi) {
        var sortie = { profil: profil, limite: false, localisationMasquee: false, clubMasque: false };
        if (!profil) return sortie;
        if (estMoi || estAdmin(roleVoyeur)) return sortie;

        var copie = {};
        var cle;
        if (estRestreint(profil, roleVoyeur, estMoi)) {
            for (cle in profil) {
                if (Object.prototype.hasOwnProperty.call(profil, cle)) {
                    copie[cle] = IDENTITE.indexOf(cle) !== -1 ? profil[cle] : null;
                }
            }
            sortie.profil = copie;
            sortie.limite = true;
            sortie.localisationMasquee = true;
            sortie.clubMasque = true;
            return sortie;
        }

        for (cle in profil) {
            if (Object.prototype.hasOwnProperty.call(profil, cle)) copie[cle] = profil[cle];
        }
        if (profil.show_location === false) {
            copie.city = null;
            copie.country = null;
            sortie.localisationMasquee = true;
        }
        if (profil.show_club === false) {
            copie.club = null;
            sortie.clubMasque = true;
        }
        sortie.profil = copie;
        return sortie;
    }

    window.HubiConfidentialite = {
        estAdmin: estAdmin,
        estRecruteur: estRecruteur,
        estRestreint: estRestreint,
        appliquer: appliquer
    };
})();

/* ============================================================
   HubISoccer — hub-ice-config.js
   Serveurs de connexion WebRTC (appels et lives).

   Par défaut, HubISoccer utilise des serveurs de relais PUBLICS et
   gratuits (open relay), suffisants pour tester mais limités en débit
   et sans garantie de disponibilité.

   Pour la production, prenez des relais à vous (Cloudflare Calls,
   Metered, Twilio, coturn…) puis décommentez et remplissez la liste
   ci-dessous : elle s'applique d'un coup aux appels (discuss.html,
   bandeau d'appel entrant) et aux lives (live.html).

   Les identifiants d'un relais TURN sont visibles dans le navigateur
   par nature : prenez des identifiants à durée limitée si votre
   fournisseur le permet.

   window.HUBI_ICE_SERVERS = [
       { urls: ['stun:stun.cloudflare.com:3478'] },
       { urls: ['turn:turn.exemple.com:3478?transport=udp', 'turns:turn.exemple.com:443?transport=tcp'],
         username: 'IDENTIFIANT', credential: 'MOT_DE_PASSE' }
   ];

   // Nombre maximal de spectateurs connectés en même temps à un live
   // (chacun reçoit son propre flux depuis l'appareil de l'hôte) :
   // window.HUBI_LIVE_MAX_VIEWERS = 15;
   ============================================================ */

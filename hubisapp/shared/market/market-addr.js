// ============================================================
//  HUBISOCCER — HUBIMARKET · fenêtre « Adresse de livraison » (market-addr.js)
//  Partagée par le paiement (commande.js) et le carnet d'adresses (adresses.js).
//  Étend MK : MK.addrModal.open({ addr, name, onSaved })
// ============================================================
'use strict';

(function () {
    const M = window.MK;
    let built = false, current = null;

    function build() {
        if (built) return; built = true;
        document.body.insertAdjacentHTML('beforeend',
            '<div class="mk-modal" id="modalAddr"><div class="mk-sheet">' +
            '<h3 id="addrTitle"><i class="fas fa-location-dot"></i> Adresse de livraison</h3>' +
            '<div class="mk-field"><label for="adLabel">Nom de l\'adresse (facultatif)</label><input class="mk-input" id="adLabel" maxlength="30" placeholder="Maison, Bureau…"></div>' +
            '<div class="mk-field"><label for="adName">Nom du destinataire</label><input class="mk-input" id="adName" maxlength="80" autocomplete="name"></div>' +
            '<div class="mk-field"><label for="adPhone">Téléphone</label><input class="mk-input" id="adPhone" type="tel" maxlength="20" inputmode="tel" autocomplete="tel" placeholder="+229 97 00 00 00"><div class="mk-hint">Le livreur vous appelle à ce numéro.</div></div>' +
            '<div class="mk-grid2"><div class="mk-field"><label for="adCountry">Pays</label><input class="mk-input" id="adCountry" maxlength="60" value="Bénin" autocomplete="country-name"></div>' +
            '<div class="mk-field"><label for="adCity">Ville</label><input class="mk-input" id="adCity" maxlength="60" autocomplete="address-level2"></div></div>' +
            '<div class="mk-field"><label for="adDistrict">Quartier (facultatif)</label><input class="mk-input" id="adDistrict" maxlength="80"></div>' +
            '<div class="mk-field"><label for="adLine">Adresse</label><input class="mk-input" id="adLine" maxlength="200" autocomplete="street-address" placeholder="Rue, numéro, maison…"></div>' +
            '<div class="mk-field"><label for="adLand">Point de repère (facultatif)</label><input class="mk-input" id="adLand" maxlength="200" placeholder="Près du marché, face à la pharmacie…"></div>' +
            '<label class="mk-check"><input type="checkbox" id="adDef"> <span>Utiliser comme adresse par défaut</span></label>' +
            '<div class="mk-note err" id="adErr" hidden></div>' +
            '<div class="mk-row" style="margin-top:14px;justify-content:flex-end"><button class="mk-btn ghost" id="adCancel" type="button">Annuler</button><button class="mk-btn primary" id="adSave" type="button"><i class="fas fa-check"></i> Enregistrer</button></div>' +
            '</div></div>');
        document.getElementById('adCancel').addEventListener('click', close);
        document.getElementById('adSave').addEventListener('click', save);
    }
    function v(id) { return document.getElementById(id).value.trim(); }
    function close() { closeModal('modalAddr'); }
    function err(msg) { const e = document.getElementById('adErr'); e.hidden = !msg; e.textContent = msg || ''; }

    async function save() {
        err('');
        const p = { full_name: v('adName'), phone: v('adPhone'), country: v('adCountry'), city: v('adCity'), district: v('adDistrict'), address_line: v('adLine'), landmark: v('adLand'), label: v('adLabel'), is_default: document.getElementById('adDef').checked };
        if (current && current.addr && current.addr.id) p.id = current.addr.id;
        if (p.full_name.length < 2) return err('Indiquez le nom du destinataire.');
        if (!/^\+?[0-9 ().-]{6,20}$/.test(p.phone)) return err('Numéro de téléphone invalide.');
        if (p.country.length < 2) return err('Indiquez le pays.');
        if (p.city.length < 2) return err('Indiquez la ville.');
        if (p.address_line.length < 5) return err('Indiquez l\'adresse (5 caractères au moins).');
        const btn = document.getElementById('adSave'); btn.disabled = true;
        const { data, error } = await sb.rpc('mk_address_save', { p: p });
        btn.disabled = false;
        if (error) return err(M.errMsg(error));
        close(); toast('Adresse enregistrée.', 'success');
        if (current && current.onSaved) current.onSaved(data && data.id);
    }

    M.addrModal = {
        open: function (o) {
            build(); current = o || {};
            const a = current.addr || {};
            document.getElementById('addrTitle').innerHTML = '<i class="fas fa-location-dot"></i> ' + (a.id ? 'Modifier l\'adresse' : 'Nouvelle adresse');
            document.getElementById('adLabel').value = a.label || '';
            document.getElementById('adName').value = a.full_name || current.name || '';
            document.getElementById('adPhone').value = a.phone || '';
            document.getElementById('adCountry').value = a.country || 'Bénin';
            document.getElementById('adCity').value = a.city || '';
            document.getElementById('adDistrict').value = a.district || '';
            document.getElementById('adLine').value = a.address_line || '';
            document.getElementById('adLand').value = a.landmark || '';
            document.getElementById('adDef').checked = !!a.is_default || !!current.forceDefault;
            err('');
            openModal('modalAddr');
        }
    };
})();

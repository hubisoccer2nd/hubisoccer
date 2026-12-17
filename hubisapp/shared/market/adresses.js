// ============================================================
//  HUBISOCCER — HUBIMARKET · MES ADRESSES (adresses.js)
// ============================================================
'use strict';

const AD = { list: [], profile: null };
const h = escapeHtml;

async function init() {
    setLoader(true, 'Chargement de vos adresses...', 40);
    const auth = await requireAuth();
    if (!auth) return;
    AD.profile = auth.profile;
    document.getElementById('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else location.href = 'vous.html'; });
    MK.mountTabs('me');
    await load();
    setLoader(false);
    document.getElementById('app').addEventListener('click', onClick);
}

async function load() {
    const { data, error } = await sb.rpc('mk_address_list');
    if (error) { document.getElementById('app').innerHTML = '<div class="mk-note err">' + h(MK.errMsg(error)) + '</div>'; return; }
    AD.list = data || [];
    render();
}

function render() {
    const app = document.getElementById('app');
    let html = '<div class="mk-row" style="justify-content:space-between;margin-bottom:12px"><span class="mk-muted">' + AD.list.length + ' / 10 adresse' + (AD.list.length > 1 ? 's' : '') + '</span><button class="mk-btn primary small" data-act="new"><i class="fas fa-plus"></i> Nouvelle adresse</button></div>';
    if (!AD.list.length) html += '<div class="mk-card mk-vide"><i class="fas fa-location-dot"></i><h2>Aucune adresse enregistrée</h2><p class="mk-muted" style="margin:6px 0 14px">Ajoutez l\'adresse où HubISoccer doit vous livrer.</p><button class="mk-btn primary" data-act="new"><i class="fas fa-plus"></i> Ajouter une adresse</button></div>';
    html += AD.list.map(a => '<div class="mk-card mk-adr" data-id="' + a.id + '"><div class="mk-adr-head">' + (a.label ? '<span class="mk-chip member"><i class="fas fa-tag"></i> ' + h(a.label) + '</span>' : '') + (a.is_default ? '<span class="mk-chip platform"><i class="fas fa-star"></i> Par défaut</span>' : '') + '</div>' +
        '<div class="mk-co-addr">' + MK.addrLines(a) + '</div>' +
        '<div class="mk-row" style="margin-top:10px">' + (a.is_default ? '' : '<button class="mk-btn small ghost" data-act="def" data-id="' + a.id + '"><i class="far fa-star"></i> Par défaut</button>') +
        '<button class="mk-btn small ghost" data-act="edit" data-id="' + a.id + '"><i class="fas fa-pen"></i> Modifier</button><button class="mk-btn small danger" data-act="del" data-id="' + a.id + '"><i class="far fa-trash-can"></i> Supprimer</button></div></div>').join('');
    app.innerHTML = html;
}

function openForm(addr) {
    MK.addrModal.open({ addr: addr || null, name: AD.profile && (AD.profile.display_name || AD.profile.full_name) || '', forceDefault: !AD.list.length, onSaved: load });
}
async function onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = Number(b.dataset.id), a = AD.list.find(x => x.id === id);
    if (b.dataset.act === 'new') return openForm();
    if (b.dataset.act === 'edit') return openForm(a);
    if (b.dataset.act === 'def') {
        const { error } = await sb.rpc('mk_address_set_default', { p_id: id });
        if (error) return toast(MK.errMsg(error), 'error');
        toast('Adresse par défaut mise à jour.', 'success'); return load();
    }
    if (b.dataset.act === 'del') {
        if (!confirm('Supprimer cette adresse ?')) return;
        const { error } = await sb.rpc('mk_address_delete', { p_id: id });
        if (error) return toast(MK.errMsg(error), 'error');
        toast('Adresse supprimée.', 'success'); load();
    }
}
document.addEventListener('DOMContentLoaded', init);

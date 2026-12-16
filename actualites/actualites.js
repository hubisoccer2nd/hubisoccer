/* DEBUT : actualites/actualites.js */
// ========== ACTUALITES.JS ==========
const SUPABASE_URL = 'https://rasepmelflfjtliflyrz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJhc2VwbWVsZmxmanRsaWZseXJ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQyOTA0MDEsImV4cCI6MjA4OTg2NjQwMX0.5_aw5JMVeIB8BePdZylI7gGN7pCD79CkS2AResneVpY';
const supabaseSpacePublic = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Menu mobile
function initMobileMenu() {
  const menuToggle = document.getElementById('menuToggle');
  const navLinks = document.getElementById('navLinks');
  if (!menuToggle || !navLinks) return;
  const toggleMenu = (e) => {
    e.preventDefault();
    navLinks.classList.toggle('active');
    menuToggle.classList.toggle('open');
  };
  menuToggle.removeEventListener('click', toggleMenu);
  menuToggle.addEventListener('click', toggleMenu);
  document.addEventListener('click', function(e) {
    if (!e.target.closest('#menuToggle') && !e.target.closest('.nav-links')) {
      navLinks.classList.remove('active');
      menuToggle.classList.remove('open');
    }
  });
}

// Charger les actualités
async function loadActualites() {
  const container = document.getElementById('actualitesList');
  container.innerHTML = '<div class="loader">Chargement...</div>';
  const { data, error } = await supabaseSpacePublic
    .from('public_actualites')
    .select('*')
    .order('date_publication', { ascending: false });
  if (error) {
    console.error(error);
    container.innerHTML = '<p class="error">Erreur de chargement.</p>';
    return;
  }
  if (!data || data.length === 0) {
    container.innerHTML = '<p class="no-data">Aucune actualité pour le moment.</p>';
    return;
  }
  // L'extrait est du TEXTE : le contenu est écrit en HTML, ses balises ne doivent pas s'afficher.
  function extraitTexte(html, max) {
    const t = new DOMParser().parseFromString(String(html || ''), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
    return t.length > max ? t.slice(0, max).trim() + '…' : t;
  }
  let html = '';
  data.forEach(article => {
    const date = new Date(article.date_publication).toLocaleDateString('fr-FR');
    let mediaHtml = '';
    if (article.media_url) {
      const safeUrl = encodeURI(article.media_url);
      if (article.media_type === 'image') {
        mediaHtml = `<img class="article-media" src="${safeUrl}" alt="${escapeHtml(article.titre)}">`;
      } else if (article.media_type === 'video') {
        mediaHtml = `<video class="article-media" src="${safeUrl}" controls></video>`;
      } else if (article.media_type === 'audio') {
        mediaHtml = `<audio class="article-media" src="${safeUrl}" controls></audio>`;
      }
    }
    html += `
            <div class="article-card">
                ${mediaHtml}
                <div class="article-content">
                    <span class="article-category">${escapeHtml(article.categorie || 'Actualité')}</span>
                    <h3 class="article-title">${escapeHtml(article.titre)}</h3>
                    <p class="article-excerpt">${escapeHtml(extraitTexte(article.contenu, 150))}</p>
                    <div class="article-date">${date}</div>
                    <a href="#" class="read-more" data-id="${escapeHtml(article.id)}">Lire la suite</a>
                </div>
            </div>
        `;
  });
  container.innerHTML = html;
  
  document.querySelectorAll('.read-more').forEach(link => {
    link.addEventListener('click', async (e) => {
      e.preventDefault();
      const id = link.dataset.id;
      const article = data.find(a => a.id == id);
      if (article) showArticleModal(article);
    });
  });
}

function showArticleModal(article) {
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = 'articleModal';
  let mediaHtml = '';
  if (article.media_url) {
    const safeUrl = encodeURI(article.media_url);
    if (article.media_type === 'image') {
      mediaHtml = `<img src="${safeUrl}" alt="${escapeHtml(article.titre)}">`;
    } else if (article.media_type === 'video') {
      mediaHtml = `<video src="${safeUrl}" controls autoplay></video>`;
    } else if (article.media_type === 'audio') {
      mediaHtml = `<audio src="${safeUrl}" controls></audio>`;
    }
  }
  modal.innerHTML = `
        <div class="modal-content">
            <span class="close-modal" onclick="this.closest('.modal').remove()">&times;</span>
            <h2>${escapeHtml(article.titre)}</h2>
            ${mediaHtml}
            <div class="article-full-content">${escapeHtml(article.contenu)}</div>
            <div class="article-meta">Publié le ${new Date(article.date_publication).toLocaleDateString('fr-FR')}</div>
        </div>
    `;
  document.body.appendChild(modal);
  modal.style.display = 'flex';
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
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

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
  initMobileMenu();
  loadActualites();
});
/* FIN : actualites/actualites.js */
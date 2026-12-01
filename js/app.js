/* =====================================================
   MOTEUR DE L'APPLI
   - lit l'adresse (#matin, #jour...) pour savoir quelle page afficher
   - construit le menu du bas
   - ne contient AUCUN contenu de page : tout est dans js/pages/
   ===================================================== */

// Les pages s'enregistrent dans « Pages » (créé dans index.html, avant les fichiers de pages)

// Ordre d'affichage dans le menu. Pour ajouter une page : ajoute son nom ici.
const ORDRE = ['accueil', 'matin', 'vp', 'jour', 'soir', 'campagne', 'calendrier', 'recherche', 'ressources'];

const elContenu = document.getElementById('contenu');
const elMenu = document.getElementById('menu');
const elTitre = document.getElementById('titre-page');
const elRetour = document.getElementById('btn-retour');

/* Construit le menu du bas */
function construireMenu() {
  elMenu.innerHTML = '';
  ORDRE.forEach(function (id) {
    const page = Pages[id];
    if (!page) return;
    const lien = document.createElement('a');
    lien.href = '#' + id;
    lien.className = 'menu__item';
    lien.dataset.page = id;
    lien.style.setProperty('--couleur', page.couleur);
    lien.style.setProperty('--texte-sur', contrasteTexte(page.couleur));
    lien.innerHTML = '<span>' + page.icone + '</span><span>' + page.menu + '</span>';
    elMenu.appendChild(lien);
  });
}

/* Affiche la page demandée */
function afficherPage() {
  let id = location.hash.replace('#', '');
  if (!Pages[id]) id = 'accueil';
  const page = Pages[id];

  elTitre.textContent = page.titre;
  elRetour.hidden = (id === 'accueil');
  document.documentElement.style.setProperty('--page-couleur', page.couleur);

  Feuille.fermer();
  elContenu.onclick = null;
  elContenu.oninput = null;
  elContenu.onchange = null;
  elContenu.innerHTML = '';
  page.afficher(elContenu);
  window.scrollTo(0, 0);

  // Met en surbrillance l'onglet actif et le rend visible dans le menu
  elMenu.querySelectorAll('.menu__item').forEach(function (a) {
    const actif = a.dataset.page === id;
    a.classList.toggle('menu__item--actif', actif);
    if (actif) a.scrollIntoView({ inline: 'center', block: 'nearest' });
  });
}

elRetour.addEventListener('click', function () { location.hash = '#accueil'; });
window.addEventListener('hashchange', afficherPage);

construireMenu();
afficherPage();
Notes.initialiser();        // bouton 📝 flottant

/* Mode hors ligne (service worker) */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(function () {});
}

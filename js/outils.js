/* =====================================================
   OUTILS COMMUNS (utilisés par plusieurs pages)
   - esc()        : protège les textes que tu tapes avant de les afficher
   - Stockage     : enregistre / relit les données dans le téléphone
   - Feuille      : fenêtre qui monte du bas de l'écran
   ===================================================== */

function esc(texte) {
  return String(texte == null ? '' : texte).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function aujourdhui() {                       // « 2026-11-26 »
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const j = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + j;
}

function nouvelId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function dateLongue(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}
function dateCourte(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// Couleur du texte posé sur les tuiles et les onglets colorés : toujours noir
// (les couleurs des onglets sont assez claires pour que ce soit lisible)
function contrasteTexte() {
  return '#111111';
}

/* Mémoire du téléphone (localStorage) */
const Stockage = {
  lire: function (cle, defaut) {
    try {
      const v = localStorage.getItem('carnetTram.' + cle);
      return v === null ? defaut : JSON.parse(v);
    } catch (e) { return defaut; }
  },
  ecrire: function (cle, valeur) {
    try {
      localStorage.setItem('carnetTram.' + cle, JSON.stringify(valeur));
      return true;
    } catch (e) {
      alert('Impossible d’enregistrer : la mémoire du navigateur est pleine ou bloquée.');
      return false;
    }
  }
};

/* Fenêtre qui monte du bas (« bottom sheet ») */
const Feuille = (function () {
  let fond = null, corps = null, titre = null;

  function creer() {
    fond = document.createElement('div');
    fond.className = 'feuille';
    fond.innerHTML =
      '<div class="feuille__panneau" role="dialog" aria-modal="true">' +
        '<div class="feuille__tete"><h2 class="feuille__titre"></h2>' +
        '<button class="feuille__fermer" aria-label="Fermer">✕</button></div>' +
        '<div class="feuille__corps"></div>' +
      '</div>';
    document.body.appendChild(fond);
    corps = fond.querySelector('.feuille__corps');
    titre = fond.querySelector('.feuille__titre');
    fond.addEventListener('click', function (e) { if (e.target === fond) fermer(); });
    fond.querySelector('.feuille__fermer').addEventListener('click', fermer);
  }

  function ouvrir(texteTitre, html, apres) {
    if (!fond) creer();
    if (typeof Photos !== 'undefined') Photos.liberer();
    titre.textContent = texteTitre;
    corps.innerHTML = html;
    corps.onclick = null;
    corps.onchange = null;
    fond.classList.add('feuille--ouverte');
    document.body.classList.add('feuille-ouverte');
    corps.scrollTop = 0;
    if (apres) apres(corps);
    return corps;
  }

  function fermer() {
    if (typeof Photos !== 'undefined') Photos.liberer();
    if (!fond) return;
    fond.classList.remove('feuille--ouverte');
    document.body.classList.remove('feuille-ouverte');
  }

  return { ouvrir: ouvrir, fermer: fermer };
})();


/* Boîte « Équipe » : coche des noms déjà connus + ajout d'un nouveau nom.
   apres(liste) reçoit la nouvelle liste de noms. */
function ouvrirEquipe(titre, actuels, apres) {
  const connus = Stockage.lire('equipe.noms', []);
  actuels.forEach(function (n) { if (connus.indexOf(n) < 0) connus.push(n); });
  connus.sort();
  let html = '<p class="feuille__sous">Avec qui travailles-tu ?</p>';
  html += connus.length ? connus.map(function (n) {
    return '<label class="coche"><input type="checkbox" value="' + esc(n) + '"' + (actuels.indexOf(n) >= 0 ? ' checked' : '') + '> ' + esc(n) + '</label>';
  }).join('') : '<p class="vide-court">Aucun nom enregistré pour l’instant.</p>';
  html += '<div class="champ"><label for="f-nom">Ajouter un nom</label><input id="f-nom" type="text"></div>' +
    '<div class="ligne-btn"><button class="btn" data-act="ok">Enregistrer</button>' +
    '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
  Feuille.ouvrir(titre, html, function (pn) {
    pn.onclick = function (ev) {
      const b = ev.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'annuler') { Feuille.fermer(); return; }
      const noms = [];
      pn.querySelectorAll('input[type="checkbox"]:checked').forEach(function (c) { noms.push(c.value); });
      const nouveau = pn.querySelector('#f-nom').value.trim();
      if (nouveau && noms.indexOf(nouveau) < 0) noms.push(nouveau);
      const tous = Stockage.lire('equipe.noms', []);
      noms.forEach(function (n) { if (tous.indexOf(n) < 0) tous.push(n); });
      Stockage.ecrire('equipe.noms', tous.sort());
      Feuille.fermer();
      apres(noms);
    };
  });
}

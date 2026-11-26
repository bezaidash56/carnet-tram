/* PAGE : Matin */
Pages.matin = {
  titre: 'Matin',
  menu: 'Matin',
  icone: '🌅',
  couleur: '#2F80C0',
  description: 'Plan du dépôt et sorties',

  afficher: function (el) {
    el.innerHTML =
      '<div class="vide"><strong>Matin</strong>À venir (étape 2) : plan du dépôt, affectation des rames, rouge/vert et synthèse.</div>';
  }
};

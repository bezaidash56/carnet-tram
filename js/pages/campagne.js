/* PAGE : Campagne */
Pages.campagne = {
  titre: 'Campagnes',
  menu: 'Campagne',
  icone: '📋',
  couleur: '#B8821A',
  description: 'Campagnes en cours',

  afficher: function (el) {
    el.innerHTML =
      '<div class="vide"><strong>Campagne</strong>À venir (étape 5) : suivi des campagnes sur le parc.</div>';
  }
};

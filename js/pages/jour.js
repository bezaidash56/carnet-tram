/* PAGE : JOUR (dépannages et campagnes) — la logique est dans js/poste.js */
Pages.jour = creerPagePoste({
  id: 'jour',
  nom: 'Jour',
  titre: 'Jour',
  menu: 'Jour',
  icone: '☀️',
  couleur: '#5CC59A',
  description: 'Dépannages et campagnes',
  reprise: ['Matin']              // défauts non résolus repris automatiquement
});

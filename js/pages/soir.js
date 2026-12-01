/* PAGE : SOIR (dépannages et campagnes) — la logique est dans js/poste.js */
Pages.soir = creerPagePoste({
  id: 'soir',
  nom: 'Soir',
  titre: 'Soir',
  menu: 'Soir',
  icone: '🌙',
  couleur: '#F2C200',
  description: 'Dépannages et campagnes',
  reprise: ['Matin', 'Jour']      // défauts non résolus repris automatiquement
});

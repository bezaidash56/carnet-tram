/* PAGE : ACCUEIL */
Pages.accueil = {
  titre: 'Carnet Tram',
  menu: 'Accueil',
  icone: '🏠',
  couleur: '#E8731A',

  afficher: function (el) {
    const date = new Date().toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long'
    });

    let html = '<h2 class="accueil__date">' + date + '</h2>';
    html += '<p class="accueil__aide">Choisis ton poste.</p>';
    html += '<div class="tuiles">';

    // Une tuile par page (sauf l'accueil), générée automatiquement
    ORDRE.forEach(function (id) {
      if (id === 'accueil') return;
      const p = Pages[id];
      html += '<a class="tuile" href="#' + id + '" style="--couleur:' + p.couleur + '">' +
              '<span class="tuile__icone">' + p.icone + '</span>' +
              '<span class="tuile__nom">' + p.menu + '</span>' +
              '<span class="tuile__desc">' + p.description + '</span></a>';
    });

    html += '</div>';
    el.innerHTML = html;
  }
};
Pages.accueil.description = '';

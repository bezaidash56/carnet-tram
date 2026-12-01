/* PAGE : ACCUEIL (tuiles + sauvegarde) */
Pages.accueil = {
  titre: 'Carnet Tram',
  menu: 'Accueil',
  icone: '🏠',
  couleur: '#B8C2CA',
  description: '',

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
      html += '<a class="tuile" href="#' + id + '" style="--couleur:' + p.couleur + ';--texte-sur:' + contrasteTexte(p.couleur) + '">' +
              '<span class="tuile__icone">' + p.icone + '</span>' +
              '<span class="tuile__nom">' + p.menu + '</span>' +
              '<span class="tuile__desc">' + p.description + '</span></a>';
    });
    html += '</div>';

    // Sauvegarde
    const der = Sauvegarde.derniere();
    const jours = der ? Math.floor((Date.now() - new Date(der).getTime()) / 86400000) : null;
    const ancienne = der === null || jours >= 7;
    html += '<h2 class="zone">Sauvegarde</h2>' +
      '<p class="' + (ancienne ? 'bandeau' : 'plan__aide') + '">' +
      (der ? 'Dernière sauvegarde : ' + new Date(der).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) +
        (ancienne ? ' — pense à en refaire une.' : '.') : 'Aucune sauvegarde pour l’instant. Exporte régulièrement tes données.') + '</p>' +
      '<div class="ligne-btn"><button class="btn" data-action="exporter">Exporter mes données</button>' +
      '<button class="btn btn--sec" data-action="importer">Importer</button></div>' +
      '<input id="fichier-import" type="file" accept=".json,application/json" hidden>' +
      '<p class="plan__aide">Le fichier (photos, vocaux et documents compris) se télécharge sur le téléphone : copie-le ensuite dans Drive ou sur ton ordinateur.</p>';
    el.innerHTML = html;

    el.onclick = function (ev) {
      const b = ev.target.closest('[data-action]');
      if (!b) return;
      if (b.dataset.action === 'importer') el.querySelector('#fichier-import').click();
      if (b.dataset.action === 'exporter') {
        b.disabled = true;
        b.textContent = 'Préparation…';
        Sauvegarde.exporter().then(function (r) {
          alert('Sauvegarde créée : ' + (r.octets / 1048576).toFixed(1) + ' Mo, ' + r.fichiers + ' fichier(s) joint(s).');
        }).catch(function (e) {
          alert('La sauvegarde a échoué : ' + (e && e.message ? e.message : 'erreur'));
        }).then(function () { Pages.accueil.afficher(el); });
      }
    };
    el.onchange = function (ev) {
      if (ev.target.id !== 'fichier-import') return;
      const f = ev.target.files[0];
      ev.target.value = '';
      if (!f) return;
      Sauvegarde.importer(f).then(function (fait) {
        if (fait) { alert('Sauvegarde importée.'); location.reload(); }
      }).catch(function (e) { alert(e && e.message ? e.message : 'Import impossible.'); });
    };
  }
};

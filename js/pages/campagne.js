/* =====================================================
   PAGE : CAMPAGNES
   Liste des campagnes, avancement sur les rames concernées,
   marquage d'une rame « faite » (dans le poste Jour ou Soir).
   Les données viennent de js/campagnes.js.
   ===================================================== */
Pages.campagne = (function () {

  let elPage = null;

  function nomLigne(num) {
    const r = trouverRame(num);
    return r ? LIGNES[r.ligne].nom : '';
  }

  /* ---------- Liste ---------- */

  function afficher(el) {
    elPage = el;
    dessiner();
    el.onclick = function (ev) {
      const c = ev.target.closest('[data-camp]');
      if (c) { ouvrirCampagne(c.dataset.camp); return; }
      const a = ev.target.closest('[data-action]');
      if (a && a.dataset.action === 'nouvelle') ouvrirForm(null);
    };
  }

  function ligneCampagne(c, d) {
    const a = Campagnes.avancement(d, c);
    const pct = a.total ? Math.round(a.faites * 100 / a.total) : 0;
    const lim = Campagnes.texteLimite(c);
    return '<button class="camp' + (c.terminee ? ' camp--finie' : '') + '" data-camp="' + esc(c.id) + '">' +
      '<span class="camp__nom">' + esc(c.nom) + '</span>' +
      '<span class="camp__nb">' + a.faites + ' / ' + a.total + '</span>' +
      '<span class="camp__barre"><i style="width:' + pct + '%"></i></span>' +
      '<span class="camp__info' + (lim.indexOf('dépassée') >= 0 ? ' camp__info--alerte' : '') + '">' +
      (c.terminee ? 'Terminée' : (a.encours ? a.encours + ' en cours · ' : '') + a.restantes + ' à faire') + (lim ? ' · ' + esc(lim) : '') + '</span></button>';
  }

  function dessiner() {
    const d = Journal.charger();
    const toutes = Campagnes.liste();
    const encours = toutes.filter(function (c) { return !c.terminee; });
    const finies = toutes.filter(function (c) { return c.terminee; });
    let h = '<button class="btn" data-action="nouvelle">+ Nouvelle campagne</button>' +
      '<h2 class="zone">En cours</h2>';
    h += encours.length ? encours.map(function (c) { return ligneCampagne(c, d); }).join('') :
      '<p class="vide-court">Aucune campagne en cours. Crée-en une, ou depuis les onglets Jour et Soir (type « Campagne »).</p>';
    if (finies.length) {
      h += '<h2 class="zone">Terminées</h2>' + finies.map(function (c) { return ligneCampagne(c, d); }).join('');
    }
    elPage.innerHTML = h;
  }

  /* ---------- Fiche d'une campagne ---------- */

  function ouvrirCampagne(id) {
    const d = Journal.charger();
    const c = Campagnes.trouver(id);
    if (!c) { Feuille.fermer(); return; }
    const a = Campagnes.avancement(d, c);
    const lim = Campagnes.texteLimite(c);

    let html = '<p class="feuille__sous"><strong>' + a.faites + ' / ' + a.total + '</strong> rames faites' +
      (a.encours ? ' · ' + a.encours + ' en cours ou prévues' : '') + ' · il en reste ' + a.restantes +
      (lim ? ' · ' + esc(lim) : '') + '</p>';
    if (c.consigne) html += '<h3>Consigne</h3><p class="texte-libre">' + esc(c.consigne) + '</p>';
    if (c.piece) html += '<p><strong>Pièce :</strong> ' + esc(c.piece) + '</p>';
    html += '<h3>Rames</h3><div class="grille">';
    Campagnes.ramesDe(c).forEach(function (n) {
      html += '<button class="rcase rcase--' + a.statuts[n] + '" data-rame="' + n + '">' + n + '</button>';
    });
    html += '</div><p class="plan__aide"><span class="leg leg--rien"></span> pas commencée · <span class="leg leg--encours"></span> en cours ou prévue · <span class="leg leg--fait"></span> faite</p>' +
      '<h3>Campagne</h3><div class="ligne-btn">' +
      '<button class="btn btn--sec" data-act="modifier">Modifier</button>' +
      '<button class="btn ' + (c.terminee ? 'btn--sec' : 'btn--ok') + '" data-act="terminer">' + (c.terminee ? 'Rouvrir' : 'Terminer la campagne') + '</button>' +
      '<button class="btn btn--danger" data-act="supprimer">Supprimer</button></div>';

    Feuille.ouvrir(c.nom, html, function (pn) {
      pn.onclick = function (ev) {
        const r = ev.target.closest('[data-rame]');
        if (r) { ouvrirRame(id, r.dataset.rame); return; }
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'modifier') ouvrirForm(id);
        if (b.dataset.act === 'terminer') {
          const l = Campagnes.liste();
          l.filter(function (x) { return x.id === id; })[0].terminee = !c.terminee;
          Campagnes.ecrire(l);
          Feuille.fermer(); dessiner();
        }
        if (b.dataset.act === 'supprimer') {
          if (!confirm('Supprimer la campagne « ' + c.nom + ' » ? Les interventions déjà saisies sont conservées.')) return;
          Campagnes.ecrire(Campagnes.liste().filter(function (x) { return x.id !== id; }));
          Feuille.fermer(); dessiner();
        }
      };
    });
  }

  /* ---------- Une rame dans une campagne ---------- */

  function ouvrirRame(id, rame) {
    const d = Journal.charger();
    const c = Campagnes.trouver(id);
    if (!c) { Feuille.fermer(); return; }
    const ints = Journal.interventions(d).filter(function (x) { return x.p.campagne === id && x.e.rame === rame; });

    let html = '<p class="feuille__sous">Rame ' + esc(rame) + ' — ' + esc(nomLigne(rame)) + '</p><h3>Interventions (' + ints.length + ')</h3>';
    html += ints.length ? ints.map(function (x) {
      return '<button class="res res--' + (x.p.resolu ? 'vert' : 'orange') + '" data-j="' + esc(x.jour.id) + '" data-c="' + esc(x.cle) + '" data-p="' + esc(x.p.id) + '">' +
        '<span class="res__date">' + dateCourte(x.jour.date) + '</span><span class="res__txt">' + esc(x.p.fait || x.p.desc) + '</span>' +
        '<span class="res__meta">' + esc(x.jour.poste) + '<br>' + (x.p.resolu ? '✓ Faite' : 'À faire') + '</span></button>';
    }).join('') : '<p class="vide-court">Aucune intervention pour cette rame.</p>';

    html += '<h3>Ajouter</h3>' +
      '<div class="champ"><label for="f-poste">Poste</label><select id="f-poste"><option>Jour</option><option>Soir</option></select></div>' +
      '<div class="champ"><label for="f-date">Date</label><input id="f-date" type="date" value="' + aujourdhui() + '"></div>' +
      '<div class="champ"><label for="f-fait">Ce qui a été fait (si faite)</label><textarea id="f-fait"></textarea></div>' +
      '<div class="champ"><label for="f-temps">Temps passé (minutes)</label><input id="f-temps" type="number" inputmode="numeric" min="0"></div>' +
      '<div class="champ"><label for="f-ot">N° d’OT</label><input id="f-ot" type="text"></div>' +
      '<div class="champ"><label for="f-pieces">Pièces sorties (réf. DTR)</label><input id="f-pieces" type="text"></div>' +
      '<div class="ligne-btn"><button class="btn btn--ok" data-act="faite">Marquer faite</button>' +
      '<button class="btn btn--sec" data-act="prevoir">Prévoir (à faire)</button>' +
      '<button class="btn btn--sec" data-act="retour">‹ Retour</button></div>';

    Feuille.ouvrir('Rame ' + rame + ' · ' + c.nom, html, function (pn) {
      pn.onclick = function (ev) {
        const l = ev.target.closest('[data-j]');
        if (l) {
          Pages.recherche.ouvrirDetail(l.dataset.j, l.dataset.c, l.dataset.p, function () { ouvrirRame(id, rame); }, false);
          return;
        }
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'retour') { ouvrirCampagne(id); return; }
        const date = pn.querySelector('#f-date').value || aujourdhui();
        const d2 = Journal.charger();
        Campagnes.ajouterIntervention(d2, c, rame, pn.querySelector('#f-poste').value, date, {
          termine: b.dataset.act === 'faite',
          fait: pn.querySelector('#f-fait').value.trim(), temps: pn.querySelector('#f-temps').value.trim(),
          ot: pn.querySelector('#f-ot').value.trim(), pieces: pn.querySelector('#f-pieces').value.trim()
        });
        Journal.enregistrer(d2);
        dessiner();
        ouvrirCampagne(id);
      };
    });
  }

  /* ---------- Création / modification ---------- */

  function ouvrirForm(id) {
    const c = id ? Campagnes.trouver(id) : { nom: '', consigne: '', dateLimite: '', piece: '', rames: [] };
    const toutes = RAMES.map(function (r) { return r.numero; });
    const choisies = c.rames && c.rames.length ? c.rames : toutes;
    const html =
      '<div class="champ"><label for="f-nom">Nom de la campagne</label><input id="f-nom" type="text" value="' + esc(c.nom) + '"></div>' +
      '<div class="champ"><label for="f-consigne">Consigne (quoi faire, comment)</label><textarea id="f-consigne">' + esc(c.consigne) + '</textarea></div>' +
      '<div class="champ"><label for="f-limite">Date limite (facultatif)</label><input id="f-limite" type="date" value="' + esc(c.dateLimite) + '"></div>' +
      '<div class="champ"><label for="f-piece">Référence de pièce (facultatif)</label><input id="f-piece" type="text" value="' + esc(c.piece) + '"></div>' +
      '<div class="champ"><label for="f-mode">Rames concernées</label><select id="f-mode">' +
      '<option value="toutes">Toutes</option><option value="L2">Ligne 2</option><option value="L4">Ligne 4</option>' +
      '<option value="M">Multi-lignes</option><option value="perso"' + (id && choisies.length !== toutes.length ? ' selected' : '') + '>Personnalisée</option></select></div>' +
      '<div class="grille" id="grille-choix"' + (id && choisies.length !== toutes.length ? '' : ' hidden') + '>' +
      toutes.map(function (n) {
        return '<label class="rcase rcase--choix"><input type="checkbox" value="' + n + '"' + (choisies.indexOf(n) >= 0 ? ' checked' : '') + '><span>' + n + '</span></label>';
      }).join('') + '</div>' +
      '<div class="ligne-btn"><button class="btn" data-act="ok">Enregistrer</button><button class="btn btn--sec" data-act="annuler">Annuler</button></div>';

    Feuille.ouvrir(id ? 'Modifier la campagne' : 'Nouvelle campagne', html, function (pn) {
      pn.onchange = function (ev) {
        if (ev.target.id === 'f-mode') pn.querySelector('#grille-choix').hidden = ev.target.value !== 'perso';
      };
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { if (id) ouvrirCampagne(id); else Feuille.fermer(); return; }
        const nom = pn.querySelector('#f-nom').value.trim();
        if (!nom) { alert('Donne un nom à la campagne.'); return; }
        const mode = pn.querySelector('#f-mode').value;
        let rames;
        if (mode === 'perso') {
          rames = [];
          pn.querySelectorAll('#grille-choix input:checked').forEach(function (i) { rames.push(i.value); });
          if (!rames.length) { alert('Coche au moins une rame.'); return; }
        } else if (mode === 'toutes') rames = toutes;
        else rames = RAMES.filter(function (r) { return r.ligne === mode; }).map(function (r) { return r.numero; });

        const l = Campagnes.liste();
        let cible = id ? l.filter(function (x) { return x.id === id; })[0] : null;
        if (!cible) { cible = { id: nouvelId(), terminee: false, creeLe: new Date().toISOString() }; l.push(cible); }
        const ancienNom = cible.nom;
        cible.nom = nom;
        cible.consigne = pn.querySelector('#f-consigne').value.trim();
        cible.dateLimite = pn.querySelector('#f-limite').value;
        cible.piece = pn.querySelector('#f-piece').value.trim();
        cible.rames = rames;
        Campagnes.ecrire(l);
        if (id && ancienNom !== nom) Campagnes.renommerPartout(id, nom);
        dessiner();
        ouvrirCampagne(cible.id);
      };
    });
  }

  return {
    titre: 'Campagnes',
    menu: 'Campagne',
    icone: '<span class="icone-combo">⚙️<small>🔧</small></span>',
    couleur: '#4FC3D9',
    description: 'Avancement sur le parc',
    afficher: afficher
  };
})();

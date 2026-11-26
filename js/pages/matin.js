/* =====================================================
   PAGE : MATIN
   Plan du dépôt, affectation des rames, problèmes,
   résumé « reste à faire » et synthèse pour le chef.
   Données enregistrées dans le téléphone (Stockage).
   ===================================================== */
Pages.matin = (function () {

  const STATUTS = {
    prevue: 'Prévue en service',
    bloquee: 'Bloquée (maintenance)',
    manquant: 'Service manquant'
  };
  const SOURCES = ['Jockey', 'Situ', 'DI'];

  let etat = null;      // { date, emplacements: { cle: { rame, heure, statut, remarque, problemes: [] } } }
  let elPage = null;

  /* ---------- Données ---------- */

  function charger() {
    etat = Stockage.lire('matin.jour', null);
    if (!etat || !etat.emplacements) etat = { date: aujourdhui(), emplacements: {} };
    if (!Object.keys(etat.emplacements).length) etat.date = aujourdhui();
  }
  function sauver() { return Stockage.ecrire('matin.jour', etat); }
  function cles() { return Object.keys(etat.emplacements); }
  function aRegler(e) { return e.problemes.filter(function (p) { return !p.resolu; }); }
  function etatCase(e) {
    if (!e.problemes.length) return 'neutre';
    return aRegler(e).length ? 'rouge' : 'vert';
  }
  function ramesPlacees() {
    const o = {};
    cles().forEach(function (k) { o[etat.emplacements[k].rame] = true; });
    return o;
  }
  function trouverProbleme(e, id) {
    for (let i = 0; i < e.problemes.length; i++) if (e.problemes[i].id === id) return e.problemes[i];
    return null;
  }
  function listeATraiter() {
    const l = [];
    cles().forEach(function (k) {
      const e = etat.emplacements[k];
      if (aRegler(e).length) l.push({ cle: k, e: e });
    });
    l.sort(function (a, b) {
      const x = (a.e.heure || '99:99') + a.e.rame;
      const y = (b.e.heure || '99:99') + b.e.rame;
      return x < y ? -1 : x > y ? 1 : 0;
    });
    return l;
  }
  function ligneGmao(p) {
    const parts = [];
    if (p.temps) parts.push(p.temps + ' min');
    if (p.ot) parts.push('OT ' + p.ot);
    if (p.pieces) parts.push('Pièces : ' + p.pieces);
    return parts.length ? parts.map(esc).join(' · ') : 'à compléter';
  }
  function options(liste, valeur) {
    return Object.keys(liste).map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === valeur ? ' selected' : '') + '>' + esc(liste[k]) + '</option>';
    }).join('');
  }
  function optionsSources(valeur) {
    return SOURCES.map(function (s) {
      return '<option' + (s === valeur ? ' selected' : '') + '>' + s + '</option>';
    }).join('');
  }
  function nomLigne(rame) {
    const r = trouverRame(rame);
    return r ? LIGNES[r.ligne].nom : '';
  }

  /* ---------- Affichage de la page ---------- */

  function afficher(el) {
    elPage = el;
    charger();
    dessiner();
    el.onclick = clicPage;
  }

  function dessiner() {
    elPage.innerHTML = htmlBandeau() + htmlResume() + htmlATraiter() + htmlPlan() + htmlActions();
  }

  function htmlBandeau() {
    if (etat.date === aujourdhui() || !cles().length) return '';
    return '<div class="bandeau">Ce plan date du ' + dateCourte(etat.date) + '. ' +
      '<button class="lien" data-action="nouvelle">Démarrer une nouvelle journée</button></div>';
  }

  function htmlResume() {
    let nR = 0, nV = 0;
    cles().forEach(function (k) {
      const c = etatCase(etat.emplacements[k]);
      if (c === 'rouge') nR++;
      if (c === 'vert') nV++;
    });
    const liste = listeATraiter();
    let prochaine = null;
    for (let i = 0; i < liste.length; i++) { if (liste[i].e.heure) { prochaine = liste[i]; break; } }

    let h = '<section class="resume">' +
      '<div class="resume__bloc resume__bloc--rouge"><strong>' + nR + '</strong><span>à traiter</span></div>' +
      '<div class="resume__bloc resume__bloc--vert"><strong>' + nV + '</strong><span>terminées</span></div>' +
      '<div class="resume__bloc"><strong>' + cles().length + '</strong><span>rames placées</span></div>' +
      '</section>';
    if (prochaine) {
      h += '<p class="resume__suite">Prochaine sortie à traiter : <strong>' + esc(prochaine.e.heure) +
           ' · rame ' + esc(prochaine.e.rame) + '</strong></p>';
    }
    return h;
  }

  function htmlATraiter() {
    const liste = listeATraiter();
    let h = '<h2 class="zone">Reste à faire</h2>';
    if (!liste.length) {
      return h + '<p class="vide-court">' + (cles().length
        ? 'Plus rien à traiter pour le moment.'
        : 'Place les rames du jour sur le plan ci-dessous.') + '</p>';
    }
    h += '<div class="traiter">';
    liste.forEach(function (x) {
      const pb = aRegler(x.e);
      h += '<button class="traiter__ligne" data-cle="' + esc(x.cle) + '">' +
        '<span class="traiter__heure">' + (x.e.heure ? esc(x.e.heure) : '—') + '</span>' +
        '<span class="traiter__rame">' + esc(x.e.rame) + '</span>' +
        '<span class="traiter__txt">' + esc(pb[0].desc || pb[0].source) +
        (pb.length > 1 ? ' <em>(+' + (pb.length - 1) + ')</em>' : '') + '</span>' +
        '<span class="traiter__lieu">' + esc(infoEmplacement(x.cle).court) + '</span></button>';
    });
    return h + '</div>';
  }

  function htmlCase(cle) {
    const info = infoEmplacement(cle);
    const e = etat.emplacements[cle];
    if (!e) {
      return '<button class="case case--vide" data-cle="' + esc(cle) + '" aria-label="' + esc(info.label) + ', vide">' +
        '<span class="case__pos">' + esc(info.court) + '</span></button>';
    }
    const r = trouverRame(e.rame);
    const c = etatCase(e);
    let badge = '';
    if (c === 'rouge') badge = '<span class="case__badge">' + aRegler(e).length + '</span>';
    if (c === 'vert') badge = '<span class="case__badge">✓</span>';
    let bas = e.heure ? esc(e.heure) : '';
    if (e.statut === 'bloquee') bas = 'bloquée';
    if (e.statut === 'manquant') bas = 'S. manq.';
    return '<button class="case case--' + c + '" data-cle="' + esc(cle) + '"' +
      (r ? ' style="--ligne:' + LIGNES[r.ligne].couleur + '"' : '') +
      ' aria-label="Rame ' + esc(e.rame) + ', ' + esc(info.label) + '">' +
      '<span class="case__pos">' + esc(info.court) + '</span>' + badge +
      '<span class="case__num">' + esc(e.rame) + '</span>' +
      '<span class="case__heure">' + bas + '</span></button>';
  }

  function htmlPlan() {
    let h = '<h2 class="zone">Remisage</h2><div class="plan plan--6">';
    [4, 3, 2, 1].forEach(function (p) {
      for (let v = 1; v <= 6; v++) h += htmlCase('R' + v + '-' + p);
    });
    h += '</div><div class="plan plan--6 plan--noms">';
    for (let v = 1; v <= 6; v++) h += '<span>R' + v + '</span>';
    h += '</div><p class="plan__aide">Sortie en bas : la place 1 est la plus proche de la sortie.</p>';

    h += '<h2 class="zone">Atelier</h2><div class="plan plan--4">';
    ['A1', 'A2', 'A3', 'A4'].forEach(function (k) { h += htmlCase(k); });
    h += '</div><h2 class="zone">Garage</h2><div class="plan plan--4">' + htmlCase('G1') + htmlCase('G2') + '</div>';

    h += '<h2 class="zone">Station</h2><div class="plan plan--4">' + htmlCase('STATION') + htmlCase('LAVAGE') + '</div>';
    h += '<h2 class="zone">Quai</h2><div class="plan plan--4">' +
      htmlCase('QUAI-A') + htmlCase('P1') + htmlCase('P2') + '</div>';

    h += '<h2 class="zone">Hors dépôt</h2><div class="plan plan--4">';
    cles().forEach(function (k) { if (k.indexOf('HD-') === 0) h += htmlCase(k); });
    h += '</div><button class="btn btn--sec" data-action="hors-depot">+ Rame hors dépôt</button>';
    return h;
  }

  function htmlActions() {
    return '<div class="actions-bas">' +
      '<button class="btn" data-action="synthese">Synthèse pour le chef</button>' +
      '<button class="btn btn--sec" data-action="nouvelle">Nouvelle journée</button></div>';
  }

  function clicPage(ev) {
    const t = ev.target.closest('[data-cle]');
    if (t) {
      if (etat.emplacements[t.dataset.cle]) ouvrirRame(t.dataset.cle);
      else ouvrirPlacement(t.dataset.cle);
      return;
    }
    const a = ev.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'synthese') ouvrirSynthese();
    if (a.dataset.action === 'nouvelle') nouvelleJournee();
    if (a.dataset.action === 'hors-depot') ouvrirPlacement('HD-' + nouvelId());
  }

  /* ---------- Placer une rame ---------- */

  function ouvrirPlacement(cle) {
    const placees = ramesPlacees();
    const libres = RAMES.filter(function (r) { return !placees[r.numero]; });
    const info = infoEmplacement(cle);

    let html = '<p class="feuille__sous">Emplacement : <strong>' + esc(info.label) + '</strong></p>';
    if (!libres.length) {
      Feuille.ouvrir('Placer une rame', html + '<p>Toutes les rames sont déjà placées.</p>');
      return;
    }
    html += '<div class="champ"><label for="f-rame">Rame</label><select id="f-rame">' +
      '<option value="">Choisir…</option>' +
      libres.map(function (r) { return '<option value="' + r.numero + '">' + esc(libelleRame(r.numero)) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="champ"><label for="f-heure">Heure de sortie (facultatif)</label><input id="f-heure" type="time"></div>' +
      '<h3>Problème à traiter (facultatif)</h3>' +
      '<div class="champ"><label for="f-src">Source</label><select id="f-src">' + optionsSources('Jockey') + '</select></div>' +
      '<div class="champ"><label for="f-di">N° de DI (si DI)</label><input id="f-di" type="text" inputmode="numeric"></div>' +
      '<div class="champ"><label for="f-desc">Description</label><textarea id="f-desc"></textarea></div>' +
      '<button class="btn" data-act="placer">Placer la rame</button>';

    Feuille.ouvrir('Placer une rame', html, function (p) {
      p.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b || b.dataset.act !== 'placer') return;
        const rame = p.querySelector('#f-rame').value;
        if (!rame) { alert('Choisis une rame dans la liste.'); return; }
        const e = { rame: rame, heure: p.querySelector('#f-heure').value, statut: 'prevue', remarque: '', problemes: [] };
        const desc = p.querySelector('#f-desc').value.trim();
        if (desc) {
          e.problemes.push({
            id: nouvelId(), source: p.querySelector('#f-src').value, di: p.querySelector('#f-di').value.trim(),
            desc: desc, resolu: false, fait: '', temps: '', ot: '', pieces: ''
          });
        }
        etat.emplacements[cle] = e;
        if (!etat.date) etat.date = aujourdhui();
        sauver();
        Feuille.fermer();
        dessiner();
      };
    });
  }

  /* ---------- Fiche d'une rame placée ---------- */

  function htmlProbleme(p) {
    let h = '<div class="pb ' + (p.resolu ? 'pb--resolu' : 'pb--regler') + '">' +
      '<div class="pb__tete">' + esc(p.source) + (p.di ? ' · DI ' + esc(p.di) : '') +
      '<span class="pb__etat">' + (p.resolu ? '✓ Résolu' : 'À traiter') + '</span></div>' +
      '<p class="pb__desc">' + esc(p.desc || '(sans description)') + '</p>';
    if (p.resolu) {
      h += '<p class="pb__fait"><strong>Fait :</strong> ' + esc(p.fait || '—') + '</p>' +
        '<p class="pb__gmao"><strong>Pointage :</strong> ' + ligneGmao(p) + '</p>' +
        '<div class="ligne-btn">' +
        '<button class="btn btn--petit btn--sec" data-act="resoudre" data-id="' + p.id + '">Modifier le pointage</button>' +
        '<button class="btn btn--petit btn--sec" data-act="rouvrir" data-id="' + p.id + '">Rouvrir</button></div>';
    } else {
      h += '<div class="ligne-btn">' +
        '<button class="btn btn--petit btn--ok" data-act="resoudre" data-id="' + p.id + '">Résolu</button>' +
        '<button class="btn btn--petit btn--sec" data-act="modifier" data-id="' + p.id + '">Modifier</button>' +
        '<button class="btn btn--petit btn--danger" data-act="supprimer" data-id="' + p.id + '">Supprimer</button></div>';
    }
    return h + '</div>';
  }

  function ouvrirRame(cle) {
    const e = etat.emplacements[cle];
    if (!e) { Feuille.fermer(); return; }
    const ligne = nomLigne(e.rame);
    const titre = 'Rame ' + e.rame + (ligne ? ' — ' + ligne : '');

    let html = '<p class="feuille__sous">' + esc(infoEmplacement(cle).label) + '</p>' +
      '<div class="champ"><label for="f-heure">Heure de sortie</label><input id="f-heure" type="time" value="' + esc(e.heure) + '"></div>' +
      '<div class="champ"><label for="f-statut">Statut</label><select id="f-statut">' + options(STATUTS, e.statut) + '</select></div>' +
      '<div class="champ"><label for="f-remarque">Remarque</label><input id="f-remarque" type="text" value="' + esc(e.remarque) + '"></div>' +
      '<h3>Problèmes</h3>';
    html += e.problemes.length ? e.problemes.map(htmlProbleme).join('') : '<p class="vide-court">Aucun problème signalé.</p>';
    html += '<button class="btn btn--sec" data-act="ajout">+ Ajouter un problème</button>' +
      '<h3>Emplacement</h3><div class="ligne-btn">' +
      '<button class="btn btn--sec" data-act="deplacer">Changer d’emplacement</button>' +
      '<button class="btn btn--danger" data-act="retirer">Retirer du plan</button></div>';

    Feuille.ouvrir(titre, html, function (p) {
      p.onchange = function (ev) {
        const id = ev.target.id;
        if (id === 'f-heure') e.heure = ev.target.value;
        else if (id === 'f-statut') e.statut = ev.target.value;
        else if (id === 'f-remarque') e.remarque = ev.target.value;
        else return;
        sauver();
        dessiner();
      };
      p.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        const id = b.dataset.id;
        switch (b.dataset.act) {
          case 'ajout': ouvrirFormProbleme(cle, null); break;
          case 'modifier': ouvrirFormProbleme(cle, id); break;
          case 'resoudre': ouvrirFormResolution(cle, id); break;
          case 'rouvrir':
            trouverProbleme(e, id).resolu = false;
            sauver(); dessiner(); ouvrirRame(cle); break;
          case 'supprimer':
            if (!confirm('Supprimer ce problème ?')) return;
            e.problemes = e.problemes.filter(function (x) { return x.id !== id; });
            sauver(); dessiner(); ouvrirRame(cle); break;
          case 'deplacer': ouvrirDeplacement(cle); break;
          case 'retirer':
            if (!confirm('Retirer la rame ' + e.rame + ' du plan ? Ses problèmes saisis seront supprimés.')) return;
            delete etat.emplacements[cle];
            sauver(); Feuille.fermer(); dessiner(); break;
        }
      };
    });
  }

  function ouvrirFormProbleme(cle, idPb) {
    const e = etat.emplacements[cle];
    const p0 = idPb ? trouverProbleme(e, idPb) : { source: 'Jockey', di: '', desc: '' };
    const html =
      '<div class="champ"><label for="f-src">Source</label><select id="f-src">' + optionsSources(p0.source) + '</select></div>' +
      '<div class="champ"><label for="f-di">N° de DI (si DI)</label><input id="f-di" type="text" inputmode="numeric" value="' + esc(p0.di) + '"></div>' +
      '<div class="champ"><label for="f-desc">Description</label><textarea id="f-desc">' + esc(p0.desc) + '</textarea></div>' +
      '<div class="ligne-btn"><button class="btn" data-act="enreg">Enregistrer</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir(idPb ? 'Modifier le problème' : 'Nouveau problème', html, function (p) {
      p.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { ouvrirRame(cle); return; }
        const desc = p.querySelector('#f-desc').value.trim();
        if (!desc) { alert('Décris le problème en quelques mots.'); return; }
        const vals = { source: p.querySelector('#f-src').value, di: p.querySelector('#f-di').value.trim(), desc: desc };
        if (idPb) {
          const pb = trouverProbleme(e, idPb);
          pb.source = vals.source; pb.di = vals.di; pb.desc = vals.desc;
        } else {
          e.problemes.push({ id: nouvelId(), source: vals.source, di: vals.di, desc: vals.desc,
                             resolu: false, fait: '', temps: '', ot: '', pieces: '' });
        }
        sauver(); dessiner(); ouvrirRame(cle);
      };
    });
  }

  function ouvrirFormResolution(cle, idPb) {
    const e = etat.emplacements[cle];
    const pb = trouverProbleme(e, idPb);
    const html = '<p class="feuille__sous">' + esc(pb.desc) + '</p>' +
      '<div class="champ"><label for="f-fait">Ce qui a été fait</label><textarea id="f-fait">' + esc(pb.fait) + '</textarea></div>' +
      '<div class="champ"><label for="f-temps">Temps passé (minutes)</label><input id="f-temps" type="number" inputmode="numeric" min="0" value="' + esc(pb.temps) + '"></div>' +
      '<div class="champ"><label for="f-ot">N° d’OT</label><input id="f-ot" type="text" value="' + esc(pb.ot) + '"></div>' +
      '<div class="champ"><label for="f-pieces">Pièces sorties (réf. DTR)</label><input id="f-pieces" type="text" value="' + esc(pb.pieces) + '"></div>' +
      '<div class="ligne-btn"><button class="btn btn--ok" data-act="valider">Valider : résolu</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir('Problème résolu', html, function (p) {
      p.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { ouvrirRame(cle); return; }
        pb.resolu = true;
        pb.fait = p.querySelector('#f-fait').value.trim();
        pb.temps = p.querySelector('#f-temps').value.trim();
        pb.ot = p.querySelector('#f-ot').value.trim();
        pb.pieces = p.querySelector('#f-pieces').value.trim();
        if (!pb.dateResolu) pb.dateResolu = new Date().toISOString();
        sauver(); dessiner(); ouvrirRame(cle);
      };
    });
  }

  function ouvrirDeplacement(cle) {
    const e = etat.emplacements[cle];
    const libres = EMPLACEMENTS.filter(function (x) { return !etat.emplacements[x.cle]; });
    const html =
      '<div class="champ"><label for="f-dest">Nouvel emplacement</label><select id="f-dest">' +
      '<option value="">Choisir…</option>' +
      libres.map(function (x) { return '<option value="' + x.cle + '">' + esc(x.label) + '</option>'; }).join('') +
      '<option value="HD">Hors dépôt</option></select></div>' +
      '<div class="ligne-btn"><button class="btn" data-act="go">Déplacer</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir('Rame ' + e.rame + ' : déplacer', html, function (p) {
      p.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { ouvrirRame(cle); return; }
        let dest = p.querySelector('#f-dest').value;
        if (!dest) { alert('Choisis un emplacement.'); return; }
        if (dest === 'HD') dest = 'HD-' + nouvelId();
        etat.emplacements[dest] = e;
        delete etat.emplacements[cle];
        sauver(); dessiner(); ouvrirRame(dest);
      };
    });
  }

  /* ---------- Synthèse pour le chef ---------- */

  function ouvrirSynthese() {
    const entrees = cles().map(function (k) { return { cle: k, e: etat.emplacements[k] }; });
    entrees.sort(function (a, b) { return a.e.rame < b.e.rame ? -1 : 1; });

    const manquants = entrees.filter(function (x) { return x.e.statut === 'manquant'; });
    const bloquees = entrees.filter(function (x) { return x.e.statut === 'bloquee'; });
    let total = 0;
    let traite = '', reste = '';
    let nTraite = 0, nReste = 0;

    entrees.forEach(function (x) {
      x.e.problemes.forEach(function (p) {
        if (p.resolu) {
          nTraite++;
          total += parseInt(p.temps, 10) || 0;
          traite += '<div class="pb pb--resolu"><div class="pb__tete">Rame ' + esc(x.e.rame) + ' · ' + esc(p.source) +
            (p.di ? ' · DI ' + esc(p.di) : '') + '</div><p class="pb__desc">' + esc(p.desc) + '</p>' +
            '<p class="pb__fait"><strong>Fait :</strong> ' + esc(p.fait || '—') + '</p>' +
            '<p class="pb__gmao"><strong>Pointage :</strong> ' + ligneGmao(p) + '</p></div>';
        } else {
          nReste++;
          reste += '<div class="pb pb--regler"><div class="pb__tete">Rame ' + esc(x.e.rame) +
            (x.e.heure ? ' (sortie ' + esc(x.e.heure) + ')' : '') + ' · ' + esc(p.source) +
            (p.di ? ' · DI ' + esc(p.di) : '') + '</div><p class="pb__desc">' + esc(p.desc) + '</p></div>';
        }
      });
    });

    function listeRames(liste) {
      if (!liste.length) return '<p class="vide-court">Aucune.</p>';
      return '<ul class="liste-simple">' + liste.map(function (x) {
        return '<li><strong>' + esc(x.e.rame) + '</strong>' + (x.e.remarque ? ' — ' + esc(x.e.remarque) : '') + '</li>';
      }).join('') + '</ul>';
    }

    const html = '<p class="feuille__sous">Plan du ' + esc(dateLongue(etat.date)) + '</p>' +
      '<h3>Service manquant (' + manquants.length + ')</h3>' + listeRames(manquants) +
      '<h3>Rames bloquées en maintenance (' + bloquees.length + ')</h3>' + listeRames(bloquees) +
      '<h3>Traité (' + nTraite + ')</h3>' + (traite || '<p class="vide-court">Rien de traité pour le moment.</p>') +
      (nTraite ? '<p><strong>Temps total à pointer :</strong> ' + total + ' min</p>' : '') +
      '<h3>Reste à faire (' + nReste + ')</h3>' + (reste || '<p class="vide-court">Rien.</p>');
    Feuille.ouvrir('Synthèse du matin', html);
  }

  /* ---------- Nouvelle journée ---------- */

  function nouvelleJournee() {
    if (!cles().length) { alert('Le plan est déjà vide.'); return; }
    if (!confirm('Archiver ce plan dans l’historique et repartir d’un plan vide ?')) return;
    const hist = Stockage.lire('matin.historique', []);
    hist.push({ id: nouvelId(), date: etat.date, archive: new Date().toISOString(), emplacements: etat.emplacements });
    if (!Stockage.ecrire('matin.historique', hist)) return;
    etat = { date: aujourdhui(), emplacements: {} };
    sauver();
    dessiner();
  }

  return {
    titre: 'Matin',
    menu: 'Matin',
    icone: '🌅',
    couleur: '#2F80C0',
    description: 'Plan du dépôt et sorties',
    afficher: afficher
  };
})();

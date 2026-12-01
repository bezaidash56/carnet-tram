/* =====================================================
   PAGE : MATIN
   Plan du dépôt, affectation des rames, problèmes avec
   priorité (bloquant / mineur), décompte avant sortie,
   résumé « reste à faire » et synthèse pour le chef.
   Données enregistrées dans le téléphone (Stockage).
   ===================================================== */
Pages.matin = (function () {

  const STATUTS = {
    prevue: 'Prévue en service',
    bloquee: 'Bloquée (maintenance)',
    manquant: 'Service manquant'
  };
  const PRIORITES = {
    bloquant: 'Bloquant (la rame ne sort pas)',
    mineur: 'Mineur (la rame peut sortir)'
  };
  const PRIO_NOM = { bloquant: 'Bloquant', mineur: 'Mineur' };

  let etat = null;      // { date, emplacements: { cle: { rame, heure, statut, remarque, problemes: [] } } }
  let elPage = null;
  let minuteur = null;

  /* ---------- Données ---------- */

  function charger() {
    etat = Stockage.lire('matin.jour', null);
    if (!etat || !etat.emplacements) etat = { date: aujourdhui(), emplacements: {}, equipe: [] };
    if (!etat.equipe) etat.equipe = [];
    if (!Object.keys(etat.emplacements).length) etat.date = aujourdhui();
    cles().forEach(function (k) {                    // anciens « DI » → « Divers »
      etat.emplacements[k].problemes.forEach(function (p) { p.source = normaliserSource(p.source); });
    });
  }
  function sauver() { return Stockage.ecrire('matin.jour', etat); }
  function cles() { return Object.keys(etat.emplacements); }
  function prio(p) { return p.priorite === 'mineur' ? 'mineur' : 'bloquant'; }
  // À régler = pas résolu et pas « pas eu le temps » ; En attente = « pas eu le temps » (rame sortie)
  function aRegler(e) { return e.problemes.filter(function (p) { return !p.resolu && !p.reporte; }); }
  function enAttente(e) { return e.problemes.filter(function (p) { return !p.resolu && p.reporte; }); }

  // Couleur de la case : rouge = au moins un bloquant, orange = que des mineurs,
  // jaune = que des « pas eu le temps », vert = tout résolu, neutre = aucun problème
  function etatCase(e) {
    if (!e.problemes.length) return 'neutre';
    const r = aRegler(e);
    if (r.length) return r.some(function (p) { return prio(p) === 'bloquant'; }) ? 'rouge' : 'orange';
    return enAttente(e).length ? 'jaune' : 'vert';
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
    l.sort(function (a, b) {                       // par heure de sortie (sans heure = à la fin)
      const x = (a.e.heure || '99:99') + a.e.rame;
      const y = (b.e.heure || '99:99') + b.e.rame;
      return x < y ? -1 : x > y ? 1 : 0;
    });
    return l;
  }
  function listeEnAttente() {
    const l = [];
    cles().forEach(function (k) {
      const e = etat.emplacements[k];
      if (enAttente(e).length) l.push({ cle: k, e: e });
    });
    l.sort(function (a, b) { return a.e.rame < b.e.rame ? -1 : 1; });
    return l;
  }
  function signal(p) {                               // « Jockey (Dupont) · DI 12345 »
    return esc(p.source) + (p.nom ? ' (' + esc(p.nom) + ')' : '') + (p.di ? ' · DI ' + esc(p.di) : '');
  }
  function optionsSystemes(valeur) {
    return '<option value="">—</option>' + SYSTEMES.map(function (s) {
      return '<option' + (s === valeur ? ' selected' : '') + '>' + s + '</option>';
    }).join('');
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
  function chip(p) {
    return '<span class="chip chip--' + prio(p) + '">' + PRIO_NOM[prio(p)] + '</span>';
  }
  function heureDe(iso) {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function changerPriorite(p, nouvelle) {
    if (prio(p) === nouvelle) return;
    if (!p.changements) p.changements = [];
    p.changements.push({ de: prio(p), vers: nouvelle, a: new Date().toISOString() });
    p.priorite = nouvelle;
    if (nouvelle === 'bloquant') p.reporte = false;
  }

  /* ---------- Décompte avant la sortie ---------- */

  function duree(min) {
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), r = min % 60;
    return h + ' h ' + (r < 10 ? '0' : '') + r;
  }
  // Renvoie { texte, classe } ou null s'il n'y a rien à afficher
  function decompte(e) {
    if (!e.heure || etat.date !== aujourdhui()) return null;
    const m = e.heure.split(':');
    const cible = new Date();
    cible.setHours(parseInt(m[0], 10), parseInt(m[1], 10), 0, 0);
    const ms = cible - new Date();
    if (ms > 0) {
      const min = Math.ceil(ms / 60000);
      return { texte: 'dans ' + duree(min), classe: min <= 30 ? 'decompte--urgent' : '' };
    }
    const retard = Math.floor(-ms / 60000);
    if (retard === 0) return { texte: 'maintenant', classe: 'decompte--urgent' };
    return { texte: 'dépassée de ' + duree(retard), classe: 'decompte--retard' };
  }

  /* ---------- Affichage de la page ---------- */

  function afficher(el) {
    elPage = el;
    charger();
    dessiner();
    el.onclick = clicPage;
    if (minuteur) clearInterval(minuteur);
    minuteur = setInterval(function () {            // met à jour les décomptes chaque 30 s
      if (location.hash !== '#matin') { clearInterval(minuteur); minuteur = null; return; }
      if (document.body.classList.contains('feuille-ouverte')) return;
      dessiner();
    }, 30000);
  }

  function dessiner() {
    elPage.innerHTML = htmlBandeau() + htmlEquipe() + htmlResume() + htmlATraiter() + htmlPlan() + htmlActions();
  }

  function htmlEquipe() {
    return '<div class="poste__equipe"><span>Avec : <strong>' + (etat.equipe.length ? esc(etat.equipe.join(', ')) : 'personne indiqué') +
      '</strong></span><button class="lien" data-action="equipe">Équipe</button></div>';
  }

  function htmlBandeau() {
    if (etat.date === aujourdhui() || !cles().length) return '';
    return '<div class="bandeau">Ce plan date du ' + dateCourte(etat.date) + '. ' +
      '<button class="lien" data-action="nouvelle">Démarrer une nouvelle journée</button></div>';
  }

  function htmlResume() {
    let nR = 0, nO = 0, nJ = 0, nV = 0;
    cles().forEach(function (k) {
      const c = etatCase(etat.emplacements[k]);
      if (c === 'rouge') nR++;
      if (c === 'orange') nO++;
      if (c === 'jaune') nJ++;
      if (c === 'vert') nV++;
    });
    const liste = listeATraiter();
    let prochaine = null;                           // prochaine rame à contrôler, par heure de sortie
    for (let i = 0; i < liste.length; i++) { if (liste[i].e.heure) { prochaine = liste[i]; break; } }

    let h = '<section class="resume">' +
      '<div class="resume__bloc resume__bloc--rouge"><strong>' + nR + '</strong><span>bloquantes</span></div>' +
      '<div class="resume__bloc resume__bloc--orange"><strong>' + nO + '</strong><span>mineures</span></div>' +
      '<div class="resume__bloc resume__bloc--jaune"><strong>' + nJ + '</strong><span>non traitées</span></div>' +
      '<div class="resume__bloc resume__bloc--vert"><strong>' + nV + '</strong><span>terminées</span></div>' +
      '</section>';
    if (prochaine) {
      const d = decompte(prochaine.e);
      h += '<p class="resume__suite resume__suite--orange">Prochaine rame à contrôler : <strong>' + esc(prochaine.e.heure) +
           ' · rame ' + esc(prochaine.e.rame) + '</strong>' +
           (d ? ' <span class="decompte ' + d.classe + '">' + esc(d.texte) + '</span>' : '') + '</p>';
    }
    return h;
  }

  function htmlLigneListe(x, pb, couleur, avecDecompte) {
    const d = avecDecompte ? decompte(x.e) : null;
    return '<button class="traiter__ligne traiter__ligne--' + couleur + '" data-cle="' + esc(x.cle) + '">' +
      '<span class="traiter__heure">' + (x.e.heure ? esc(x.e.heure) : '—') +
      (d ? '<small class="decompte ' + d.classe + '">' + esc(d.texte) + '</small>' : '') + '</span>' +
      '<span class="traiter__rame">' + esc(x.e.rame) + '</span>' +
      '<span class="traiter__txt">' + esc(pb[0].desc || pb[0].source) +
      (pb.length > 1 ? ' <em>(+' + (pb.length - 1) + ')</em>' : '') + '</span>' +
      '<span class="traiter__lieu">' + esc(infoEmplacement(x.cle).court) + '</span></button>';
  }

  function htmlATraiter() {
    const liste = listeATraiter();
    let h = '<h2 class="zone">Reste à faire</h2>';
    if (!liste.length) {
      h += '<p class="vide-court">' + (cles().length
        ? 'Plus rien à traiter pour le moment.'
        : 'Place les rames du jour sur le plan ci-dessous.') + '</p>';
    } else {
      h += '<div class="traiter">';
      liste.forEach(function (x) {
        const pb = aRegler(x.e).sort(function (a, b) { return prio(a) === 'bloquant' ? -1 : prio(b) === 'bloquant' ? 1 : 0; });
        h += htmlLigneListe(x, pb, etatCase(x.e) === 'rouge' ? 'rouge' : 'orange', true);
      });
      h += '</div>';
    }
    const att = listeEnAttente();
    if (att.length) {
      h += '<h2 class="zone">Non traité (rames sorties)</h2><div class="traiter">';
      att.forEach(function (x) { h += htmlLigneListe(x, enAttente(x.e), 'jaune', false); });
      h += '</div>';
    }
    return h;
  }

  function htmlCase(cle) {
    const info = infoEmplacement(cle);
    const e = etat.emplacements[cle];
    if (!e) {
      return '<button class="case case--vide" data-cle="' + esc(cle) + '" aria-label="' + esc(info.label) + ', vide">' +
        '<span class="case__pos">' + esc(info.court) + '</span></button>';
    }
    const c = etatCase(e);
    let badge = '';
    if (c === 'rouge' || c === 'orange') badge = '<span class="case__badge">' + aRegler(e).length + '</span>';
    if (c === 'jaune') badge = '<span class="case__badge">' + enAttente(e).length + '</span>';
    if (c === 'vert') badge = '<span class="case__badge">✓</span>';
    let bas = e.heure ? esc(e.heure) : '';
    if (e.statut === 'bloquee') bas = 'bloquée';
    if (e.statut === 'manquant') bas = 'S. manq.';
    return '<button class="case case--' + c + '" data-cle="' + esc(cle) + '"' +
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
    return '<p class="placees">Rames placées : ' + cles().length + ' / ' + RAMES.length + '</p><div class="actions-bas">' +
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
    if (a.dataset.action === 'equipe') ouvrirEquipe('Équipe du matin', etat.equipe, function (noms) { etat.equipe = noms; sauver(); dessiner(); });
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
      '<div class="champ"><label for="f-src">Signalé par</label><select id="f-src">' + optionsSources('Jockey') + '</select></div>' +
      '<div class="champ"><label for="f-nom">Nom ou précision (facultatif)</label><input id="f-nom" type="text"></div>' +
      '<div class="champ"><label for="f-di">N° de DI (facultatif)</label><input id="f-di" type="text" inputmode="numeric"></div>' +
      '<div class="champ"><label for="f-sys">Système (facultatif)</label><select id="f-sys">' + optionsSystemes('') + '</select></div>' +
      '<div class="champ"><label for="f-prio">Priorité</label><select id="f-prio">' + options(PRIORITES, 'bloquant') + '</select></div>' +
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
            nom: p.querySelector('#f-nom').value.trim(), systeme: p.querySelector('#f-sys').value,
            desc: desc, priorite: p.querySelector('#f-prio').value, changements: [], reporte: false,
            resolu: false, fait: '', temps: '', ot: '', pieces: ''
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
    const cls = p.resolu ? 'pb--resolu' : (p.reporte ? 'pb--reporte' : (prio(p) === 'mineur' ? 'pb--mineur' : 'pb--regler'));
    let h = '<div class="pb ' + cls + '" data-pb="' + p.id + '">' +
      '<div class="pb__tete"><span>' + signal(p) + '</span>' +
      '<span class="pb__etat">' + chip(p) + (p.resolu ? ' ✓ Résolu' : (p.reporte ? ' Non traité' : '')) + '</span></div>' +
      '<p class="pb__desc">' + esc(p.desc || '(sans description)') + '</p>' +
      (p.systeme ? '<p class="pb__sys">Système : ' + esc(p.systeme) + '</p>' : '');
    if (p.changements && p.changements.length) {
      h += '<p class="pb__hist">Priorité modifiée : ' + p.changements.map(function (c) {
        return PRIO_NOM[c.de] + ' → ' + PRIO_NOM[c.vers] + ' (' + heureDe(c.a) + ')';
      }).join(', ') + '</p>';
    }
    h += Photos.html(p);
    if (p.resolu) {
      h += '<p class="pb__fait"><strong>Fait :</strong> ' + esc(p.fait || '—') + '</p>' +
        '<p class="pb__gmao"><strong>Pointage :</strong> ' + ligneGmao(p) + '</p>' +
        '<div class="ligne-btn">' +
        '<button class="btn btn--petit btn--sec" data-act="resoudre" data-id="' + p.id + '">Modifier le pointage</button>' +
        '<button class="btn btn--petit btn--sec" data-act="rouvrir" data-id="' + p.id + '">Rouvrir</button></div>';
    } else {
      h += '<div class="ligne-btn">' +
        '<button class="btn btn--petit btn--ok" data-act="resoudre" data-id="' + p.id + '">Résolu</button>' +
        (p.reporte
          ? '<button class="btn btn--petit btn--sec" data-act="reprendre" data-id="' + p.id + '">Remettre à traiter</button>'
          : (prio(p) === 'mineur' ? '<button class="btn btn--petit btn--sec" data-act="reporter" data-id="' + p.id + '">Pas eu le temps</button>' : '')) +
        '<button class="btn btn--petit btn--sec" data-act="prio" data-id="' + p.id + '">' +
        (prio(p) === 'bloquant' ? 'Passer en mineur' : 'Passer en bloquant') + '</button>' +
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
    const d = decompte(e);

    let html = '<p class="feuille__sous">' + esc(infoEmplacement(cle).label) +
      (d ? ' · sortie ' + esc(e.heure) + ' <span class="decompte ' + d.classe + '">' + esc(d.texte) + '</span>' : '') + '</p>' +
      '<p><button class="btn btn--petit btn--sec" data-act="fiche">Fiche de la rame (historique)</button></p>' +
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
          case 'fiche':
            Feuille.fermer();
            Pages.recherche.cible = { rame: e.rame };
            location.hash = '#recherche'; break;
          case 'ajout': ouvrirFormProbleme(cle, null); break;
          case 'modifier': ouvrirFormProbleme(cle, id); break;
          case 'resoudre': ouvrirFormResolution(cle, id); break;
          case 'prio': {
            const pb = trouverProbleme(e, id);
            changerPriorite(pb, prio(pb) === 'bloquant' ? 'mineur' : 'bloquant');
            sauver(); dessiner(); ouvrirRame(cle); break;
          }
          case 'reporter':
            trouverProbleme(e, id).reporte = true;
            sauver(); dessiner(); ouvrirRame(cle); break;
          case 'reprendre':
            trouverProbleme(e, id).reporte = false;
            sauver(); dessiner(); ouvrirRame(cle); break;
          case 'rouvrir':
            trouverProbleme(e, id).resolu = false;
            sauver(); dessiner(); ouvrirRame(cle); break;
          case 'supprimer':
            if (!confirm('Supprimer ce problème ?')) return;
            Photos.supprimerPlusieurs(trouverProbleme(e, id).photos);
            e.problemes = e.problemes.filter(function (x) { return x.id !== id; });
            sauver(); dessiner(); ouvrirRame(cle); break;
          case 'deplacer': ouvrirDeplacement(cle); break;
          case 'retirer':
            if (!confirm('Retirer la rame ' + e.rame + ' du plan ? Ses problèmes saisis seront supprimés.')) return;
            e.problemes.forEach(function (pb) { Photos.supprimerPlusieurs(pb.photos); });
            delete etat.emplacements[cle];
            sauver(); Feuille.fermer(); dessiner(); break;
        }
      };
      e.problemes.forEach(function (pb) {                 // photos de chaque problème
        const carte = p.querySelector('[data-pb="' + pb.id + '"]');
        if (carte) Photos.activer(carte, pb, function () { sauver(); dessiner(); });
      });
    });
  }

  function ouvrirFormProbleme(cle, idPb) {
    const e = etat.emplacements[cle];
    const p0 = idPb ? trouverProbleme(e, idPb) : { source: 'Jockey', nom: '', di: '', systeme: '', desc: '', priorite: 'bloquant' };
    const html =
      '<div class="champ"><label for="f-src">Signalé par</label><select id="f-src">' + optionsSources(p0.source) + '</select></div>' +
      '<div class="champ"><label for="f-nom">Nom ou précision (facultatif)</label><input id="f-nom" type="text" value="' + esc(p0.nom) + '"></div>' +
      '<div class="champ"><label for="f-di">N° de DI (facultatif)</label><input id="f-di" type="text" inputmode="numeric" value="' + esc(p0.di) + '"></div>' +
      '<div class="champ"><label for="f-sys">Système (facultatif)</label><select id="f-sys">' + optionsSystemes(p0.systeme) + '</select></div>' +
      '<div class="champ"><label for="f-prio">Priorité</label><select id="f-prio">' + options(PRIORITES, prio(p0)) + '</select></div>' +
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
        const source = p.querySelector('#f-src').value;
        const di = p.querySelector('#f-di').value.trim();
        const nom = p.querySelector('#f-nom').value.trim();
        const systeme = p.querySelector('#f-sys').value;
        const priorite = p.querySelector('#f-prio').value;
        if (idPb) {
          const pb = trouverProbleme(e, idPb);
          pb.source = source; pb.di = di; pb.nom = nom; pb.systeme = systeme; pb.desc = desc;
          changerPriorite(pb, priorite);
        } else {
          e.problemes.push({ id: nouvelId(), source: source, nom: nom, di: di, systeme: systeme, desc: desc,
                             priorite: priorite, changements: [], reporte: false,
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
    entrees.sort(function (a, b) { return (a.e.heure || '99:99') + a.e.rame < (b.e.heure || '99:99') + b.e.rame ? -1 : 1; });

    const manquants = entrees.filter(function (x) { return x.e.statut === 'manquant'; });
    const bloquees = entrees.filter(function (x) { return x.e.statut === 'bloquee'; });
    let total = 0, traite = '', bloq = '', mineur = '', att = '', modifs = '';
    let nTraite = 0, nBloq = 0, nMineur = 0, nAtt = 0, nModifs = 0;

    function entete(x, p) {
      return '<div class="pb__tete"><span>Rame ' + esc(x.e.rame) +
        (x.e.heure ? ' (sortie ' + esc(x.e.heure) + ')' : '') + ' · ' + signal(p) +
        '</span><span class="pb__etat">' + chip(p) + '</span></div>';
    }

    entrees.forEach(function (x) {
      x.e.problemes.forEach(function (p) {
        if (p.resolu) {
          nTraite++;
          total += parseInt(p.temps, 10) || 0;
          traite += '<div class="pb pb--resolu">' + entete(x, p) + '<p class="pb__desc">' + esc(p.desc) + '</p>' +
            '<p class="pb__fait"><strong>Fait :</strong> ' + esc(p.fait || '—') + '</p>' +
            '<p class="pb__gmao"><strong>Pointage :</strong> ' + ligneGmao(p) + '</p>' + Photos.miniatures(p) + '</div>';
        } else if (p.reporte) {
          nAtt++;
          att += '<div class="pb pb--reporte">' + entete(x, p) + '<p class="pb__desc">' + esc(p.desc) + '</p>' + Photos.miniatures(p) + '</div>';
        } else if (prio(p) === 'mineur') {
          nMineur++;
          mineur += '<div class="pb pb--mineur">' + entete(x, p) + '<p class="pb__desc">' + esc(p.desc) + '</p>' + Photos.miniatures(p) + '</div>';
        } else {
          nBloq++;
          bloq += '<div class="pb pb--regler">' + entete(x, p) + '<p class="pb__desc">' + esc(p.desc) + '</p>' + Photos.miniatures(p) + '</div>';
        }
        if (p.changements && p.changements.length) {
          nModifs++;
          modifs += '<div class="pb"><div class="pb__tete"><span>Rame ' + esc(x.e.rame) + '</span><span class="pb__etat">' +
            (p.resolu ? '✓ Résolu' : 'À traiter') + '</span></div><p class="pb__desc">' + esc(p.desc) + '</p>' +
            '<p class="pb__hist">' + p.changements.map(function (c) {
              return PRIO_NOM[c.de] + ' → ' + PRIO_NOM[c.vers] + ' à ' + heureDe(c.a);
            }).join(', ') + '</p></div>';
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
      '<h3>Reste à faire : bloquants (' + nBloq + ')</h3>' + (bloq || '<p class="vide-court">Aucun.</p>') +
      '<h3>Reste à faire : mineurs, rame peut sortir (' + nMineur + ')</h3>' + (mineur || '<p class="vide-court">Aucun.</p>') +
      '<h3>Non traité : rame sortie, à reprendre (' + nAtt + ')</h3>' + (att || '<p class="vide-court">Aucun.</p>') +
      '<h3>Priorités modifiées (' + nModifs + ')</h3>' + (modifs || '<p class="vide-court">Aucune.</p>');
    Feuille.ouvrir('Synthèse du matin', html, function (pn) { Photos.remplir(pn); });
  }

  /* ---------- Nouvelle journée ---------- */

  function nouvelleJournee() {
    if (!cles().length) { alert('Le plan est déjà vide.'); return; }
    if (!confirm('Archiver ce plan dans l’historique et repartir d’un plan vide ?')) return;
    const hist = Stockage.lire('matin.historique', []);
    hist.push({ id: nouvelId(), date: etat.date, archive: new Date().toISOString(), emplacements: etat.emplacements, equipe: etat.equipe });
    if (!Stockage.ecrire('matin.historique', hist)) return;
    etat = { date: aujourdhui(), emplacements: {}, equipe: [] };
    sauver();
    dessiner();
  }

  return {
    titre: 'Matin',
    menu: 'Matin',
    icone: '🌅',
    couleur: '#D98BD2',
    description: 'Plan du dépôt et sorties',
    afficher: afficher
  };
})();

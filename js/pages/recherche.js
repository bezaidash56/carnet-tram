/* =====================================================
   PAGE : RECHERCHE
   - Rames : liste, fiche de chaque rame, pannes qui reviennent
   - Historique : journées archivées
   - Méthodes : fiches de dépannage
   + recherche sur tout (rame, OT, description, pièces, nom…)
   ===================================================== */
Pages.recherche = (function () {

  const SEUIL = 3;      // nombre de pannes du même système sur une rame = « panne qui revient »

  let vue = 'rames';    // 'rames' | 'historique' | 'methodes'
  let requete = '';
  let filtreSys = '';
  let elPage = null;
  let zone = null;

  const api = {
    titre: 'Recherche',
    menu: 'Recherche',
    icone: '🔍',
    couleur: '#7BB2EA',
    description: 'Rames, historique, méthodes',
    cible: null,        // rempli par la page Matin pour ouvrir directement une fiche rame
    afficher: afficher
  };

  /* ---------- Petits outils ---------- */

  function norm(t) {
    return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function etatP(p) { return p.resolu ? 'vert' : (p.reporte ? 'jaune' : (p.priorite === 'mineur' ? 'orange' : 'rouge')); }
  function libEtat(p) {
    if (p.resolu) return '✓ ' + (p.type ? 'Terminé' : 'Résolu');
    if (p.statut === 'encours') return 'En cours';
    return p.reporte ? 'Non traité' : 'À traiter';
  }
  // Où se trouvait la rame : emplacement du plan (Matin) ou poste (Jour / Soir)
  function lieu(j, cle) {
    return cle.indexOf('T-') === 0 ? 'Poste ' + j.poste : infoEmplacement(cle).label;
  }
  function chipP(p) {
    return '<span class="chip chip--' + (p.priorite === 'mineur' ? 'mineur' : 'bloquant') + '">' +
      (p.priorite === 'mineur' ? 'Mineur' : 'Bloquant') + '</span>';
  }
  function signal(p) {
    return esc(p.source) + (p.nom ? ' (' + esc(p.nom) + ')' : '') + (p.di ? ' · DI ' + esc(p.di) : '');
  }
  function heureDe(iso) {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function nomLigne(num) {
    const r = trouverRame(num);
    return r ? LIGNES[r.ligne].nom : '';
  }

  // Une ligne cliquable pour une intervention
  function ligneInt(x, avecRame) {
    const p = x.p;
    return '<button class="res res--' + etatP(p) + '" data-j="' + esc(x.jour.id) + '" data-c="' + esc(x.cle) + '" data-p="' + esc(p.id) + '">' +
      '<span class="res__date">' + (avecRame ? '<strong>' + esc(x.e.rame) + '</strong><br>' : '') + dateCourte(x.jour.date) + '</span>' +
      '<span class="res__txt">' + esc(p.desc || '(sans description)') + '</span>' +
      '<span class="res__meta">' + (p.photos && p.photos.length ? '📷 ' + p.photos.length + '<br>' : '') +
      (p.systeme ? esc(p.systeme) + '<br>' : '') + libEtat(p) + '</span></button>';
  }

  /* ---------- Page ---------- */

  function afficher(el) {
    elPage = el;
    el.innerHTML =
      '<div class="rech__barre"><input id="rech-q" type="search" placeholder="Rame, OT, mot du défaut…" value="' + esc(requete) + '">' +
      '<select id="rech-sys"><option value="">Tous systèmes</option>' +
      SYSTEMES.map(function (s) { return '<option' + (s === filtreSys ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="onglets">' +
      '<button data-vue="rames">Rames</button><button data-vue="historique">Historique</button><button data-vue="methodes">Méthodes</button></div>' +
      '<div id="rech-contenu"></div>';
    zone = el.querySelector('#rech-contenu');
    el.oninput = function (ev) { if (ev.target.id === 'rech-q') { requete = ev.target.value; dessinerContenu(); } };
    el.onchange = function (ev) { if (ev.target.id === 'rech-sys') { filtreSys = ev.target.value; dessinerContenu(); } };
    el.onclick = clic;
    dessinerContenu();
    if (api.cible) {
      const c = api.cible;
      api.cible = null;
      ouvrirFicheRame(c.rame);
    }
  }

  function dessinerContenu() {
    if (!zone) return;
    elPage.querySelectorAll('.onglets button').forEach(function (b) {
      b.classList.toggle('actif', b.dataset.vue === vue && !requete.trim() && !filtreSys);
    });
    const d = Journal.charger();
    if (requete.trim() || filtreSys) zone.innerHTML = htmlResultats(d);
    else if (vue === 'rames') zone.innerHTML = htmlRames(d);
    else if (vue === 'historique') zone.innerHTML = htmlHistorique(d);
    else zone.innerHTML = htmlMethodes();
  }

  function clic(ev) {
    let t = ev.target.closest('[data-vue]');
    if (t) {
      vue = t.dataset.vue; requete = ''; filtreSys = '';
      elPage.querySelector('#rech-q').value = '';
      elPage.querySelector('#rech-sys').value = '';
      dessinerContenu(); return;
    }
    t = ev.target.closest('[data-j]');
    if (t) { ouvrirDetail(t.dataset.j, t.dataset.c, t.dataset.p, null, false); return; }
    t = ev.target.closest('[data-rame]');
    if (t) { ouvrirFicheRame(t.dataset.rame); return; }
    t = ev.target.closest('[data-jour]');
    if (t) { ouvrirJour(t.dataset.jour); return; }
    t = ev.target.closest('[data-meth]');
    if (t) { ouvrirMethode(t.dataset.meth); return; }
    t = ev.target.closest('[data-note]');
    if (t) { Notes.ouvrirNote(t.dataset.note, dessinerContenu); return; }
    t = ev.target.closest('[data-action]');
    if (t && t.dataset.action === 'nouvelle-methode') ouvrirFormMethode(null);
  }

  /* ---------- Vue « Rames » ---------- */

  function recurrences(ints) {            // { 'Portes': 4, ... } pour une liste d'interventions
    const c = {};
    ints.forEach(function (x) { if (x.p.systeme) c[x.p.systeme] = (c[x.p.systeme] || 0) + 1; });
    return c;
  }

  function htmlRames(d) {
    const ints = Journal.interventions(d);
    const parRame = {};
    ints.forEach(function (x) { (parRame[x.e.rame] = parRame[x.e.rame] || []).push(x); });

    const rec = [];
    Object.keys(parRame).forEach(function (num) {
      const c = recurrences(parRame[num]);
      Object.keys(c).forEach(function (s) { if (c[s] >= SEUIL) rec.push({ rame: num, sys: s, n: c[s] }); });
    });
    rec.sort(function (a, b) { return b.n - a.n; });

    let h = '<h2 class="zone">Pannes qui reviennent</h2>';
    if (!rec.length) {
      h += '<p class="vide-court">Aucune pour le moment (à partir de ' + SEUIL + ' pannes du même système sur une rame).</p>';
    } else {
      rec.forEach(function (r) {
        h += '<button class="res res--rouge" data-rame="' + esc(r.rame) + '"><span class="res__date"><strong>' + esc(r.rame) + '</strong></span>' +
          '<span class="res__txt">' + esc(r.sys) + '</span><span class="res__meta">' + r.n + ' fois</span></button>';
      });
    }

    h += '<h2 class="zone">Les rames</h2>';
    RAMES.forEach(function (r) {
      const l = parRame[r.numero] || [];
      const reprendre = l.filter(function (x) { return !x.p.resolu; }).length;
      h += '<button class="res' + (reprendre ? ' res--jaune' : '') + '" data-rame="' + r.numero + '">' +
        '<span class="res__date"><strong>' + r.numero + '</strong><br>' + LIGNES[r.ligne].nom + '</span>' +
        '<span class="res__txt">' + (l.length ? l.length + ' intervention' + (l.length > 1 ? 's' : '') + ' · dernière le ' + dateCourte(l[0].jour.date) : 'Aucune intervention') + '</span>' +
        '<span class="res__meta">' + (reprendre ? reprendre + ' à reprendre' : '') + '</span></button>';
    });
    return h;
  }

  function ouvrirFicheRame(num) {
    const d = Journal.charger();
    const ints = Journal.interventions(d).filter(function (x) { return x.e.rame === num; });
    const notes = Stockage.lire('rames.notes', {});
    const reprendre = ints.filter(function (x) { return !x.p.resolu; });
    const rec = recurrences(ints);

    const campsHtml = (function () {
      const cs = Campagnes.liste().filter(function (c) { return !c.terminee && Campagnes.ramesDe(c).indexOf(num) >= 0; });
      if (!cs.length) return '';
      return '<h3>Campagnes en cours</h3>' + cs.map(function (c) {
        const s = Campagnes.statuts(d, c)[num];
        return '<p><strong>' + esc(c.nom) + '</strong> — ' + (s === 'fait' ? '✓ faite' : (s === 'encours' ? 'en cours ou prévue' : 'à faire')) + '</p>';
      }).join('');
    })();
    let html = '<div class="champ"><label for="f-note">Note permanente sur cette rame</label>' +
      '<textarea id="f-note" placeholder="Particularités, points à surveiller…">' + esc(notes[num] || '') + '</textarea></div>' +
      '<h3>À reprendre (' + reprendre.length + ')</h3>' +
      (reprendre.length ? reprendre.map(function (x) { return ligneInt(x, false); }).join('') : '<p class="vide-court">Rien en attente.</p>') +
      campsHtml + '<h3>Pannes qui reviennent</h3>';
    const sys = Object.keys(rec).sort(function (a, b) { return rec[b] - rec[a]; });
    html += sys.length
      ? '<p>' + sys.map(function (s) {
          return '<span class="chip ' + (rec[s] >= SEUIL ? 'chip--recur' : 'chip--sys') + '">' + esc(s) + ' ×' + rec[s] + '</span>';
        }).join(' ') + '</p>'
      : '<p class="vide-court">Aucun système renseigné pour l’instant.</p>';
    html += '<h3>Historique (' + ints.length + ')</h3>' +
      (ints.length ? ints.map(function (x) { return ligneInt(x, false); }).join('') : '<p class="vide-court">Aucune intervention enregistrée.</p>');

    Feuille.ouvrir('Rame ' + num + (nomLigne(num) ? ' — ' + nomLigne(num) : ''), html, function (pn) {
      pn.onchange = function (ev) {
        if (ev.target.id !== 'f-note') return;
        const n = Stockage.lire('rames.notes', {});
        n[num] = ev.target.value;
        Stockage.ecrire('rames.notes', n);
      };
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-j]');
        if (b) ouvrirDetail(b.dataset.j, b.dataset.c, b.dataset.p, function () { ouvrirFicheRame(num); }, true);
      };
    });
  }

  /* ---------- Détail d'une intervention ---------- */

  function ouvrirDetail(jid, cle, pid, retour, depuisFiche) {
    const d = Journal.charger();
    const t = Journal.trouver(d, jid, cle, pid);
    if (!t) { Feuille.fermer(); return; }
    const e = t.e, p = t.p, j = t.j;

    let html = '<p class="feuille__sous">Rame ' + esc(e.rame) + ' · ' + dateCourte(j.date) + (j.courant ? ' (plan en cours)' : '') +
      ' · ' + esc(lieu(j, cle)) + '</p>' +
      '<p><strong>' + (p.type ? esc(p.type) : signal(p)) + '</strong> ' + (p.type ? '' : chipP(p) + ' ') + libEtat(p) + '</p>' +
      (p.campagneNom ? '<p>Campagne : ' + esc(p.campagneNom) + '</p>' : '') +
      (p.dispo ? '<p>Rame remise à disposition à ' + heureDe(p.dispo) + '</p>' : '') +
      (p.systeme ? '<p>Système : ' + esc(p.systeme) + '</p>' : '') +
      '<p class="texte-libre">' + esc(p.desc || '(sans description)') + '</p>';
    if (p.changements && p.changements.length) {
      html += '<p class="pb__hist">Priorité modifiée : ' + p.changements.map(function (c) {
        return (c.de === 'mineur' ? 'Mineur' : 'Bloquant') + ' → ' + (c.vers === 'mineur' ? 'Mineur' : 'Bloquant') + ' (' + heureDe(c.a) + ')';
      }).join(', ') + '</p>';
    }
    if (p.resolu) {
      const parts = [];
      if (p.temps) parts.push(p.temps + ' min');
      if (p.ot) parts.push('OT ' + p.ot);
      if (p.pieces) parts.push('Pièces : ' + p.pieces);
      html += '<p class="texte-libre"><strong>Fait :</strong> ' + esc(p.fait || '—') + '</p>' +
        '<p><strong>Pointage :</strong> ' + (parts.length ? parts.map(esc).join(' · ') : 'à compléter') + '</p>';
    }
    html += Photos.html(p);
    html += '<div class="ligne-btn">' +
      '<button class="btn" data-act="traiter">' + (p.resolu ? 'Modifier le pointage' : 'Marquer traité') + '</button>' +
      (p.resolu ? '<button class="btn btn--sec" data-act="rouvrir">Rouvrir</button>' : '') +
      (depuisFiche ? '' : '<button class="btn btn--sec" data-act="fiche">Fiche de la rame</button>') +
      (retour ? '<button class="btn btn--sec" data-act="retour">‹ Retour</button>' : '') + '</div>';

    Feuille.ouvrir('Intervention', html, function (pn) {
      Photos.activer(pn, p, function () { Journal.enregistrer(d); dessinerContenu(); });
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'traiter') ouvrirPointage(jid, cle, pid, retour, depuisFiche);
        if (b.dataset.act === 'fiche') ouvrirFicheRame(e.rame);
        if (b.dataset.act === 'retour') retour();
        if (b.dataset.act === 'rouvrir') {
          const d2 = Journal.charger();
          const t2 = Journal.trouver(d2, jid, cle, pid);
          if (!t2) return;
          t2.p.resolu = false;
          if (t2.p.type) t2.p.statut = 'afaire';
          Journal.enregistrer(d2);
          dessinerContenu();
          ouvrirDetail(jid, cle, pid, retour, depuisFiche);
        }
      };
    });
  }

  function ouvrirPointage(jid, cle, pid, retour, depuisFiche) {
    const d = Journal.charger();
    const t = Journal.trouver(d, jid, cle, pid);
    if (!t) { Feuille.fermer(); return; }
    const p = t.p;
    const html = '<p class="feuille__sous">' + esc(p.desc) + '</p>' +
      '<div class="champ"><label for="f-fait">Ce qui a été fait</label><textarea id="f-fait">' + esc(p.fait) + '</textarea></div>' +
      '<div class="champ"><label for="f-temps">Temps passé (minutes)</label><input id="f-temps" type="number" inputmode="numeric" min="0" value="' + esc(p.temps) + '"></div>' +
      '<div class="champ"><label for="f-ot">N° d’OT</label><input id="f-ot" type="text" value="' + esc(p.ot) + '"></div>' +
      '<div class="champ"><label for="f-pieces">Pièces sorties (réf. DTR)</label><input id="f-pieces" type="text" value="' + esc(p.pieces) + '"></div>' +
      '<div class="ligne-btn"><button class="btn btn--ok" data-act="valider">Valider : traité</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir('Pointage', html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { ouvrirDetail(jid, cle, pid, retour, depuisFiche); return; }
        p.resolu = true;
        if (p.type) p.statut = 'termine';
        p.fait = pn.querySelector('#f-fait').value.trim();
        p.temps = pn.querySelector('#f-temps').value.trim();
        p.ot = pn.querySelector('#f-ot').value.trim();
        p.pieces = pn.querySelector('#f-pieces').value.trim();
        if (!p.dateResolu) p.dateResolu = new Date().toISOString();
        Journal.enregistrer(d);
        dessinerContenu();
        ouvrirDetail(jid, cle, pid, retour, depuisFiche);
      };
    });
  }

  /* ---------- Vue « Historique » ---------- */

  function htmlHistorique(d) {
    if (!d.jours.length) return '<p class="vide-court">Aucune journée enregistrée. Utilise « Nouvelle journée » dans l’onglet Matin pour archiver un plan.</p>';
    let h = '';
    d.jours.forEach(function (j) {
      const ks = Object.keys(j.emplacements);
      let nb = 0, nonRes = 0;
      ks.forEach(function (k) {
        j.emplacements[k].problemes.forEach(function (p) { nb++; if (!p.resolu) nonRes++; });
      });
      h += '<button class="res' + (nonRes ? ' res--jaune' : ' res--vert') + '" data-jour="' + esc(j.id) + '">' +
        '<span class="res__date"><span class="res__jour">' + dateCourte(j.date) + '</span></span>' +
        '<span class="res__txt"><strong>' + esc(j.poste) + '</strong>' + (j.courant ? ' (en cours)' : '') + (j.poste === 'VP' ? ' · rame ' + esc(j.rame) : ' · ' + ks.length + ' rame' + (ks.length > 1 ? 's' : '')) +
        ' · ' + nb + (j.poste === 'Matin' ? ' problème' : (j.poste === 'VP' ? ' anomalie' : ' intervention')) + (nb > 1 ? 's' : '') + '</span>' +
        '<span class="res__meta">' + (nonRes ? nonRes + ' non résolu' + (nonRes > 1 ? 's' : '') : '') + '</span></button>';
    });
    return h;
  }

  function ouvrirJour(jid, retour) {
    const d = Journal.charger();
    const j = d.jours.filter(function (x) { return x.id === jid; })[0];
    if (!j) { Feuille.fermer(); return; }
    const ks = Object.keys(j.emplacements).sort(function (a, b) {
      const x = (j.emplacements[a].heure || '99:99') + j.emplacements[a].rame;
      const y = (j.emplacements[b].heure || '99:99') + j.emplacements[b].rame;
      return x < y ? -1 : 1;
    });
    let html = '<p class="feuille__sous">' + esc(dateLongue(j.date)) + (j.courant ? ' · plan en cours' : '') +
      (j.poste === 'VP' ? ' · rame ' + esc(j.rame) : '') +
      (j.equipe && j.equipe.length ? ' · avec ' + esc(j.equipe.join(', ')) : '') + '</p>';
    ks.forEach(function (k) {
      const e = j.emplacements[k];
      html += '<h3>Rame ' + esc(e.rame) + (e.heure ? ' · sortie ' + esc(e.heure) : '') + '</h3>' +
        '<p class="feuille__sous">' + esc(lieu(j, k)) +
        (e.statut === 'bloquee' ? ' · bloquée (maintenance)' : '') + (e.statut === 'manquant' ? ' · service manquant' : '') +
        (e.remarque ? ' · ' + esc(e.remarque) : '') + '</p>';
      html += e.problemes.length
        ? e.problemes.map(function (p) { return ligneInt({ jour: j, cle: k, e: e, p: p }, false); }).join('')
        : '<p class="vide-court">Rien à signaler.</p>';
    });
    if (!ks.length) html += '<p class="vide-court">Journée vide.</p>';
    if (!j.courant) html += '<h3>Journée</h3><button class="btn btn--danger" data-act="suppr">Supprimer cette journée</button>';
    if (retour) html += '<div class="espace"></div><button class="btn btn--sec" data-act="retour">‹ Retour</button>';

    Feuille.ouvrir(j.poste + ' du ' + dateCourte(j.date), html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-j]');
        if (b) { ouvrirDetail(b.dataset.j, b.dataset.c, b.dataset.p, function () { ouvrirJour(jid, retour); }, false); return; }
        const a = ev.target.closest('[data-act]');
        if (a && a.dataset.act === 'retour') { retour(); return; }
        if (a && a.dataset.act === 'suppr') {
          if (!confirm('Supprimer définitivement cette journée et ses interventions ?')) return;
          const d2 = Journal.charger();
          const j2 = d2.jours.filter(function (x) { return x.id === jid; })[0];
          if (j2) Object.keys(j2.emplacements).forEach(function (k) {
            j2.emplacements[k].problemes.forEach(function (pb) { Photos.supprimerPlusieurs(pb.photos); });
          });
          Journal.supprimerJour(d2, jid);
          Journal.enregistrer(d2);
          Feuille.fermer();
          dessinerContenu();
        }
      };
    });
  }

  /* ---------- Vue « Méthodes » ---------- */

  function htmlMethodes() {
    const m = Stockage.lire('methodes', []).slice().sort(function (a, b) { return norm(a.titre) < norm(b.titre) ? -1 : 1; });
    let h = '<button class="btn" data-action="nouvelle-methode">+ Nouvelle méthode</button><div class="espace"></div>';
    if (!m.length) return h + '<p class="vide-court">Aucune méthode. Note ici les diagnostics et astuces de dépannage : symptômes, cause, solution.</p>';
    m.forEach(function (x) {
      h += '<button class="res" data-meth="' + esc(x.id) + '"><span class="res__date">' + (x.systeme ? esc(x.systeme) : '—') + '</span>' +
        '<span class="res__txt"><strong>' + esc(x.titre) + '</strong></span>' +
        '<span class="res__meta">' + (x.signalePar ? esc(x.signalePar) : '') + '</span></button>';
    });
    return h;
  }

  function ouvrirMethode(id) {
    const m = Stockage.lire('methodes', []).filter(function (x) { return x.id === id; })[0];
    if (!m) { Feuille.fermer(); return; }
    function bloc(titre, texte) {
      return texte ? '<h3>' + titre + '</h3><p class="texte-libre">' + esc(texte) + '</p>' : '';
    }
    const html = '<p class="feuille__sous">' + (m.systeme ? esc(m.systeme) : 'Sans système') +
      (m.signalePar ? ' · signalé par ' + esc(m.signalePar) : '') + '</p>' +
      bloc('Symptômes', m.symptomes) + bloc('Cause / diagnostic', m.cause) + bloc('Solution', m.solution) +
      '<h3>Actions</h3><div class="ligne-btn"><button class="btn" data-act="modifier">Modifier</button>' +
      '<button class="btn btn--danger" data-act="suppr">Supprimer</button></div>';
    Feuille.ouvrir(m.titre, html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'modifier') ouvrirFormMethode(id);
        if (b.dataset.act === 'suppr') {
          if (!confirm('Supprimer cette méthode ?')) return;
          Stockage.ecrire('methodes', Stockage.lire('methodes', []).filter(function (x) { return x.id !== id; }));
          Feuille.fermer();
          dessinerContenu();
        }
      };
    });
  }

  function ouvrirFormMethode(id) {
    const liste = Stockage.lire('methodes', []);
    const m = id ? liste.filter(function (x) { return x.id === id; })[0] : { titre: '', systeme: '', symptomes: '', cause: '', solution: '', signalePar: '' };
    const html =
      '<div class="champ"><label for="f-titre">Titre</label><input id="f-titre" type="text" value="' + esc(m.titre) + '"></div>' +
      '<div class="champ"><label for="f-sys">Système</label><select id="f-sys"><option value="">—</option>' +
      SYSTEMES.map(function (s) { return '<option' + (s === m.systeme ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
      '<div class="champ"><label for="f-symp">Symptômes</label><textarea id="f-symp">' + esc(m.symptomes) + '</textarea></div>' +
      '<div class="champ"><label for="f-cause">Cause / diagnostic</label><textarea id="f-cause">' + esc(m.cause) + '</textarea></div>' +
      '<div class="champ"><label for="f-sol">Solution</label><textarea id="f-sol">' + esc(m.solution) + '</textarea></div>' +
      '<div class="champ"><label for="f-par">Signalé par (collègue…)</label><input id="f-par" type="text" value="' + esc(m.signalePar) + '"></div>' +
      '<div class="ligne-btn"><button class="btn" data-act="enreg">Enregistrer</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir(id ? 'Modifier la méthode' : 'Nouvelle méthode', html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { if (id) ouvrirMethode(id); else Feuille.fermer(); return; }
        const titre = pn.querySelector('#f-titre').value.trim();
        if (!titre) { alert('Donne un titre à la méthode.'); return; }
        const l = Stockage.lire('methodes', []);
        let cible = id ? l.filter(function (x) { return x.id === id; })[0] : null;
        if (!cible) { cible = { id: nouvelId(), creeLe: new Date().toISOString() }; l.push(cible); }
        cible.titre = titre;
        cible.systeme = pn.querySelector('#f-sys').value;
        cible.symptomes = pn.querySelector('#f-symp').value.trim();
        cible.cause = pn.querySelector('#f-cause').value.trim();
        cible.solution = pn.querySelector('#f-sol').value.trim();
        cible.signalePar = pn.querySelector('#f-par').value.trim();
        Stockage.ecrire('methodes', l);
        dessinerContenu();
        ouvrirMethode(cible.id);
      };
    });
  }

  /* ---------- Résultats de recherche ---------- */

  function htmlResultats(d) {
    const toks = norm(requete).split(/\s+/).filter(Boolean);
    function ok(texte) {
      const h = norm(texte);
      return toks.every(function (t) { return h.indexOf(t) >= 0; });
    }
    let html = '';

    if (toks.length && !filtreSys) {
      const rames = RAMES.filter(function (r) { return ok(r.numero + ' ' + LIGNES[r.ligne].nom); });
      if (rames.length) {
        html += '<h2 class="zone">Rames (' + rames.length + ')</h2>';
        rames.forEach(function (r) {
          html += '<button class="res" data-rame="' + r.numero + '"><span class="res__date"><strong>' + r.numero + '</strong></span>' +
            '<span class="res__txt">Ouvrir la fiche de la rame</span><span class="res__meta">' + LIGNES[r.ligne].nom + '</span></button>';
        });
      }
    }

    const ints = Journal.interventions(d).filter(function (x) {
      if (filtreSys && x.p.systeme !== filtreSys) return false;
      return ok([x.e.rame, x.p.desc, x.p.fait, x.p.ot, x.p.pieces, x.p.nom, x.p.di, x.p.systeme, x.p.source, x.p.type, x.p.campagneNom, x.e.remarque].join(' '));
    });
    if (ints.length) {
      html += '<h2 class="zone">Interventions (' + ints.length + ')</h2>';
      ints.slice(0, 80).forEach(function (x) { html += ligneInt(x, true); });
      if (ints.length > 80) html += '<p class="vide-court">Seuls les 80 plus récents sont affichés : précise ta recherche.</p>';
    }

    const meths = Stockage.lire('methodes', []).filter(function (m) {
      if (filtreSys && m.systeme !== filtreSys) return false;
      return ok([m.titre, m.systeme, m.symptomes, m.cause, m.solution, m.signalePar].join(' '));
    });
    if (meths.length) {
      html += '<h2 class="zone">Méthodes (' + meths.length + ')</h2>';
      meths.forEach(function (m) {
        html += '<button class="res" data-meth="' + esc(m.id) + '"><span class="res__date">' + (m.systeme ? esc(m.systeme) : '—') + '</span>' +
          '<span class="res__txt"><strong>' + esc(m.titre) + '</strong></span><span class="res__meta">' + (m.signalePar ? esc(m.signalePar) : '') + '</span></button>';
      });
    }
    if (!filtreSys && toks.length) {
      const notes = Notes.liste().filter(function (n) { return ok([n.texte, n.rame].join(' ')); });
      if (notes.length) {
        html += '<h2 class="zone">Notes (' + notes.length + ')</h2>';
        notes.forEach(function (n) {
          html += '<button class="res" data-note="' + esc(n.id) + '"><span class="res__date">' + dateCourte(n.creeLe.slice(0, 10)) + '</span>' +
            '<span class="res__txt">' + esc(n.texte || '(sans texte)') + '</span><span class="res__meta">' + (n.rame ? esc(n.rame) : '') + '</span></button>';
        });
      }
    }
    return html || '<p class="vide-court">Aucun résultat.</p>';
  }

  api.ouvrirJour = ouvrirJour;
  api.ouvrirDetail = ouvrirDetail;
  api.ouvrirFicheRame = ouvrirFicheRame;

  return api;
})();

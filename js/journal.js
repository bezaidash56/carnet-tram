/* =====================================================
   JOURNAL : lecture / écriture de toutes les journées
   - plan du Matin en cours et journées archivées
   - interventions des postes Jour et Soir
   pour la recherche, les fiches rames et l'historique.
   ===================================================== */
const Journal = (function () {

  const ORDRE_POSTE = { VP: 0, Matin: 1, Jour: 2, Soir: 3 };

  // Charge tout, et remet les anciennes données au format actuel
  function charger() {
    const courant = Stockage.lire('matin.jour', null);
    const hist = Stockage.lire('matin.historique', []);
    const postes = Stockage.lire('postes', []);     // [{ id, date, poste, equipe, interventions: [] }]
    const vps = Stockage.lire('vp', []);            // [{ id, rame, ot, gamme, debut, duree, equipe, statut, anomalies: [] }]
    const jours = [];

    if (courant && courant.emplacements && Object.keys(courant.emplacements).length) {
      jours.push({ id: 'jour', date: courant.date, poste: 'Matin', courant: true, emplacements: courant.emplacements, equipe: courant.equipe || [] });
    }
    hist.forEach(function (h) {
      jours.push({ id: h.id, date: h.date, poste: 'Matin', courant: false, emplacements: h.emplacements, equipe: h.equipe || [] });
    });
    postes.forEach(function (r) {
      // Chaque intervention Jour / Soir est présentée comme un « problème » sur une rame
      const emplacements = {};
      r.interventions.forEach(function (p) {
        emplacements['T-' + p.id] = { rame: p.rame, heure: '', statut: 'prevue', remarque: '', problemes: [p] };
      });
      jours.push({ id: r.id, date: r.date, poste: r.poste, courant: false, emplacements: emplacements, equipe: r.equipe || [] });
    });

    vps.forEach(function (v) {                         // chaque anomalie d'une VP = une intervention sur la rame
      const emplacements = {};
      v.anomalies.forEach(function (p) {
        emplacements['T-' + p.id] = { rame: v.rame, heure: '', statut: 'prevue', remarque: '', problemes: [p] };
      });
      jours.push({ id: v.id, date: v.debut, poste: 'VP', courant: false, emplacements: emplacements, equipe: v.equipe || [], rame: v.rame });
    });

    jours.forEach(function (j) {
      Object.keys(j.emplacements).forEach(function (k) {
        const e = j.emplacements[k];
        e.problemes = e.problemes || [];
        e.problemes.forEach(function (p) {
          p.source = normaliserSource(p.source);
          if (!p.priorite) p.priorite = 'bloquant';
          if (!p.changements) p.changements = [];
        });
      });
    });

    // Les plus récentes d'abord ; à date égale : Soir, Jour, puis Matin (le plan en cours avant les archives)
    jours.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (a.poste !== b.poste) return ORDRE_POSTE[b.poste] - ORDRE_POSTE[a.poste];
      if (a.courant !== b.courant) return a.courant ? -1 : 1;
      return 0;
    });
    return { courant: courant, hist: hist, postes: postes, vps: vps, jours: jours };
  }

  // Réécrit ce qui a été modifié (les objets de « jours » sont les mêmes que dans courant / hist / postes)
  function enregistrer(d) {
    if (d.courant) Stockage.ecrire('matin.jour', d.courant);
    Stockage.ecrire('matin.historique', d.hist);
    Stockage.ecrire('postes', d.postes);
    Stockage.ecrire('vp', d.vps);
  }

  // Toutes les interventions de toutes les journées : { jour, cle, e, p }
  function interventions(d) {
    const l = [];
    d.jours.forEach(function (j) {
      Object.keys(j.emplacements).forEach(function (k) {
        const e = j.emplacements[k];
        e.problemes.forEach(function (p) { l.push({ jour: j, cle: k, e: e, p: p }); });
      });
    });
    return l;
  }

  function trouver(d, jid, cle, pid) {
    for (let i = 0; i < d.jours.length; i++) {
      if (d.jours[i].id !== jid) continue;
      const e = d.jours[i].emplacements[cle];
      if (!e) return null;
      for (let n = 0; n < e.problemes.length; n++) {
        if (e.problemes[n].id === pid) return { j: d.jours[i], e: e, p: e.problemes[n] };
      }
    }
    return null;
  }

  function supprimerJour(d, id) {
    d.hist = d.hist.filter(function (h) { return h.id !== id; });
    d.postes = d.postes.filter(function (r) { return r.id !== id; });
    d.vps = d.vps.filter(function (v) { return v.id !== id; });
  }

  return { charger: charger, enregistrer: enregistrer, interventions: interventions, trouver: trouver, supprimerJour: supprimerJour };
})();

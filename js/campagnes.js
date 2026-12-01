/* =====================================================
   CAMPAGNES : données partagées (liste, rames concernées,
   avancement calculé à partir des interventions)
   campagne = { id, nom, consigne, dateLimite, piece, rames: [numéros], terminee, creeLe }
   ===================================================== */
const Campagnes = (function () {

  function liste() { return Stockage.lire('campagnes', []); }
  function ecrire(l) { return Stockage.ecrire('campagnes', l); }
  function trouver(id) { return liste().filter(function (c) { return c.id === id; })[0] || null; }

  // Rames concernées (anciennes campagnes sans liste = toutes les rames)
  function ramesDe(c) {
    return c.rames && c.rames.length ? c.rames : RAMES.map(function (r) { return r.numero; });
  }

  // État de chaque rame concernée : 'rien' | 'encours' (en cours ou prévue) | 'fait'
  function statuts(d, c) {
    const s = {};
    ramesDe(c).forEach(function (n) { s[n] = 'rien'; });
    Journal.interventions(d).forEach(function (x) {
      if (x.p.campagne !== c.id) return;
      const n = x.e.rame;
      if (!(n in s)) return;
      if (x.p.resolu) s[n] = 'fait';
      else if (s[n] !== 'fait') s[n] = 'encours';
    });
    return s;
  }

  function avancement(d, c) {
    const s = statuts(d, c);
    let total = 0, faites = 0, encours = 0;
    Object.keys(s).forEach(function (n) {
      total++;
      if (s[n] === 'fait') faites++;
      if (s[n] === 'encours') encours++;
    });
    return { total: total, faites: faites, encours: encours, restantes: total - faites, statuts: s };
  }

  // « 10 jours restants » / « dépassée de 3 jours »
  function texteLimite(c) {
    if (!c.dateLimite) return '';
    const jours = Math.round((new Date(c.dateLimite + 'T12:00:00') - new Date(aujourdhui() + 'T12:00:00')) / 86400000);
    if (jours < 0) return 'date limite dépassée de ' + (-jours) + ' j';
    if (jours === 0) return 'date limite aujourd’hui';
    return jours + ' j avant la date limite';
  }

  // Met à jour le nom copié dans les interventions quand une campagne est renommée
  function renommerPartout(id, nom) {
    const d = Journal.charger();
    Journal.interventions(d).forEach(function (x) { if (x.p.campagne === id) x.p.campagneNom = nom; });
    Journal.enregistrer(d);
  }

  // Ajoute une intervention de campagne dans le poste (Jour / Soir) d'une date donnée
  function ajouterIntervention(d, c, rame, poste, date, valeurs) {
    const id = 'poste-' + date + '-' + (poste === 'Soir' ? 'soir' : 'jour');
    let rec = d.postes.filter(function (r) { return r.id === id; })[0];
    if (!rec) {
      rec = { id: id, date: date, poste: poste, equipe: [], interventions: [] };
      d.postes.push(rec);
    }
    const termine = !!valeurs.termine;
    const p = {
      id: nouvelId(), rame: rame, type: 'Campagne', campagne: c.id, campagneNom: c.nom, desc: c.nom, systeme: '',
      source: 'Divers', nom: '', di: '', priorite: 'bloquant', changements: [], reporte: false,
      resolu: termine, resoluPar: termine ? poste : '', dateResolu: termine ? new Date().toISOString() : '',
      statut: termine ? 'termine' : 'afaire', debut: '', creeLe: new Date().toISOString(),
      fait: valeurs.fait || '', temps: valeurs.temps || '', ot: valeurs.ot || '', pieces: valeurs.pieces || '',
      dispo: '', photos: [], poste: poste
    };
    rec.interventions.push(p);
    return p;
  }

  return { liste: liste, ecrire: ecrire, trouver: trouver, ramesDe: ramesDe, statuts: statuts, avancement: avancement,
           texteLimite: texteLimite, renommerPartout: renommerPartout, ajouterIntervention: ajouterIntervention };
})();

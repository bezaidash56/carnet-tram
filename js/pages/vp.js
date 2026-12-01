/* =====================================================
   PAGE : VP (visite préventive)
   Une VP = une rame, un OT, une gamme, 1 à 5 jours, une équipe.
   On y note les anomalies repérées, leur réparation (pointage,
   photos) et ce qu'il faut écrire dans la GMAO.
   La check-list de gamme (papier) reste à définir plus tard.
   vp = { id, rame, ot, gamme, debut, duree, equipe, statut, notesGmao, anomalies: [], creeLe }
   ===================================================== */
Pages.vp = (function () {

  const PRIORITES = { mineur: 'Mineur (à réparer si le temps le permet)', bloquant: 'Bloquant (à réparer avant la remise en service)' };
  let elPage = null;

  function vps() { return Stockage.lire('vp', []); }
  function trouverVP(l, id) { return l.filter(function (v) { return v.id === id; })[0] || null; }
  function nomLigne(num) { const r = trouverRame(num); return r ? LIGNES[r.ligne].nom : ''; }
  function jourN(v) {
    return Math.floor((new Date(aujourdhui() + 'T12:00:00') - new Date(v.debut + 'T12:00:00')) / 86400000) + 1;
  }
  function etatAnomalie(p) { return p.resolu ? 'Réparée' : (p.reporte ? 'À surveiller' : 'À réparer'); }
  function classeAnomalie(p) { return p.resolu ? 'pb--resolu' : (p.reporte ? 'pb--reporte' : (p.priorite === 'mineur' ? 'pb--mineur' : 'pb--regler')); }
  function lignePointage(p) {
    const parts = [];
    if (p.temps) parts.push(p.temps + ' min');
    if (p.ot) parts.push('OT ' + p.ot);
    if (p.pieces) parts.push('Pièces : ' + p.pieces);
    return parts.length ? parts.map(esc).join(' · ') : 'à compléter';
  }
  function optionsListe(liste, valeur, vide) {
    return (vide ? '<option value="">' + vide + '</option>' : '') + liste.map(function (s) {
      return '<option' + (s === valeur ? ' selected' : '') + '>' + esc(s) + '</option>';
    }).join('');
  }

  /* ---------- Liste ---------- */

  function afficher(el) {
    elPage = el;
    dessiner();
    el.onclick = function (ev) {
      const v = ev.target.closest('[data-vp]');
      if (v) { ouvrirVP(v.dataset.vp); return; }
      const a = ev.target.closest('[data-action]');
      if (a && a.dataset.action === 'nouvelle') ouvrirNouvelle();
    };
  }

  function ligne(v) {
    const n = v.anomalies.length;
    const rep = v.anomalies.filter(function (p) { return p.resolu; }).length;
    return '<button class="res res--' + (v.statut === 'terminee' ? 'vert' : 'orange') + '" data-vp="' + esc(v.id) + '">' +
      '<span class="res__date"><strong>' + esc(v.rame) + '</strong><br>' + esc(nomLigne(v.rame)) + '</span>' +
      '<span class="res__txt">' + esc(v.gamme || 'VP') + (v.ot ? ' · OT ' + esc(v.ot) : '') + '</span>' +
      '<span class="res__meta">' + (v.statut === 'terminee' ? dateCourte(v.debut) : 'Jour ' + Math.max(1, Math.min(jourN(v), v.duree)) + ' / ' + v.duree) +
      '<br>' + n + ' anomalie' + (n > 1 ? 's' : '') + (n ? ' · ' + rep + ' réparée' + (rep > 1 ? 's' : '') : '') + '</span></button>';
  }

  function dessiner() {
    const l = vps().sort(function (a, b) { return a.debut < b.debut ? 1 : -1; });
    const encours = l.filter(function (v) { return v.statut !== 'terminee'; });
    const finies = l.filter(function (v) { return v.statut === 'terminee'; });
    let h = '<button class="btn" data-action="nouvelle">+ Nouvelle VP</button><h2 class="zone">En cours</h2>';
    h += encours.length ? encours.map(ligne).join('') : '<p class="vide-court">Aucune VP en cours.</p>';
    if (finies.length) h += '<h2 class="zone">Terminées</h2>' + finies.map(ligne).join('');
    elPage.innerHTML = h;
  }

  /* ---------- Nouvelle VP ---------- */

  function ouvrirNouvelle() {
    const html =
      '<div class="champ"><label for="f-rame">Rame</label><select id="f-rame"><option value="">Choisir…</option>' +
      RAMES.map(function (r) { return '<option value="' + r.numero + '">' + esc(libelleRame(r.numero)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="champ"><label for="f-gamme">Gamme (ex. VP2, 40 000 km)</label><input id="f-gamme" type="text"></div>' +
      '<div class="champ"><label for="f-ot">N° d’OT</label><input id="f-ot" type="text"></div>' +
      '<div class="champ"><label for="f-debut">Début</label><input id="f-debut" type="date" value="' + aujourdhui() + '"></div>' +
      '<div class="champ"><label for="f-duree">Durée prévue (jours)</label><select id="f-duree"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></div>' +
      '<p class="plan__aide">L’équipe et les anomalies se renseignent dans la fiche de la VP.</p>' +
      '<div class="ligne-btn"><button class="btn" data-act="ok">Créer la VP</button><button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir('Nouvelle VP', html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { Feuille.fermer(); return; }
        const rame = pn.querySelector('#f-rame').value;
        if (!rame) { alert('Choisis une rame.'); return; }
        const l = vps();
        const v = { id: nouvelId(), rame: rame, gamme: pn.querySelector('#f-gamme').value.trim(), ot: pn.querySelector('#f-ot').value.trim(),
                    debut: pn.querySelector('#f-debut').value || aujourdhui(), duree: parseInt(pn.querySelector('#f-duree').value, 10) || 1,
                    equipe: [], statut: 'encours', notesGmao: '', anomalies: [], creeLe: new Date().toISOString() };
        l.push(v);
        Stockage.ecrire('vp', l);
        dessiner();
        ouvrirVP(v.id);
      };
    });
  }

  /* ---------- Fiche d'une VP ---------- */

  function htmlAnomalie(p) {
    let h = '<div class="pb ' + classeAnomalie(p) + '" data-pb="' + p.id + '"><div class="pb__tete"><span>' + (p.systeme ? esc(p.systeme) : 'Anomalie') + '</span>' +
      '<span class="pb__etat"><span class="chip chip--' + (p.priorite === 'bloquant' ? 'bloquant' : 'mineur') + '">' + (p.priorite === 'bloquant' ? 'Bloquant' : 'Mineur') + '</span> ' + etatAnomalie(p) + '</span></div>' +
      '<p class="pb__desc">' + esc(p.desc) + '</p>' + Photos.html(p);
    if (p.resolu) {
      h += '<p class="pb__fait"><strong>Fait :</strong> ' + esc(p.fait || '—') + '</p><p class="pb__gmao"><strong>Pointage :</strong> ' + lignePointage(p) + '</p>';
    }
    h += '<div class="ligne-btn">';
    if (!p.resolu) h += '<button class="btn btn--petit btn--ok" data-act="reparer" data-id="' + p.id + '">Réparée</button>' +
      '<button class="btn btn--petit btn--sec" data-act="' + (p.reporte ? 'areparer' : 'surveiller') + '" data-id="' + p.id + '">' + (p.reporte ? 'Remettre à réparer' : 'À surveiller') + '</button>';
    else h += '<button class="btn btn--petit btn--sec" data-act="reparer" data-id="' + p.id + '">Modifier le pointage</button>' +
      '<button class="btn btn--petit btn--sec" data-act="rouvrir" data-id="' + p.id + '">Rouvrir</button>';
    h += '<button class="btn btn--petit btn--sec" data-act="modifier" data-id="' + p.id + '">Modifier</button>' +
      '<button class="btn btn--petit btn--danger" data-act="suppr" data-id="' + p.id + '">Supprimer</button></div></div>';
    return h;
  }

  function ouvrirVP(id) {
    const l = vps();
    const v = trouverVP(l, id);
    if (!v) { Feuille.fermer(); return; }
    function sauver() { Stockage.ecrire('vp', l); dessiner(); }

    let total = 0;
    v.anomalies.forEach(function (p) { if (p.resolu) total += parseInt(p.temps, 10) || 0; });
    const rep = v.anomalies.filter(function (p) { return p.resolu; }).length;
    const surv = v.anomalies.filter(function (p) { return !p.resolu && p.reporte; }).length;

    let html = '<p class="feuille__sous">Rame ' + esc(v.rame) + ' — ' + esc(nomLigne(v.rame)) + ' · début ' + dateCourte(v.debut) +
      (v.statut === 'terminee' ? ' · terminée' : '') + '</p>' +
      '<p><strong>Équipe :</strong> ' + (v.equipe.length ? esc(v.equipe.join(', ')) : 'personne indiqué') + ' <button class="lien" data-act="equipe">Modifier</button></p>' +
      '<div class="champ"><label for="f-gamme">Gamme</label><input id="f-gamme" type="text" value="' + esc(v.gamme) + '"></div>' +
      '<div class="champ"><label for="f-ot">N° d’OT</label><input id="f-ot" type="text" value="' + esc(v.ot) + '"></div>' +
      '<div class="champ"><label for="f-duree">Durée prévue (jours)</label><select id="f-duree">' +
      [1, 2, 3, 4, 5].map(function (n) { return '<option' + (n === v.duree ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div>' +
      '<h3>Anomalies (' + v.anomalies.length + ')</h3>' +
      (v.anomalies.length ? v.anomalies.map(htmlAnomalie).join('') : '<p class="vide-court">Aucune anomalie notée.</p>') +
      '<button class="btn btn--sec" data-act="ajout">+ Ajouter une anomalie</button>' +
      '<h3>À noter dans la GMAO</h3><div class="champ"><textarea id="f-gmao" placeholder="Points majeurs : plaquette à changer bientôt, défaut résolu…">' + esc(v.notesGmao) + '</textarea></div>' +
      '<p class="plan__aide">' + rep + ' anomalie' + (rep > 1 ? 's' : '') + ' réparée' + (rep > 1 ? 's' : '') + ' · ' + surv + ' à surveiller · temps de réparation noté : ' + total + ' min</p>' +
      '<h3>VP</h3><div class="ligne-btn"><button class="btn ' + (v.statut === 'terminee' ? 'btn--sec' : 'btn--ok') + '" data-act="terminer">' + (v.statut === 'terminee' ? 'Rouvrir la VP' : 'Terminer la VP') + '</button>' +
      '<button class="btn btn--danger" data-act="supprvp">Supprimer la VP</button></div>';

    Feuille.ouvrir('VP — rame ' + v.rame, html, function (pn) {
      v.anomalies.forEach(function (p) {
        const carte = pn.querySelector('[data-pb="' + p.id + '"]');
        if (carte) Photos.activer(carte, p, sauver);
      });
      pn.onchange = function (ev) {
        const i = ev.target.id;
        if (i === 'f-gamme') v.gamme = ev.target.value.trim();
        else if (i === 'f-ot') v.ot = ev.target.value.trim();
        else if (i === 'f-duree') v.duree = parseInt(ev.target.value, 10) || 1;
        else if (i === 'f-gmao') v.notesGmao = ev.target.value;
        else return;
        sauver();
      };
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        const aid = b.dataset.id;
        const p = aid ? v.anomalies.filter(function (x) { return x.id === aid; })[0] : null;
        switch (b.dataset.act) {
          case 'equipe': ouvrirEquipe('Équipe de la VP', v.equipe, function (noms) { v.equipe = noms; sauver(); ouvrirVP(id); }); break;
          case 'ajout': ouvrirFormAnomalie(id, null); break;
          case 'modifier': ouvrirFormAnomalie(id, aid); break;
          case 'reparer': ouvrirPointage(id, aid); break;
          case 'surveiller': p.reporte = true; sauver(); ouvrirVP(id); break;
          case 'areparer': p.reporte = false; sauver(); ouvrirVP(id); break;
          case 'rouvrir': p.resolu = false; sauver(); ouvrirVP(id); break;
          case 'suppr':
            if (!confirm('Supprimer cette anomalie ?')) return;
            Photos.supprimerPlusieurs(p.photos);
            v.anomalies = v.anomalies.filter(function (x) { return x.id !== aid; });
            sauver(); ouvrirVP(id); break;
          case 'terminer': v.statut = v.statut === 'terminee' ? 'encours' : 'terminee'; sauver(); Feuille.fermer(); break;
          case 'supprvp':
            if (!confirm('Supprimer cette VP et ses anomalies (photos comprises) ?')) return;
            v.anomalies.forEach(function (x) { Photos.supprimerPlusieurs(x.photos); });
            Stockage.ecrire('vp', l.filter(function (x) { return x.id !== id; }));
            Feuille.fermer(); dessiner(); break;
        }
      };
    });
  }

  function ouvrirFormAnomalie(vid, aid) {
    const l = vps();
    const v = trouverVP(l, vid);
    const p0 = aid ? v.anomalies.filter(function (x) { return x.id === aid; })[0] : { desc: '', systeme: '', priorite: 'mineur' };
    const html =
      '<div class="champ"><label for="f-desc">Anomalie constatée</label><textarea id="f-desc">' + esc(p0.desc) + '</textarea></div>' +
      '<div class="champ"><label for="f-sys">Système (facultatif)</label><select id="f-sys">' + optionsListe(SYSTEMES, p0.systeme, '—') + '</select></div>' +
      '<div class="champ"><label for="f-prio">Priorité</label><select id="f-prio">' +
      Object.keys(PRIORITES).map(function (k) { return '<option value="' + k + '"' + (k === p0.priorite ? ' selected' : '') + '>' + esc(PRIORITES[k]) + '</option>'; }).join('') + '</select></div>' +
      '<div class="ligne-btn"><button class="btn" data-act="ok">Enregistrer</button><button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir(aid ? 'Modifier l’anomalie' : 'Nouvelle anomalie', html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { ouvrirVP(vid); return; }
        const desc = pn.querySelector('#f-desc').value.trim();
        if (!desc) { alert('Décris l’anomalie en quelques mots.'); return; }
        const sys = pn.querySelector('#f-sys').value, prio = pn.querySelector('#f-prio').value;
        if (aid) { p0.desc = desc; p0.systeme = sys; p0.priorite = prio; }
        else {
          v.anomalies.push({ id: nouvelId(), rame: v.rame, type: 'Anomalie VP', desc: desc, systeme: sys, source: 'Divers', nom: '', di: '',
            priorite: prio, changements: [], reporte: false, resolu: false, statut: 'afaire', creeLe: new Date().toISOString(),
            fait: '', temps: '', ot: v.ot || '', pieces: '', dispo: '', photos: [], poste: 'VP' });
        }
        Stockage.ecrire('vp', l);
        dessiner();
        ouvrirVP(vid);
      };
    });
  }

  function ouvrirPointage(vid, aid) {
    const l = vps();
    const v = trouverVP(l, vid);
    const p = v.anomalies.filter(function (x) { return x.id === aid; })[0];
    const html = '<p class="feuille__sous">' + esc(p.desc) + '</p>' +
      '<div class="champ"><label for="f-fait">Ce qui a été fait</label><textarea id="f-fait">' + esc(p.fait) + '</textarea></div>' +
      '<div class="champ"><label for="f-temps">Temps passé (minutes)</label><input id="f-temps" type="number" inputmode="numeric" min="0" value="' + esc(p.temps) + '"></div>' +
      '<div class="champ"><label for="f-ot">N° d’OT</label><input id="f-ot" type="text" value="' + esc(p.ot || v.ot) + '"></div>' +
      '<div class="champ"><label for="f-pieces">Pièces sorties (réf. DTR)</label><input id="f-pieces" type="text" value="' + esc(p.pieces) + '"></div>' +
      '<div class="ligne-btn"><button class="btn btn--ok" data-act="ok">Valider : réparée</button><button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir('Anomalie réparée', html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { ouvrirVP(vid); return; }
        p.resolu = true; p.statut = 'termine'; p.reporte = false; p.resoluPar = 'VP';
        p.fait = pn.querySelector('#f-fait').value.trim();
        p.temps = pn.querySelector('#f-temps').value.trim();
        p.ot = pn.querySelector('#f-ot').value.trim();
        p.pieces = pn.querySelector('#f-pieces').value.trim();
        if (!p.dateResolu) p.dateResolu = new Date().toISOString();
        Stockage.ecrire('vp', l);
        dessiner();
        ouvrirVP(vid);
      };
    });
  }

  return {
    titre: 'Visite préventive',
    menu: 'VP',
    icone: '🕒',
    couleur: '#E8731A',
    description: 'Gammes et anomalies',
    afficher: afficher
  };
})();

/* =====================================================
   PAGE D'UN POSTE (Jour, Soir)
   Une même fabrique sert aux deux onglets : seules la
   couleur, le nom et les postes « repris » changent.
   - interventions du poste (dépannage, campagne, autre)
   - reprise automatique des défauts non résolus des
     postes précédents de la journée
   - démarrer / terminer, remise à disposition, photos
   - équipe du poste et synthèse
   ===================================================== */
function creerPagePoste(cfg) {

  const TYPES = ['Dépannage', 'Campagne', 'Autre'];
  const STATUTS = { afaire: 'À faire', encours: 'En cours', termine: 'Terminé' };
  let elPage = null;

  /* ---------- Petits outils ---------- */

  function heureDe(iso) {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  function nomLigne(rame) {
    const r = trouverRame(rame);
    return r ? LIGNES[r.ligne].nom : '';
  }
  function idPoste() { return 'poste-' + aujourdhui() + '-' + cfg.id; }

  function recordDuJour(d, creer) {
    let r = d.postes.filter(function (x) { return x.id === idPoste(); })[0];
    if (!r && creer) {
      r = { id: idPoste(), date: aujourdhui(), poste: cfg.nom, equipe: [], interventions: [] };
      d.postes.push(r);
    }
    return r || null;
  }

  // Défauts non résolus des postes précédents de la journée (on agit sur les originaux)
  function ramenes(d) {
    return Journal.interventions(d).filter(function (x) {
      return x.jour.date === aujourdhui() && cfg.reprise.indexOf(x.jour.poste) >= 0 && !x.p.resolu;
    });
  }
  // Défauts repris, résolus pendant CE poste
  function ramenesTraites(d) {
    return Journal.interventions(d).filter(function (x) {
      return x.jour.date === aujourdhui() && cfg.reprise.indexOf(x.jour.poste) >= 0 && x.p.resolu && x.p.resoluPar === cfg.nom;
    });
  }

  function campagnes() { return Stockage.lire('campagnes', []); }
  function optionsCampagnes(valeur) {
    return '<option value="">— choisir —</option>' + campagnes().map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === valeur ? ' selected' : '') + '>' + esc(c.nom) + '</option>';
    }).join('') + '<option value="__new">➕ Nouvelle campagne…</option>';
  }
  function creerCampagne() {
    const nom = (prompt('Nom de la campagne ?') || '').trim();
    if (!nom) return null;
    const l = campagnes();
    const existante = l.filter(function (c) { return norm(c.nom) === norm(nom); })[0];
    if (existante) return existante;
    const c = { id: nouvelId(), nom: nom, creeLe: new Date().toISOString() };
    l.push(c);
    Stockage.ecrire('campagnes', l);
    return c;
  }
  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  function optionsListe(liste, valeur, vide) {
    return (vide ? '<option value="">' + vide + '</option>' : '') + liste.map(function (s) {
      return '<option' + (s === valeur ? ' selected' : '') + '>' + esc(s) + '</option>';
    }).join('');
  }

  function minutesDepuis(iso) { return Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); }

  function lignePointage(p) {
    const parts = [];
    if (p.temps) parts.push(p.temps + ' min');
    if (p.ot) parts.push('OT ' + p.ot);
    if (p.pieces) parts.push('Pièces : ' + p.pieces);
    return parts.length ? parts.map(esc).join(' · ') : 'à compléter';
  }

  /* ---------- Affichage de la page ---------- */

  function afficher(el) {
    elPage = el;
    dessiner();
    el.onclick = clic;
  }

  function ligne(refTexte, rame, p, couleur, meta) {
    return '<button class="res res--' + couleur + '" data-ref="' + esc(refTexte) + '">' +
      '<span class="res__date"><strong>' + esc(rame) + '</strong><br>' + esc(nomLigne(rame)) + '</span>' +
      '<span class="res__txt">' + esc(p.desc || '(sans description)') + '</span>' +
      '<span class="res__meta">' + meta + '</span></button>';
  }

  function dessiner() {
    const d = Journal.charger();
    const rec = recordDuJour(d, false);
    const propres = rec ? rec.interventions.slice() : [];
    const repris = ramenes(d);
    const traitesRepris = ramenesTraites(d);

    const aFaire = propres.filter(function (p) { return p.statut === 'afaire' || !p.statut; });
    const enCours = propres.filter(function (p) { return p.statut === 'encours'; });
    const termines = propres.filter(function (p) { return p.statut === 'termine'; });

    function metaPropre(p) {
      return esc(p.type || '') + (p.campagneNom ? '<br>' + esc(p.campagneNom) : '') + (p.dispo ? '<br>Dispo ' + heureDe(p.dispo) : '');
    }

    let h = '<h2 class="poste__date">' + esc(dateLongue(aujourdhui())) + '</h2>' +
      '<div class="poste__equipe"><span>Avec : <strong>' +
      (rec && rec.equipe.length ? esc(rec.equipe.join(', ')) : 'personne indiqué') + '</strong></span>' +
      '<button class="lien" data-action="equipe">Équipe</button></div>' +
      '<section class="resume resume--3">' +
      '<div class="resume__bloc resume__bloc--rouge"><strong>' + (aFaire.length + repris.length) + '</strong><span>à faire</span></div>' +
      '<div class="resume__bloc resume__bloc--orange"><strong>' + enCours.length + '</strong><span>en cours</span></div>' +
      '<div class="resume__bloc resume__bloc--vert"><strong>' + (termines.length + traitesRepris.length) + '</strong><span>terminées</span></div>' +
      '</section>' +
      '<div class="poste__actions"><button class="btn" data-action="nouvelle">+ Intervention</button>' +
      '<button class="btn btn--sec" data-action="synthese">Synthèse du poste</button></div>';

    h += '<h2 class="zone">À faire</h2>';
    if (!aFaire.length && !repris.length) h += '<p class="vide-court">Rien à faire pour le moment.</p>';
    aFaire.forEach(function (p) { h += ligne('o|' + p.id, p.rame, p, 'rouge', metaPropre(p)); });
    repris.forEach(function (x) {
      h += ligne('r|' + x.jour.id + '|' + x.cle + '|' + x.p.id, x.e.rame, x.p, 'rouge',
        'Repris · ' + esc(x.jour.poste) + (x.p.priorite === 'mineur' ? '<br>Mineur' : ''));
    });

    h += '<h2 class="zone">En cours</h2>';
    if (!enCours.length) h += '<p class="vide-court">Aucune intervention en cours.</p>';
    enCours.forEach(function (p) { h += ligne('o|' + p.id, p.rame, p, 'orange', metaPropre(p) + '<br>depuis ' + heureDe(p.debut)); });

    h += '<h2 class="zone">Terminé</h2>';
    if (!termines.length && !traitesRepris.length) h += '<p class="vide-court">Rien de terminé pour le moment.</p>';
    termines.forEach(function (p) { h += ligne('o|' + p.id, p.rame, p, 'vert', metaPropre(p)); });
    traitesRepris.forEach(function (x) {
      h += ligne('r|' + x.jour.id + '|' + x.cle + '|' + x.p.id, x.e.rame, x.p, 'vert', 'Repris · ' + esc(x.jour.poste) + (x.p.dispo ? '<br>Dispo ' + heureDe(x.p.dispo) : ''));
    });

    elPage.innerHTML = h;
  }

  function clic(ev) {
    const r = ev.target.closest('[data-ref]');
    if (r) {
      const t = r.dataset.ref.split('|');
      if (t[0] === 'o') ouvrirPropre(t[1]);
      else ouvrirRepris(t[1], t[2], t[3]);
      return;
    }
    const a = ev.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'nouvelle') ouvrirNouvelle();
    if (a.dataset.action === 'equipe') ouvrirEquipe();
    if (a.dataset.action === 'synthese') ouvrirSynthese();
  }

  /* ---------- Équipe ---------- */

  function ouvrirEquipe() {
    const d = Journal.charger();
    const rec = recordDuJour(d, false);
    const choisis = rec ? rec.equipe : [];
    const connus = Stockage.lire('equipe.noms', []);
    choisis.forEach(function (n) { if (connus.indexOf(n) < 0) connus.push(n); });
    connus.sort();

    let html = '<p class="feuille__sous">Avec qui travailles-tu sur ce poste ?</p>';
    html += connus.length ? connus.map(function (n) {
      return '<label class="coche"><input type="checkbox" value="' + esc(n) + '"' + (choisis.indexOf(n) >= 0 ? ' checked' : '') + '> ' + esc(n) + '</label>';
    }).join('') : '<p class="vide-court">Aucun nom enregistré pour l’instant.</p>';
    html += '<div class="champ"><label for="f-nom">Ajouter un nom</label><input id="f-nom" type="text"></div>' +
      '<div class="ligne-btn"><button class="btn" data-act="ok">Enregistrer</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';

    Feuille.ouvrir('Équipe du poste', html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { Feuille.fermer(); return; }
        const noms = [];
        pn.querySelectorAll('input[type="checkbox"]:checked').forEach(function (c) { noms.push(c.value); });
        const nouveau = pn.querySelector('#f-nom').value.trim();
        if (nouveau && noms.indexOf(nouveau) < 0) noms.push(nouveau);
        const tous = Stockage.lire('equipe.noms', []);
        noms.forEach(function (n) { if (tous.indexOf(n) < 0) tous.push(n); });
        Stockage.ecrire('equipe.noms', tous.sort());
        const d2 = Journal.charger();
        recordDuJour(d2, true).equipe = noms;
        Journal.enregistrer(d2);
        Feuille.fermer();
        dessiner();
      };
    });
  }

  /* ---------- Nouvelle intervention ---------- */

  function ouvrirNouvelle() {
    const html =
      '<div class="champ"><label for="f-rame">Rame</label><select id="f-rame"><option value="">Choisir…</option>' +
      RAMES.map(function (r) { return '<option value="' + r.numero + '">' + esc(libelleRame(r.numero)) + '</option>'; }).join('') + '</select></div>' +
      '<div class="champ"><label for="f-type">Type</label><select id="f-type">' + optionsListe(TYPES, 'Dépannage') + '</select></div>' +
      '<div class="champ" id="bloc-camp" hidden><label for="f-camp">Campagne</label><select id="f-camp">' + optionsCampagnes('') + '</select></div>' +
      '<div class="champ"><label for="f-desc">Description</label><textarea id="f-desc"></textarea></div>' +
      '<div class="champ"><label for="f-sys">Système (facultatif)</label><select id="f-sys">' + optionsListe(SYSTEMES, '', '—') + '</select></div>' +
      '<div class="ligne-btn"><button class="btn" data-act="creer">Créer (à faire)</button>' +
      '<button class="btn btn--ok" data-act="demarrer">Créer et démarrer</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';

    Feuille.ouvrir('Nouvelle intervention', html, function (pn) {
      pn.onchange = function (ev) {
        if (ev.target.id === 'f-type') pn.querySelector('#bloc-camp').hidden = ev.target.value !== 'Campagne';
        if (ev.target.id === 'f-camp' && ev.target.value === '__new') {
          const c = creerCampagne();
          ev.target.innerHTML = optionsCampagnes(c ? c.id : '');
        }
      };
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') { Feuille.fermer(); return; }
        const rame = pn.querySelector('#f-rame').value;
        if (!rame) { alert('Choisis une rame dans la liste.'); return; }
        const type = pn.querySelector('#f-type').value;
        const campId = type === 'Campagne' ? pn.querySelector('#f-camp').value : '';
        const camp = campId ? campagnes().filter(function (c) { return c.id === campId; })[0] : null;
        let desc = pn.querySelector('#f-desc').value.trim();
        if (!desc && camp) desc = camp.nom;
        if (!desc) { alert('Décris l’intervention en quelques mots.'); return; }
        const demarre = b.dataset.act === 'demarrer';
        const p = {
          id: nouvelId(), rame: rame, type: type, campagne: camp ? camp.id : '', campagneNom: camp ? camp.nom : '',
          desc: desc, systeme: pn.querySelector('#f-sys').value, source: 'Divers', nom: '', di: '',
          priorite: 'bloquant', changements: [], reporte: false, resolu: false,
          statut: demarre ? 'encours' : 'afaire', debut: demarre ? new Date().toISOString() : '',
          creeLe: new Date().toISOString(), fait: '', temps: '', ot: '', pieces: '', dispo: '', photos: [], poste: cfg.nom
        };
        const d = Journal.charger();
        recordDuJour(d, true).interventions.push(p);
        Journal.enregistrer(d);
        Feuille.fermer();
        dessiner();
      };
    });
  }

  /* ---------- Détail d'une intervention du poste ---------- */

  function chercherPropre(d, pid) {
    const rec = recordDuJour(d, false);
    if (!rec) return null;
    return rec.interventions.filter(function (x) { return x.id === pid; })[0] || null;
  }

  function ouvrirPropre(pid) {
    const d = Journal.charger();
    const p = chercherPropre(d, pid);
    if (!p) { Feuille.fermer(); return; }

    let html = '<p class="feuille__sous">Rame ' + esc(p.rame) + ' — ' + esc(nomLigne(p.rame)) + ' · ' + esc(cfg.nom) + '</p>' +
      '<p><span class="chip chip--sys">' + STATUTS[p.statut || 'afaire'] + '</span>' +
      (p.statut === 'encours' ? ' depuis ' + heureDe(p.debut) : '') + '</p>' +
      '<div class="champ"><label for="f-type">Type</label><select id="f-type">' + optionsListe(TYPES, p.type) + '</select></div>' +
      '<div class="champ" id="bloc-camp"' + (p.type === 'Campagne' ? '' : ' hidden') + '><label for="f-camp">Campagne</label><select id="f-camp">' + optionsCampagnes(p.campagne) + '</select></div>' +
      '<div class="champ"><label for="f-desc">Description</label><textarea id="f-desc">' + esc(p.desc) + '</textarea></div>' +
      '<div class="champ"><label for="f-sys">Système (facultatif)</label><select id="f-sys">' + optionsListe(SYSTEMES, p.systeme, '—') + '</select></div>' +
      Photos.html(p);
    if (p.statut === 'termine') {
      html += '<h3>Pointage</h3><p class="texte-libre"><strong>Fait :</strong> ' + esc(p.fait || '—') + '</p>' +
        '<p>' + lignePointage(p) + '</p>';
    }
    html += '<h3>Actions</h3><div class="ligne-btn">';
    if (p.statut !== 'termine') {
      if (p.statut !== 'encours') html += '<button class="btn btn--ok" data-act="demarrer">Démarrer</button>';
      html += '<button class="btn" data-act="terminer">Terminer</button>';
    } else {
      html += '<button class="btn" data-act="terminer">Modifier le pointage</button>' +
        '<button class="btn btn--sec" data-act="rouvrir">Rouvrir</button>';
    }
    html += '<button class="btn btn--danger" data-act="supprimer">Supprimer</button></div>';
    if (p.statut === 'termine') {
      html += '<h3>Rame remise à disposition</h3>' + (p.dispo
        ? '<p>Remise à disposition à <strong>' + heureDe(p.dispo) + '</strong> (chef prévenu).</p>' +
          '<button class="btn btn--sec" data-act="dispo-non">Annuler</button>'
        : '<button class="btn btn--sec" data-act="dispo-oui">Remise à disposition maintenant</button>');
    }

    Feuille.ouvrir('Intervention', html, function (pn) {
      Photos.activer(pn, p, function () { Journal.enregistrer(d); dessiner(); });
      pn.onchange = function (ev) {
        const id = ev.target.id;
        if (id === 'f-type') {
          p.type = ev.target.value;
          if (p.type !== 'Campagne') { p.campagne = ''; p.campagneNom = ''; }
          pn.querySelector('#bloc-camp').hidden = p.type !== 'Campagne';
        } else if (id === 'f-camp') {
          let c = null;
          if (ev.target.value === '__new') c = creerCampagne();
          else if (ev.target.value) c = campagnes().filter(function (x) { return x.id === ev.target.value; })[0];
          p.campagne = c ? c.id : '';
          p.campagneNom = c ? c.nom : '';
          ev.target.innerHTML = optionsCampagnes(p.campagne);
        } else if (id === 'f-desc') p.desc = ev.target.value.trim();
        else if (id === 'f-sys') p.systeme = ev.target.value;
        else return;
        Journal.enregistrer(d);
        dessiner();
      };
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        switch (b.dataset.act) {
          case 'demarrer':
            p.statut = 'encours'; p.debut = new Date().toISOString();
            Journal.enregistrer(d); Feuille.fermer(); dessiner(); break;
          case 'terminer': ouvrirPointage({ src: 'o', pid: pid }); break;
          case 'rouvrir':
            p.statut = 'afaire'; p.resolu = false; p.debut = '';
            Journal.enregistrer(d); Feuille.fermer(); dessiner(); break;
          case 'dispo-oui':
            p.dispo = new Date().toISOString();
            Journal.enregistrer(d); dessiner(); ouvrirPropre(pid); break;
          case 'dispo-non':
            p.dispo = '';
            Journal.enregistrer(d); dessiner(); ouvrirPropre(pid); break;
          case 'supprimer':
            if (!confirm('Supprimer cette intervention ?')) return;
            Photos.supprimerPlusieurs(p.photos);
            recordDuJour(d, false).interventions = recordDuJour(d, false).interventions.filter(function (x) { return x.id !== pid; });
            Journal.enregistrer(d); Feuille.fermer(); dessiner(); break;
        }
      };
    });
  }

  /* ---------- Défaut repris d'un poste précédent ---------- */

  function ouvrirRepris(jid, cle, pid) {
    const d = Journal.charger();
    const t = Journal.trouver(d, jid, cle, pid);
    if (!t) { Feuille.fermer(); return; }
    const p = t.p;
    const html = '<p class="feuille__sous">Rame ' + esc(t.e.rame) + ' — ' + esc(nomLigne(t.e.rame)) + ' · repris du poste ' + esc(t.j.poste) + '</p>' +
      '<p><strong>' + esc(p.source) + (p.nom ? ' (' + esc(p.nom) + ')' : '') + (p.di ? ' · DI ' + esc(p.di) : '') + '</strong> ' +
      '<span class="chip chip--' + (p.priorite === 'mineur' ? 'mineur' : 'bloquant') + '">' + (p.priorite === 'mineur' ? 'Mineur' : 'Bloquant') + '</span>' +
      (p.reporte ? ' Non traité' : '') + '</p>' +
      (p.systeme ? '<p>Système : ' + esc(p.systeme) + '</p>' : '') +
      '<p class="texte-libre">' + esc(p.desc || '(sans description)') + '</p>' +
      Photos.html(p) +
      '<div class="ligne-btn"><button class="btn" data-act="terminer">Marquer traité</button></div>';
    Feuille.ouvrir('Défaut repris', html, function (pn) {
      Photos.activer(pn, p, function () { Journal.enregistrer(d); dessiner(); });
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (b && b.dataset.act === 'terminer') ouvrirPointage({ src: 'r', jid: jid, cle: cle, pid: pid });
      };
    });
  }

  /* ---------- Pointage (Terminer) ---------- */

  function ouvrirPointage(ref) {
    const d = Journal.charger();
    let p;
    if (ref.src === 'o') p = chercherPropre(d, ref.pid);
    else { const t = Journal.trouver(d, ref.jid, ref.cle, ref.pid); p = t ? t.p : null; }
    if (!p) { Feuille.fermer(); return; }

    const tempsAuto = !p.temps && p.debut ? String(minutesDepuis(p.debut)) : '';
    const html = '<p class="feuille__sous">' + esc(p.desc) + '</p>' +
      '<div class="champ"><label for="f-fait">Ce qui a été fait</label><textarea id="f-fait">' + esc(p.fait) + '</textarea></div>' +
      '<div class="champ"><label for="f-temps">Temps passé (minutes)' + (tempsAuto ? ' — calculé depuis le démarrage' : '') + '</label>' +
      '<input id="f-temps" type="number" inputmode="numeric" min="0" value="' + esc(p.temps || tempsAuto) + '"></div>' +
      '<div class="champ"><label for="f-ot">N° d’OT</label><input id="f-ot" type="text" value="' + esc(p.ot) + '"></div>' +
      '<div class="champ"><label for="f-pieces">Pièces sorties (réf. DTR)</label><input id="f-pieces" type="text" value="' + esc(p.pieces) + '"></div>' +
      '<label class="coche"><input id="f-dispo" type="checkbox"' + (p.dispo ? ' checked' : '') + '> Rame remise à disposition (chef prévenu)</label>' +
      '<div class="ligne-btn"><button class="btn btn--ok" data-act="valider">Valider : terminé</button>' +
      '<button class="btn btn--sec" data-act="annuler">Annuler</button></div>';

    Feuille.ouvrir('Pointage', html, function (pn) {
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') {
          if (ref.src === 'o') ouvrirPropre(ref.pid); else ouvrirRepris(ref.jid, ref.cle, ref.pid);
          return;
        }
        p.resolu = true;
        if (ref.src === 'o') p.statut = 'termine';
        p.resoluPar = cfg.nom;
        p.fait = pn.querySelector('#f-fait').value.trim();
        p.temps = pn.querySelector('#f-temps').value.trim();
        p.ot = pn.querySelector('#f-ot').value.trim();
        p.pieces = pn.querySelector('#f-pieces').value.trim();
        p.dispo = pn.querySelector('#f-dispo').checked ? (p.dispo || new Date().toISOString()) : '';
        if (!p.dateResolu) p.dateResolu = new Date().toISOString();
        Journal.enregistrer(d);
        Feuille.fermer();
        dessiner();
      };
    });
  }

  /* ---------- Synthèse du poste ---------- */

  function ouvrirSynthese() {
    const d = Journal.charger();
    const rec = recordDuJour(d, false);
    const propres = rec ? rec.interventions : [];
    const termines = propres.filter(function (p) { return p.statut === 'termine'; })
      .map(function (p) { return { rame: p.rame, p: p, origine: '' }; })
      .concat(ramenesTraites(d).map(function (x) { return { rame: x.e.rame, p: x.p, origine: 'repris du ' + x.jour.poste }; }));
    const enCours = propres.filter(function (p) { return p.statut === 'encours'; });
    const aFaire = propres.filter(function (p) { return p.statut === 'afaire' || !p.statut; });
    const repris = ramenes(d);

    let total = 0;
    termines.forEach(function (x) { total += parseInt(x.p.temps, 10) || 0; });

    function carte(rame, p, classe, plus) {
      return '<div class="pb ' + classe + '"><div class="pb__tete"><span>Rame ' + esc(rame) + (p.type ? ' · ' + esc(p.type) : '') +
        (p.campagneNom ? ' · ' + esc(p.campagneNom) : '') + '</span></div>' +
        '<p class="pb__desc">' + esc(p.desc) + '</p>' + (plus || '') + Photos.miniatures(p) + '</div>';
    }

    let html = '<p class="feuille__sous">' + esc(cfg.nom) + ' · ' + esc(dateLongue(aujourdhui())) +
      (rec && rec.equipe.length ? ' · avec ' + esc(rec.equipe.join(', ')) : '') + '</p>';

    html += '<h3>Terminé (' + termines.length + ')</h3>';
    html += termines.length ? termines.map(function (x) {
      return carte(x.rame, x.p, 'pb--resolu',
        (x.origine ? '<p class="pb__hist">' + esc(x.origine) + '</p>' : '') +
        '<p class="pb__fait"><strong>Fait :</strong> ' + esc(x.p.fait || '—') + '</p>' +
        '<p class="pb__gmao"><strong>Pointage :</strong> ' + lignePointage(x.p) + '</p>');
    }).join('') : '<p class="vide-court">Rien de terminé.</p>';
    if (termines.length) html += '<p><strong>Temps total à pointer :</strong> ' + total + ' min</p>';

    const dispos = termines.filter(function (x) { return x.p.dispo; });
    html += '<h3>Rames remises à disposition (' + dispos.length + ')</h3>';
    html += dispos.length ? '<ul class="liste-simple">' + dispos.map(function (x) {
      return '<li><strong>' + esc(x.rame) + '</strong> à ' + heureDe(x.p.dispo) + '</li>';
    }).join('') + '</ul>' : '<p class="vide-court">Aucune.</p>';

    html += '<h3>En cours (' + enCours.length + ')</h3>';
    html += enCours.length ? enCours.map(function (p) { return carte(p.rame, p, 'pb--mineur', '<p class="pb__hist">depuis ' + heureDe(p.debut) + '</p>'); }).join('') : '<p class="vide-court">Aucune.</p>';

    html += '<h3>Reste à faire (' + (aFaire.length + repris.length) + ')</h3>';
    html += (aFaire.length || repris.length)
      ? aFaire.map(function (p) { return carte(p.rame, p, 'pb--regler'); }).join('') +
        repris.map(function (x) { return carte(x.e.rame, x.p, 'pb--regler', '<p class="pb__hist">repris du ' + esc(x.jour.poste) + '</p>'); }).join('')
      : '<p class="vide-court">Rien.</p>';

    Feuille.ouvrir('Synthèse du poste', html, function (pn) { Photos.remplir(pn); });
  }

  return {
    titre: cfg.titre,
    menu: cfg.menu,
    icone: cfg.icone,
    couleur: cfg.couleur,
    description: cfg.description,
    afficher: afficher
  };
}

/* =====================================================
   PAGE : CALENDRIER
   Pour chaque jour : quels postes tu as faits, avec qui,
   et ce que tu as fait (accès à l'historique du jour).
   Les postes qui ont des données apparaissent tout seuls ;
   on peut aussi déclarer un poste travaillé sans rien saisir.
   calendrier = { 'AAAA-MM-JJ': { postes: { Jour: { equipe: [] } }, note: '' } }
   ===================================================== */
Pages.calendrier = (function () {

  const POSTES = ['Matin', 'VP', 'Jour', 'Soir'];
  const ID_PAGE = { Matin: 'matin', VP: 'vp', Jour: 'jour', Soir: 'soir' };
  const JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

  let annee = new Date().getFullYear();
  let mois = new Date().getMonth();       // 0 à 11
  let elPage = null;

  function cal() { return Stockage.lire('calendrier', {}); }
  function iso(a, m, j) { return a + '-' + String(m + 1).padStart(2, '0') + '-' + String(j).padStart(2, '0'); }
  function couleurPoste(p) { return Pages[ID_PAGE[p]].couleur; }

  // Ce qui existe pour chaque date : { 'AAAA-MM-JJ': { Jour: { jours: [...], equipe: [...] }, ... } }
  function donnees(d) {
    const m = {};
    function poste(date, p) {
      m[date] = m[date] || {};
      m[date][p] = m[date][p] || { jours: [], equipe: [], vp: [] };
      return m[date][p];
    }
    d.jours.forEach(function (j) {
      if (j.poste === 'VP') return;
      const e = poste(j.date, j.poste);
      e.jours.push(j);
      (j.equipe || []).forEach(function (n) { if (e.equipe.indexOf(n) < 0) e.equipe.push(n); });
    });
    d.vps.forEach(function (v) {                      // une VP occupe plusieurs jours
      for (let k = 0; k < (v.duree || 1); k++) {
        const dt = new Date(v.debut + 'T12:00:00');
        dt.setDate(dt.getDate() + k);
        const e = poste(iso(dt.getFullYear(), dt.getMonth(), dt.getDate()), 'VP');
        e.vp.push({ id: v.id, rame: v.rame, k: k + 1, n: v.duree || 1 });
        (v.equipe || []).forEach(function (n) { if (e.equipe.indexOf(n) < 0) e.equipe.push(n); });
      }
    });
    return m;
  }

  function afficher(el) {
    elPage = el;
    dessiner();
    el.onclick = clic;
  }

  function dessiner() {
    const d = Journal.charger();
    const data = donnees(d);
    const c = cal();
    const premier = new Date(annee, mois, 1);
    const decalage = (premier.getDay() + 6) % 7;                 // lundi = 0
    const nbJours = new Date(annee, mois + 1, 0).getDate();
    const titre = premier.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

    let h = '<div class="cal__nav"><button class="btn btn--petit btn--sec" data-nav="-1" aria-label="Mois précédent">‹</button>' +
      '<strong class="cal__titre">' + esc(titre) + '</strong>' +
      '<button class="btn btn--petit btn--sec" data-nav="1" aria-label="Mois suivant">›</button></div>' +
      '<div class="cal__grille">' + JOURS.map(function (j) { return '<span class="cal__j">' + j + '</span>'; }).join('');
    for (let i = 0; i < decalage; i++) h += '<span></span>';
    for (let j = 1; j <= nbJours; j++) {
      const date = iso(annee, mois, j);
      const presents = POSTES.filter(function (p) {
        return (data[date] && data[date][p]) || (c[date] && c[date].postes && c[date].postes[p]);
      });
      h += '<button class="cal__jour' + (date === aujourdhui() ? ' cal__jour--auj' : '') + '" data-date="' + date + '"><span>' + j + '</span><span class="cal__points">' +
        presents.map(function (p) { return '<i style="background:' + couleurPoste(p) + '"></i>'; }).join('') + '</span></button>';
    }
    h += '</div><p class="plan__aide cal__leg">' + POSTES.map(function (p) {
      return '<span class="leg" style="background:' + couleurPoste(p) + '"></span> ' + p;
    }).join(' · ') + '</p><button class="btn btn--sec" data-nav="0">Aujourd’hui</button>';
    elPage.innerHTML = h;
  }

  function clic(ev) {
    const n = ev.target.closest('[data-nav]');
    if (n) {
      if (n.dataset.nav === '0') { annee = new Date().getFullYear(); mois = new Date().getMonth(); }
      else { mois += parseInt(n.dataset.nav, 10); if (mois < 0) { mois = 11; annee--; } if (mois > 11) { mois = 0; annee++; } }
      dessiner();
      return;
    }
    const j = ev.target.closest('[data-date]');
    if (j) ouvrirJour(j.dataset.date);
  }

  /* ---------- Une journée ---------- */

  function ouvrirJour(date) {
    const d = Journal.charger();
    const data = (donnees(d)[date]) || {};
    const c = cal();
    const entree = c[date] || { postes: {}, note: '' };
    if (!entree.postes) entree.postes = {};

    let html = '<p class="feuille__sous">' + esc(dateLongue(date)) + '</p>';
    POSTES.forEach(function (p) {
      const reel = data[p];
      const decl = entree.postes[p];
      const actif = !!(reel || decl);
      const equipe = [];
      ((decl && decl.equipe) || []).concat(reel ? reel.equipe : []).forEach(function (n) { if (equipe.indexOf(n) < 0) equipe.push(n); });
      html += '<div class="cal__poste" style="border-left-color:' + couleurPoste(p) + '"><label class="coche"><input type="checkbox" data-poste="' + p + '"' +
        (actif ? ' checked' : '') + (reel ? ' disabled' : '') + '> <strong>' + p + '</strong>' + (reel ? ' <small>(données saisies)</small>' : '') + '</label>';
      if (actif) {
        html += '<p class="cal__equipe">Avec : ' + (equipe.length ? esc(equipe.join(', ')) : 'personne indiqué') +
          ' <button class="lien" data-equipe="' + p + '">Modifier</button></p>';
        if (reel) {
          reel.jours.forEach(function (j) {
            const nb = Object.keys(j.emplacements).reduce(function (t, k) { return t + j.emplacements[k].problemes.length; }, 0);
            html += '<button class="btn btn--petit btn--sec" data-voir="' + esc(j.id) + '">Voir : ' + nb + (p === 'Matin' ? ' problème' : ' intervention') + (nb > 1 ? 's' : '') + '</button> ';
          });
          reel.vp.forEach(function (v) {
            html += '<button class="btn btn--petit btn--sec" data-voir="' + esc(v.id) + '">VP rame ' + esc(v.rame) + ' (jour ' + v.k + '/' + v.n + ')</button> ';
          });
        }
      }
      html += '</div>';
    });
    html += '<div class="champ"><label for="f-note">Note du jour</label><textarea id="f-note">' + esc(entree.note || '') + '</textarea></div>';

    Feuille.ouvrir('Journée', html, function (pn) {
      function sauver() {
        const l = cal();
        const vide = !Object.keys(entree.postes).length && !entree.note;
        if (vide) delete l[date]; else l[date] = entree;
        Stockage.ecrire('calendrier', l);
        dessiner();
      }
      pn.onchange = function (ev) {
        if (ev.target.dataset.poste) {
          const p = ev.target.dataset.poste;
          if (ev.target.checked) entree.postes[p] = entree.postes[p] || { equipe: [] };
          else delete entree.postes[p];
          sauver(); ouvrirJour(date);
        } else if (ev.target.id === 'f-note') { entree.note = ev.target.value.trim(); sauver(); }
      };
      pn.onclick = function (ev) {
        const e = ev.target.closest('[data-equipe]');
        if (e) {
          const p = e.dataset.equipe;
          const actuels = (entree.postes[p] && entree.postes[p].equipe) || [];
          ouvrirEquipe('Équipe — ' + p, actuels, function (noms) {
            entree.postes[p] = entree.postes[p] || {};
            entree.postes[p].equipe = noms;
            sauver(); ouvrirJour(date);
          });
          return;
        }
        const v = ev.target.closest('[data-voir]');
        if (v) Pages.recherche.ouvrirJour(v.dataset.voir, function () { ouvrirJour(date); });
      };
    });
  }

  return {
    titre: 'Calendrier',
    menu: 'Calendrier',
    icone: '📅',
    couleur: '#B5D65C',
    description: 'Postes, équipe, historique par jour',
    afficher: afficher
  };
})();

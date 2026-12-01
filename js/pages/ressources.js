/* =====================================================
   PAGE : RESSOURCES
   - Documents : schémas, procédures, gammes, couples de serrage…
     (fichiers gardés dans le téléphone, consultables hors ligne)
   - Notes : les notes rapides (bouton 📝)
   ===================================================== */
Pages.ressources = (function () {

  let vue = 'documents';      // 'documents' | 'notes'
  let requete = '';
  let elPage = null;
  let zone = null;

  const api = {
    titre: 'Ressources',
    menu: 'Ressources',
    icone: '📚',
    couleur: '#B8C2CA',
    description: 'Documents et notes',
    afficher: afficher,
    rafraichir: function () { if (zone) dessinerContenu(); }
  };

  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function taille(o) { return o > 1048576 ? (o / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(o / 1024)) + ' Ko'; }
  function documents() { return Stockage.lire('documents', []); }

  function afficher(el) {
    elPage = el;
    el.innerHTML =
      '<div class="onglets"><button data-vue="documents">Documents</button><button data-vue="notes">Notes</button></div>' +
      '<div class="rech__barre rech__barre--seul"><input id="res-q" type="search" placeholder="Rechercher…" value="' + esc(requete) + '"></div>' +
      '<div id="res-contenu"></div>';
    zone = el.querySelector('#res-contenu');
    el.oninput = function (ev) { if (ev.target.id === 'res-q') { requete = ev.target.value; dessinerContenu(); } };
    el.onchange = function (ev) {
      if (ev.target.id === 'res-fichiers') ajouterDocuments(Array.prototype.slice.call(ev.target.files), ev.target);
    };
    el.onclick = clic;
    dessinerContenu();
  }

  function dessinerContenu() {
    elPage.querySelectorAll('.onglets button').forEach(function (b) { b.classList.toggle('actif', b.dataset.vue === vue); });
    zone.innerHTML = vue === 'documents' ? htmlDocuments() : htmlNotes();
  }

  function clic(ev) {
    let t = ev.target.closest('[data-vue]');
    if (t) { vue = t.dataset.vue; dessinerContenu(); return; }
    t = ev.target.closest('[data-doc]');
    if (t) { ouvrirDocument(t.dataset.doc); return; }
    t = ev.target.closest('[data-note]');
    if (t) { Notes.ouvrirNote(t.dataset.note, dessinerContenu); return; }
    t = ev.target.closest('[data-action]');
    if (!t) return;
    if (t.dataset.action === 'ajouter') elPage.querySelector('#res-fichiers').click();
    if (t.dataset.action === 'nouvelle-note') Notes.ouvrirNouvelle();
  }

  /* ---------- Documents ---------- */

  function htmlDocuments() {
    const toks = norm(requete).split(/\s+/).filter(Boolean);
    const l = documents().filter(function (x) {
      const h = norm(x.nom + ' ' + (x.note || ''));
      return toks.every(function (t) { return h.indexOf(t) >= 0; });
    }).sort(function (a, b) { return norm(a.nom) < norm(b.nom) ? -1 : 1; });
    let h = '<button class="btn" data-action="ajouter">+ Ajouter des documents</button>' +
      '<input id="res-fichiers" type="file" multiple hidden>' +
      '<p class="plan__aide">PDF, photos, schémas… Les fichiers restent dans ton téléphone et s’ouvrent hors ligne.</p><div class="espace"></div>';
    if (!l.length) return h + '<p class="vide-court">' + (documents().length ? 'Aucun résultat.' : 'Aucun document pour le moment.') + '</p>';
    l.forEach(function (x) {
      h += '<button class="res" data-doc="' + esc(x.id) + '"><span class="res__date">' + esc(extension(x)) + '</span>' +
        '<span class="res__txt"><strong>' + esc(x.nom) + '</strong>' + (x.note ? '<br>' + esc(x.note) : '') + '</span>' +
        '<span class="res__meta">' + taille(x.taille) + '</span></button>';
    });
    return h;
  }

  function extension(x) {
    const m = /\.([A-Za-z0-9]{1,5})$/.exec(x.fichier || '');
    return m ? m[1].toUpperCase() : 'FICHIER';
  }

  function ajouterDocuments(fichiers, input) {
    input.value = '';
    if (!fichiers.length) return;
    zone.classList.add('photos-bloc--attente');
    fichiers.reduce(function (suite, f) {
      return suite.then(function () {
        return Photos.ajouterBlob(f, { kind: 'doc' }).then(function (id) {
          const l = documents();
          l.push({ id: id, nom: f.name.replace(/\.[^.]+$/, ''), fichier: f.name, mime: f.type, taille: f.size, note: '', creeLe: new Date().toISOString() });
          Stockage.ecrire('documents', l);
        });
      });
    }, Promise.resolve()).catch(function () { alert('Un fichier n’a pas pu être enregistré (espace insuffisant ?).'); })
      .then(function () { zone.classList.remove('photos-bloc--attente'); dessinerContenu(); });
  }

  function ouvrirDocument(id) {
    const x = documents().filter(function (d) { return d.id === id; })[0];
    if (!x) return;
    const html = '<p class="feuille__sous">' + esc(x.fichier) + ' · ' + taille(x.taille) + '</p>' +
      '<div class="champ"><label for="f-nom">Titre</label><input id="f-nom" type="text" value="' + esc(x.nom) + '"></div>' +
      '<div class="champ"><label for="f-note">Description (facultatif)</label><input id="f-note" type="text" value="' + esc(x.note || '') + '"></div>' +
      '<div class="ligne-btn"><button class="btn" data-act="ouvrir">Ouvrir</button>' +
      '<button class="btn btn--sec" data-act="telecharger">Télécharger</button>' +
      '<button class="btn btn--danger" data-act="suppr">Supprimer</button></div>';
    Feuille.ouvrir(x.nom, html, function (pn) {
      pn.onchange = function (ev) {
        const l = documents();
        const d = l.filter(function (y) { return y.id === id; })[0];
        if (ev.target.id === 'f-nom') d.nom = ev.target.value.trim() || d.nom;
        else if (ev.target.id === 'f-note') d.note = ev.target.value.trim();
        else return;
        Stockage.ecrire('documents', l);
        dessinerContenu();
      };
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'suppr') {
          if (!confirm('Supprimer ce document ?')) return;
          Photos.supprimer(id).catch(function () {});
          Stockage.ecrire('documents', documents().filter(function (y) { return y.id !== id; }));
          Feuille.fermer(); dessinerContenu(); return;
        }
        const fenetre = b.dataset.act === 'ouvrir' ? window.open('', '_blank') : null;   // ouverte tout de suite (anti pop-up)
        Photos.lire(id).then(function (rec) {
          if (!rec) { alert('Fichier introuvable.'); if (fenetre) fenetre.close(); return; }
          const url = URL.createObjectURL(rec.blob);
          if (fenetre) { fenetre.location.href = url; return; }
          const a = document.createElement('a');
          a.href = url; a.download = x.fichier || x.nom;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        });
      };
    });
  }

  /* ---------- Notes ---------- */

  function htmlNotes() {
    const toks = norm(requete).split(/\s+/).filter(Boolean);
    const l = Notes.liste().filter(function (n) {
      const h = norm(n.texte + ' ' + n.rame);
      return toks.every(function (t) { return h.indexOf(t) >= 0; });
    }).sort(function (a, b) { return a.creeLe < b.creeLe ? 1 : -1; });
    let h = '<button class="btn" data-action="nouvelle-note">+ Nouvelle note</button><div class="espace"></div>';
    if (!l.length) return h + '<p class="vide-court">' + (Notes.liste().length ? 'Aucun résultat.' : 'Aucune note. Le bouton 📝 en bas à droite crée une note depuis n’importe quelle page.') + '</p>';
    l.forEach(function (n) {
      h += '<button class="res" data-note="' + esc(n.id) + '"><span class="res__date">' + dateCourte(n.creeLe.slice(0, 10)) + (n.rame ? '<br><strong>' + esc(n.rame) + '</strong>' : '') + '</span>' +
        '<span class="res__txt">' + esc(n.texte || '(sans texte)') + '</span>' +
        '<span class="res__meta">' + (n.audio ? '🎤 ' : '') + (n.photos && n.photos.length ? '📷 ' + n.photos.length : '') + '</span></button>';
    });
    return h;
  }

  return api;
})();

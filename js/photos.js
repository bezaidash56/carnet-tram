/* =====================================================
   PHOTOS
   Les photos sont enregistrées dans une base du téléphone
   (IndexedDB), réduites à 1280 px pour économiser la place.
   Chaque problème garde seulement la liste des identifiants
   de ses photos (p.photos).
   ===================================================== */
const Photos = (function () {

  const NOM_BASE = 'carnetTramPhotos';
  const MAGASIN = 'photos';
  const TAILLE_MAX = 1280;      // plus grand côté, en pixels
  const QUALITE = 0.75;         // qualité JPEG
  const LIBELLES = ['', 'Avant', 'Après'];

  let promesseBase = null;
  let urls = [];                // liens temporaires des images affichées

  const api = {};

  /* ---------- Base de données ---------- */

  function base() {
    if (promesseBase) return promesseBase;
    promesseBase = new Promise(function (ok, ko) {
      const r = indexedDB.open(NOM_BASE, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(MAGASIN, { keyPath: 'id' }); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { ko(r.error); };
    });
    return promesseBase;
  }
  function operation(mode, action) {
    return base().then(function (db) {
      return new Promise(function (ok, ko) {
        const t = db.transaction(MAGASIN, mode);
        const req = action(t.objectStore(MAGASIN));
        t.oncomplete = function () { ok(req ? req.result : undefined); };
        t.onerror = t.onabort = function () { ko(t.error); };
      });
    });
  }

  api.lire = function (id) { return operation('readonly', function (s) { return s.get(id); }); };
  api.ecrire = function (rec) { return operation('readwrite', function (s) { return s.put(rec); }); };
  api.supprimer = function (id) { return operation('readwrite', function (s) { return s.delete(id); }); };
  api.supprimerPlusieurs = function (ids) {
    (ids || []).forEach(function (id) { api.supprimer(id).catch(function () {}); });
  };

  /* ---------- Réduction et enregistrement d'une photo ---------- */

  function reduire(fichier) {
    return new Promise(function (ok, ko) {
      function dessiner(source, w, h) {
        const k = Math.min(1, TAILLE_MAX / Math.max(w, h));
        const c = document.createElement('canvas');
        c.width = Math.round(w * k);
        c.height = Math.round(h * k);
        c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
        c.toBlob(function (b) { b ? ok(b) : ko(new Error('conversion impossible')); }, 'image/jpeg', QUALITE);
      }
      function viaImage() {
        const url = URL.createObjectURL(fichier);
        const img = new Image();
        img.onload = function () { dessiner(img, img.naturalWidth, img.naturalHeight); URL.revokeObjectURL(url); };
        img.onerror = function () { URL.revokeObjectURL(url); ko(new Error('image illisible')); };
        img.src = url;
      }
      if (window.createImageBitmap) {
        createImageBitmap(fichier).then(function (bm) {
          dessiner(bm, bm.width, bm.height);
          if (bm.close) bm.close();
        }).catch(viaImage);
      } else {
        viaImage();
      }
    });
  }

  // Enregistre n'importe quel fichier (document, audio) sans le réduire
  api.ajouterBlob = function (blob, extra) {
    const rec = Object.assign({ id: nouvelId(), blob: blob, libelle: '', creeLe: new Date().toISOString() }, extra || {});
    return api.ecrire(rec).then(function () { return rec.id; });
  };
  // Pour la sauvegarde : tout lire / tout vider
  api.tout = function () { return operation('readonly', function (s) { return s.getAll(); }); };
  api.vider = function () { return operation('readwrite', function (s) { return s.clear(); }); };

  api.ajouter = function (fichier) {
    return reduire(fichier).then(function (blob) {
      const rec = { id: nouvelId(), blob: blob, libelle: '', creeLe: new Date().toISOString() };
      return api.ecrire(rec).then(function () { return rec.id; });
    });
  };

  /* ---------- Affichage ---------- */

  function lien(rec) {
    const u = URL.createObjectURL(rec.blob);
    urls.push(u);
    return u;
  }
  api.liberer = function () {
    urls.forEach(function (u) { URL.revokeObjectURL(u); });
    urls = [];
  };

  // Visionneuse plein écran. options : { editable, onLibelle(libelle), onSupprimer() }
  function visionneuse(id, options) {
    api.lire(id).then(function (rec) {
      if (!rec) return;
      const v = document.createElement('div');
      v.className = 'visionneuse';
      const u = URL.createObjectURL(rec.blob);
      v.innerHTML =
        '<div class="visionneuse__barre">' +
        (options.editable
          ? '<select class="visionneuse__lib" aria-label="Libellé">' + LIBELLES.map(function (l) {
              return '<option value="' + l + '"' + (l === rec.libelle ? ' selected' : '') + '>' + (l || 'Sans libellé') + '</option>';
            }).join('') + '</select>' +
            '<button class="btn btn--petit btn--danger" data-v="suppr">Supprimer</button>'
          : '') +
        '<button class="btn btn--petit btn--sec visionneuse__ferme" data-v="ferme">Fermer</button></div>' +
        '<img alt="Photo" src="' + u + '">';
      document.body.appendChild(v);
      function fermer() { URL.revokeObjectURL(u); v.remove(); }
      v.addEventListener('click', function (ev) {
        const b = ev.target.closest('[data-v]');
        if (!b) return;
        if (b.dataset.v === 'ferme') fermer();
        if (b.dataset.v === 'suppr') {
          if (!confirm('Supprimer cette photo ?')) return;
          api.supprimer(id).then(function () { fermer(); options.onSupprimer(); });
        }
      });
      const sel = v.querySelector('.visionneuse__lib');
      if (sel) {
        sel.addEventListener('change', function () {
          rec.libelle = sel.value;
          api.ecrire(rec).then(function () { options.onLibelle(rec.libelle); });
        });
      }
    });
  }
  api.agrandir = function (id) { visionneuse(id, { editable: false }); };

  /* ---------- Bloc « photos » d'un problème ---------- */

  api.html = function () {
    return '<div class="photos-bloc"><div class="photos__vignettes"></div>' +
      '<div class="ligne-btn">' +
      '<button type="button" class="btn btn--petit btn--sec" data-photo="cam">📷 Photo</button>' +
      '<button type="button" class="btn btn--petit btn--sec" data-photo="gal">🖼 Galerie</button></div>' +
      '<input type="file" accept="image/*" capture="environment" hidden data-in="cam">' +
      '<input type="file" accept="image/*" multiple hidden data-in="gal"></div>';
  };

  // Branche le bloc affiché dans « zone » sur le problème p.
  // apres() est appelé après chaque changement : c'est à lui d'enregistrer p.
  api.activer = function (zone, p, apres) {
    const bloc = zone.querySelector('.photos-bloc');
    if (!bloc) return;
    if (!p.photos) p.photos = [];

    function vignettes() {
      const z = bloc.querySelector('.photos__vignettes');
      z.innerHTML = '';
      p.photos.forEach(function (id) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'photo';
        b.innerHTML = '<img alt="Photo"><span class="photo__lib"></span>';
        z.appendChild(b);
        api.lire(id).then(function (rec) {
          if (!rec) { b.remove(); return; }
          b.querySelector('img').src = lien(rec);
          b.querySelector('.photo__lib').textContent = rec.libelle || '';
          b.onclick = function () {
            visionneuse(id, {
              editable: true,
              onLibelle: function () { vignettes(); },
              onSupprimer: function () {
                p.photos = p.photos.filter(function (x) { return x !== id; });
                apres();
                vignettes();
              }
            });
          };
        }).catch(function () { b.remove(); });
      });
    }

    function ajouterFichiers(fichiers) {
      if (!fichiers.length) return;
      bloc.classList.add('photos-bloc--attente');
      fichiers.reduce(function (suite, f) {
        return suite.then(function () { return api.ajouter(f); }).then(function (id) { p.photos.push(id); });
      }, Promise.resolve()).then(function () {
        apres();
      }).catch(function (err) {
        alert('Photo non enregistrée : ' + (err && err.message ? err.message : 'erreur'));
      }).then(function () {
        bloc.classList.remove('photos-bloc--attente');
        vignettes();
      });
    }

    bloc.querySelectorAll('[data-photo]').forEach(function (b) {
      b.onclick = function () { bloc.querySelector('[data-in="' + b.dataset.photo + '"]').click(); };
    });
    bloc.querySelectorAll('[data-in]').forEach(function (inp) {
      inp.onchange = function () {
        const fichiers = Array.prototype.slice.call(inp.files);
        inp.value = '';
        ajouterFichiers(fichiers);
      };
    });
    vignettes();
  };

  /* ---------- Miniatures en lecture seule (synthèse) ---------- */

  api.miniatures = function (p) {
    if (!p.photos || !p.photos.length) return '';
    return '<div class="photos__mini">' + p.photos.map(function (id) {
      return '<img alt="Photo" data-photo-id="' + id + '">';
    }).join('') + '</div>';
  };
  api.remplir = function (conteneur) {
    conteneur.querySelectorAll('img[data-photo-id]').forEach(function (img) {
      const id = img.dataset.photoId;
      api.lire(id).then(function (rec) { if (rec) img.src = lien(rec); });
      img.onclick = function () { api.agrandir(id); };
    });
  };

  return api;
})();

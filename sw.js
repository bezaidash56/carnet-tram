/* Service worker : permet d'utiliser l'appli sans réseau.
   Stratégie : on essaie le réseau d'abord (pour toujours avoir ta dernière version),
   et si pas de réseau, on utilise la copie gardée en mémoire. */
const CACHE = 'carnet-tram-v9';

// Liste de tous les fichiers de l'appli. Quand tu AJOUTES un fichier, ajoute-le ici
// (et change v1 en v2 ci-dessus pour forcer la mise à jour).
const FICHIERS = [
  './', 'index.html', 'manifest.json', 'icone.svg',
  'css/style.css', 'css/matin.css', 'css/recherche.css',
  'js/app.js', 'js/donnees.js', 'js/outils.js', 'js/photos.js', 'js/journal.js', 'js/poste.js', 'js/campagnes.js', 'js/notes.js', 'js/sauvegarde.js',
  'js/pages/accueil.js', 'js/pages/matin.js', 'js/pages/vp.js',
  'js/pages/jour.js', 'js/pages/soir.js', 'js/pages/campagne.js', 'js/pages/calendrier.js', 'js/pages/recherche.js', 'js/pages/ressources.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FICHIERS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (noms) {
      return Promise.all(noms.filter(function (n) { return n !== CACHE; })
                             .map(function (n) { return caches.delete(n); }));
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(function (rep) {
      const copie = rep.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copie); });
      return rep;
    }).catch(function () { return caches.match(e.request); })
  );
});

/* =====================================================
   SAUVEGARDE : export / import de TOUTES les données
   (textes, historique, campagnes, notes… + photos, vocaux
   et documents) dans un seul fichier .json
   ===================================================== */
const Sauvegarde = (function () {

  const FORMAT = 'carnet-tram-sauvegarde';
  const PREFIXE = 'carnetTram.';

  function blobEnUrl(blob) {
    return new Promise(function (ok, ko) {
      const r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { ko(r.error); };
      r.readAsDataURL(blob);
    });
  }
  function fichierEnTexte(f) {
    return new Promise(function (ok, ko) {
      const r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { ko(r.error); };
      r.readAsText(f);
    });
  }

  function derniere() { return localStorage.getItem(PREFIXE + 'derniereSauvegarde') ? JSON.parse(localStorage.getItem(PREFIXE + 'derniereSauvegarde')) : null; }

  // Fabrique le fichier de sauvegarde et le télécharge
  function exporter() {
    return Photos.tout().then(function (recs) {
      const donnees = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.indexOf(PREFIXE) === 0 && k !== PREFIXE + 'derniereSauvegarde') donnees[k] = localStorage.getItem(k);
      }
      const morceaux = ['{"format":"' + FORMAT + '","version":1,"date":"' + new Date().toISOString() + '","donnees":' + JSON.stringify(donnees) + ',"fichiers":['];
      let suite = Promise.resolve();
      recs.forEach(function (rec, i) {
        suite = suite.then(function () { return blobEnUrl(rec.blob); }).then(function (url) {
          const meta = Object.assign({}, rec);
          delete meta.blob;
          meta.data = url;
          morceaux.push((i ? ',' : '') + JSON.stringify(meta));
        });
      });
      return suite.then(function () {
        morceaux.push(']}');
        const blob = new Blob(morceaux, { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'carnet-tram-' + aujourdhui() + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
        Stockage.ecrire('derniereSauvegarde', new Date().toISOString());
        return { fichiers: recs.length, octets: blob.size };
      });
    });
  }

  // Remplace toutes les données par celles du fichier
  function importer(fichier) {
    return fichierEnTexte(fichier).then(function (texte) {
      let sauv;
      try { sauv = JSON.parse(texte); } catch (e) { throw new Error('Ce fichier n’est pas une sauvegarde valide.'); }
      if (!sauv || sauv.format !== FORMAT || !sauv.donnees) throw new Error('Ce fichier n’est pas une sauvegarde du Carnet Tram.');
      const quand = sauv.date ? new Date(sauv.date).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : 'date inconnue';
      if (!confirm('Importer la sauvegarde du ' + quand + ' ?\nToutes les données actuelles de cet appareil seront REMPLACÉES.')) return false;

      const aSupprimer = [];
      for (let i = 0; i < localStorage.length; i++) {
        if (localStorage.key(i).indexOf(PREFIXE) === 0) aSupprimer.push(localStorage.key(i));
      }
      aSupprimer.forEach(function (k) { localStorage.removeItem(k); });
      Object.keys(sauv.donnees).forEach(function (k) { localStorage.setItem(k, sauv.donnees[k]); });

      return Photos.vider().then(function () {
        let suite = Promise.resolve();
        (sauv.fichiers || []).forEach(function (meta) {
          suite = suite.then(function () { return fetch(meta.data); }).then(function (r) { return r.blob(); }).then(function (blob) {
            const rec = Object.assign({}, meta);
            delete rec.data;
            rec.blob = blob;
            return Photos.ecrire(rec);
          });
        });
        return suite;
      }).then(function () { return true; });
    });
  }

  return { exporter: exporter, importer: importer, derniere: derniere };
})();

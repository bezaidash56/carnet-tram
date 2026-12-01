/* =====================================================
   NOTES RAPIDES
   Un bouton 📝 flottant, présent sur toutes les pages :
   texte + enregistrement vocal + photos + rame (facultatif).
   Les notes sont rangées dans l'onglet Ressources.
   note = { id, creeLe, texte, rame, photos: [], audio: id }
   ===================================================== */
const Notes = (function () {

  const api = {};
  let enregistreur = null;      // MediaRecorder en cours
  let flux = null;

  api.liste = function () { return Stockage.lire('notes', []); };
  api.ecrire = function (l) { return Stockage.ecrire('notes', l); };

  api.supprimerDonnees = function (n) {       // photos et audio d'une note
    Photos.supprimerPlusieurs(n.photos);
    if (n.audio) Photos.supprimer(n.audio).catch(function () {});
  };

  function arreterMicro() {
    if (enregistreur && enregistreur.state !== 'inactive') { try { enregistreur.stop(); } catch (e) {} }
    if (flux) { flux.getTracks().forEach(function (t) { t.stop(); }); flux = null; }
    enregistreur = null;
  }

  function optionsRames(valeur) {
    return '<option value="">— aucune —</option>' + RAMES.map(function (r) {
      return '<option value="' + r.numero + '"' + (r.numero === valeur ? ' selected' : '') + '>' + esc(libelleRame(r.numero)) + '</option>';
    }).join('');
  }

  // Bloc « vocal » : enregistrer / réécouter / supprimer. n = la note (n.audio = id du fichier audio)
  function htmlVocal() {
    return '<div class="vocal"><div class="vocal__etat"></div><div class="ligne-btn">' +
      '<button type="button" class="btn btn--petit btn--sec" data-v="rec">🎤 Enregistrer</button>' +
      '<button type="button" class="btn btn--petit btn--sec" data-v="stop" hidden>⏹ Arrêter</button>' +
      '<button type="button" class="btn btn--petit btn--danger" data-v="suppr" hidden>Supprimer le vocal</button></div></div>';
  }

  function activerVocal(pn, n, apres) {
    const zone = pn.querySelector('.vocal');
    const etat = zone.querySelector('.vocal__etat');
    const bRec = zone.querySelector('[data-v="rec"]');
    const bStop = zone.querySelector('[data-v="stop"]');
    const bSuppr = zone.querySelector('[data-v="suppr"]');

    function afficherEtat() {
      etat.innerHTML = '';
      bRec.hidden = !!n.audio;
      bSuppr.hidden = !n.audio;
      if (!n.audio) return;
      Photos.lire(n.audio).then(function (rec) {
        if (!rec) return;
        const a = document.createElement('audio');
        a.controls = true;
        a.src = URL.createObjectURL(rec.blob);
        etat.appendChild(a);
      });
    }

    bRec.onclick = function () {
      if (!navigator.mediaDevices || !window.MediaRecorder) { alert('L’enregistrement vocal n’est pas disponible sur cet appareil ou ce navigateur.'); return; }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
        flux = s;
        const morceaux = [];
        enregistreur = new MediaRecorder(s);
        enregistreur.ondataavailable = function (e) { if (e.data.size) morceaux.push(e.data); };
        enregistreur.onstop = function () {
          const blob = new Blob(morceaux, { type: enregistreur && enregistreur.mimeType ? enregistreur.mimeType : 'audio/webm' });
          arreterMicro();
          Photos.ajouterBlob(blob, { kind: 'audio' }).then(function (id) {
            n.audio = id;
            apres();
            bStop.hidden = true;
            afficherEtat();
          });
        };
        enregistreur.start();
        bRec.hidden = true; bStop.hidden = false;
        etat.innerHTML = '<span class="vocal__rec">● Enregistrement en cours…</span>';
      }).catch(function () { alert('Micro refusé ou indisponible. Autorise le micro pour ce site dans Chrome.'); });
    };
    bStop.onclick = function () { if (enregistreur) enregistreur.stop(); };
    bSuppr.onclick = function () {
      if (!confirm('Supprimer cet enregistrement ?')) return;
      Photos.supprimer(n.audio).catch(function () {});
      n.audio = '';
      apres();
      afficherEtat();
    };
    afficherEtat();
  }

  /* ---------- Nouvelle note ---------- */

  api.ouvrirNouvelle = function () {
    const n = { id: nouvelId(), creeLe: new Date().toISOString(), texte: '', rame: '', photos: [], audio: '' };
    const html = '<div class="champ"><label for="f-texte">Note</label><textarea id="f-texte" rows="4" placeholder="Ce que tu veux retenir…"></textarea></div>' +
      '<div class="champ"><label for="f-rame">Rame (facultatif)</label><select id="f-rame">' + optionsRames('') + '</select></div>' +
      '<h3>Vocal</h3>' + htmlVocal() + '<h3>Photos</h3>' + Photos.html() +
      '<div class="ligne-btn"><button class="btn" data-act="ok">Enregistrer</button><button class="btn btn--sec" data-act="annuler">Annuler</button></div>';
    Feuille.ouvrir('Note rapide', html, function (pn) {
      Photos.activer(pn, n, function () {});
      activerVocal(pn, n, function () {});
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'annuler') {
          arreterMicro();
          api.supprimerDonnees(n);
          Feuille.fermer();
          return;
        }
        n.texte = pn.querySelector('#f-texte').value.trim();
        n.rame = pn.querySelector('#f-rame').value;
        if (!n.texte && !n.photos.length && !n.audio) { alert('La note est vide.'); return; }
        arreterMicro();
        const l = api.liste();
        l.push(n);
        api.ecrire(l);
        Feuille.fermer();
        if (location.hash === '#ressources') { const p = Pages.ressources; if (p.rafraichir) p.rafraichir(); }
      };
    });
  };

  /* ---------- Modifier une note existante ---------- */

  api.ouvrirNote = function (id, apresChangement) {
    const l = api.liste();
    const n = l.filter(function (x) { return x.id === id; })[0];
    if (!n) { Feuille.fermer(); return; }
    function sauver() { api.ecrire(l); if (apresChangement) apresChangement(); }

    const html = '<p class="feuille__sous">' + esc(new Date(n.creeLe).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })) + '</p>' +
      '<div class="champ"><label for="f-texte">Note</label><textarea id="f-texte" rows="4">' + esc(n.texte) + '</textarea></div>' +
      '<div class="champ"><label for="f-rame">Rame (facultatif)</label><select id="f-rame">' + optionsRames(n.rame) + '</select></div>' +
      '<h3>Vocal</h3>' + htmlVocal() + '<h3>Photos</h3>' + Photos.html() +
      '<h3>Note</h3><button class="btn btn--danger" data-act="suppr">Supprimer la note</button>';
    Feuille.ouvrir('Note', html, function (pn) {
      Photos.activer(pn, n, sauver);
      activerVocal(pn, n, sauver);
      pn.onchange = function (ev) {
        if (ev.target.id === 'f-texte') n.texte = ev.target.value.trim();
        else if (ev.target.id === 'f-rame') n.rame = ev.target.value;
        else return;
        sauver();
      };
      pn.onclick = function (ev) {
        const b = ev.target.closest('[data-act]');
        if (!b || b.dataset.act !== 'suppr') return;
        if (!confirm('Supprimer cette note et ses photos / son vocal ?')) return;
        arreterMicro();
        api.supprimerDonnees(n);
        api.ecrire(l.filter(function (x) { return x.id !== id; }));
        Feuille.fermer();
        if (apresChangement) apresChangement();
      };
    });
  };

  /* ---------- Bouton flottant ---------- */

  api.initialiser = function () {
    const b = document.createElement('button');
    b.className = 'fab';
    b.setAttribute('aria-label', 'Note rapide');
    b.textContent = '📝';
    b.addEventListener('click', api.ouvrirNouvelle);
    document.body.appendChild(b);
  };

  return api;
})();

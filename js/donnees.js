/* =====================================================
   DONNÉES DU PARC ET DU DÉPÔT
   Partagé par toutes les pages. Pour changer une rame ou
   une ligne, c'est ICI et nulle part ailleurs.
   ===================================================== */

// Les 3 types de lignes (la couleur sert de liseré sur les cases du plan)
const LIGNES = {
  L2: { nom: 'L2',    couleur: '#E8731A' },   // Ligne 2 : orange
  L4: { nom: 'L4',    couleur: '#F2C200' },   // Ligne 4 : jaune
  M:  { nom: 'Multi', couleur: '#111111' }    // Multi-lignes : noir
};

// Les 32 rames (la 2057 n'existe pas)
const RAMES = [];
(function () {
  function ajouter(debut, fin, ligne) {
    for (let n = debut; n <= fin; n++) {
      if (n === 2057) continue;
      RAMES.push({ numero: String(n), ligne: ligne });
    }
  }
  ajouter(2031, 2033, 'L4');
  ajouter(2041, 2045, 'L4');
  ajouter(2046, 2049, 'M');
  ajouter(2090, 2090, 'M');
  ajouter(2050, 2064, 'L2');
  ajouter(2093, 2097, 'L2');
  RAMES.sort(function (a, b) { return a.numero < b.numero ? -1 : 1; });
})();

function trouverRame(numero) {
  for (let i = 0; i < RAMES.length; i++) {
    if (RAMES[i].numero === numero) return RAMES[i];
  }
  return null;
}

// Texte affiché dans les listes : « 2042 — L4 »
function libelleRame(numero) {
  const r = trouverRame(numero);
  return r ? r.numero + ' — ' + LIGNES[r.ligne].nom : numero;
}

// Tous les emplacements du dépôt (cle = identifiant interne, label = texte complet,
// court = texte écrit dans la case)
const EMPLACEMENTS = [];
(function () {
  for (let v = 1; v <= 6; v++) {
    for (let p = 1; p <= 4; p++) {
      EMPLACEMENTS.push({ cle: 'R' + v + '-' + p, label: 'Remisage R' + v + ', place ' + p, court: String(p) });
    }
  }
  ['A1', 'A2', 'A3', 'A4'].forEach(function (a) {
    EMPLACEMENTS.push({ cle: a, label: 'Atelier ' + a, court: a });
  });
  EMPLACEMENTS.push({ cle: 'G1', label: 'Garage 1', court: 'G1' });
  EMPLACEMENTS.push({ cle: 'G2', label: 'Garage 2', court: 'G2' });
  EMPLACEMENTS.push({ cle: 'STATION', label: 'Station', court: 'Station' });
  EMPLACEMENTS.push({ cle: 'LAVAGE', label: 'Lavage', court: 'Lavage' });
  EMPLACEMENTS.push({ cle: 'QUAI-A', label: 'Quai A', court: 'Quai A' });
  EMPLACEMENTS.push({ cle: 'P1', label: 'Passage 1', court: 'Pass. 1' });
  EMPLACEMENTS.push({ cle: 'P2', label: 'Passage 2', court: 'Pass. 2' });
})();

function infoEmplacement(cle) {
  for (let i = 0; i < EMPLACEMENTS.length; i++) {
    if (EMPLACEMENTS[i].cle === cle) return EMPLACEMENTS[i];
  }
  return { cle: cle, label: 'Hors dépôt', court: 'Hors dépôt' };
}

// Qui a signalé le problème (« Divers » remplace les anciens « DI » et « Autre »)
const SOURCES = ['Jockey', 'PCC', 'Conducteur', 'Situ', 'Divers'];
function normaliserSource(s) {
  return SOURCES.indexOf(s) >= 0 ? s : 'Divers';
}

// Systèmes concernés (facultatif sur chaque problème, sert à repérer les pannes qui reviennent)
const SYSTEMES = ['Portes', 'Freins', 'Traction', 'Pantographe', 'Climatisation', 'Éclairage', 'Carrosserie', 'Autre'];

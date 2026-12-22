// Couleur (teinte) de chaque carte module : distribuée selon l'ordre des clés "professorId|module".
// Même liste de cartes = mêmes couleurs sur tous les navigateurs, sans localStorage ni base de données.

// Vert, bleu, violet et leurs nuances, ordonnés pour que deux cartes voisines changent de famille
export const CARD_HUES = [
  145, 212, 266, // vert, bleu, violet
  170, 198, 245, // turquoise, bleu ciel, indigo
  158, 226, 256, // nuances intermédiaires
];

const normalize = (key) => key.normalize('NFC').trim().toLowerCase();

// keys : ["professorId|module", ...] -> { "professorId|module": teinte }
export const assignCardHues = (keys) => {
  const sorted = [...new Set(keys)].sort((a, b) =>
    normalize(a).localeCompare(normalize(b), 'fr', { numeric: true })
  );

  return Object.fromEntries(
    sorted.map((key, index) => [key, CARD_HUES[index % CARD_HUES.length]])
  );
};

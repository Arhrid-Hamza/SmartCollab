// Couleur (teinte) de chaque carte module : tirée au hasard UNE SEULE FOIS, puis mémorisée dans le navigateur.
// Tant que la carte existe, elle garde sa couleur (rechargement, déconnexion, retour sur la page...).
const STORAGE_KEY = 'emsi.moduleCardHues.v1';

// Teintes HSL choisies pour bien rendre en "verre" : émeraude, ciel, violet, rose, orange, ambre, turquoise, indigo, rouge, lime
export const CARD_HUES = [152, 200, 262, 330, 22, 46, 176, 226, 350, 100];

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
};

const write = (map) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* stockage indisponible : la couleur sera simplement retirée au hasard la prochaine fois */
  }
};

// keys : ["professorId|module", ...] -> { "professorId|module": teinte }
// Les nouvelles cartes reçoivent d'abord une teinte pas encore utilisée par les autres cartes.
export const assignCardHues = (keys) => {
  const stored = read();
  const used = new Set(keys.map((k) => stored[k]).filter((h) => h !== undefined));
  const result = {};
  let changed = false;

  keys.forEach((key) => {
    let hue = stored[key];
    if (hue === undefined) {
      const free = CARD_HUES.filter((h) => !used.has(h));
      const pool = free.length ? free : CARD_HUES;
      hue = pool[Math.floor(Math.random() * pool.length)];
      stored[key] = hue;
      used.add(hue);
      changed = true;
    }
    result[key] = hue;
  });

  if (changed) write(stored);
  return result;
};

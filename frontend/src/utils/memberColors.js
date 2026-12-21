// Couleur fixe d'un étudiant, calculée depuis son identifiant : la même dans l'avancement et dans le chat, sur tous les navigateurs.
export const colorFor = (id) => {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${(h * 137.508) % 360} 72% 62%)`;
};

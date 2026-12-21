/** Référentiel complet EMSI (utilisé dans tous les selects Niveau / Filière / Groupe). */
export const ALL_NIVEAUX = ['1ère année', '2ème année', '3ème année', '4ème année', '5ème année'];

export const ALL_FILIERES = [
  'Ingénierie Informatique et Réseaux (IIR)',
  'Ingénierie des Automatismes et Informatique Industrielle (IAII)',
  'Génie Électrique et Systèmes Intelligents (GESI)',
  'Génie Industriel (GI)',
  'Génie Civil, Bâtiments et Travaux Publics (GCBTP)',
  'Génie Financier et Audit (GFA)',
  'Ingénierie Financière et Audit (IFA)',
];

export const DEFAULT_GROUPES_BY_NIVEAU = {
  '1ère année': ['1AP G1', '1AP G2', '1AP G3', '1AP G4'],
  '2ème année': ['2AP G1', '2AP G2', '2AP G3', '2AP G4'],
  '3ème année': ['3IIR G1', '3IIR G2', '3IIR G3', '3GI G1'],
  '4ème année': ['4IIR G1', '4IIR G2', '4IIR G3', '4GI G1'],
  '5ème année': ['5DSIO G1', '5DSIO G2', '5IIR G1', '5IIR G2'],
};

export const ALL_GROUPES = Object.values(DEFAULT_GROUPES_BY_NIVEAU).flat();

/** Normalisation tolérante aux accents, à la casse et aux espaces multiples. */
export const norm = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/\s+/g, ' ')
  .trim();

export const hasActiveAcademicFilter = (filter) => Boolean(filter?.niveau || filter?.filiere || filter?.groupe);

export const uniqueSorted = (values) => {
  const map = new Map();
  (values || []).forEach((raw) => {
    const label = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!label) return;
    const key = norm(label);
    if (!map.has(key)) map.set(key, label);
  });
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
};

export const matchesAcademicValue = (actual, selected) => {
  if (!selected) return true;
  if (!actual) return false;
  return norm(actual) === norm(selected);
};

export const studentMatchesAcademic = (student, filter) => {
  if (!hasActiveAcademicFilter(filter)) return true;
  return matchesAcademicValue(student?.niveau, filter.niveau)
    && matchesAcademicValue(student?.filiere, filter.filiere)
    && matchesAcademicValue(student?.groupe, filter.groupe);
};

export const teamAcademicTags = (team, studentsById = {}) => {
  const niveaux = [];
  const filieres = [];
  const groupes = [];
  if (team?.niveau) niveaux.push(team.niveau);
  if (team?.groupe) groupes.push(team.groupe);
  (team?.memberIds || []).forEach((id) => {
    const s = studentsById[id];
    if (!s) return;
    if (s.niveau) niveaux.push(s.niveau);
    if (s.filiere) filieres.push(s.filiere);
    if (s.groupe) groupes.push(s.groupe);
  });
  return {
    niveaux: uniqueSorted(niveaux),
    filieres: uniqueSorted(filieres),
    groupes: uniqueSorted(groupes),
  };
};

export const teamMatchesAcademic = (team, filter, studentsById = {}) => {
  if (!hasActiveAcademicFilter(filter)) return true;
  const tags = teamAcademicTags(team, studentsById);
  const okNiveau = !filter.niveau || tags.niveaux.some((v) => norm(v) === norm(filter.niveau));
  const okFiliere = !filter.filiere || tags.filieres.some((v) => norm(v) === norm(filter.filiere));
  const okGroupe = !filter.groupe || tags.groupes.some((v) => norm(v) === norm(filter.groupe));
  return okNiveau && okFiliere && okGroupe;
};

export const projectAcademicTags = (project, teams = [], studentsById = {}) => {
  const niveaux = [];
  const filieres = [];
  const groupes = [];
  if (project?.targetNiveau) niveaux.push(project.targetNiveau);
  if (project?.targetFiliere) filieres.push(project.targetFiliere);
  if (project?.targetGroupe) groupes.push(project.targetGroupe);
  teams.forEach((team) => {
    const t = teamAcademicTags(team, studentsById);
    niveaux.push(...t.niveaux);
    filieres.push(...t.filieres);
    groupes.push(...t.groupes);
  });
  return {
    niveaux: uniqueSorted(niveaux),
    filieres: uniqueSorted(filieres),
    groupes: uniqueSorted(groupes),
  };
};

export const projectMatchesAcademic = (project, teams = [], filter, studentsById = {}) => {
  if (!hasActiveAcademicFilter(filter)) return true;
  // Un projet correspond si son public cible correspond OU si l'une de ses équipes correspond
  const hasTarget = Boolean(project?.targetNiveau || project?.targetFiliere || project?.targetGroupe);
  if (hasTarget) {
    const targetOk = matchesAcademicValue(project.targetNiveau, filter.niveau)
      && matchesAcademicValue(project.targetFiliere, filter.filiere)
      && matchesAcademicValue(project.targetGroupe, filter.groupe);
    if (targetOk) return true;
  }
  return teams.some((team) => teamMatchesAcademic(team, filter, studentsById));
};

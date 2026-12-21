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

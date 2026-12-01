import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, GraduationCap, Plus, Users, X } from 'lucide-react';
import api from '../api/client';
import { BACKEND_CAMPUS } from './AdminCampusPanel';
import { NIVEAUX, cleanFree, inputClass, FORM_GREEN as GREEN } from './AdminStudentForm';

const MAX_GROUPE_LENGTH = 50;
const MAX_MATIERE_LENGTH = 100;

const DEFAULT_GROUPES_BY_NIVEAU = {
  '1ère année': ['1AP G1', '1AP G2', '1AP G3', '1AP G4'],
  '2ème année': ['2AP G1', '2AP G2', '2AP G3', '2AP G4'],
  '3ème année': ['3IIR G1', '3IIR G2', '3IIR G3', '3GI G1'],
  '4ème année': ['4IIR G1', '4IIR G2', '4IIR G3', '4GI G1'],
  '5ème année': ['5DSIO G1', '5DSIO G2', '5IIR G1', '5IIR G2'],
};

const DEFAULT_MATIERES_BY_NIVEAU = {
  '1ère année': [
    'Algorithmique & C',
    'Mathématiques Appliquées',
    'Architecture des Ordinateurs',
    "Systèmes d'Exploitation",
    'Développement Web',
  ],
  '2ème année': [
    'Structures de Données',
    'POO (Java / C++)',
    'Bases de Données SQL',
    'Réseaux Informatiques',
    'Probabilités & Statistiques',
  ],
  '3ème année': [
    'Java & Spring Boot',
    'Python & Data Science',
    'Génie Logiciel & UML',
    'Réseaux & Sécurité',
    'Développement Web Full-Stack',
  ],
  '4ème année': [
    'Frameworks JEE & Microservices',
    'React & Frontend Moderne',
    'Machine Learning & IA',
    'Cloud Computing & DevOps',
    'Sécurité Informatique',
  ],
  '5ème année': [
    'Architecture Microservices & Cloud',
    'Deep Learning & IA',
    'Cybersécurité Avancée',
    'DevSecOps & CI/CD',
    'Management de Projets & PFE',
  ],
};

const FALLBACK_MATIERES = [
  'Frameworks JEE et Architecture Micro-service',
  'Génie Logiciel',
  'Bases de Données',
  'Intelligence Artificielle',
  'Réseaux & Systèmes',
];

const addItems = (raw, current, maxLen, maxTotal = 30) => {
  const next = [...current];
  for (const part of String(raw || '').split(',')) {
    const item = part.trim().replace(/\s+/g, ' ').slice(0, maxLen);
    if (!item) continue;
    if (next.length >= maxTotal) break;
    if (next.some((x) => x.toLowerCase() === item.toLowerCase())) continue;
    next.push(item);
  }
  return next;
};

const toggleItem = (list, value) => {
  const exists = list.some((x) => x.toLowerCase() === value.toLowerCase());
  return exists ? list.filter((x) => x.toLowerCase() !== value.toLowerCase()) : [...list, value];
};

/** Finalise les saisies non validées (Entrée / Ajouter) et valide les affectations par niveau. */
export const finalizeAssignments = (assignments) => {
  const cleaned = (assignments || []).map((a) => ({
    niveau: a.niveau.trim(),
    groupes: addItems(a.groupeInput || '', a.groupes || [], MAX_GROUPE_LENGTH, 50),
    matieres: addItems(a.matiereInput || '', a.matieres || [], MAX_MATIERE_LENGTH, 30),
  }));

  if (cleaned.length === 0) {
    return { error: 'Sélectionnez au moins un niveau.' };
  }
  for (const a of cleaned) {
    if (a.groupes.length === 0) {
      return { error: `Sélectionnez ou ajoutez au moins un groupe pour ${a.niveau}.` };
    }
    if (a.matieres.length === 0) {
      return { error: `Sélectionnez ou ajoutez au moins une matière pour ${a.niveau}.` };
    }
  }
  const allGroupes = [...new Set(cleaned.flatMap((a) => a.groupes))];
  if (allGroupes.length > 50) {
    return { error: 'Maximum 50 groupes au total par professeur.' };
  }
  const matiereSummary = [...new Set(cleaned.flatMap((a) => a.matieres))].join(', ');
  return {
    enseignements: cleaned,
    groupes: allGroupes,
    matiereSummary,
  };
};

/** Construit l'état initial depuis un objet professeur existant (pour l'édition). */
export const initialAssignmentsFromProfessor = (prof) => {
  if (Array.isArray(prof?.enseignements) && prof.enseignements.length > 0) {
    return prof.enseignements.map((e) => ({
      niveau: e.niveau,
      groupes: [...(e.groupes || [])],
      matieres: [...(e.matieres || [])],
      groupeInput: '',
      matiereInput: '',
    }));
  }
  // Rétrocompatibilité si l'ancien prof n'a que matiere + groupes
  const groupes = [...(prof?.groupes || [])];
  const matieres = prof?.matiere
    ? prof.matiere
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean)
    : [];
  if (groupes.length || matieres.length) {
    return [
      {
        niveau: '5ème année',
        groupes,
        matieres,
        groupeInput: '',
        matiereInput: '',
      },
    ];
  }
  return [];
};

/**
 * Sélecteur multi-niveaux pour un professeur :
 * 1) Sélectionner / ajouter plusieurs niveaux (1ère..5ème année ou personnalisé)
 * 2) Pour chaque niveau, sélectionner / ajouter plusieurs groupes et plusieurs matières
 */
export const ProfessorTeachingSelector = ({ assignments = [], onChange, campusId }) => {
  const [customNiveau, setCustomNiveau] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState([]);

  useEffect(() => {
    let alive = true;
    api
      .get('/admin/users')
      .then((res) => alive && setDirectoryUsers(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const campusCode = BACKEND_CAMPUS[campusId] || campusId;

  const allNiveaux = useMemo(() => {
    const custom = assignments.map((a) => a.niveau).filter((n) => !NIVEAUX.includes(n));
    return [...NIVEAUX, ...custom];
  }, [assignments]);

  const isSelected = (niveau) => assignments.some((a) => a.niveau.toLowerCase() === niveau.toLowerCase());

  const toggleNiveau = (niveau) => {
    if (isSelected(niveau)) {
      onChange(assignments.filter((a) => a.niveau.toLowerCase() !== niveau.toLowerCase()));
    } else {
      onChange([...assignments, { niveau, groupes: [], matieres: [], groupeInput: '', matiereInput: '' }]);
    }
  };

  const addCustomNiveau = () => {
    const n = customNiveau.trim().replace(/\s+/g, ' ').slice(0, 50);
    if (!n) return;
    if (!isSelected(n)) {
      onChange([...assignments, { niveau: n, groupes: [], matieres: [], groupeInput: '', matiereInput: '' }]);
    }
    setCustomNiveau('');
  };

  const updateAssignment = (niveau, patch) => {
    onChange(assignments.map((a) => (a.niveau === niveau ? { ...a, ...patch } : a)));
  };

  const suggestedGroupesFor = (niveau) => {
    const fromStudents = directoryUsers
      .filter((u) => u.role === 'STUDENT' && u.niveau === niveau && (!campusCode || u.campus === campusCode) && u.groupe)
      .map((u) => u.groupe.trim());
    const defaults = DEFAULT_GROUPES_BY_NIVEAU[niveau] || [`${niveau} G1`, `${niveau} G2`, `${niveau} G3`];
    const current = assignments.find((a) => a.niveau === niveau)?.groupes || [];
    const merged = [];
    for (const g of [...fromStudents, ...defaults, ...current]) {
      if (g && !merged.some((x) => x.toLowerCase() === g.toLowerCase())) {
        merged.push(g);
      }
    }
    return merged;
  };

  const suggestedMatieresFor = (niveau) => {
    const fromProfs = directoryUsers
      .filter((u) => u.role === 'PROFESSOR')
      .flatMap((u) => {
        const matched = (u.enseignements || []).find((e) => e.niveau === niveau);
        return matched ? matched.matieres || [] : [];
      });
    const defaults = DEFAULT_MATIERES_BY_NIVEAU[niveau] || FALLBACK_MATIERES;
    const current = assignments.find((a) => a.niveau === niveau)?.matieres || [];
    const merged = [];
    for (const m of [...defaults, ...fromProfs, ...current]) {
      if (m && !merged.some((x) => x.toLowerCase() === m.toLowerCase())) {
        merged.push(m);
      }
    }
    return merged;
  };

  return (
    <div className="sm:col-span-2 space-y-4">
      {/* 1. Choix / ajout des niveaux */}
      <div className="form-in rounded-2xl bg-white/55 border border-white/80 p-4 space-y-3" style={{ animationDelay: '0.45s' }}>
        <div>
          <span className="block text-xs font-semibold text-slate-700">
            Niveaux enseignés <span className="text-rose-500">*</span>
            <span className="font-normal text-slate-500"> · sélectionnez un ou plusieurs niveaux</span>
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {allNiveaux.map((n) => {
            const active = isSelected(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleNiveau(n)}
                aria-pressed={active}
                style={active ? { backgroundColor: GREEN, borderColor: GREEN } : undefined}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                  active ? 'text-white shadow-sm scale-[1.02]' : 'bg-white/80 border-white text-slate-700 hover:bg-white hover:text-[#15885a]'
                }`}
              >
                {active ? <Check className="w-3.5 h-3.5" /> : <GraduationCap className="w-3.5 h-3.5 opacity-60" />}
                {n}
              </button>
            );
          })}
        </div>

        <div className="flex gap-2 pt-1">
          <div className="relative flex-1">
            <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={customNiveau}
              onChange={(e) => setCustomNiveau(cleanFree(e.target.value).slice(0, 50))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomNiveau();
                }
              }}
              className={`${inputClass} pl-9`}
              placeholder="Ajouter un autre niveau (ex. Master 1, CP1…)"
              autoComplete="off"
            />
          </div>
          <button
            type="button"
            onClick={addCustomNiveau}
            disabled={!customNiveau.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs sm:text-sm font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            style={{ backgroundColor: GREEN }}
          >
            <Plus className="w-4 h-4" />
            Ajouter niveau
          </button>
        </div>
      </div>

      {/* 2. Pour chaque niveau sélectionné : groupes & matières */}
      {assignments.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-white/80 bg-white/35 px-4 py-5 text-center text-xs text-slate-600">
          Sélectionnez au moins un niveau ci-dessus pour choisir ses groupes et matières.
        </div>
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => {
            const suggestedGroupes = suggestedGroupesFor(a.niveau);
            const suggestedMatieres = suggestedMatieresFor(a.niveau);

            const commitGroupe = () => {
              if (!a.groupeInput?.trim()) return;
              updateAssignment(a.niveau, {
                groupes: addItems(a.groupeInput, a.groupes, MAX_GROUPE_LENGTH, 50),
                groupeInput: '',
              });
            };

            const commitMatiere = () => {
              if (!a.matiereInput?.trim()) return;
              updateAssignment(a.niveau, {
                matieres: addItems(a.matiereInput, a.matieres, MAX_MATIERE_LENGTH, 30),
                matiereInput: '',
              });
            };

            return (
              <div key={a.niveau} className="rounded-2xl bg-white/65 border border-white/90 shadow-sm p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-emerald-900/10">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: GREEN }}
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      {a.niveau}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      {a.groupes.length} groupe{a.groupes.length > 1 ? 's' : ''} · {a.matieres.length} matière{a.matieres.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleNiveau(a.niveau)}
                    aria-label={`Retirer le niveau ${a.niveau}`}
                    className="inline-flex items-center justify-center w-7 h-7 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Groupes de ce niveau */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-600">
                    Groupes ({a.niveau}) <span className="text-rose-500">*</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedGroupes.map((g) => {
                      const active = a.groupes.some((x) => x.toLowerCase() === g.toLowerCase());
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => updateAssignment(a.niveau, { groupes: toggleItem(a.groupes, g) })}
                          style={active ? { backgroundColor: `${GREEN}18`, color: GREEN, borderColor: `${GREEN}66` } : undefined}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                            active ? 'shadow-xs' : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-[#15885a]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {g}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={a.groupeInput || ''}
                        onChange={(e) => {
                          const v = cleanFree(e.target.value).slice(0, MAX_GROUPE_LENGTH + 1);
                          if (v.includes(',')) {
                            updateAssignment(a.niveau, {
                              groupes: addItems(v, a.groupes, MAX_GROUPE_LENGTH, 50),
                              groupeInput: '',
                            });
                          } else {
                            updateAssignment(a.niveau, { groupeInput: v });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitGroupe();
                          }
                        }}
                        className={`${inputClass} pl-9`}
                        placeholder={`Ajouter un groupe pour ${a.niveau}…`}
                        autoComplete="off"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={commitGroupe}
                      disabled={!a.groupeInput?.trim()}
                      className="inline-flex items-center gap-1 px-3.5 rounded-xl text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                      style={{ backgroundColor: GREEN }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ajouter
                    </button>
                  </div>
                </div>

                {/* Matières de ce niveau */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-600">
                    Matières ({a.niveau}) <span className="text-rose-500">*</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestedMatieres.map((m) => {
                      const active = a.matieres.some((x) => x.toLowerCase() === m.toLowerCase());
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => updateAssignment(a.niveau, { matieres: toggleItem(a.matieres, m) })}
                          style={active ? { backgroundColor: `${GREEN}18`, color: GREEN, borderColor: `${GREEN}66` } : undefined}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                            active ? 'shadow-xs' : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-[#15885a]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          {m}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <BookOpen className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={a.matiereInput || ''}
                        onChange={(e) => {
                          const v = cleanFree(e.target.value).slice(0, MAX_MATIERE_LENGTH + 1);
                          if (v.includes(',')) {
                            updateAssignment(a.niveau, {
                              matieres: addItems(v, a.matieres, MAX_MATIERE_LENGTH, 30),
                              matiereInput: '',
                            });
                          } else {
                            updateAssignment(a.niveau, { matiereInput: v });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitMatiere();
                          }
                        }}
                        className={`${inputClass} pl-9`}
                        placeholder={`Ajouter une matière pour ${a.niveau}…`}
                        autoComplete="off"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={commitMatiere}
                      disabled={!a.matiereInput?.trim()}
                      className="inline-flex items-center gap-1 px-3.5 rounded-xl text-xs font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                      style={{ backgroundColor: GREEN }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ajouter
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ProfessorTeachingSelector;

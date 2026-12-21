import React from 'react';
import { motion } from 'motion/react';
import { Filter, GraduationCap, Layers, RotateCcw, Users } from 'lucide-react';
import { hasActiveAcademicFilter, norm } from '../utils/academicFilter';

/**
 * Barre de filtrage globale en cascade pour le tableau de bord professeur :
 * Année (niveau) → Filière → Groupe (ex. 5ème année / DSIO / 5DSIO G2) + raccourcis rapides par groupe.
 */
export default function AcademicFilterBar({
  filter,
  onChange,
  niveauOptions = [],
  filiereOptions = [],
  groupeOptions = [],
  counts,
}) {
  const active = hasActiveAcademicFilter(filter);

  const setNiveau = (niveau) => onChange({ niveau, filiere: '', groupe: '' });
  const setFiliere = (filiere) => onChange({ ...filter, filiere, groupe: '' });
  const setGroupe = (groupe) => onChange({ ...filter, groupe });
  const reset = () => onChange({ niveau: '', filiere: '', groupe: '' });

  const selectCls = 'w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-sm font-semibold text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100';

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Filtrer par année, filière et groupe"
      className="mb-6 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`grid h-9 w-9 place-items-center rounded-xl transition ${active ? 'bg-emerald-700 text-white shadow-sm' : 'bg-emerald-50 text-emerald-700'}`}>
            <Filter className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-slate-900">Filtrage rapide par classe</h2>
            <p className="text-xs text-slate-500">Filtrez projets, équipes, étudiants et messagerie en un clic.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {counts && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">{counts.projects} projet{counts.projects > 1 ? 's' : ''}</span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">{counts.teams} équipe{counts.teams > 1 ? 's' : ''}</span>
              <span className="rounded-full bg-teal-50 px-2.5 py-1 text-teal-800">{counts.students} étudiant{counts.students > 1 ? 's' : ''}</span>
            </div>
          )}
          {active && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
            >
              <RotateCcw className="h-3 w-3" /> Réinitialiser
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <GraduationCap className="h-3.5 w-3.5 text-emerald-700" /> Année / Niveau
          </span>
          <select value={filter.niveau} onChange={(e) => setNiveau(e.target.value)} className={selectCls}>
            <option value="">Toutes les années</option>
            {niveauOptions.map((n) => <option key={norm(n)} value={n}>{n}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <Layers className="h-3.5 w-3.5 text-emerald-700" /> Filière
          </span>
          <select value={filter.filiere} onChange={(e) => setFiliere(e.target.value)} className={selectCls}>
            <option value="">Toutes les filières</option>
            {filiereOptions.map((f) => <option key={norm(f)} value={f}>{f}</option>)}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            <Users className="h-3.5 w-3.5 text-emerald-700" /> Groupe
          </span>
          <select value={filter.groupe} onChange={(e) => setGroupe(e.target.value)} className={selectCls}>
            <option value="">Tous les groupes</option>
            {groupeOptions.map((g) => <option key={norm(g)} value={g}>{g}</option>)}
          </select>
        </label>
      </div>

      {/* Raccourcis en 1 clic par groupe (ex. 5DSIO G2) */}
      {groupeOptions.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
          <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Accès direct :</span>
          <button
            type="button"
            onClick={reset}
            className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${!active ? 'bg-emerald-700 text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
          >
            Tous
          </button>
          {groupeOptions.slice(0, 10).map((g) => {
            const on = norm(filter.groupe) === norm(g);
            return (
              <button
                key={norm(g)}
                type="button"
                onClick={() => setGroupe(on ? '' : g)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${on ? 'bg-emerald-700 text-white shadow-sm' : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'}`}
              >
                {g}
              </button>
            );
          })}
        </div>
      )}
    </motion.section>
  );
}

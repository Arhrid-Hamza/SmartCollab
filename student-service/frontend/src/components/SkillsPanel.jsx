import React, { useEffect, useState } from 'react';
import { Sparkles, Check } from 'lucide-react';
import api from '../api/client';

const LEVELS = [1, 2, 3, 4, 5];

// Compétences de l'étudiant : catalogue (GET /skills) + sélection personnelle (GET/PUT /students/me/skills),
// le tout servi par student-service via la gateway.
export const SkillsPanel = () => {
  const [catalog, setCatalog] = useState([]);
  const [levels, setLevels] = useState({}); // skillId -> niveau (1..5), absent = non sélectionnée
  const [state, setState] = useState('loading'); // loading | ready | saving | saved | error

  useEffect(() => {
    let alive = true;
    Promise.all([api.get('/skills'), api.get('/students/me/skills')])
      .then(([all, mine]) => {
        if (!alive) return;
        setCatalog(all.data);
        setLevels(Object.fromEntries(mine.data.map((s) => [s.skillId, s.proficiencyLevel])));
        setState('ready');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, []);

  const setLevel = (skillId, level) => {
    setState('ready');
    setLevels((prev) => {
      const next = { ...prev };
      if (next[skillId] === level) delete next[skillId];
      else next[skillId] = level;
      return next;
    });
  };

  const save = async () => {
    setState('saving');
    try {
      const body = Object.entries(levels).map(([skillId, proficiencyLevel]) => ({ skillId, proficiencyLevel, yearsOfExperience: 0 }));
      await api.put('/students/me/skills', body);
      setState('saved');
    } catch {
      setState('error');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4 md:col-span-2">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-indigo-600" />
          Mes compétences
        </h3>
        <button
          type="button"
          onClick={save}
          disabled={state === 'loading' || state === 'saving'}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
        >
          {state === 'saved' ? <Check className="w-3.5 h-3.5" /> : null}
          {state === 'saving' ? 'Enregistrement…' : state === 'saved' ? 'Enregistré' : 'Enregistrer'}
        </button>
      </div>

      <p className="text-xs text-slate-500">Cliquez sur un niveau (1 = débutant, 5 = expert). Recliquez dessus pour retirer la compétence.</p>

      {state === 'loading' && <p className="text-sm text-slate-500">Chargement…</p>}
      {state === 'error' && <p className="text-sm text-red-600">Le service étudiant est injoignable ou a refusé la requête.</p>}

      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {catalog.map((skill) => (
          <li key={skill.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="font-semibold text-slate-800 text-sm block truncate">{skill.name}</span>
              <span className="text-[10px] uppercase tracking-wide text-slate-500">{skill.category}</span>
            </div>
            <div className="flex gap-1 shrink-0">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevel(skill.id, lvl)}
                  aria-label={`${skill.name} niveau ${lvl}`}
                  className={`w-6 h-6 rounded-md text-[11px] font-semibold border transition-colors ${
                    levels[skill.id] >= lvl ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-300 text-slate-500 hover:border-emerald-400'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

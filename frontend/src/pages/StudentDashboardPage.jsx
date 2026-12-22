import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import api from '../api/client';
import { Navbar } from '../components/StudentNavbar';
import { StudentWelcomeBanner } from '../components/StudentWelcomeBanner';
import { ProfessorModuleCard, CardBackdrop } from '../components/ProfessorModuleCard';
import { assignCardHues } from '../utils/cardColors';

const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const StudentDashboardPage = () => {
  const navigate = useNavigate();
  const [professors, setProfessors] = useState([]);
  const [visits, setVisits] = useState({}); // "professorId|module" -> date ISO
  const [state, setState] = useState('loading'); // loading | ready | error
  const [search, setSearch] = useState('');

  useEffect(() => {
    let alive = true;
    // Professeurs (auth-service) : ceux du campus / niveau / groupe de l'étudiant.
    // Visites (student-service) : facultatif, une panne ici ne doit pas vider la page.
    Promise.all([
      api.get('/users/me/professors'),
      api.get('/students/me/visits').catch(() => ({ data: [] })),
    ])
      .then(([profs, vis]) => {
        if (!alive) return;
        setProfessors(profs.data);
        setVisits(Object.fromEntries(vis.data.map((v) => [`${v.professorId}|${v.module}`, v.lastVisitedAt])));
        setState('ready');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, []);

  // Une carte par (professeur, module)
  const cards = useMemo(
    () => professors.flatMap((p) => p.modules.map((module) => ({ professor: p, module, key: `${p.id}|${module}` }))),
    [professors]
  );

  // Couleur de chaque carte : distribuée sur toute la liste (voir utils/cardColors.js)
  const hues = useMemo(() => assignCardHues(cards.map((c) => c.key)), [cards]);

  const shown = useMemo(() => {
    const q = fold(search.trim());
    if (!q) return cards;
    return cards.filter((c) => fold(`${c.professor.firstName} ${c.professor.lastName} ${c.module}`).includes(q));
  }, [cards, search]);

  const open = (card) => {
    // On note l'ouverture (sans bloquer la navigation), puis on ouvre la page du module
    api.post('/students/me/visits', { professorId: card.professor.id, module: card.module }).catch(() => {});
    navigate(`/modules/${card.professor.id}?module=${encodeURIComponent(card.module)}`, { state: { hue: hues[card.key] } });
  };

  return (
    <div className="relative min-h-screen bg-[#eaf4ee] flex flex-col">
      <CardBackdrop />
      <Navbar search={search} onSearch={setSearch} searchPlaceholder="Rechercher un professeur ou un module…" />

      <main className="relative z-10 flex-1 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
        <StudentWelcomeBanner />

        {state === 'loading' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="min-h-[200px] rounded-[28px] bg-white/70 border-2 border-emerald-100 animate-pulse" />
            ))}
          </div>
        )}

        {state === 'error' && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">
            Impossible de charger vos professeurs. Vérifiez que la gateway et auth-service sont lancés.
          </p>
        )}

        {state === 'ready' && cards.length === 0 && (
          <div className="flex flex-col items-center justify-center text-center gap-3 py-24 text-slate-600">
            <GraduationCap className="w-12 h-12 text-[#15885a]" aria-hidden="true" />
            <p className="font-semibold text-slate-800">Aucun professeur n'est encore affecté à votre niveau, groupe et campus.</p>
            <p className="text-sm">Ils apparaîtront ici dès que l'administration aura renseigné leurs enseignements.</p>
          </div>
        )}

        {state === 'ready' && cards.length > 0 && shown.length === 0 && (
          <p className="text-center text-slate-600 py-16">Aucun résultat pour « {search} ».</p>
        )}

        {state === 'ready' && shown.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {shown.map((c, i) => (
              <ProfessorModuleCard
                key={c.key}
                index={i}
                professor={c.professor}
                module={c.module}
                hue={hues[c.key]}
                lastVisitedAt={visits[c.key]}
                onOpen={() => open(c)}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
};

export default StudentDashboardPage;

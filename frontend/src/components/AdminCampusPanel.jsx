import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GraduationCap,
  BookOpen,
  UserPlus,
  Users,
  MapPin,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  Building2,
} from 'lucide-react';
import oranger from '../assets/campus/oranger.jpg';
import roudani from '../assets/campus/roudani.jpg';
import cfc from '../assets/campus/cfc.jpg';
import maarif from '../assets/campus/maarif.jpg';
import moulayYoussef from '../assets/campus/moulay-youssef.jpg';
import appLogo from '../assets/emsicollab-logo.png';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import CountUp from './CountUp';

export const CAMPUSES = [
  {
    id: 'ORANGER',
    label: 'Les Orangers',
    name: 'EMSI Les Orangers',
    badge: 'Pôle Ingénierie & Réseaux',
    address: "Boulevard d'Anfa & Rue des Orangers, Casablanca",
    established: '1986',
    image: oranger,
  },
  {
    id: 'CFC',
    label: 'CFC',
    name: 'EMSI Casa Finance City',
    badge: 'IA, Data & Fintech',
    address: 'Casa Finance City, Casablanca',
    established: '2020',
    image: cfc,
  },
  {
    id: 'ROUDANI',
    label: 'Roudani',
    name: 'EMSI Roudani',
    badge: 'BTP, Énergie & Industrie',
    address: 'Boulevard Brahim Roudani, Casablanca',
    established: '2004',
    image: roudani,
  },
  {
    id: 'MAARIF',
    label: 'Maârif',
    name: 'EMSI Maârif',
    badge: 'Automatique & Robotique',
    address: 'Quartier Maârif, Casablanca',
    established: '1998',
    image: maarif,
  },
  {
    id: 'MOULAY_YOUSSEF',
    label: 'Moulay Youssef',
    name: 'EMSI Moulay Youssef',
    badge: 'Polytechnique & Logistique',
    address: 'Boulevard Moulay Youssef, Casablanca',
    established: '2012',
    image: moulayYoussef,
  },
];

const GREEN = '#15885a';

// Les ids du sélecteur ne correspondent pas toujours à l'enum Campus du backend (ex. ORANGER -> ORANGERS)
export const BACKEND_CAMPUS = {
  ORANGER: 'ORANGERS',
  CFC: 'CFC',
  ROUDANI: 'ROUDANI',
  MAARIF: 'MAARIF',
  MOULAY_YOUSSEF: 'MOULAY_YOUSSEF',
};

// Petite carte "icône + compteur animé" pour les statistiques du campus
const StatTile = ({ icon: Icon, value, label }) => (
  <div className="flex flex-col items-center justify-center gap-1 rounded-2xl bg-white/55 backdrop-blur-sm border border-white/80 shadow-sm px-2 py-3">
    <span className="inline-flex items-center justify-center w-9 h-9 rounded-full" style={{ backgroundColor: `${GREEN}1f`, color: GREEN }}>
      <Icon className="w-5 h-5" />
    </span>
    <CountUp
      from={0}
      to={value}
      mode="count"
      easing="easeOut"
      format="standard"
      separator=","
      direction="up"
      duration={1}
      delay={0}
      trigger="view"
      replayOnHover
      className="count-up-text leading-none"
      style={{ fontSize: '2.25rem', fontWeight: 700, color: GREEN }}
    />
    <span className="text-xs font-semibold text-slate-600">{label}</span>
  </div>
);

// Cadre unique : carrousel 3D des campus + sélecteur à gauche, boutons d'action à droite
export const AdminCampusPanel = ({ onAddStudent, onAddProfessor, onViewChange, onOpenList, initialCampus }) => {
  // Administrateur de campus : un seul campus (celui de son compte), pas de carrousel ni de sélecteur
  const { user } = useAuth();
  const isCampusAdmin = user?.role === 'CAMPUS_ADMIN';
  const lockedId = isCampusAdmin
    ? Object.keys(BACKEND_CAMPUS).find((k) => BACKEND_CAMPUS[k] === user?.campus) || null
    : null;
  const list = isCampusAdmin ? CAMPUSES.filter((c) => c.id === lockedId) : CAMPUSES;

  const [campusId, setCampusId] = useState(
    lockedId || (list.some((c) => c.id === initialCampus) ? initialCampus : list[0]?.id)
  );
  const [view, setView] = useState('ALL'); // STUDENTS | PROFESSORS | ALL
  const [isPlaying, setIsPlaying] = useState(!isCampusAdmin);
  const timerRef = useRef(null);

  const totalCampuses = list.length;
  const activeIndex = Math.max(0, list.findIndex((c) => c.id === campusId));
  const campus = list[activeIndex] || list[0];

  // Le tableau de bord parent doit connaître tout de suite le campus imposé (listes, formulaires)
  useEffect(() => {
    if (lockedId) onViewChange?.({ view, campus: lockedId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedId]);

  const selectCampus = (nextId) => {
    setCampusId(nextId);
    onViewChange?.({ view, campus: nextId });
  };

  const handleNext = () => {
    const next = list[(activeIndex + 1) % totalCampuses];
    selectCampus(next.id);
  };

  const handlePrev = () => {
    const prev = list[(activeIndex - 1 + totalCampuses) % totalCampuses];
    selectCampus(prev.id);
  };

  // Rotation automatique (4,5s), mise en pause au survol ou manuellement
  useEffect(() => {
    if (!isPlaying || totalCampuses < 2) return undefined;
    timerRef.current = setInterval(() => {
      const next = list[(activeIndex + 1) % totalCampuses];
      setCampusId(next.id);
      onViewChange?.({ view, campus: next.id });
    }, 4500);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, activeIndex, totalCampuses, view]);

  // Nombre d'étudiants / professeurs du campus sélectionné
  const [users, setUsers] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      api
        .get('/admin/users')
        .then((res) => alive && setUsers(Array.isArray(res.data) ? res.data : []))
        .catch(() => {});
    load();
    window.addEventListener('focus', load);
    return () => {
      alive = false;
      window.removeEventListener('focus', load);
    };
  }, []);

  const counts = useMemo(() => {
    const code = BACKEND_CAMPUS[campusId] || campusId;
    const inCampus = users.filter((u) => u.campus === code);
    return {
      students: inCampus.filter((u) => u.role === 'STUDENT').length,
      professors: inCampus.filter((u) => u.role === 'PROFESSOR').length,
    };
  }, [users, campusId]);

  const chooseView = (next) => {
    setView(next);
    onViewChange?.({ view: next, campus: campusId });
    onOpenList?.({ view: next, campus: campusId });
  };

  if (!campus) {
    return (
      <section className="bg-white/40 backdrop-blur-xl rounded-2xl border border-white/70 p-8 text-center text-sm text-slate-700">
        Aucun campus n’est rattaché à votre compte. Contactez l’administrateur général.
      </section>
    );
  }

  const pill =
    'w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full text-sm font-semibold border transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#15885a] cursor-pointer';

  // Dégradé : blanc-vert très clair (Étudiants) -> vert plein (Tous)
  const STEPS = [
    { bg: '#eef7f2', fg: '#0b4a31', bd: '#cfe7da' },
    { bg: '#c9e5d6', fg: '#0b4a31', bd: '#a9d4bf' },
    { bg: '#97cdb1', fg: '#0b4a31', bd: '#7dbd9c' },
    { bg: '#3a9a70', fg: '#ffffff', bd: '#3a9a70' },
    { bg: '#15885a', fg: '#ffffff', bd: '#15885a' },
  ];
  const stepStyle = (i) => ({ '--cb-bg': STEPS[i].bg, '--cb-fg': STEPS[i].fg, '--cb-bd': STEPS[i].bd });

  const viewButton = (id, label, Icon, i) => (
    <button
      type="button"
      onClick={() => chooseView(id)}
      aria-pressed={view === id}
      style={stepStyle(i)}
      className={`cbtn ${pill}`}
    >
      <Icon className="w-4 h-4" />
      {label}
    </button>
  );

  const addButton = (label, onClick, i) => (
    <button type="button" onClick={onClick} style={stepStyle(i)} className={`cbtn ${pill}`}>
      <UserPlus className="w-4 h-4" />
      {label}
    </button>
  );

  return (
    <section className="bg-white/40 backdrop-blur-xl backdrop-saturate-150 rounded-2xl border border-white/70 shadow-[0_8px_32px_rgba(21,136,90,0.18),inset_0_1px_0_rgba(255,255,255,0.8)] p-4 sm:p-6">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5 lg:gap-7">
        {/* Gauche : carrousel 3D rotatif des 5 campus + contrôles + sélecteur */}
        <div className="flex flex-col gap-3 min-w-0">
          {/* Barre d'en-tête et contrôles de rotation */}
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/65 border border-white/80 text-xs font-semibold text-[#0b4a31] shadow-sm">
              <Building2 className="w-3.5 h-3.5 text-[#15885a]" />
              {isCampusAdmin ? `Administrateur du campus ${campus.label}` : `Réseau EMSI Casablanca (${CAMPUSES.length} campus)`}
            </span>

            <div className={`items-center gap-1.5 ${isCampusAdmin ? 'hidden' : 'flex'}`}>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                title={isPlaying ? 'Mettre en pause la rotation' : 'Activer la rotation automatique'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                  isPlaying
                    ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-white/65 border-white/80 text-slate-600 hover:bg-white'
                }`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isPlaying ? 'Rotation active' : 'En pause'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Campus précédent"
                className="p-1.5 rounded-xl border border-white/80 bg-white/65 text-slate-700 hover:bg-white hover:text-[#15885a] transition-colors shadow-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Campus suivant"
                className="p-1.5 rounded-xl border border-white/80 bg-white/65 text-slate-700 hover:bg-white hover:text-[#15885a] transition-colors shadow-sm cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Showcase 3D rotatif */}
          <div
            className="relative h-72 sm:h-84 lg:h-[360px] w-full flex items-center justify-center overflow-hidden py-5 select-none"
            style={{ perspective: '1200px' }}
            onMouseEnter={() => setIsPlaying(false)}
            onMouseLeave={() => setIsPlaying(!isCampusAdmin)}
          >
            {list.map((c, index) => {
              let offset = index - activeIndex;
              if (offset > 2) offset -= totalCampuses;
              if (offset < -2) offset += totalCampuses;

              const isCenter = offset === 0;
              const isLeft = offset === -1;
              const isRight = offset === 1;
              const isFar = Math.abs(offset) >= 2;

              let transform = '';
              let opacity = 0;
              let zIndex = 5;

              if (isCenter) {
                transform = 'translate3d(0, 0, 0) rotateY(0deg) scale(1)';
                opacity = 1;
                zIndex = 30;
              } else if (isLeft) {
                transform = 'translate3d(-44%, 0, -90px) rotateY(18deg) scale(0.84)';
                opacity = 0.72;
                zIndex = 20;
              } else if (isRight) {
                transform = 'translate3d(44%, 0, -90px) rotateY(-18deg) scale(0.84)';
                opacity = 0.72;
                zIndex = 20;
              } else {
                transform =
                  offset < 0
                    ? 'translate3d(-72%, 0, -220px) rotateY(30deg) scale(0.68)'
                    : 'translate3d(72%, 0, -220px) rotateY(-30deg) scale(0.68)';
                opacity = 0;
                zIndex = 5;
              }

              return (
                <div
                  key={c.id}
                  onClick={() => selectCampus(c.id)}
                  style={{
                    transform,
                    opacity,
                    zIndex,
                    transformStyle: 'preserve-3d',
                    pointerEvents: isFar ? 'none' : 'auto',
                    transition: isFar
                      ? 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease'
                      : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease, box-shadow 420ms ease',
                  }}
                  className={`group absolute w-[84%] sm:w-[70%] lg:w-[66%] h-[calc(100%-24px)] rounded-2xl overflow-hidden shadow-xl border ${
                    isCenter
                      ? 'border-[#15885a] ring-4 ring-[#15885a]/25 shadow-[0_18px_38px_-12px_rgba(21,136,90,0.45)] cursor-default'
                      : 'border-white/75 shadow-slate-900/15 hover:opacity-95 cursor-pointer'
                  }`}
                >
                  <div className="relative w-full h-full bg-slate-900">
                    <img
                      src={c.image}
                      alt={c.name}
                      className={`w-full h-full object-cover transition-transform duration-700 ease-out ${
                        isCenter ? 'group-hover:scale-105' : ''
                      }`}
                      draggable="false"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />

                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-[#15885a] text-[11px] font-bold shadow">
                        <Building2 className="w-3 h-3" />
                        EMSI {c.label}
                      </span>
                      <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-black/40 backdrop-blur-md text-white/90 text-[10px] font-semibold border border-white/20">
                        Fondé en {c.established}
                      </span>
                    </div>

                    <div className="hidden sm:block absolute top-3 right-3">
                      <span className="px-2.5 py-1 rounded-full bg-[#15885a] text-white text-[10px] font-bold shadow">
                        {c.badge}
                      </span>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 text-white">
                      <h3 className="text-base sm:text-lg font-bold leading-tight drop-shadow-sm">{c.name}</h3>
                      <p className="text-[11px] text-white/80 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span className="truncate">{c.address}</span>
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pilules rapides de sélection des campus (masquées pour un admin de campus) */}
          <div className={`items-center justify-center flex-wrap gap-1.5 ${isCampusAdmin ? 'hidden' : 'flex'}`}>
            {list.map((c) => {
              const active = c.id === campusId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCampus(c.id)}
                  style={active ? { backgroundColor: GREEN, borderColor: GREEN } : undefined}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    active
                      ? 'text-white shadow-sm scale-105'
                      : 'bg-white/60 border-white/80 text-slate-600 hover:bg-white hover:text-[#15885a]'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <label className={isCampusAdmin ? 'hidden' : 'block'}>
            <span className="block text-xs font-semibold text-slate-600 mb-1">Sélectionner un campus</span>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={campusId}
                onChange={(e) => selectCampus(e.target.value)}
                className="w-full appearance-none pl-9 pr-10 py-2.5 text-sm font-medium text-slate-800 bg-white/55 backdrop-blur-sm border border-white/80 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-[#15885a] focus:border-[#15885a] cursor-pointer"
              >
                {list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </label>
        </div>

        {/* Droite : boutons */}
        <div className="flex flex-col justify-center gap-3">
          <img
            src={appLogo}
            alt="EMSICollab"
            className="h-24 w-auto mx-auto mb-1 select-none"
            draggable="false"
          />
          <div className="cbtn-group flex flex-col gap-3">
            {viewButton('STUDENTS', 'Étudiants', GraduationCap, 0)}
            {viewButton('PROFESSORS', 'Professeurs', BookOpen, 1)}
            {addButton('Ajouter un étudiant', () => onAddStudent?.({ campus: campusId }), 2)}
            {addButton('Ajouter un professeur', () => onAddProfessor?.({ campus: campusId }), 3)}
            {viewButton('ALL', 'Tous', Users, 4)}
          </div>

          {/* Compteurs du campus sélectionné */}
          <div className="grid grid-cols-2 gap-3 mt-1">
            <StatTile icon={GraduationCap} value={counts.students} label="Étudiants" />
            <StatTile icon={BookOpen} value={counts.professors} label="Professeurs" />
          </div>
        </div>
      </div>
    </section>
  );
};

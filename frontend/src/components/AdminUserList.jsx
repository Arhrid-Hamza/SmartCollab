import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { GraduationCap, BookOpen, Users, MapPin, SearchX, BarChart3, Table2, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import { CAMPUSES, BACKEND_CAMPUS } from './AdminCampusPanel';
import { StudentStats, ProfessorStats } from './StudentStats';
import { AdminUserTable } from './AdminUserTable';
import { StudentCardGrid, StudentResultList, BackToListButton } from './StudentCard';
import { StudentCardSkeleton } from './StudentCardSkeleton';
import { AdminStudentEditForm } from './AdminStudentEditForm';
import { AdminBulkEditForm } from './AdminBulkEditForm';
import { AdminProfessorEditForm } from './AdminProfessorEditForm';
import { AdminProfessorBulkEditForm } from './AdminProfessorBulkEditForm';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import { AdminCampusAdminsPanel } from './AdminCampusAdminsPanel';
import { useCampusScope, ADMIN_ROLES } from './useCampusScope';
import CountUp from './CountUp';

const GREEN = '#15885a';

const VIEWS = {
  STUDENTS: { title: 'Étudiants', none: 'Aucun étudiant', role: 'STUDENT', icon: GraduationCap },
  PROFESSORS: { title: 'Professeurs', none: 'Aucun professeur', role: 'PROFESSOR', icon: BookOpen },
  ALL: { title: 'Tous les utilisateurs', none: 'Aucun utilisateur', role: null, icon: Users },
};

// Aucun résultat pour la recherche saisie
const NoResult = ({ label, query }) => (
  <div
    role="status"
    aria-live="polite"
    className="admin-form-in mx-auto max-w-md bg-white/40 backdrop-blur-xl backdrop-saturate-150 rounded-2xl border border-white/70 shadow-[0_8px_32px_rgba(21,136,90,0.18),inset_0_1px_0_rgba(255,255,255,0.8)] p-8 text-center"
  >
    <span
      className="success-pop inline-flex items-center justify-center w-16 h-16 rounded-full"
      style={{ backgroundColor: `${GREEN}1f`, color: GREEN }}
    >
      <SearchX className="w-8 h-8" />
    </span>
    <h3 className="mt-4 text-lg font-bold text-slate-800">{label} avec ces caractéristiques</h3>
    <p className="mt-1 text-sm text-slate-500 truncate">« {query.trim()} »</p>
  </div>
);

// Liste simple des utilisateurs d'un campus (étudiants / professeurs / tous)
export const AdminUserList = ({ view = 'STUDENTS', campus: campusProp = 'ORANGER', search = '', searching = false }) => {
  // Admin de campus : le campus est imposé par son compte ; super admin : onglet "Administrateurs" dans "Tous"
  const { isCampusAdmin, isSuperAdmin, lockedCampusId } = useCampusScope();
  const campus = lockedCampusId || campusProp;
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  // Étudiant choisi dans la liste de résultats (affiche sa carte)
  const [selected, setSelected] = useState(null);
  // Étudiant en cours de modification (page formulaire)
  const [editing, setEditing] = useState(null);
  // Étudiant dont la suppression est en cours de confirmation
  const [deleting, setDeleting] = useState(null);
  // Modification groupée : mode sélection, étudiants cochés, page de modification
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkEditing, setBulkEditing] = useState(null);
  // Onglet actif pour Étudiants / Professeurs : 'STATS' (statistiques) ou 'TABLE' (tableau complet)
  const [displayMode, setDisplayMode] = useState(view === 'PROFESSORS' ? 'TABLE' : 'STATS');
  // Pour la vue "Tous" : affiche tous les campus par défaut, avec possibilité de filtrer sur le campus sélectionné ou par rôle
  const [allCampuses, setAllCampuses] = useState(!isCampusAdmin);
  const [roleFilter, setRoleFilter] = useState('ALL'); // ALL | STUDENT | PROFESSOR | ADMIN (super admin : administrateurs de campus)
  useEffect(() => {
    setDisplayMode(view === 'PROFESSORS' ? 'TABLE' : 'STATS');
    setAllCampuses(!isCampusAdmin);
    setRoleFilter('ALL');
  }, [view, isCampusAdmin]);
  const showAdmins = view === 'ALL' && isSuperAdmin && roleFilter === 'ADMIN';
  const config = VIEWS[view] || VIEWS.STUDENTS;
  const Icon = config.icon;
  const isProf = view === 'PROFESSORS';
  const isPeople = view === 'STUDENTS' || isProf; // même parcours (recherche, carte, modification, suppression)
  const campusLabel = CAMPUSES.find((c) => c.id === campus)?.label || campus;

  useEffect(() => {
    let alive = true;
    api
      .get('/admin/users')
      .then((res) => alive && setUsers(Array.isArray(res.data) ? res.data : []))
      .catch(() => {})
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const q = search.trim().toLowerCase();
  // Une saisie qui commence par "C-" est une recherche de matricule : il doit être complet et exact
  const looksLikeMatricule = view === 'STUDENTS' && /^c-/i.test(q);

  const rows = useMemo(() => {
    const code = BACKEND_CAMPUS[campus] || campus;
    const scopeAllCampuses = view === 'ALL' && allCampuses;
    return users
      .filter((u) => (scopeAllCampuses || u.campus === code) && !ADMIN_ROLES.includes(u.role))
      .filter((u) => {
        if (config.role) return u.role === config.role;
        return roleFilter === 'ALL' || u.role === roleFilter;
      })
      .filter((u) => {
        if (!q) return true;
        if (looksLikeMatricule) return (u.matricule || '').toLowerCase() === q;
        return [
          u.firstName,
          u.lastName,
          `${u.firstName} ${u.lastName}`,
          u.email,
          u.phone,
          u.matricule,
          u.groupe,
          ...(u.groupes || []),
          ...(u.enseignements || []).flatMap((e) => [e.niveau, ...(e.groupes || []), ...(e.matieres || [])]),
          u.filiere,
          u.niveau,
          u.matiere,
          u.campus,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      });
  }, [users, campus, config.role, q, looksLikeMatricule, view, allCampuses, roleFilter]);

  // Recherche étudiants :
  //  1. matricule complet et exact (tous campus)  -> carte
  //  2. email complet et exact                    -> carte
  //  3. nom / prénom : 1 seul résultat -> carte, plusieurs -> liste (photo, nom prénom, matricule) puis clic -> carte
  const studentSearch = useMemo(() => {
    if (!isPeople || !q) return { kind: null, list: [] };
    const pool = users.filter((u) => u.role === config.role);
    if (view === 'STUDENTS') {
      const byMatricule = pool.filter((u) => (u.matricule || '').toLowerCase() === q);
      if (byMatricule.length) return { kind: 'matricule', list: byMatricule };
    }
    if (q.includes('@')) {
      const byEmail = pool.filter((u) => (u.email || '').toLowerCase() === q);
      if (byEmail.length) return { kind: 'email', list: byEmail };
    }
    return { kind: 'nom', list: rows };
  }, [users, q, view, rows, isPeople, config.role]);

  // Nouvelle saisie : on referme la carte ouverte depuis la liste
  useEffect(() => {
    setSelected(null);
    setEditing(null);
    setSelectMode(false);
    setSelectedIds(new Set());
    setBulkEditing(null);
  }, [q]);

  const toggleOne = (id) =>
    setSelectedIds((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleMode = () => {
    setSelectMode((on) => !on);
    setSelectedIds(new Set());
  };

  // Après modification groupée : mise à jour de la liste en mémoire, retour à la liste
  const handleBulkSaved = (updatedList) => {
    const byId = new Map(updatedList.map((u) => [u.id, u]));
    setUsers((list) => list.map((u) => (byId.has(u.id) ? { ...u, ...byId.get(u.id) } : u)));
    setBulkEditing(null);
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  // Après enregistrement : on met à jour la liste en mémoire (la carte affiche aussitôt les nouvelles valeurs)
  const handleSaved = (updated) => {
    setUsers((list) => list.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)));
    setSelected((cur) => (cur && cur.id === updated.id ? { ...cur, ...updated } : cur));
    setEditing(null);
  };

  // Suppression : appel API, puis mise à jour de la liste en mémoire (la carte disparaît, la recherche se réactualise)
  const deleteStudent = (student) => api.delete(`/admin/${student.role === 'PROFESSOR' ? 'professors' : 'students'}/${student.id}`);
  const handleDeleted = (student) => {
    setUsers((list) => list.filter((u) => u.id !== student.id));
    setSelected((cur) => (cur && cur.id === student.id ? null : cur));
    setDeleting(null);
  };
  const deleteDialog = (
    <AnimatePresence>
      {deleting && (
        <ConfirmDeleteDialog
          key={deleting.id}
          student={deleting}
          onDelete={() => deleteStudent(deleting)}
          onDeleted={() => handleDeleted(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </AnimatePresence>
  );
  const withDialog = (node) => (
    <>
      {node}
      {deleteDialog}
    </>
  );

  // Édition individuelle / suppression accessibles depuis les tableaux et les cartes (toutes vues)
  if (!loading && editing) {
    return editing.role === 'PROFESSOR' ? (
      <AdminProfessorEditForm professor={editing} onCancel={() => setEditing(null)} onSaved={handleSaved} />
    ) : (
      <AdminStudentEditForm student={editing} onCancel={() => setEditing(null)} onSaved={handleSaved} />
    );
  }

  if (!loading && selected && !isPeople) {
    return withDialog(
      <div>
        <BackToListButton onClick={() => setSelected(null)} />
        <StudentCardGrid students={[selected]} query={search} kind="nom" hideHeading onEdit={setEditing} onDelete={setDeleting} />
      </div>
    );
  }

  if (isPeople && !loading) {
    const { kind, list } = studentSearch;
    if (bulkEditing) {
      if (isProf) {
        const matieres = [...new Set(users.filter((u) => u.role === 'PROFESSOR').map((u) => u.matiere).filter(Boolean))];
        return <AdminProfessorBulkEditForm professors={bulkEditing} suggestions={matieres} onCancel={() => setBulkEditing(null)} onSaved={handleBulkSaved} />;
      }
      const suggestions = [...new Set(users.filter((u) => u.role === 'STUDENT').map((u) => u.filiere).filter(Boolean))];
      return <AdminBulkEditForm students={bulkEditing} suggestions={suggestions} onCancel={() => setBulkEditing(null)} onSaved={handleBulkSaved} />;
    }
    if (searching && displayMode === 'STATS') return <StudentCardSkeleton />;
    if (selected) {
      return withDialog(
        <div>
          <BackToListButton onClick={() => setSelected(null)} />
          <StudentCardGrid students={[selected]} query={search} kind={kind || 'nom'} hideHeading onEdit={setEditing} onDelete={setDeleting} />
        </div>
      );
    }
    if (displayMode === 'STATS' && q) {
      if (kind === 'matricule' || kind === 'email') {
        return withDialog(<StudentCardGrid students={list} query={search} kind={kind} onEdit={setEditing} onDelete={setDeleting} />);
      }
      if (kind === 'nom' && list.length === 1) {
        return withDialog(<StudentCardGrid students={list} query={search} kind="nom" onEdit={setEditing} onDelete={setDeleting} />);
      }
      if (kind === 'nom' && list.length > 1) {
        return (
          <StudentResultList
            students={list}
            query={search}
            onSelect={setSelected}
            variant={isProf ? 'professor' : 'student'}
            selectMode={selectMode}
            onToggleMode={toggleMode}
            selectedIds={selectedIds}
            onToggleOne={toggleOne}
            onToggleAll={() => setSelectedIds((cur) => (cur.size === list.length ? new Set() : new Set(list.map((s) => s.id))))}
            onBulkEdit={() => setBulkEditing(list.filter((s) => selectedIds.has(s.id)))}
          />
        );
      }
      if (rows.length === 0) return <NoResult label={config.none} query={search} />;
    }
  }

  const headerCard = (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="rounded-2xl bg-white/60 backdrop-blur-xl border border-white/70 shadow-[0_8px_32px_rgba(21,136,90,0.14),inset_0_1px_0_rgba(255,255,255,0.8)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center justify-center w-11 h-11 rounded-full" style={{ backgroundColor: `${GREEN}1f`, color: GREEN }}>
          <Icon className="w-6 h-6" />
        </span>
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-slate-800 leading-tight">{config.title}</h2>
            {!showAdmins && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white" style={{ backgroundColor: GREEN }}>
                <CountUp from={0} to={rows.length} duration={0.8} trigger="view" />
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 inline-flex items-center gap-1 mt-0.5">
            <MapPin className="w-3.5 h-3.5" />{' '}
            {showAdmins ? 'Gestion des administrateurs de campus' : view === 'ALL' && allCampuses ? 'Tous les campus EMSI' : `EMSI ${campusLabel}`}
          </p>
        </div>
      </div>

      {isPeople ? (
        <div
          role="tablist"
          aria-label="Mode d'affichage"
          className="inline-flex items-center gap-1.5 p-1.5 rounded-full bg-white/75 border border-white/90 shadow-sm"
        >
          {[
            { id: 'STATS', label: 'Statistiques', TabIcon: BarChart3 },
            { id: 'TABLE', label: isProf ? 'Liste des professeurs' : 'Liste des étudiants', TabIcon: Table2 },
          ].map(({ id, label, TabIcon }) => {
            const active = displayMode === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setDisplayMode(id)}
                style={active ? { backgroundColor: GREEN } : undefined}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  active ? 'text-white shadow-sm' : 'text-slate-600 hover:text-[#15885a] hover:bg-emerald-50/70'
                }`}
              >
                <TabIcon className="w-4 h-4" />
                {label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/75 border border-white/90 shadow-sm">
            {[
              { id: 'ALL', label: 'Tous' },
              { id: 'STUDENT', label: 'Étudiants' },
              { id: 'PROFESSOR', label: 'Professeurs' },
              ...(isSuperAdmin ? [{ id: 'ADMIN', label: 'Administrateurs', Icon: ShieldCheck }] : []),
            ].map(({ id, label, Icon: PillIcon }) => {
              const active = roleFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRoleFilter(id)}
                  style={active ? { backgroundColor: GREEN } : undefined}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    active ? 'text-white shadow-sm' : 'text-slate-600 hover:text-[#15885a] hover:bg-emerald-50/70'
                  }`}
                >
                  {PillIcon && <PillIcon className="w-3.5 h-3.5" />}
                  {label}
                </button>
              );
            })}
          </div>

          <div className={`${isCampusAdmin || showAdmins ? 'hidden' : 'inline-flex'} items-center gap-1 p-1 rounded-full bg-white/75 border border-white/90 shadow-sm`}>
            {[
              { id: true, label: 'Tous les campus' },
              { id: false, label: `EMSI ${campusLabel}` },
            ].map(({ id, label }) => {
              const active = allCampuses === id;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setAllCampuses(id)}
                  style={active ? { backgroundColor: GREEN } : undefined}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    active ? 'text-white shadow-sm' : 'text-slate-600 hover:text-[#15885a] hover:bg-emerald-50/70'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </motion.div>
  );

  return withDialog(
    <div className="space-y-6">
      {headerCard}

      {showAdmins ? (
        <AdminCampusAdminsPanel />
      ) : loading ? (
        <div className="rounded-2xl bg-white/50 backdrop-blur-xl border border-white/70 p-10 text-center text-sm text-slate-600">
          Chargement…
        </div>
      ) : isPeople && displayMode === 'STATS' ? (
        isProf ? (
          <ProfessorStats rows={rows} />
        ) : (
          <StudentStats rows={rows} campusLabel={campusLabel} hideHeader />
        )
      ) : (
        <AdminUserTable
          rows={rows}
          view={view}
          onSelect={setSelected}
          onEdit={setEditing}
          onDelete={setDeleting}
          emptyMessage={search.trim() ? `${config.none} avec ces caractéristiques.` : `Aucun ${isProf ? 'professeur' : view === 'STUDENTS' ? 'étudiant' : 'utilisateur'} pour ce campus.`}
        />
      )}
    </div>
  );
};

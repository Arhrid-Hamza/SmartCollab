import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ShieldCheck, Search, UserPlus, MapPin, Mail, Phone, Pencil, Trash2, ChevronDown, SearchX, X } from 'lucide-react';
import api, { assetUrl } from '../api/client';
import { CAMPUSES, BACKEND_CAMPUS } from './AdminCampusPanel';
import { AdminCampusAdminForm } from './AdminCampusAdminForm';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import CountUp from './CountUp';

const GREEN = '#15885a';

const campusLabelOf = (code) => {
  const id = Object.keys(BACKEND_CAMPUS).find((k) => BACKEND_CAMPUS[k] === code);
  return CAMPUSES.find((c) => c.id === id)?.label || code || '—';
};

const Avatar = ({ admin }) => {
  const [broken, setBroken] = useState(false);
  const initials = `${admin.firstName?.[0] || ''}${admin.lastName?.[0] || ''}`.toUpperCase();
  return (
    <span
      className="inline-flex items-center justify-center w-16 h-16 rounded-full overflow-hidden text-lg font-bold text-white ring-4 ring-white shadow-md shrink-0"
      style={{ backgroundColor: GREEN }}
    >
      {admin.avatarUrl && !broken ? (
        <img src={assetUrl(admin.avatarUrl)} alt="" onError={() => setBroken(true)} className="w-full h-full object-cover object-top" draggable={false} />
      ) : (
        initials
      )}
    </span>
  );
};

/**
 * Gestion des administrateurs de campus (super admin uniquement) : recherche par nom / campus,
 * création (avec photo), modification du profil et suppression.
 */
export const AdminCampusAdminsPanel = () => {
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [campusFilter, setCampusFilter] = useState('ALL'); // id du sélecteur ou ALL
  const [mode, setMode] = useState('LIST'); // LIST | CREATE | EDIT
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  // Recherche côté serveur (campus + texte), avec un léger délai pendant la frappe
  const load = useCallback(async (q, campusId) => {
    setLoadError('');
    try {
      const params = {};
      if (campusId !== 'ALL') params.campus = BACKEND_CAMPUS[campusId] || campusId;
      if (q.trim()) params.q = q.trim();
      const res = await api.get('/admin/campus-admins', { params });
      setAdmins(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Impossible de charger les administrateurs de campus.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== 'LIST') return undefined;
    const t = setTimeout(() => load(query, campusFilter), query ? 250 : 0);
    return () => clearTimeout(t);
  }, [query, campusFilter, mode, load]);

  const counts = useMemo(() => admins.length, [admins]);
  const hasFilter = !!query.trim() || campusFilter !== 'ALL';

  if (mode === 'CREATE') {
    return (
      <AdminCampusAdminForm
        initialCampus={campusFilter !== 'ALL' ? campusFilter : ''}
        onCancel={() => setMode('LIST')}
        onSaved={() => setMode('LIST')}
      />
    );
  }
  if (mode === 'EDIT' && editing) {
    return (
      <AdminCampusAdminForm
        admin={editing}
        onCancel={() => {
          setEditing(null);
          setMode('LIST');
        }}
        onSaved={() => {
          setEditing(null);
          setMode('LIST');
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="rounded-2xl bg-white/60 backdrop-blur-xl border border-white/70 shadow-[0_8px_32px_rgba(21,136,90,0.14),inset_0_1px_0_rgba(255,255,255,0.8)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-full" style={{ backgroundColor: `${GREEN}1f`, color: GREEN }}>
              <ShieldCheck className="w-6 h-6" />
            </span>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-slate-800 leading-tight">Administrateurs de campus</h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white" style={{ backgroundColor: GREEN }}>
                  <CountUp from={0} to={counts} duration={0.6} trigger="view" />
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">Chaque administrateur ne gère que le campus qui lui est confié.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMode('CREATE')}
            style={{ backgroundColor: GREEN }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-white shadow-md hover:brightness-110 transition cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            Ajouter un administrateur
          </button>
        </div>

        {/* Barre de recherche : par nom (ou email) et par campus */}
        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_240px] gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un administrateur par nom, prénom ou email…"
              aria-label="Rechercher un administrateur de campus"
              className="w-full pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 bg-white/70 border border-white/80 rounded-xl shadow-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15885a] focus:border-[#15885a] transition-colors"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={campusFilter}
              onChange={(e) => setCampusFilter(e.target.value)}
              aria-label="Filtrer par campus"
              className="w-full appearance-none pl-9 pr-10 py-2.5 text-sm font-medium text-slate-800 bg-white/70 border border-white/80 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-[#15885a] focus:border-[#15885a] cursor-pointer"
            >
              <option value="ALL">Tous les campus</option>
              {CAMPUSES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </motion.div>

      {loadError ? (
        <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-700 text-center">
          {loadError}
        </div>
      ) : loading ? (
        <div className="rounded-2xl bg-white/50 backdrop-blur-xl border border-white/70 p-10 text-center text-sm text-slate-600">Chargement…</div>
      ) : admins.length === 0 ? (
        <div role="status" className="admin-form-in mx-auto max-w-md bg-white/40 backdrop-blur-xl rounded-2xl border border-white/70 p-8 text-center">
          <span className="inline-flex items-center justify-center w-16 h-16 rounded-full" style={{ backgroundColor: `${GREEN}1f`, color: GREEN }}>
            {hasFilter ? <SearchX className="w-8 h-8" /> : <ShieldCheck className="w-8 h-8" />}
          </span>
          <h3 className="mt-4 text-lg font-bold text-slate-800">
            {hasFilter ? 'Aucun administrateur avec ces critères' : 'Aucun administrateur de campus'}
          </h3>
          {!hasFilter && <p className="mt-1 text-sm text-slate-500">Cliquez sur « Ajouter un administrateur » pour en créer un.</p>}
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {admins.map((a, i) => (
            <motion.li
              key={a.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: Math.min(i, 8) * 0.04 }}
              className="rounded-2xl bg-white/60 backdrop-blur-xl border border-white/70 shadow-[0_8px_24px_rgba(21,136,90,0.12)] p-4 flex flex-col gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar admin={a} />
                <div className="min-w-0">
                  <p className="text-base font-bold text-slate-900 truncate">
                    {a.firstName} {a.lastName}
                  </p>
                  <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: GREEN }}>
                    <MapPin className="w-3 h-3" />
                    EMSI {campusLabelOf(a.campus)}
                  </span>
                </div>
              </div>
              <div className="space-y-1 text-xs text-slate-600">
                <p className="flex items-center gap-1.5 truncate">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{a.email}</span>
                </p>
                {a.phone && (
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {a.phone}
                  </p>
                )}
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(a);
                    setMode('EDIT');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold bg-white/80 hover:bg-white border border-white/90 text-slate-700 hover:text-[#15885a] transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Modifier
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(a)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold bg-rose-50 hover:bg-rose-100 border border-rose-100 text-rose-700 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Supprimer
                </button>
              </div>
            </motion.li>
          ))}
        </ul>
      )}

      <AnimatePresence>
        {deleting && (
          <ConfirmDeleteDialog
            key={deleting.id}
            student={deleting}
            onDelete={() => api.delete(`/admin/campus-admins/${deleting.id}`)}
            onDeleted={() => {
              setAdmins((list) => list.filter((x) => x.id !== deleting.id));
              setDeleting(null);
            }}
            onClose={() => setDeleting(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

export default AdminCampusAdminsPanel;

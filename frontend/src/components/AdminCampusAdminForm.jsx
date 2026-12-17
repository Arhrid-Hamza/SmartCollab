import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ImagePlus,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  ChevronDown,
  MapPin,
  Phone,
  AlertCircle,
  Check,
  Copy,
  X,
  ArrowLeft,
} from 'lucide-react';
import api, { assetUrl } from '../api/client';
import { CAMPUSES, BACKEND_CAMPUS } from './AdminCampusPanel';
import { preparePng, cleanName, cleanPhone, inputClass, Field, FORM_GREEN as GREEN } from './AdminStudentForm';

const shell =
  'admin-form-in bg-white/40 backdrop-blur-xl backdrop-saturate-150 rounded-2xl border border-white/70 shadow-[0_8px_32px_rgba(21,136,90,0.18),inset_0_1px_0_rgba(255,255,255,0.8)] p-4 sm:p-6';

const errorMessage = (err, fallback) => {
  const status = err.response?.status;
  const data = err.response?.data;
  if (status === 413) return 'Le serveur a refusé la photo (taille). Vérifiez la limite d’upload du backend.';
  if (status === 403) return 'Action réservée à l’administrateur général.';
  if (status === 404) return 'Administrateur introuvable.';
  return (typeof data === 'object' && data?.message) || (typeof data === 'string' && data) || fallback;
};

const copyText = async (value) => {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = value;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
};

const CopyRow = ({ icon: Icon, label, value, mono }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/70 border border-white/80 px-3.5 py-2.5">
      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full shrink-0" style={{ backgroundColor: `${GREEN}1f`, color: GREEN }}>
        <Icon className="w-4 h-4" />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold text-slate-500">{label}</span>
        <span className={`block text-sm font-semibold text-slate-900 truncate ${mono ? 'font-mono' : ''}`}>{value}</span>
      </div>
      <button
        type="button"
        onClick={async () => {
          await copyText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        aria-label={`Copier ${label}`}
        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-[#15885a] hover:bg-emerald-50 transition-colors cursor-pointer"
      >
        {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
      </button>
    </div>
  );
};

/**
 * Création (admin == null) ou modification (admin = compte CAMPUS_ADMIN) d'un administrateur de campus.
 * Réservé au super administrateur. La création affiche une seule fois l'email et le mot de passe générés.
 */
export const AdminCampusAdminForm = ({ admin = null, initialCampus = '', onCancel, onSaved }) => {
  const editing = !!admin;

  const startCampusId = admin
    ? Object.keys(BACKEND_CAMPUS).find((k) => BACKEND_CAMPUS[k] === admin.campus) || ''
    : initialCampus && CAMPUSES.some((c) => c.id === initialCampus)
      ? initialCampus
      : '';

  const [lastName, setLastName] = useState(admin?.lastName || '');
  const [firstName, setFirstName] = useState(admin?.firstName || '');
  const [sexe, setSexe] = useState('');
  const [campusId, setCampusId] = useState(startCampusId);
  const [phone, setPhone] = useState(admin?.phone || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);

  const campus = CAMPUSES.find((c) => c.id === campusId) || null;
  const currentPhoto = preview || (admin?.avatarUrl ? assetUrl(admin.avatarUrl) : '');
  const initials = `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase();

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const pickPhoto = async (file) => {
    setPhotoError('');
    if (!file) return;
    const { file: ready, error: err } = await preparePng(file);
    if (err) {
      setPhotoError(err);
      return;
    }
    setPhoto(ready);
    setPreview(URL.createObjectURL(ready));
  };

  const cancelPhoto = () => {
    setPhoto(null);
    setPreview('');
    setPhotoError('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!lastName.trim() || !firstName.trim()) return setError('Le nom et le prénom sont obligatoires.');
    if (!editing && !sexe) return setError('Choisissez le sexe.');
    if (!campus) return setError('Choisissez le campus dont cet administrateur est responsable.');
    if (!editing && !photo) return setError('La photo (PNG) de l’administrateur est obligatoire.');
    if (password && password.trim().length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.');

    const fd = new FormData();
    fd.append('lastName', lastName.trim());
    fd.append('firstName', firstName.trim());
    fd.append('campus', BACKEND_CAMPUS[campusId] || campusId);
    fd.append('phone', phone.trim());
    if (!editing) fd.append('sexe', sexe);
    if (editing && password.trim()) fd.append('password', password.trim());
    if (photo) fd.append('photo', photo);

    const config = { headers: { 'Content-Type': 'multipart/form-data' } };
    setLoading(true);
    try {
      if (editing) {
        const res = await api.put(`/admin/campus-admins/${admin.id}`, fd, config);
        onSaved(res.data);
      } else {
        const res = await api.post('/admin/campus-admins', fd, config);
        setCreated(res.data);
      }
    } catch (err) {
      setError(errorMessage(err, editing ? 'Impossible de modifier l’administrateur.' : 'Impossible de créer l’administrateur.'));
    } finally {
      setLoading(false);
    }
  };

  // ---------- Écran de succès (création) : identifiants affichés une seule fois ----------
  if (created) {
    return (
      <section className={`${shell} max-w-xl mx-auto text-center`}>
        <span className="success-pop inline-flex items-center justify-center w-16 h-16 rounded-full text-white" style={{ backgroundColor: GREEN }}>
          <Check className="w-8 h-8" />
        </span>
        <h2 className="mt-4 text-xl font-bold text-slate-800">Administrateur de campus créé</h2>
        <p className="mt-1 text-sm text-slate-600">
          {created.user.firstName} {created.user.lastName} gère désormais le campus <strong>{campus?.label}</strong>.
        </p>
        <div className="mt-5 space-y-2.5 text-left">
          <CopyRow icon={Mail} label="Email" value={created.email} />
          <CopyRow icon={KeyRound} label="Mot de passe" value={created.password} mono />
        </div>
        <p className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-left">
          Notez ce mot de passe maintenant : il n’est affiché qu’une seule fois (une copie est enregistrée dans le dossier
          <span className="font-mono"> .env/admin</span> du serveur).
        </p>
        <button
          type="button"
          onClick={() => onSaved(created.user)}
          style={{ backgroundColor: GREEN }}
          className="mt-6 inline-flex items-center justify-center gap-2 px-8 py-2.5 rounded-full text-sm font-semibold text-white shadow-md hover:brightness-110 transition cursor-pointer"
        >
          Terminer
        </button>
      </section>
    );
  }

  return (
    <section className={shell}>
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center justify-center w-11 h-11 rounded-full" style={{ backgroundColor: `${GREEN}1f`, color: GREEN }}>
            <ShieldCheck className="w-6 h-6" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-800 leading-tight">
              {editing ? 'Modifier l’administrateur de campus' : 'Nouvel administrateur de campus'}
            </h2>
            <p className="text-xs text-slate-600">
              {editing ? admin.email : 'Il ne verra et ne gérera que les comptes de son campus.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/70 hover:bg-white text-slate-700 text-sm font-semibold border border-white/80 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 lg:gap-8">
        {/* Gauche : image du campus + photo */}
        <div className="flex flex-col gap-4">
          {campus?.image && (
            <div className="form-in relative rounded-xl overflow-hidden bg-slate-100 aspect-[16/10] shadow-inner" style={{ animationDelay: '0.15s' }}>
              <img key={campus.id} src={campus.image} alt={`Campus EMSI ${campus.label}`} className="campus-img absolute inset-0 w-full h-full object-cover" draggable="false" />
              <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/60 to-transparent">
                <span key={campus.id} className="campus-label inline-flex items-center gap-1.5 text-white text-sm font-semibold">
                  <MapPin className="w-4 h-4" />
                  EMSI {campus.label}
                </span>
              </div>
            </div>
          )}

          <div className="form-in" style={{ animationDelay: '0.3s' }}>
            <span className="block text-xs font-semibold text-slate-600 mb-1">
              Photo de l’administrateur (PNG) {!editing && <span className="text-rose-500">*</span>}
            </span>
            <div
              onDragOver={(ev) => {
                ev.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(ev) => {
                ev.preventDefault();
                setDragging(false);
                pickPhoto(ev.dataTransfer.files?.[0]);
              }}
              className={`relative flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
                dragging ? 'border-[#15885a] bg-emerald-50/80' : 'border-white/90 bg-white/50'
              }`}
            >
              {currentPhoto ? (
                <img key={currentPhoto} src={currentPhoto} alt="Photo" className="success-pop w-28 h-28 rounded-full object-cover object-top ring-4 ring-white shadow-md" />
              ) : (
                <span className="inline-flex items-center justify-center w-28 h-28 rounded-full text-3xl font-bold text-white ring-4 ring-white shadow-md" style={{ backgroundColor: GREEN }}>
                  {initials || <ImagePlus className="w-8 h-8" />}
                </span>
              )}
              {photo ? (
                <>
                  <span className="text-xs text-slate-600 truncate max-w-full">{photo.name}</span>
                  <button
                    type="button"
                    onClick={cancelPhoto}
                    className="absolute top-2 right-2 inline-flex items-center justify-center w-7 h-7 rounded-full bg-white/80 text-slate-500 hover:text-rose-600 hover:bg-white shadow-sm cursor-pointer"
                    aria-label="Annuler le changement de photo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <span className="text-xs text-slate-500">Glissez un PNG ici (max 2 Mo)</span>
              )}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/80 hover:bg-white text-xs font-semibold border border-white/90 shadow-sm transition cursor-pointer"
                style={{ color: GREEN }}
              >
                <ImagePlus className="w-4 h-4" />
                {currentPhoto ? 'Changer la photo' : 'Choisir une photo'}
              </button>
              <input ref={fileRef} type="file" accept="image/png" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
            </div>
            {photoError && <p className="mt-1.5 text-xs text-rose-600">{photoError}</p>}
          </div>
        </div>

        {/* Droite : champs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 content-start">
          <Field label="Nom" required index={0}>
            <input type="text" value={lastName} onChange={(e) => setLastName(cleanName(e.target.value))} className={inputClass} placeholder="Ex. El Amrani" autoComplete="off" />
          </Field>
          <Field label="Prénom" required index={1}>
            <input type="text" value={firstName} onChange={(e) => setFirstName(cleanName(e.target.value))} className={inputClass} placeholder="Ex. Salma" autoComplete="off" />
          </Field>

          {!editing && (
            <Field label="Sexe" required index={2}>
              <div className="relative">
                <select value={sexe} onChange={(e) => setSexe(e.target.value)} className={`${inputClass} appearance-none pr-10 cursor-pointer`}>
                  <option value="" disabled>
                    Choisir…
                  </option>
                  <option value="HOMME">Homme</option>
                  <option value="FEMME">Femme</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </Field>
          )}

          <Field label="Campus dont il est responsable" required index={3}>
            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select value={campusId} onChange={(e) => setCampusId(e.target.value)} className={`${inputClass} appearance-none pl-9 pr-10 cursor-pointer`}>
                <option value="" disabled>
                  Choisir le campus…
                </option>
                {CAMPUSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </Field>

          <Field label="Téléphone" index={4}>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input type="tel" value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} className={`${inputClass} pl-9`} placeholder="+212 6 00 00 00 00" autoComplete="off" />
            </div>
          </Field>

          {editing && (
            <Field label="Nouveau mot de passe (facultatif)" index={5}>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputClass} pl-9 pr-10`}
                  placeholder="Laisser vide pour ne pas changer"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-[#15885a] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>
          )}

          {!editing && (
            <p className="sm:col-span-2 text-xs text-slate-600 bg-white/50 border border-white/80 rounded-xl px-3 py-2">
              L’email (prenom.nom@emsi-edu.ma) et le mot de passe sont générés automatiquement à la création.
            </p>
          )}

          {error && (
            <div role="alert" className="sm:col-span-2 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="sm:col-span-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="px-6 py-2.5 rounded-full text-sm font-semibold text-slate-700 bg-white/70 hover:bg-white border border-white/80 transition-colors cursor-pointer disabled:opacity-60"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading}
              style={{ backgroundColor: GREEN }}
              className="inline-flex items-center justify-center gap-2 px-8 py-2.5 rounded-full text-sm font-semibold text-white shadow-md hover:brightness-110 transition cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Enregistrement…' : editing ? 'Enregistrer les modifications' : 'Créer l’administrateur'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
};

export default AdminCampusAdminForm;

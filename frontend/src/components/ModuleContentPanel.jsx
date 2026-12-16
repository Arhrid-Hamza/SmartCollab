import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, FileText, FlaskConical, FolderKanban, Plus, Trash2, UploadCloud } from 'lucide-react';
import api from '../api/client';
import { confirmAction, showToast } from '../lib/alerts';
import { safeErrorMessage } from '../lib/safeErrorMessage';

const TYPES = [
  { value: 'COURS', label: 'Cours', Icon: BookOpen },
  { value: 'TP', label: 'TP', Icon: FlaskConical },
  { value: 'PROJET', label: 'Projet', Icon: FolderKanban },
];
const blank = { moduleName: '', kind: 'COURS', title: '', description: '' };

export const ModuleContentPanel = () => {
  const [profile, setProfile] = useState(null);
  const [materials, setMaterials] = useState([]);
  const [form, setForm] = useState(blank);
  const [pdf, setPdf] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const modules = useMemo(() => [...new Set((profile?.enseignements || []).flatMap((e) => e.matieres || []))], [profile]);

  const loadProfile = async () => {
    try {
      const { data } = await api.get('/users/me');
      setProfile(data);
      const first = (data.enseignements || []).flatMap((e) => e.matieres || [])[0];
      setForm((f) => ({ ...f, moduleName: f.moduleName || first || '' }));
    } catch { setError('Impossible de charger vos modules enseignés.'); }
  };
  const load = async (moduleName) => {
    if (!moduleName) { setMaterials([]); return; }
    try { const { data } = await api.get('/modules', { params: { professorId: profile?.id, moduleName } }); setMaterials(data); }
    catch { setError('Impossible de charger les ressources du module.'); }
  };
  useEffect(() => { loadProfile(); }, []);
  useEffect(() => { if (profile?.id && form.moduleName) load(form.moduleName); }, [profile?.id, form.moduleName]);

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const data = new FormData();
      Object.entries(form).forEach(([key, value]) => data.append(key, value));
      if (pdf) data.append('pdf', pdf);
      await api.post('/modules', data, { headers: { 'Content-Type': 'multipart/form-data' } });
      setForm((f) => ({ ...blank, moduleName: f.moduleName })); setPdf(null);
      showToast('Ressource ajoutée au module.');
      await load(form.moduleName);
    } catch (e) { const message = safeErrorMessage(e, 'Échec de l’enregistrement.'); setError(message); showToast(message, 'error'); }
    finally { setBusy(false); }
  };
  const remove = async (item) => {
    const confirmed = await confirmAction({ title: 'Supprimer cette ressource ?', text: `« ${item.title} » ne sera plus visible par les étudiants.`, confirmText: 'Supprimer', danger: true });
    if (!confirmed) return;
    try { await api.delete(`/modules/materials/${item.id}`); showToast('Ressource supprimée.'); await load(form.moduleName); }
    catch (e) { const message = safeErrorMessage(e, 'Impossible de supprimer cette ressource.'); setError(message); showToast(message, 'error'); }
  };
  const openPdf = async (item) => {
    const { data } = await api.get(`/modules/materials/${item.id}/pdf`, { responseType: 'blob' });
    const url = URL.createObjectURL(data); window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
  const input = 'mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500';

  return <section className="space-y-5">
    <div><h2 className="text-lg font-bold text-slate-900">Cours, TPs et projets de vos modules</h2><p className="mt-1 text-sm text-slate-500">Les ressources enregistrées ici sont disponibles tout de suite pour les étudiants concernés.</p></div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {!modules.length ? <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Aucun module ne figure dans vos affectations. Demandez à l’administration d’ajouter vos matières enseignées.</p> : <>
      <label className="block max-w-lg text-xs font-semibold text-slate-600">Matière
        <select className={input} value={form.moduleName} onChange={(e) => setForm((f) => ({ ...f, moduleName: e.target.value }))}>{modules.map((m) => <option key={m}>{m}</option>)}</select>
      </label>
      <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
        <label className="text-xs font-semibold text-slate-600">Type
          <select className={input} value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select>
        </label>
        <label className="text-xs font-semibold text-slate-600">Titre
          <input className={input} required maxLength={200} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Ex. Introduction aux bases de données" />
        </label>
        <label className="text-xs font-semibold text-slate-600 sm:col-span-2">Description
          <textarea className={input} rows={3} maxLength={10000} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Présentez le cours, le TP ou les objectifs et livrables du projet." />
        </label>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-3 text-sm text-slate-700 sm:col-span-2"><UploadCloud className="h-5 w-5 text-emerald-700" /><span className="min-w-0 flex-1">{pdf ? pdf.name : 'Joindre un PDF (20 Mo maximum)'}</span><input className="sr-only" type="file" accept="application/pdf,.pdf" onChange={(e) => setPdf(e.target.files?.[0] || null)} /></label>
        <div className="flex justify-end sm:col-span-2"><button disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Plus className="h-4 w-4" />{busy ? 'Enregistrement…' : 'Ajouter aux ressources étudiantes'}</button></div>
      </form>
      <div className="space-y-3">{materials.length ? materials.map((item) => {
        const type = TYPES.find((t) => t.value === item.kind) || TYPES[0]; const Icon = type.Icon;
        return <article key={item.id} className="flex flex-wrap items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="font-semibold text-slate-900">{item.title}<span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{type.label}</span></p><p className="mt-1 whitespace-pre-line text-sm text-slate-600">{item.description}</p>{item.pdfName && <button type="button" onClick={() => openPdf(item)} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800"><FileText className="h-4 w-4" />{item.pdfName}</button>}</div><button type="button" onClick={() => remove(item)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button></article>;
      }) : <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Aucune ressource dans ce module pour l’instant.</p>}</div>
    </>}
  </section>;
};

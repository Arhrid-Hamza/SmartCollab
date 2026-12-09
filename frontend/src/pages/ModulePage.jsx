import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Construction } from 'lucide-react';
import api, { assetUrl } from '../api/client';
import { Navbar } from '../components/Navbar';

// Page d'un module (carte ouverte par l'étudiant). Vide pour l'instant : le contenu viendra après.
export const ModulePage = () => {
  const navigate = useNavigate();
  const { professorId } = useParams();
  const [params] = useSearchParams();
  const module = params.get('module') || 'Module';
  const [professor, setProfessor] = useState(null);

  useEffect(() => {
    let alive = true;
    api
      .get('/users/me/professors')
      .then((res) => {
        const found = res.data.find((p) => p.id === professorId);
        if (!alive) return;
        if (found) setProfessor(found);
        else navigate('/', { replace: true });
      })
      .catch(() => alive && navigate('/', { replace: true }));
    return () => {
      alive = false;
    };
  }, [professorId, navigate]);

  return (
    <div className="min-h-screen bg-[#eaf4ee] flex flex-col">
      <Navbar hideSearch onBack={() => navigate('/')} />

      <main className="flex-1 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        {professor && (
          <div className="flex items-center gap-4 rounded-[28px] bg-white border-2 border-[#15885a]/80 p-5">
            {professor.avatarUrl ? (
              <img src={assetUrl(professor.avatarUrl)} alt="" className="w-14 h-14 rounded-full object-cover border-2 border-[#15885a]" />
            ) : (
              <span className="w-14 h-14 rounded-full border-2 border-[#15885a] bg-emerald-50 text-[#15885a] flex items-center justify-center font-bold text-lg">
                {`${professor.firstName?.[0] ?? ''}${professor.lastName?.[0] ?? ''}`.toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-[#0c2a1e] break-words">{module}</h1>
              <p className="text-sm text-slate-600">
                {professor.firstName} {professor.lastName}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col items-center justify-center text-center gap-3 rounded-[28px] border-2 border-dashed border-[#15885a]/40 bg-white/60 py-24 px-6 text-slate-600">
          <Construction className="w-10 h-10 text-[#15885a]" aria-hidden="true" />
          <p className="font-semibold text-slate-800">Cette page est vide pour le moment.</p>
          <p className="text-sm">Le contenu du module sera ajouté prochainement.</p>
        </div>
      </main>
    </div>
  );
};

export default ModulePage;

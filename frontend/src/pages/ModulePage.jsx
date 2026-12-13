import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, FolderKanban, FlaskConical } from 'lucide-react';
import { Navbar } from '../components/Navbar';

// Les trois sections d'un module (pill nav au centre de la navbar + menu à gauche de "Retour")
const SECTIONS = [
  { key: 'cours', label: 'Cours', icon: BookOpen },
  { key: 'projet', label: 'Projet', icon: FolderKanban },
  { key: 'tps', label: 'TPs', icon: FlaskConical },
];

// Page d'un module (carte ouverte par l'étudiant) : seulement la navbar pour l'instant, le contenu viendra après.
export const ModulePage = () => {
  const navigate = useNavigate();
  const [section, setSection] = useState('cours');

  return (
    <div className="min-h-screen bg-[#eaf4ee] flex flex-col">
      <Navbar
        hideSearch
        onBack={() => navigate('/')}
        moduleNav={{ items: SECTIONS, active: section, onSelect: setSection }}
      />
    </div>
  );
};

export default ModulePage;

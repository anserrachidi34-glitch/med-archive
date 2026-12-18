import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { 
  BookOpen, Upload, ShieldCheck, Search, FileText, Folder, FolderPlus,
  CheckCircle, XCircle, Eye, LogOut, Lock, Loader2, ExternalLink, Pencil, Trash2,
  Stethoscope, HardDrive, Link as LinkIcon, Plus, ArrowUp, ArrowDown
} from 'lucide-react';

// --- CONNEXION SUPABASE & GOOGLE DRIVE ---
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzZzK37_kcvB_BIfEJzam-ESdKJtS8m4YKTsI-cYM9Md-wu5PS52d0Fe3hoE1JXYfA/exec";

const fileToBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.readAsDataURL(file);
  reader.onload = () => resolve(reader.result.split(',')[1]);
  reader.onerror = (error) => reject(error);
});

// =========================================================================
// CONFIGURATION DE L'ANNÉE (SEUL BLOC À MODIFIER L'ANNÉE PROCHAINE)
// Ex: Remplacer "1ère Année" par "2ème Année", "S1"/"S2" par "S3"/"S4"
// =========================================================================
const CONFIG_ANNEE = {
  titreSite: "MedArchive • 1ère Année",
  sousTitre: "Bibliothèque Collaborative FMPM",
  promo: "FMPM 2026-2027",
  sem1: {
    code: "S1",
    label: "Semestre 1",
    modules: [
      "Anatomie 1",
      "Histologie-Embryologie",
      "Biostatistique et Santé publique",
      "Biologie et génétique fondamentale",
      "Chimie-Biochimie",
      "Méthodologie de travail universitaire",
      "Conseils des étudiants et Guides",
    ]
  },
  sem2: {
    code: "S2",
    label: "Semestre 2",
    modules: [
      "Anatomie 2",
      "Hématologie-Immunologie",
      "Bactériologie-Virologie",
      "Physiologie 1",
      "Biophysique",
      "Anglais",
      "Conseils des étudiants et Guides",
    ]
  }
};

const MODULES_PAR_SEMESTRE = {
  [CONFIG_ANNEE.sem1.code]: CONFIG_ANNEE.sem1.modules,
  [CONFIG_ANNEE.sem2.code]: CONFIG_ANNEE.sem2.modules
};

const obtenirLabelSemestre = (code) => {
  if (code === CONFIG_ANNEE.sem1.code) return CONFIG_ANNEE.sem1.label;
  if (code === CONFIG_ANNEE.sem2.code) return CONFIG_ANNEE.sem2.label;
  return "Stages";
};

export default function App() {
  // Navigation principale
  const [onglet, setOnglet] = useState('consulter'); // 'consulter' | 'deposer' | 'admin'
  // Section active dans Consulter : CONFIG_ANNEE.sem1.code | CONFIG_ANNEE.sem2.code | 'STAGES' | 'DRIVE'
  const [sectionActive, setSectionActive] = useState(CONFIG_ANNEE.sem1.code);
  
  // Filtres Semestres
  const [moduleActif, setModuleActif] = useState('Tous');
  const [tableauActif, setTableauActif] = useState('Tous');
  
  // Filtre Stages
  const [dossierStageActif, setDossierStageActif] = useState('Tous');
  
  // Sous-onglet Liens Drive : 'FMPM' | 'AUTRES'
  const [sousOngletDrive, setSousOngletDrive] = useState('FMPM');
  
  // Barre de recherche
  const [recherche, setRecherche] = useState('');
  
  // Données depuis Supabase
  const [documents, setDocuments] = useState([]);
  const [tableaux, setTableaux] = useState([]);
  const [dossiersStages, setDossiersStages] = useState([]);
  const [liensDrive, setLiensDrive] = useState([]);
  const [chargement, setChargement] = useState(true);
  
  // Formulaire de dépôt étudiant
  const [titre, setTitre] = useState('');
  const [categorieDepot, setCategorieDepot] = useState(CONFIG_ANNEE.sem1.code);
  const [moduleDepot, setModuleDepot] = useState(CONFIG_ANNEE.sem1.modules[0]);
  const [tableauDepot, setTableauDepot] = useState('');
  const [fichier, setFichier] = useState(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [messageSucces, setMessageSucces] = useState('');

  // Espace Admin
  const [session, setSession] = useState(null);
  const [emailAdmin, setEmailAdmin] = useState('');
  const [mdpAdmin, setMdpAdmin] = useState('');
  const [erreurAdmin, setErreurAdmin] = useState('');
  const [docsEnAttente, setDocsEnAttente] = useState([]);

  // Création d'un tableau de module (Admin)
  const [nouveauTabSemestre, setNouveauTabSemestre] = useState(CONFIG_ANNEE.sem1.code);
  const [nouveauTabModule, setNouveauTabModule] = useState(CONFIG_ANNEE.sem1.modules[0]);
  const [nouveauTabNom, setNouveauTabNom] = useState('');

  // Création d'un dossier de Stage (Admin)
  const [nouveauDossierStage, setNouveauDossierStage] = useState('');

  // Création d'un lien Drive (Admin)
  const [nouveauLienCat, setNouveauLienCat] = useState('FMPM');
  const [nouveauLienTitre, setNouveauLienTitre] = useState('');
  const [nouveauLienDesc, setNouveauLienDesc] = useState('');
  const [nouveauLienUrl, setNouveauLienUrl] = useState('');

  // Charger toutes les données au démarrage
  useEffect(() => {
    chargerDonnees();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) chargerDocumentsEnAttente();
    });
  }, []);

  async function chargerDonnees() {
    setChargement(true);
    const [docsRes, tabsRes, stagesRes, liensRes] = await Promise.all([
      supabase
        .from('documents')
        .select('*')
        .eq('statut', 'valide')
        .order('position', { ascending: true })
        .order('created_at', { ascending: false }),
      supabase
        .from('tableaux')
        .select('*')
        .order('nom', { ascending: true }),
      supabase
        .from('dossiers_stages')
        .select('*')
        .order('nom', { ascending: true }),
      supabase
        .from('liens_drive')
        .select('*')
        .order('position', { ascending: true })
        .order('created_at', { ascending: false })
    ]);
    
    if (!docsRes.error && docsRes.data) setDocuments(docsRes.data);
    if (!tabsRes.error && tabsRes.data) setTableaux(tabsRes.data);
    if (!stagesRes.error && stagesRes.data) setDossiersStages(stagesRes.data);
    if (!liensRes.error && liensRes.data) setLiensDrive(liensRes.data);
    setChargement(false);
  }

  async function chargerDocumentsEnAttente() {
    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .eq('statut', 'en_attente')
      .order('created_at', { ascending: true });
    
    if (!error && data) setDocsEnAttente(data);
  }

  // Envoi d'un document (Résumé ou Rapport de stage) par un étudiant vers Google Drive
  async function gererEnvoiResume(e) {
    e.preventDefault();
    if (!fichier || !titre.trim()) return;

    setEnvoiEnCours(true);
    setMessageSucces('');

    try {
      const base64Data = await fileToBase64(fichier);

      const driveResponse = await fetch(GOOGLE_SCRIPT_URL, {
        method: "POST",
        body: JSON.stringify({
          filename: `${Date.now()}_${fichier.name}`,
          mimeType: fichier.type || "application/pdf",
          base64: base64Data
        })
      });

      const driveResult = await driveResponse.json();
      if (driveResult.status !== "success") {
        throw new Error(driveResult.message || "Erreur lors de l'envoi vers Google Drive");
      }

      const moduleEnregistre = categorieDepot === 'STAGES' ? 'Stages' : moduleDepot;

      const { error: dbError } = await supabase
        .from('documents')
        .insert([{
          titre: titre.trim(),
          semestre: categorieDepot,
          module: moduleEnregistre,
          tableau: tableauDepot || '',
          auteur: 'Promo',
          fichier_url: driveResult.url,
          statut: 'en_attente',
          position: 0
        }]);

      if (dbError) throw dbError;

      setTitre('');
      setTableauDepot('');
      setFichier(null);
      e.target.reset();
      setMessageSucces('Merci ! Ton fichier a bien été envoyé. Il sera publié dès validation par un Admin.');
    } catch (err) {
      alert("Erreur lors de l'envoi : " + err.message);
    } finally {
      setEnvoiEnCours(false);
    }
  }

  // Connexion Admin
  async function connexionAdmin(e) {
    e.preventDefault();
    setErreurAdmin('');
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailAdmin,
      password: mdpAdmin,
    });
    if (error) {
      setErreurAdmin('Identifiants incorrects.');
    } else {
      setSession(data.session);
      chargerDocumentsEnAttente();
    }
  }

  // --- GESTION ADMIN : TABLEAUX DE MODULES ---
  async function creerTableau(e) {
    e.preventDefault();
    const nomPropre = nouveauTabNom.trim();
    if (!nomPropre) return;

    const existeDeja = tableaux.some(
      t => t.semestre === nouveauTabSemestre && t.module === nouveauTabModule && t.nom.toLowerCase() === nomPropre.toLowerCase()
    );
    if (existeDeja) {
      alert("Ce tableau existe déjà dans ce module.");
      return;
    }

    const { data, error } = await supabase
      .from('tableaux')
      .insert([{
        semestre: nouveauTabSemestre,
        module: nouveauTabModule,
        nom: nomPropre
      }])
      .select();

    if (!error && data) {
      setTableaux([...tableaux, data[0]].sort((a, b) => a.nom.localeCompare(b.nom)));
      setNouveauTabNom('');
    } else if (error) {
      alert("Erreur : " + error.message);
    }
  }

  async function supprimerTableau(tab) {
    if (!confirm(`Supprimer le tableau "${tab.nom}" ? Les fichiers qu'il contient seront marqués "Non classé".`)) return;

    const { error } = await supabase.from('tableaux').delete().eq('id', tab.id);
    if (!error) {
      await supabase
        .from('documents')
        .update({ tableau: '' })
        .eq('semestre', tab.semestre)
        .eq('module', tab.module)
        .eq('tableau', tab.nom);

      setTableaux(tableaux.filter(t => t.id !== tab.id));
      setDocuments(documents.map(d => 
        (d.semestre === tab.semestre && d.module === tab.module && d.tableau === tab.nom) 
          ? { ...d, tableau: '' } 
          : d
      ));
    }
  }

  // --- GESTION ADMIN : DOSSIERS DE STAGES ---
  async function creerDossierStage(e) {
    e.preventDefault();
    const nomPropre = nouveauDossierStage.trim();
    if (!nomPropre) return;

    if (dossiersStages.some(d => d.nom.toLowerCase() === nomPropre.toLowerCase())) {
      alert("Ce dossier de stage existe déjà.");
      return;
    }

    const { data, error } = await supabase
      .from('dossiers_stages')
      .insert([{ nom: nomPropre }])
      .select();

    if (!error && data) {
      setDossiersStages([...dossiersStages, data[0]].sort((a, b) => a.nom.localeCompare(b.nom)));
      setNouveauDossierStage('');
    } else if (error) {
      alert("Erreur : " + error.message);
    }
  }

  async function supprimerDossierStage(dossier) {
    if (!confirm(`Supprimer le dossier "${dossier.nom}" ? Les fichiers qu'il contient resteront dans Stages sous "Non classé".`)) return;

    const { error } = await supabase.from('dossiers_stages').delete().eq('id', dossier.id);
    if (!error) {
      await supabase
        .from('documents')
        .update({ tableau: '' })
        .eq('semestre', 'STAGES')
        .eq('tableau', dossier.nom);

      setDossiersStages(dossiersStages.filter(d => d.id !== dossier.id));
      setDocuments(documents.map(d => 
        (d.semestre === 'STAGES' && d.tableau === dossier.nom) 
          ? { ...d, tableau: '' } 
          : d
      ));
    }
  }

  // --- GESTION ADMIN : LIENS GOOGLE DRIVE ---
  async function ajouterLienDrive(e) {
    e.preventDefault();
    if (!nouveauLienTitre.trim() || !nouveauLienUrl.trim()) return;

    let urlPropre = nouveauLienUrl.trim();
    if (!urlPropre.startsWith('http://') && !urlPropre.startsWith('https://')) {
      urlPropre = 'https://' + urlPropre;
    }

    const { data, error } = await supabase
      .from('liens_drive')
      .insert([{
        categorie: nouveauLienCat,
        titre: nouveauLienTitre.trim(),
        description: nouveauLienDesc.trim(),
        url: urlPropre,
        position: 0
      }])
      .select();

    if (!error && data) {
      setLiensDrive([data[0], ...liensDrive]);
      setNouveauLienTitre('');
      setNouveauLienDesc('');
      setNouveauLienUrl('');
    } else if (error) {
      alert("Erreur lors de l'ajout du lien : " + error.message);
    }
  }

  async function modifierLienDrive(lien) {
    const nouveauTitre = prompt("Modifier le titre du lien :", lien.titre);
    if (!nouveauTitre || !nouveauTitre.trim()) return;
    const nouvelleDesc = prompt("Modifier la description (laisser vide si aucune) :", lien.description || '');
    const nouvelleUrl = prompt("Modifier l'URL :", lien.url);
    if (!nouvelleUrl || !nouvelleUrl.trim()) return;

    const { error } = await supabase
      .from('liens_drive')
      .update({
        titre: nouveauTitre.trim(),
        description: (nouvelleDesc || '').trim(),
        url: nouvelleUrl.trim()
      })
      .eq('id', lien.id);

    if (!error) {
      setLiensDrive(liensDrive.map(l => l.id === lien.id ? {
        ...l,
        titre: nouveauTitre.trim(),
        description: (nouvelleDesc || '').trim(),
        url: nouvelleUrl.trim()
      } : l));
    }
  }

  async function supprimerLienDrive(lien) {
    if (!confirm(`Supprimer le lien "${lien.titre}" ?`)) return;
    const { error } = await supabase.from('liens_drive').delete().eq('id', lien.id);
    if (!error) {
      setLiensDrive(liensDrive.filter(l => l.id !== lien.id));
    }
  }

  // --- VALIDATION & MODÉRATION DOCUMENTS ---
  async function validerDocument(doc) {
    const moduleFinal = doc.semestre === 'STAGES' ? 'Stages' : doc.module;
    const { error } = await supabase
      .from('documents')
      .update({ 
        statut: 'valide', 
        titre: doc.titre.trim(),
        module: moduleFinal, 
        semestre: doc.semestre,
        tableau: doc.tableau || '',
        position: 0
      })
      .eq('id', doc.id);

    if (!error) {
      setDocsEnAttente(docsEnAttente.filter(d => d.id !== doc.id));
      chargerDonnees();
    }
  }

  async function refuserDocument(doc) {
    if (!confirm("Supprimer ce fichier de la liste d'attente ?")) return;
    await supabase.from('documents').delete().eq('id', doc.id);
    setDocsEnAttente(docsEnAttente.filter(d => d.id !== doc.id));
  }

  async function deplacerDocumentTableau(doc, nouveauTableau) {
    const { error } = await supabase
      .from('documents')
      .update({ tableau: nouveauTableau })
      .eq('id', doc.id);

    if (!error) {
      setDocuments(documents.map(d => d.id === doc.id ? { ...d, tableau: nouveauTableau } : d));
    } else {
      alert("Erreur lors du déplacement : " + error.message);
    }
  }

  async function modifierNomDocument(doc) {
    const nouveauTitre = prompt("Nouveau nom du document :", doc.titre);
    if (!nouveauTitre || !nouveauTitre.trim() || nouveauTitre.trim() === doc.titre) return;

    const { error } = await supabase
      .from('documents')
      .update({ titre: nouveauTitre.trim() })
      .eq('id', doc.id);

    if (!error) {
      setDocuments(documents.map(d => d.id === doc.id ? { ...d, titre: nouveauTitre.trim() } : d));
    } else {
      alert("Erreur lors de la modification : " + error.message);
    }
  }

  async function supprimerDocumentPublie(doc) {
    if (!confirm(`Supprimer définitivement "${doc.titre}" du site ?`)) return;

    const { error } = await supabase
      .from('documents')
      .delete()
      .eq('id', doc.id);

    if (!error) {
      setDocuments(documents.filter(d => d.id !== doc.id));
    } else {
      alert("Erreur lors de la suppression : " + error.message);
    }
  }

  // --- RÉORGANISER L'ORDRE D'AFFICHAGE (MONTER / DESCENDRE) ---
  async function deplacerOrdreDocument(indexDansListe, direction) {
    const cibleIndex = indexDansListe + direction;
    if (cibleIndex < 0 || cibleIndex >= documentsFiltres.length) return;

    const nouvelleListe = [...documentsFiltres];
    const temp = nouvelleListe[indexDansListe];
    nouvelleListe[indexDansListe] = nouvelleListe[cibleIndex];
    nouvelleListe[cibleIndex] = temp;

    const misesAJour = nouvelleListe.map((item, idx) => ({ id: item.id, position: idx + 1 }));
    const mapPositions = Object.fromEntries(misesAJour.map(m => [m.id, m.position]));

    setDocuments(
      documents
        .map(d => (mapPositions[d.id] !== undefined ? { ...d, position: mapPositions[d.id] } : d))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    );

    await Promise.all(
      misesAJour.map(m => supabase.from('documents').update({ position: m.position }).eq('id', m.id))
    );
  }

  async function deplacerOrdreLien(indexDansListe, direction) {
    const cibleIndex = indexDansListe + direction;
    if (cibleIndex < 0 || cibleIndex >= liensDriveFiltres.length) return;

    const nouvelleListe = [...liensDriveFiltres];
    const temp = nouvelleListe[indexDansListe];
    nouvelleListe[indexDansListe] = nouvelleListe[cibleIndex];
    nouvelleListe[cibleIndex] = temp;

    const misesAJour = nouvelleListe.map((item, idx) => ({ id: item.id, position: idx + 1 }));
    const mapPositions = Object.fromEntries(misesAJour.map(m => [m.id, m.position]));

    setLiensDrive(
      liensDrive
        .map(l => (mapPositions[l.id] !== undefined ? { ...l, position: mapPositions[l.id] } : l))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    );

    await Promise.all(
      misesAJour.map(m => supabase.from('liens_drive').update({ position: m.position }).eq('id', m.id))
    );
  }

  // --- FILTRAGE POUR L'AFFICHAGE ---
  const docsDeLaSection = documents.filter(doc => doc.semestre === sectionActive);

  const tableauxDuModuleActif = tableaux.filter(
    t => t.semestre === sectionActive && t.module === moduleActif
  );

  const documentsFiltres = docsDeLaSection.filter(doc => {
    const matchRecherche = doc.titre.toLowerCase().includes(recherche.toLowerCase()) ||
                           doc.module.toLowerCase().includes(recherche.toLowerCase()) ||
                           (doc.tableau && doc.tableau.toLowerCase().includes(recherche.toLowerCase()));

    if (sectionActive === 'STAGES') {
      const matchDossierStage = 
        dossierStageActif === 'Tous' || 
        (dossierStageActif === 'Non classé' ? !doc.tableau : doc.tableau === dossierStageActif);
      return matchDossierStage && matchRecherche;
    }

    const matchModule = moduleActif === 'Tous' || doc.module === moduleActif;
    const matchTableau = 
      moduleActif === 'Tous' || 
      tableauActif === 'Tous' || 
      (tableauActif === 'Non classé' ? !doc.tableau : doc.tableau === tableauActif);

    return matchModule && matchTableau && matchRecherche;
  });

  const liensDriveFiltres = liensDrive.filter(lien => {
    const matchCat = lien.categorie === sousOngletDrive;
    const matchSearch = lien.titre.toLowerCase().includes(recherche.toLowerCase()) ||
                        (lien.description && lien.description.toLowerCase().includes(recherche.toLowerCase()));
    return matchCat && matchSearch;
  });

  const estSemestreActif = sectionActive === CONFIG_ANNEE.sem1.code || sectionActive === CONFIG_ANNEE.sem2.code;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* BARRE DE NAVIGATION */}
      <header className="bg-teal-700 text-white shadow-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setOnglet('consulter')}>
            <BookOpen className="w-7 h-7 text-teal-200" />
            <div>
              <h1 className="font-bold text-lg leading-tight">{CONFIG_ANNEE.titreSite}</h1>
              <p className="text-xs text-teal-200">{CONFIG_ANNEE.sousTitre}</p>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            <button
              onClick={() => setOnglet('consulter')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                onglet === 'consulter' ? 'bg-white text-teal-800' : 'text-teal-100 hover:bg-teal-600'
              }`}
            >
              Bibliothèque
            </button>
            <button
              onClick={() => setOnglet('deposer')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition ${
                onglet === 'deposer' ? 'bg-white text-teal-800' : 'bg-teal-600 text-white hover:bg-teal-500'
              }`}
            >
              <Upload className="w-4 h-4" /> Déposer
            </button>
            <button
              onClick={() => setOnglet('admin')}
              className={`p-2 rounded-lg transition relative ${
                onglet === 'admin' ? 'bg-amber-400 text-slate-900' : 'text-teal-200 hover:bg-teal-600'
              }`}
              title="Espace Validation Admin"
            >
              <ShieldCheck className="w-5 h-5" />
              {session && docsEnAttente.length > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs w-4 h-4 rounded-full flex items-center justify-center">
                  {docsEnAttente.length}
                </span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* CONTENU PRINCIPAL */}
      <main className="max-w-5xl w-full mx-auto px-4 py-6 flex-1">
        
        {/* ONGLET 1 : CONSULTER (SEMESTRE 1 / SEMESTRE 2 / STAGES / LIENS DRIVE) */}
        {onglet === 'consulter' && (
          <div className="space-y-5">
            {/* Barre des 4 grands onglets + Recherche */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col lg:flex-row gap-4 justify-between">
              <div className="flex flex-wrap bg-slate-100 p-1 rounded-lg gap-1 self-start">
                {[CONFIG_ANNEE.sem1, CONFIG_ANNEE.sem2].map(sem => (
                  <button
                    key={sem.code}
                    onClick={() => { setSectionActive(sem.code); setModuleActif('Tous'); setTableauActif('Tous'); }}
                    className={`px-4 py-2 rounded-md text-sm font-semibold transition ${
                      sectionActive === sem.code ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sem.label}
                  </button>
                ))}
                <button
                  onClick={() => { setSectionActive('STAGES'); setDossierStageActif('Tous'); }}
                  className={`px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-1.5 transition ${
                    sectionActive === 'STAGES' ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Stethoscope className="w-4 h-4" /> Stages
                </button>
                <button
                  onClick={() => setSectionActive('DRIVE')}
                  className={`px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-1.5 transition ${
                    sectionActive === 'DRIVE' ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <HardDrive className="w-4 h-4" /> Liens Drive & Ressources
                </button>
              </div>

              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder={
                    sectionActive === 'DRIVE' 
                      ? "Rechercher un Drive ou un livre..." 
                      : sectionActive === 'STAGES'
                        ? "Rechercher un rapport de stage, guide..."
                        : "Rechercher un cours (ex: Ostéologie, QCM...)"
                  }
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            {/* VUE A : SEMESTRE 1 OU SEMESTRE 2 */}
            {estSemestreActif && (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => { setModuleActif('Tous'); setTableauActif('Tous'); }}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      moduleActif === 'Tous' 
                        ? 'bg-slate-800 text-white border-slate-800' 
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    Tous les modules ({docsDeLaSection.length})
                  </button>
                  {(MODULES_PAR_SEMESTRE[sectionActive] || []).map(mod => {
                    const count = docsDeLaSection.filter(d => d.module === mod).length;
                    return (
                      <button
                        key={mod}
                        onClick={() => { setModuleActif(mod); setTableauActif('Tous'); }}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                          moduleActif === mod 
                            ? 'bg-teal-700 text-white border-teal-700' 
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-teal-50'
                        }`}
                      >
                        {mod} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Sous-dossiers / Tableaux du module sélectionné */}
                {moduleActif !== 'Tous' && tableauxDuModuleActif.length > 0 && (
                  <div className="bg-white p-3.5 rounded-xl border border-teal-100 shadow-sm space-y-2.5">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                      <Folder className="w-3.5 h-3.5 text-teal-600" /> Tableaux / Sous-matières • {moduleActif}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setTableauActif('Tous')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                          tableauActif === 'Tous'
                            ? 'bg-teal-800 text-white border-teal-800'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        Tout le module
                      </button>

                      {tableauxDuModuleActif.map(tab => {
                        const countTab = docsDeLaSection.filter(d => d.module === moduleActif && d.tableau === tab.nom).length;
                        return (
                          <button
                            key={tab.id}
                            onClick={() => setTableauActif(tab.nom)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition ${
                              tableauActif === tab.nom
                                ? 'bg-amber-500 text-slate-900 border-amber-500 shadow-sm'
                                : 'bg-amber-50/60 text-amber-900 border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            <Folder className="w-3.5 h-3.5" /> {tab.nom} ({countTab})
                          </button>
                        );
                      })}

                      {docsDeLaSection.some(d => d.module === moduleActif && !d.tableau) && (
                        <button
                          onClick={() => setTableauActif('Non classé')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                            tableauActif === 'Non classé'
                              ? 'bg-slate-700 text-white border-slate-700'
                              : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          Autres / Non classés
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

            {/* VUE B : STAGES */}
            {sectionActive === 'STAGES' && (
              <div className="bg-white p-4 rounded-xl border border-teal-100 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                    <Stethoscope className="w-4 h-4 text-teal-600" /> Dossiers Stages & Rapports
                  </p>
                  <button
                    onClick={() => { setCategorieDepot('STAGES'); setOnglet('deposer'); }}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    + Déposer un rapport de stage
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setDossierStageActif('Tous')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      dossierStageActif === 'Tous'
                        ? 'bg-teal-800 text-white border-teal-800'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Tous les stages ({docsDeLaSection.length})
                  </button>

                  {dossiersStages.map(dossier => {
                    const countDossier = docsDeLaSection.filter(d => d.tableau === dossier.nom).length;
                    return (
                      <button
                        key={dossier.id}
                        onClick={() => setDossierStageActif(dossier.nom)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition ${
                          dossierStageActif === dossier.nom
                            ? 'bg-amber-500 text-slate-900 border-amber-500 shadow-sm'
                            : 'bg-amber-50/60 text-amber-900 border-amber-200 hover:bg-amber-100'
                        }`}
                      >
                        <Folder className="w-3.5 h-3.5" /> {dossier.nom} ({countDossier})
                      </button>
                    );
                  })}

                  {docsDeLaSection.some(d => !d.tableau) && (
                    <button
                      onClick={() => setDossierStageActif('Non classé')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                        dossierStageActif === 'Non classé'
                          ? 'bg-slate-700 text-white border-slate-700'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      Autres / Non classés
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* LISTE DES DOCUMENTS (POUR SEMESTRES ET STAGES) */}
            {sectionActive !== 'DRIVE' && (
              chargement ? (
                <div className="text-center py-12 text-slate-500 flex flex-col items-center gap-2">
                  <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
                  <p>Chargement des documents...</p>
                </div>
              ) : documentsFiltres.length === 0 ? (
                <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
                  <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-600 font-medium">Aucun document disponible dans cette rubrique pour le moment.</p>
                  <button 
                    onClick={() => {
                      setCategorieDepot(sectionActive);
                      setOnglet('deposer');
                    }}
                    className="mt-3 text-sm text-teal-700 font-semibold hover:underline"
                  >
                    + Partager un document
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {documentsFiltres.map((doc, index) => {
                    const listeClassement = doc.semestre === 'STAGES'
                      ? dossiersStages
                      : tableaux.filter(t => t.semestre === doc.semestre && t.module === doc.module);

                    return (
                      <div key={doc.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-2">
                            <span className="inline-block px-2.5 py-0.5 bg-teal-50 text-teal-800 text-xs font-semibold rounded-md">
                              {doc.semestre === 'STAGES' ? 'Stages' : doc.module}
                            </span>
                            {doc.tableau && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold rounded-md">
                                <Folder className="w-3 h-3" /> {doc.tableau}
                              </span>
                            )}
                          </div>
                          <h3 className="font-bold text-slate-900 text-base">{doc.titre}</h3>
                          <p className="text-xs text-slate-400 mt-1">
                            Ajouté le {new Date(doc.created_at).toLocaleDateString('fr-FR')}
                          </p>
                        </div>

                        <div className="flex flex-col gap-2">
                          <a
                            href={doc.fichier_url.replace('/view?usp=drivesdk', '/preview')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 w-full py-2 bg-slate-900 hover:bg-teal-700 text-white text-sm font-medium rounded-lg transition"
                          >
                            <ExternalLink className="w-4 h-4" /> Ouvrir / Télécharger le PDF
                          </a>

                          {/* Contrôles Admin : Ordre (Monter/Descendre), Déplacer de dossier/tableau, Modifier le nom, Supprimer */}
                          {session && (
                            <div className="pt-2 border-t border-slate-100 space-y-2">
                              {!recherche.trim() && (
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    onClick={() => deplacerOrdreDocument(index, -1)}
                                    disabled={index === 0}
                                    className="inline-flex items-center justify-center gap-1 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 transition"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" /> Monter
                                  </button>
                                  <button
                                    onClick={() => deplacerOrdreDocument(index, 1)}
                                    disabled={index === documentsFiltres.length - 1}
                                    className="inline-flex items-center justify-center gap-1 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 transition"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" /> Descendre
                                  </button>
                                </div>
                              )}

                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-medium text-slate-500 shrink-0">
                                  {doc.semestre === 'STAGES' ? 'Dossier :' : 'Tableau :'}
                                </span>
                                <select
                                  value={doc.tableau || ''}
                                  onChange={(e) => deplacerDocumentTableau(doc, e.target.value)}
                                  className="w-full p-1.5 border border-slate-300 rounded-md text-xs bg-slate-50 text-slate-800"
                                >
                                  <option value="">Non classé</option>
                                  {listeClassement.map(item => (
                                    <option key={item.id} value={item.nom}>{item.nom}</option>
                                  ))}
                                </select>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  onClick={() => modifierNomDocument(doc)}
                                  className="inline-flex items-center justify-center gap-1.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg border border-amber-200 transition"
                                >
                                  <Pencil className="w-3.5 h-3.5" /> Modifier le nom
                                </button>
                                <button
                                  onClick={() => supprimerDocumentPublie(doc)}
                                  className="inline-flex items-center justify-center gap-1.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg border border-red-200 transition"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Supprimer
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* VUE C : LIENS DRIVE & AUTRES RESSOURCES */}
            {sectionActive === 'DRIVE' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setSousOngletDrive('FMPM')}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold border flex items-center gap-2 transition ${
                      sousOngletDrive === 'FMPM'
                        ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-teal-50'
                    }`}
                  >
                    <HardDrive className="w-4 h-4" /> Liens Drive FMPM ({liensDrive.filter(l => l.categorie === 'FMPM').length})
                  </button>
                  <button
                    onClick={() => setSousOngletDrive('AUTRES')}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold border flex items-center gap-2 transition ${
                      sousOngletDrive === 'AUTRES'
                        ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-teal-50'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" /> Liens Autres Ressources ({liensDrive.filter(l => l.categorie === 'AUTRES').length})
                  </button>
                </div>

                {liensDriveFiltres.length === 0 ? (
                  <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
                    <LinkIcon className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                    <p className="text-slate-600 font-medium">Aucun lien ajouté dans cette catégorie pour le moment.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {liensDriveFiltres.map((lien, index) => (
                      <div key={lien.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3">
                        <div>
                          <span className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-md mb-2 ${
                            lien.categorie === 'FMPM' 
                              ? 'bg-teal-50 text-teal-800' 
                              : 'bg-indigo-50 text-indigo-800'
                          }`}>
                            {lien.categorie === 'FMPM' ? 'Drive Cours FMPM' : 'Ressource Complémentaire'}
                          </span>
                          <h3 className="font-bold text-slate-900 text-base">{lien.titre}</h3>
                          {lien.description && (
                            <p className="text-xs text-slate-600 mt-1">{lien.description}</p>
                          )}
                        </div>

                        <div className="flex flex-col gap-2">
                          <a
                            href={lien.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 w-full py-2 bg-teal-700 hover:bg-teal-800 text-white text-sm font-medium rounded-lg transition"
                          >
                            <ExternalLink className="w-4 h-4" /> {lien.categorie === 'FMPM' ? 'Ouvrir le dossier Drive' : 'Ouvrir'}
                          </a>

                          {session && (
                            <div className="space-y-2 pt-2 border-t border-slate-100">
                              {!recherche.trim() && (
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    onClick={() => deplacerOrdreLien(index, -1)}
                                    disabled={index === 0}
                                    className="inline-flex items-center justify-center gap-1 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 transition"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" /> Monter
                                  </button>
                                  <button
                                    onClick={() => deplacerOrdreLien(index, 1)}
                                    disabled={index === liensDriveFiltres.length - 1}
                                    className="inline-flex items-center justify-center gap-1 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 transition"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" /> Descendre
                                  </button>
                                </div>
                              )}

                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  onClick={() => modifierLienDrive(lien)}
                                  className="inline-flex items-center justify-center gap-1.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-lg border border-amber-200 transition"
                                >
                                  <Pencil className="w-3.5 h-3.5" /> Modifier
                                </button>
                                <button
                                  onClick={() => supprimerLienDrive(lien)}
                                  className="inline-flex items-center justify-center gap-1.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold rounded-lg border border-red-200 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 2 : DÉPOSER UN DOCUMENT (RÉSUMÉ OU RAPPORT DE STAGE) */}
        {onglet === 'deposer' && (
          <div className="max-w-xl mx-auto bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-xl font-bold text-slate-900 mb-1">Partager un document avec la promo</h2>
            <p className="text-sm text-slate-500 mb-6">
              Cours, résumé, QCM ou rapport de stage : ton fichier sera vérifié et classé par un Admin avant publication.
            </p>

            {messageSucces && (
              <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <p>{messageSucces}</p>
              </div>
            )}

            <form onSubmit={gererEnvoiResume} className="space-y-4">
              <div className={categorieDepot === 'STAGES' ? 'grid grid-cols-1' : 'grid grid-cols-2 gap-3'}>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Rubrique *</label>
                  <select
                    value={categorieDepot}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCategorieDepot(val);
                      if (val !== 'STAGES') {
                        setModuleDepot(MODULES_PAR_SEMESTRE[val][0]);
                      }
                      setTableauDepot('');
                    }}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value={CONFIG_ANNEE.sem1.code}>{CONFIG_ANNEE.sem1.label}</option>
                    <option value={CONFIG_ANNEE.sem2.code}>{CONFIG_ANNEE.sem2.label}</option>
                    <option value="STAGES">Stages (Rapports, Guides...)</option>
                  </select>
                </div>

                {categorieDepot !== 'STAGES' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Module *</label>
                    <select
                      value={moduleDepot}
                      onChange={(e) => {
                        setModuleDepot(e.target.value);
                        setTableauDepot('');
                      }}
                      className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                    >
                      {(MODULES_PAR_SEMESTRE[categorieDepot] || []).map(mod => (
                        <option key={mod} value={mod}>{mod}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Sélection optionnelle du dossier de Stage */}
              {categorieDepot === 'STAGES' && dossiersStages.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Dossier Stage (Optionnel)</label>
                  <select
                    value={tableauDepot}
                    onChange={(e) => setTableauDepot(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">Laisser l'Admin classer</option>
                    {dossiersStages.map(d => (
                      <option key={d.id} value={d.nom}>{d.nom}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Sélection optionnelle du tableau de module */}
              {categorieDepot !== 'STAGES' && tableaux.filter(t => t.semestre === categorieDepot && t.module === moduleDepot).length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tableau / Sous-matière (Optionnel)</label>
                  <select
                    value={tableauDepot}
                    onChange={(e) => setTableauDepot(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">Laisser l'Admin classer</option>
                    {tableaux
                      .filter(t => t.semestre === categorieDepot && t.module === moduleDepot)
                      .map(t => (
                        <option key={t.id} value={t.nom}>{t.nom}</option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Titre du document *</label>
                <input
                  type="text"
                  required
                  placeholder={
                    categorieDepot === 'STAGES'
                      ? "Ex: Rapport de stage d'immersion - Centre de Santé..."
                      : "Ex: Anatomie du membre supérieur - Ostéologie"
                  }
                  value={titre}
                  onChange={(e) => setTitre(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fichier (PDF recommandé, max 35 MB) *</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.doc,.docx,.ppt,.pptx"
                  onChange={(e) => setFichier(e.target.files[0])}
                  className="w-full p-2 border border-slate-300 rounded-lg text-sm file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700"
                />
              </div>

              <button
                type="submit"
                disabled={envoiEnCours}
                className="w-full py-3 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-400 text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2 transition"
              >
                {envoiEnCours ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Envoi vers le cloud...</>
                ) : (
                  <><Upload className="w-4 h-4" /> Envoyer pour validation</>
                )}
              </button>
            </form>
          </div>
        )}

        {/* ONGLET 3 : ESPACE ADMIN */}
        {onglet === 'admin' && (
          <div className="max-w-3xl mx-auto">
            {!session ? (
              <div className="max-w-sm mx-auto bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-2 text-slate-800 font-bold text-lg mb-4">
                  <Lock className="w-5 h-5 text-teal-700" /> Espace Modération Admin
                </div>
                {erreurAdmin && <p className="text-red-600 text-xs mb-3">{erreurAdmin}</p>}
                <form onSubmit={connexionAdmin} className="space-y-3">
                  <input
                    type="email"
                    required
                    placeholder="Email administrateur"
                    value={emailAdmin}
                    onChange={(e) => setEmailAdmin(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Mot de passe"
                    value={mdpAdmin}
                    onChange={(e) => setMdpAdmin(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm"
                  />
                  <button type="submit" className="w-full py-2.5 bg-slate-900 text-white rounded-lg text-sm font-semibold">
                    Se connecter
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-6">
                {/* En-tête Admin */}
                <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200">
                  <div>
                    <h2 className="font-bold text-slate-900">Espace Administration MedArchive</h2>
                    <p className="text-xs text-slate-500">Gère tes tableaux, dossiers de stages, liens Drive et validations.</p>
                  </div>
                  <button
                    onClick={() => { supabase.auth.signOut(); setSession(null); }}
                    className="text-xs text-red-600 hover:underline flex items-center gap-1"
                  >
                    <LogOut className="w-4 h-4" /> Déconnexion
                  </button>
                </div>

                {/* BLOC 1 : GESTION DES LIENS GOOGLE DRIVE (FMPM & AUTRES RESSOURCES) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                    <HardDrive className="w-5 h-5 text-teal-700" /> Ajouter un Lien Google Drive / Ressource
                  </div>

                  <form onSubmit={ajouterLienDrive} className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={nouveauLienCat}
                        onChange={(e) => setNouveauLienCat(e.target.value)}
                        className="p-2 border border-slate-300 rounded-lg text-xs bg-white font-semibold"
                      >
                        <option value="FMPM">Liens Drive FMPM (Cours...)</option>
                        <option value="AUTRES">Liens Autres Ressources (Livres...)</option>
                      </select>

                      <input
                        type="text"
                        required
                        placeholder="Titre (ex: Drive Cours S1 2026)"
                        value={nouveauLienTitre}
                        onChange={(e) => setNouveauLienTitre(e.target.value)}
                        className="p-2 border border-slate-300 rounded-lg text-xs sm:col-span-2"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        placeholder="Description courte (Optionnel)"
                        value={nouveauLienDesc}
                        onChange={(e) => setNouveauLienDesc(e.target.value)}
                        className="p-2 border border-slate-300 rounded-lg text-xs"
                      />

                      <input
                        type="text"
                        required
                        placeholder="Coller le lien https://drive.google.com/..."
                        value={nouveauLienUrl}
                        onChange={(e) => setNouveauLienUrl(e.target.value)}
                        className="p-2 border border-slate-300 rounded-lg text-xs"
                      />

                      <button
                        type="submit"
                        className="py-2 px-3 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <Plus className="w-4 h-4" /> Publier le lien
                      </button>
                    </div>
                  </form>
                </div>

                {/* BLOC 2 : GESTION DES DOSSIERS DE STAGES */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                    <Stethoscope className="w-5 h-5 text-teal-700" /> Gestion des Dossiers de Stages
                  </div>

                  <form onSubmit={creerDossierStage} className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      required
                      placeholder="Nom du dossier (ex: Stage d'immersion, Guide externat, Topo...)"
                      value={nouveauDossierStage}
                      onChange={(e) => setNouveauDossierStage(e.target.value)}
                      className="flex-1 p-2 border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="submit"
                      className="py-2 px-4 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold transition"
                    >
                      + Créer le dossier Stage
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {dossiersStages.length === 0 ? (
                      <span className="text-xs text-slate-400 italic">Aucun dossier de stage créé pour le moment.</span>
                    ) : (
                      dossiersStages.map(dossier => (
                        <span
                          key={dossier.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg text-xs font-medium"
                        >
                          <Folder className="w-3.5 h-3.5 text-amber-600" /> {dossier.nom}
                          <button
                            type="button"
                            onClick={() => supprimerDossierStage(dossier)}
                            className="text-red-500 hover:text-red-700 ml-1"
                            title="Supprimer ce dossier"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* BLOC 3 : CRÉER ET GÉRER LES TABLEAUX DE MODULES */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                    <FolderPlus className="w-5 h-5 text-teal-700" /> Gestion des Tableaux par Module
                  </div>

                  <form onSubmit={creerTableau} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <select
                      value={nouveauTabSemestre}
                      onChange={(e) => {
                        setNouveauTabSemestre(e.target.value);
                        setNouveauTabModule(MODULES_PAR_SEMESTRE[e.target.value][0]);
                      }}
                      className="p-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                    >
                      <option value={CONFIG_ANNEE.sem1.code}>{CONFIG_ANNEE.sem1.label}</option>
                      <option value={CONFIG_ANNEE.sem2.code}>{CONFIG_ANNEE.sem2.label}</option>
                    </select>

                    <select
                      value={nouveauTabModule}
                      onChange={(e) => setNouveauTabModule(e.target.value)}
                      className="p-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                    >
                      {(MODULES_PAR_SEMESTRE[nouveauTabSemestre] || []).map(mod => (
                        <option key={mod} value={mod}>{mod}</option>
                      ))}
                    </select>

                    <input
                      type="text"
                      required
                      placeholder="Nom (ex: Ostéologie, QCM...)"
                      value={nouveauTabNom}
                      onChange={(e) => setNouveauTabNom(e.target.value)}
                      className="p-2 border border-slate-300 rounded-lg text-xs"
                    />

                    <button
                      type="submit"
                      className="py-2 px-3 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold transition"
                    >
                      + Créer le tableau
                    </button>
                  </form>

                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs text-slate-500 mb-2">
                      Tableaux actifs dans <span className="font-semibold text-slate-700">{nouveauTabModule} ({obtenirLabelSemestre(nouveauTabSemestre)})</span> :
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {tableaux.filter(t => t.semestre === nouveauTabSemestre && t.module === nouveauTabModule).length === 0 ? (
                        <span className="text-xs text-slate-400 italic">Aucun tableau créé pour ce module.</span>
                      ) : (
                        tableaux
                          .filter(t => t.semestre === nouveauTabSemestre && t.module === nouveauTabModule)
                          .map(tab => (
                            <span
                              key={tab.id}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg text-xs font-medium"
                            >
                              <Folder className="w-3.5 h-3.5 text-amber-600" /> {tab.nom}
                              <button
                                type="button"
                                onClick={() => supprimerTableau(tab)}
                                className="text-red-500 hover:text-red-700 ml-1"
                                title="Supprimer ce tableau"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </span>
                          ))
                      )}
                    </div>
                  </div>
                </div>

                {/* BLOC 4 : DOCUMENTS EN ATTENTE DE VALIDATION */}
                <div className="space-y-3">
                  <h3 className="font-bold text-slate-900 text-base px-1">
                    Fichiers en attente de vérification ({docsEnAttente.length})
                  </h3>

                  {docsEnAttente.length === 0 ? (
                    <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
                      Aucun fichier en attente. Tout est à jour !
                    </div>
                  ) : (
                    docsEnAttente.map((doc, index) => {
                      const estStage = doc.semestre === 'STAGES';
                      const listeSousDossiers = estStage
                        ? dossiersStages
                        : tableaux.filter(t => t.semestre === doc.semestre && t.module === doc.module);

                      return (
                        <div key={doc.id} className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm space-y-3">
                          <div className="flex flex-wrap justify-between items-start gap-2 gap-y-3">
                            <div className="flex-1 min-w-[220px]">
                              <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                                En attente • {obtenirLabelSemestre(doc.semestre)}
                              </span>
                              <input
                                type="text"
                                value={doc.titre}
                                onChange={(e) => {
                                  const copie = [...docsEnAttente];
                                  copie[index].titre = e.target.value;
                                  setDocsEnAttente(copie);
                                }}
                                className="w-full font-bold text-slate-900 mt-1.5 px-2 py-1 border border-slate-200 rounded text-sm focus:border-teal-600 focus:outline-none"
                              />
                            </div>

                            <a
                              href={doc.fichier_url.replace('/view?usp=drivesdk', '/preview')}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                            >
                              <Eye className="w-4 h-4" /> Vérifier le fichier
                            </a>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                            <select
                              value={doc.semestre}
                              onChange={(e) => {
                                const val = e.target.value;
                                const copie = [...docsEnAttente];
                                copie[index].semestre = val;
                                copie[index].module = val === 'STAGES' ? 'Stages' : MODULES_PAR_SEMESTRE[val][0];
                                copie[index].tableau = '';
                                setDocsEnAttente(copie);
                              }}
                              className="p-1.5 border border-slate-300 rounded text-xs bg-white font-medium"
                            >
                              <option value={CONFIG_ANNEE.sem1.code}>{CONFIG_ANNEE.sem1.code}</option>
                              <option value={CONFIG_ANNEE.sem2.code}>{CONFIG_ANNEE.sem2.code}</option>
                              <option value="STAGES">Stages</option>
                            </select>

                            {!estStage && (
                              <select
                                value={doc.module}
                                onChange={(e) => {
                                  const copie = [...docsEnAttente];
                                  copie[index].module = e.target.value;
                                  copie[index].tableau = '';
                                  setDocsEnAttente(copie);
                                }}
                                className="p-1.5 border border-slate-300 rounded text-xs bg-white"
                              >
                                {(MODULES_PAR_SEMESTRE[doc.semestre] || []).map(m => (
                                  <option key={m} value={m}>{m}</option>
                                ))}
                              </select>
                            )}

                            <select
                              value={doc.tableau || ''}
                              onChange={(e) => {
                                const copie = [...docsEnAttente];
                                copie[index].tableau = e.target.value;
                                setDocsEnAttente(copie);
                              }}
                              className="p-1.5 border border-amber-300 rounded text-xs bg-amber-50/50 text-slate-800"
                            >
                              <option value="">{estStage ? 'Dossier : Non classé' : 'Tableau : Non classé'}</option>
                              {listeSousDossiers.map(t => (
                                <option key={t.id} value={t.nom}>{t.nom}</option>
                              ))}
                            </select>

                            <div className="flex-1" />

                            <button
                              onClick={() => refuserDocument(doc)}
                              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-semibold flex items-center gap-1"
                            >
                              <XCircle className="w-4 h-4" /> Refuser
                            </button>
                            <button
                              onClick={() => validerDocument(doc)}
                              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                            >
                              <CheckCircle className="w-4 h-4" /> Approuver et publier
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* PIED DE PAGE */}
      <footer className="bg-white border-t border-slate-200 py-4 px-4 mt-8">
        <div className="max-w-5xl mx-auto text-center text-xs text-slate-500 space-y-1">
          <p className="font-semibold text-slate-700">
            MedArchive • Plateforme collaborative des résumés de la promo {CONFIG_ANNEE.promo}
          </p>
          <p>
            Fiches de révision, QCM, rapports de stage et ressources partagés par et pour les étudiants.
          </p>
        </div>
      </footer>
    </div>
  );
}

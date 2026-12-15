import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { 
  BookOpen, Upload, ShieldCheck, Search, FileText, Folder, FolderPlus,
  CheckCircle, XCircle, Eye, LogOut, Lock, Loader2, ExternalLink, Pencil, Trash2 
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

// --- LISTE DES MODULES ---
const MODULES_PAR_SEMESTRE = {
  S1: [
    "Anatomie 1",
    "Histologie-Embryologie",
    "Biostatistique et Santé publique",
    "Biologie et génétique fondamentale",
    "Chimie-Biochimie",
    "Méthodologie de travail universitaire"
  ],
  S2: [
    "Anatomie 2",
    "Hématologie-Immunologie",
    "Bactériologie-Virologie",
    "Physiologie 1",
    "Biophysique",
    "Anglais"
  ]
};

export default function App() {
  // Navigation & États
  const [onglet, setOnglet] = useState('consulter'); // 'consulter' | 'deposer' | 'admin'
  const [semestreActif, setSemestreActif] = useState('S1');
  const [moduleActif, setModuleActif] = useState('Tous');
  const [tableauActif, setTableauActif] = useState('Tous');
  const [recherche, setRecherche] = useState('');
  
  // Données
  const [documents, setDocuments] = useState([]);
  const [tableaux, setTableaux] = useState([]);
  const [chargement, setChargement] = useState(true);
  
  // Formulaire de dépôt étudiant
  const [titre, setTitre] = useState('');
  const [semestreDepot, setSemestreDepot] = useState('S1');
  const [moduleDepot, setModuleDepot] = useState(MODULES_PAR_SEMESTRE.S1[0]);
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

  // Création d'un tableau (Admin)
  const [nouveauTabSemestre, setNouveauTabSemestre] = useState('S1');
  const [nouveauTabModule, setNouveauTabModule] = useState(MODULES_PAR_SEMESTRE.S1[0]);
  const [nouveauTabNom, setNouveauTabNom] = useState('');

  // Charger les documents et tableaux au démarrage
  useEffect(() => {
    chargerDonnees();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) chargerDocumentsEnAttente();
    });
  }, []);

  async function chargerDonnees() {
    setChargement(true);
    const [docsRes, tabsRes] = await Promise.all([
      supabase
        .from('documents')
        .select('*')
        .eq('statut', 'valide')
        .order('created_at', { ascending: false }),
      supabase
        .from('tableaux')
        .select('*')
        .order('nom', { ascending: true })
    ]);
    
    if (!docsRes.error && docsRes.data) setDocuments(docsRes.data);
    if (!tabsRes.error && tabsRes.data) setTableaux(tabsRes.data);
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

  // Envoi d'un résumé par un étudiant vers Google Drive
  async function gererEnvoiResume(e) {
    e.preventDefault();
    if (!fichier || !titre.trim()) return;

    if (fichier.size > 35 * 1024 * 1024) {
      alert("Ce fichier dépasse 35 Mo. Compresse le PDF avant de l'envoyer.");
      return;
    }

    setEnvoiEnCours(true);
    setMessageSucces('');

    try {
      // 1. Convertir le fichier et l'envoyer vers Google Drive (400 Go)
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

      // 2. Enregistrer dans Supabase avec statut "en_attente"
      const { error: dbError } = await supabase
        .from('documents')
        .insert([{
          titre: titre.trim(),
          semestre: semestreDepot,
          module: moduleDepot,
          tableau: tableauDepot || '',
          auteur: 'Promo',
          fichier_url: driveResult.url,
          statut: 'en_attente'
        }]);

      if (dbError) throw dbError;

      // Réinitialiser le formulaire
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

  // Créer un nouveau tableau / sous-dossier (Admin)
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
      alert("Erreur lors de la création du tableau : " + error.message);
    }
  }

  // Supprimer un tableau (Admin)
  async function supprimerTableau(tab) {
    if (!confirm(`Supprimer le tableau "${tab.nom}" ? Les fichiers qu'il contient resteront dans le module mais seront marqués "Non classé".`)) return;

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

  // Valider un résumé en attente (Admin)
  async function validerDocument(doc) {
    const { error } = await supabase
      .from('documents')
      .update({ 
        statut: 'valide', 
        titre: doc.titre.trim(),
        module: doc.module, 
        semestre: doc.semestre,
        tableau: doc.tableau || ''
      })
      .eq('id', doc.id);

    if (!error) {
      setDocsEnAttente(docsEnAttente.filter(d => d.id !== doc.id));
      chargerDonnees();
    }
  }

  // Refuser un résumé en attente (Admin)
  async function refuserDocument(doc) {
    if (!confirm("Supprimer ce fichier de la liste d'attente ?")) return;
    
    await supabase.from('documents').delete().eq('id', doc.id);
    setDocsEnAttente(docsEnAttente.filter(d => d.id !== doc.id));
  }

  // Déplacer un résumé déjà publié vers un autre tableau (Admin)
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

  // Modifier le nom d'un résumé déjà publié (Admin)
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

  // Supprimer un résumé déjà publié (Admin)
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

  // Helpers de filtrage
  const docsDuSemestre = documents.filter(doc => doc.semestre === semestreActif);
  const tableauxDuModuleActif = tableaux.filter(
    t => t.semestre === semestreActif && t.module === moduleActif
  );

  const documentsFiltres = docsDuSemestre.filter(doc => {
    const matchModule = moduleActif === 'Tous' || doc.module === moduleActif;
    const matchTableau = 
      moduleActif === 'Tous' || 
      tableauActif === 'Tous' || 
      (tableauActif === 'Non classé' ? !doc.tableau : doc.tableau === tableauActif);
    const matchRecherche = doc.titre.toLowerCase().includes(recherche.toLowerCase()) ||
                           doc.module.toLowerCase().includes(recherche.toLowerCase()) ||
                           (doc.tableau && doc.tableau.toLowerCase().includes(recherche.toLowerCase()));
    return matchModule && matchTableau && matchRecherche;
  });

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* BARRE DE NAVIGATION */}
      <header className="bg-teal-700 text-white shadow-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setOnglet('consulter')}>
            <BookOpen className="w-7 h-7 text-teal-200" />
            <div>
              <h1 className="font-bold text-lg leading-tight">MedArchive • 1ère Année</h1>
              <p className="text-xs text-teal-200">Bibliothèque Cloud de la Promo</p>
            </div>
          </div>

          <nav className="flex items-center gap-2">
            <button
              onClick={() => setOnglet('consulter')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                onglet === 'consulter' ? 'bg-white text-teal-800' : 'text-teal-100 hover:bg-teal-600'
              }`}
            >
              Résumés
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
        
        {/* ONGLET 1 : CONSULTER LES RÉSUMÉS */}
        {onglet === 'consulter' && (
          <div className="space-y-5">
            {/* Sélecteur S1 / S2 + Barre de recherche */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row gap-4 justify-between">
              <div className="flex bg-slate-100 p-1 rounded-lg self-start">
                {['S1', 'S2'].map(sem => (
                  <button
                    key={sem}
                    onClick={() => { 
                      setSemestreActif(sem); 
                      setModuleActif('Tous'); 
                      setTableauActif('Tous'); 
                    }}
                    className={`px-5 py-2 rounded-md text-sm font-semibold transition ${
                      semestreActif === sem ? 'bg-teal-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semestre {sem === 'S1' ? '1' : '2'}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Rechercher un cours (ex: Ostéologie, QCM, Cycle de Krebs...)"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            {/* Filtres par Modules */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => { setModuleActif('Tous'); setTableauActif('Tous'); }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  moduleActif === 'Tous' 
                    ? 'bg-slate-800 text-white border-slate-800' 
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                Tous les modules ({docsDuSemestre.length})
              </button>
              {MODULES_PAR_SEMESTRE[semestreActif].map(mod => {
                const count = docsDuSemestre.filter(d => d.module === mod).length;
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
                    const countTab = docsDuSemestre.filter(d => d.module === moduleActif && d.tableau === tab.nom).length;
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

                  {docsDuSemestre.some(d => d.module === moduleActif && !d.tableau) && (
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

            {/* Liste des documents */}
            {chargement ? (
              <div className="text-center py-12 text-slate-500 flex flex-col items-center gap-2">
                <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
                <p>Chargement des documents...</p>
              </div>
            ) : documentsFiltres.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
                <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-slate-600 font-medium">Aucun document disponible dans cette rubrique pour le moment.</p>
                <button 
                  onClick={() => setOnglet('deposer')}
                  className="mt-3 text-sm text-teal-700 font-semibold hover:underline"
                >
                  + Partager un document
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {documentsFiltres.map(doc => {
                  const tableauxDisponibles = tableaux.filter(
                    t => t.semestre === doc.semestre && t.module === doc.module
                  );

                  return (
                    <div key={doc.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-2">
                          <span className="inline-block px-2.5 py-0.5 bg-teal-50 text-teal-800 text-xs font-semibold rounded-md">
                            {doc.module}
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

                        {/* Contrôles Admin : Déplacer de tableau, Modifier le nom, Supprimer */}
                        {session && (
                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-medium text-slate-500 shrink-0">Tableau :</span>
                              <select
                                value={doc.tableau || ''}
                                onChange={(e) => deplacerDocumentTableau(doc, e.target.value)}
                                className="w-full p-1.5 border border-slate-300 rounded-md text-xs bg-slate-50 text-slate-800"
                              >
                                <option value="">Non classé</option>
                                {tableauxDisponibles.map(t => (
                                  <option key={t.id} value={t.nom}>{t.nom}</option>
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
            )}
          </div>
        )}

        {/* ONGLET 2 : DÉPOSER UN RÉSUMÉ */}
        {onglet === 'deposer' && (
          <div className="max-w-xl mx-auto bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-xl font-bold text-slate-900 mb-1">Partager un document avec la promo</h2>
            <p className="text-sm text-slate-500 mb-6">
              Ton fichier sera vérifié et classé par un Admin avant d'être publié.
            </p>

            {messageSucces && (
              <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm flex items-start gap-2">
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <p>{messageSucces}</p>
              </div>
            )}

            <form onSubmit={gererEnvoiResume} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Semestre *</label>
                  <select
                    value={semestreDepot}
                    onChange={(e) => {
                      setSemestreDepot(e.target.value);
                      setModuleDepot(MODULES_PAR_SEMESTRE[e.target.value][0]);
                      setTableauDepot('');
                    }}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="S1">Semestre 1</option>
                    <option value="S2">Semestre 2</option>
                  </select>
                </div>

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
                    {MODULES_PAR_SEMESTRE[semestreDepot].map(mod => (
                      <option key={mod} value={mod}>{mod}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Sélection optionnelle du tableau si des tableaux existent déjà pour ce module */}
              {tableaux.filter(t => t.semestre === semestreDepot && t.module === moduleDepot).length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tableau / Sous-matière (Optionnel)</label>
                  <select
                    value={tableauDepot}
                    onChange={(e) => setTableauDepot(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="">Laisser l'Admin classer</option>
                    {tableaux
                      .filter(t => t.semestre === semestreDepot && t.module === moduleDepot)
                      .map(t => (
                        <option key={t.id} value={t.nom}>{t.nom}</option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Titre du cours ou chapitre *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Anatomie du membre supérieur - Ostéologie"
                  value={titre}
                  onChange={(e) => setTitre(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fichier (PDF recommandé, max 35 Mo) *</label>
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
                    <p className="text-xs text-slate-500">Crée tes tableaux de classement et valide les fichiers envoyés.</p>
                  </div>
                  <button
                    onClick={() => { supabase.auth.signOut(); setSession(null); }}
                    className="text-xs text-red-600 hover:underline flex items-center gap-1"
                  >
                    <LogOut className="w-4 h-4" /> Déconnexion
                  </button>
                </div>

                {/* BLOC A : CRÉER ET GÉRER LES TABLEAUX (SOUS-DOSSIERS) */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-slate-900 font-bold text-base">
                    <FolderPlus className="w-5 h-5 text-teal-700" /> Gestion des Tableaux (Sous-matières / Dossiers)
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
                      <option value="S1">Semestre 1</option>
                      <option value="S2">Semestre 2</option>
                    </select>

                    <select
                      value={nouveauTabModule}
                      onChange={(e) => setNouveauTabModule(e.target.value)}
                      className="p-2 border border-slate-300 rounded-lg text-xs bg-white font-medium"
                    >
                      {MODULES_PAR_SEMESTRE[nouveauTabSemestre].map(mod => (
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

                  {/* Liste des tableaux existants pour le module sélectionné */}
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs text-slate-500 mb-2">
                      Tableaux actifs dans <span className="font-semibold text-slate-700">{nouveauTabModule} ({nouveauTabSemestre})</span> :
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

                {/* BLOC B : DOCUMENTS EN ATTENTE DE VALIDATION */}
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
                      const tabsDisponibles = tableaux.filter(
                        t => t.semestre === doc.semestre && t.module === doc.module
                      );

                      return (
                        <div key={doc.id} className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm space-y-3">
                          <div className="flex flex-wrap justify-between items-start gap-2 gap-y-3">
                            <div className="flex-1 min-w-[220px]">
                              <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                                En attente • {doc.semestre}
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
                                title="Modifier le nom avant publication"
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

                          {/* Choix du Module et du Tableau par l'Admin */}
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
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
                              {MODULES_PAR_SEMESTRE[doc.semestre].map(m => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>

                            <select
                              value={doc.tableau || ''}
                              onChange={(e) => {
                                const copie = [...docsEnAttente];
                                copie[index].tableau = e.target.value;
                                setDocsEnAttente(copie);
                              }}
                              className="p-1.5 border border-amber-300 rounded text-xs bg-amber-50/50 text-slate-800"
                            >
                              <option value="">Tableau : Non classé</option>
                              {tabsDisponibles.map(t => (
                                <option key={t.id} value={t.nom}>Tableau : {t.nom}</option>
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
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { 
  BookOpen, Upload, ShieldCheck, Search, FileText, 
  CheckCircle, XCircle, Eye, LogOut, Lock, Loader2, ExternalLink 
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
  const [recherche, setRecherche] = useState('');
  
  // Données
  const [documents, setDocuments] = useState([]);
  const [chargement, setChargement] = useState(true);
  
  // Formulaire de dépôt étudiant
  const [titre, setTitre] = useState('');
  const [semestreDepot, setSemestreDepot] = useState('S1');
  const [moduleDepot, setModuleDepot] = useState(MODULES_PAR_SEMESTRE.S1[0]);
  const [auteur, setAuteur] = useState('');
  const [fichier, setFichier] = useState(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [messageSucces, setMessageSucces] = useState('');

  // Espace Admin
  const [session, setSession] = useState(null);
  const [emailAdmin, setEmailAdmin] = useState('');
  const [mdpAdmin, setMdpAdmin] = useState('');
  const [erreurAdmin, setErreurAdmin] = useState('');
  const [docsEnAttente, setDocsEnAttente] = useState([]);

  // Charger les documents validés au démarrage
  useEffect(() => {
    chargerDocumentsValides();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) chargerDocumentsEnAttente();
    });
  }, []);

  async function chargerDocumentsValides() {
    setChargement(true);
    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .eq('statut', 'valide')
      .order('created_at', { ascending: false });
    
    if (!error && data) setDocuments(data);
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

    setEnvoiEnCours(true);
    setMessageSucces('');

    try {
      // 1. Convertir le fichier et l'envoyer vers ton Google Drive (400 Go)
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

      // 2. Enregistrer le lien Google Drive dans la base de données avec statut "en_attente"
      const { error: dbError } = await supabase
        .from('documents')
        .insert([{
          titre: titre.trim(),
          semestre: semestreDepot,
          module: moduleDepot,
          auteur: auteur.trim() || 'Anonyme',
          fichier_url: driveResult.url,
          statut: 'en_attente'
        }]);

      if (dbError) throw dbError;

      // Réinitialiser le formulaire
      setTitre('');
      setAuteur('');
      setFichier(null);
      e.target.reset();
      setMessageSucces('Merci ! Ton résumé a bien été envoyé. Il sera visible par la promo dès validation par un Admin.');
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

  // Valider un résumé (Admin)
  async function validerDocument(doc) {
    const { error } = await supabase
      .from('documents')
      .update({ statut: 'valide', module: doc.module, semestre: doc.semestre })
      .eq('id', doc.id);

    if (!error) {
      setDocsEnAttente(docsEnAttente.filter(d => d.id !== doc.id));
      chargerDocumentsValides();
    }
  }

  // Refuser un résumé (Admin)
  async function refuserDocument(doc) {
    if (!confirm("Supprimer ce résumé de la liste d'attente ?")) return;
    
    await supabase.from('documents').delete().eq('id', doc.id);
    setDocsEnAttente(docsEnAttente.filter(d => d.id !== doc.id));
  }

  // Filtrage des documents affichés aux étudiants
  const documentsFiltres = documents.filter(doc => {
    const matchSemestre = doc.semestre === semestreActif;
    const matchModule = moduleActif === 'Tous' || doc.module === moduleActif;
    const matchRecherche = doc.titre.toLowerCase().includes(recherche.toLowerCase()) ||
                           doc.module.toLowerCase().includes(recherche.toLowerCase());
    return matchSemestre && matchModule && matchRecherche;
  });

  return (
    <div className="min-h-screen flex flex-col">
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
          <div className="space-y-6">
            {/* Sélecteur S1 / S2 + Barre de recherche */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row gap-4 justify-between">
              <div className="flex bg-slate-100 p-1 rounded-lg self-start">
                {['S1', 'S2'].map(sem => (
                  <button
                    key={sem}
                    onClick={() => { setSemestreActif(sem); setModuleActif('Tous'); }}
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
                  placeholder="Rechercher un cours (ex: Ostéologie, Cycle de Krebs...)"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            {/* Filtres par Modules */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setModuleActif('Tous')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  moduleActif === 'Tous' 
                    ? 'bg-slate-800 text-white border-slate-800' 
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                Tous les modules ({semestreActif})
              </button>
              {MODULES_PAR_SEMESTRE[semestreActif].map(mod => (
                <button
                  key={mod}
                  onClick={() => setModuleActif(mod)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    moduleActif === mod 
                      ? 'bg-teal-700 text-white border-teal-700' 
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-teal-50'
                  }`}
                >
                  {mod}
                </button>
              ))}
            </div>

            {/* Liste des documents */}
            {chargement ? (
              <div className="text-center py-12 text-slate-500 flex flex-col items-center gap-2">
                <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
                <p>Chargement des résumés...</p>
              </div>
            ) : documentsFiltres.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-slate-300 p-10 text-center">
                <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-slate-600 font-medium">Aucun résumé disponible dans cette catégorie pour le moment.</p>
                <button 
                  onClick={() => setOnglet('deposer')}
                  className="mt-3 text-sm text-teal-700 font-semibold hover:underline"
                >
                  + Être le premier à partager un résumé
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {documentsFiltres.map(doc => (
                  <div key={doc.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between gap-3">
                    <div>
                      <span className="inline-block px-2.5 py-0.5 bg-teal-50 text-teal-800 text-xs font-semibold rounded-md mb-2">
                        {doc.module}
                      </span>
                      <h3 className="font-bold text-slate-900 text-base">{doc.titre}</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Partagé par <span className="font-medium text-slate-700">{doc.auteur}</span> • {new Date(doc.created_at).toLocaleDateString('fr-FR')}
                      </p>
                    </div>
                    <a
                      href={doc.fichier_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full py-2 bg-slate-900 hover:bg-teal-700 text-white text-sm font-medium rounded-lg transition"
                    >
                      <ExternalLink className="w-4 h-4" /> Ouvrir / Télécharger le PDF
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 2 : DÉPOSER UN RÉSUMÉ */}
        {onglet === 'deposer' && (
          <div className="max-w-xl mx-auto bg-white p-6 rounded-xl shadow-sm border border-slate-200">
            <h2 className="text-xl font-bold text-slate-900 mb-1">Partager un résumé avec la promo</h2>
            <p className="text-sm text-slate-500 mb-6">
              Ton fichier sera vérifié par un Admin avant d'être publié dans le module correspondant.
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
                    onChange={(e) => setModuleDepot(e.target.value)}
                    className="w-full p-2.5 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    {MODULES_PAR_SEMESTRE[semestreDepot].map(mod => (
                      <option key={mod} value={mod}>{mod}</option>
                    ))}
                  </select>
                </div>
              </div>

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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ton nom ou pseudo (Optionnel)</label>
                <input
                  type="text"
                  placeholder="Ex: Sara B. (laisser vide pour Anonyme)"
                  value={auteur}
                  onChange={(e) => setAuteur(e.target.value)}
                  className="w-full p-2.5 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Fichier (PDF recommandé) *</label>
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
              <div className="space-y-4">
                <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200">
                  <div>
                    <h2 className="font-bold text-slate-900">Résumés en attente de vérification ({docsEnAttente.length})</h2>
                    <p className="text-xs text-slate-500">Vérifie le contenu et le module avant de publier.</p>
                  </div>
                  <button
                    onClick={() => { supabase.auth.signOut(); setSession(null); }}
                    className="text-xs text-red-600 hover:underline flex items-center gap-1"
                  >
                    <LogOut className="w-4 h-4" /> Déconnexion
                  </button>
                </div>

                {docsEnAttente.length === 0 ? (
                  <div className="bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500 text-sm">
                    Aucun résumé en attente. Tout est à jour !
                  </div>
                ) : (
                  docsEnAttente.map((doc, index) => (
                    <div key={doc.id} className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm space-y-3">
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div>
                          <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                            En attente • {doc.semestre}
                          </span>
                          <h3 className="font-bold text-slate-900 mt-1">{doc.titre}</h3>
                          <p className="text-xs text-slate-500">Auteur : {doc.auteur}</p>
                        </div>

                        <a
                          href={doc.fichier_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Eye className="w-4 h-4" /> Vérifier le fichier
                        </a>
                      </div>

                      {/* Permet à l'admin de corriger le module si l'étudiant s'est trompé */}
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <span className="text-xs text-slate-500">Module classé :</span>
                        <select
                          value={doc.module}
                          onChange={(e) => {
                            const copie = [...docsEnAttente];
                            copie[index].module = e.target.value;
                            setDocsEnAttente(copie);
                          }}
                          className="p-1.5 border border-slate-300 rounded text-xs bg-white"
                        >
                          {MODULES_PAR_SEMESTRE[doc.semestre].map(m => (
                            <option key={m} value={m}>{m}</option>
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
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

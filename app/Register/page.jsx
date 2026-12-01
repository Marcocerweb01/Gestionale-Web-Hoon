"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";

const Registrazione = () => {
  const router = useRouter();
  const { data: session } = useSession();
  const [info, setInfo] = useState({
    nome: "",
    cognome: "",
    email: "",
    numerotelefonico: "",
    password: "",
    partitaIva: "",
    ruolo: { nome: "", dettagli: {} },
  });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const handleInput = (e) => {
    const { name, value } = e.target;

    if (name.startsWith("ruolo.")) {
      const fieldName = name.split(".")[1];
      setInfo((prev) => ({
        ...prev,
        ruolo: { ...prev.ruolo, [fieldName]: value },
      }));
    } else {
      setInfo((prev) => ({ ...prev, [name]: value }));
    }
  };

  const handleDettagliInput = (e) => {
    const { name, value } = e.target;
    setInfo((prev) => ({
      ...prev,
      ruolo: {
        ...prev.ruolo,
        dettagli: { ...prev.ruolo.dettagli, [name]: value },
      },
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if ( !info.email || !info.password || !info.ruolo.nome) {
      setError("Compila tutti i campi obbligatori.");
      return;
    }

    try {
      setPending(true);
      console.log(info);
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(info),
      });
      console.log(res)
      if (res.ok) {
        // ✨ Invalida cache per TUTTI i tipi di utente, non solo collaboratori
        if (typeof window !== 'undefined') {
          // Evento specifico per collaboratori
          if (info.ruolo.nome === 'collaboratore') {
            window.dispatchEvent(new CustomEvent('collaboratori-updated'));
          }
          // Evento generico per tutti gli utenti
          window.dispatchEvent(new CustomEvent('users-updated'));
        }
        
        // ✨ Piccolo delay per assicurarsi che il database sia aggiornato
        setTimeout(() => {
          router.push("/");
        }, 500);
      } else {
        const errorData = await res.json();
        setError(errorData.message || "Errore nella registrazione.");
      }
    } catch (err) {
      console.error("Errore durante la registrazione:", err);
      console.log(err)
      setError("Errore del server. Riprova più tardi.");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-primary to-primary-600 px-8 py-6">
            <h2 className="text-3xl font-bold text-black">Registrazione</h2>
            <p className="text-primary-100 mt-1">Crea il tuo account per accedere alla piattaforma</p>
          </div>
          
          <form onSubmit={handleSubmit} className="p-8 space-y-6">
            {/* Ruolo */}
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-gray-700">
                Ruolo <span className="text-red-500">*</span>
              </label>
              <select
                name="ruolo.nome"
                onChange={handleInput}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              >
                <option value="">Seleziona un ruolo</option>
                <option value="azienda">Azienda</option>
                <option value="contatto">Contatto</option>
                <option value="collaboratore">Collaboratore</option>
                {session?.user?.isSuperAdmin && (
                  <>
                    <option value="amministratore">Amministratore</option>
                    <option value="segretaria">Segretaria</option>
                    <option value="hoon_lab">Hoon Lab</option>
                  </>
                )}
              </select>
            </div>

            {/* Campi specifici per Azienda */}
            {info.ruolo.nome === "azienda" && (
              <div className="space-y-6 p-6 bg-blue-50 rounded-lg border border-blue-200">
                <h3 className="text-lg font-semibold text-blue-900 mb-4">Informazioni Azienda</h3>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-gray-700">
                      Ragione Sociale <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="ragioneSociale"
                      onChange={handleDettagliInput}
                      required
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                      placeholder="Inserisci la ragione sociale"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-gray-700">
                      Etichetta <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="etichetta"
                      onChange={handleDettagliInput}
                      required
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                      placeholder="Nome commerciale"
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-700">
                    Indirizzo
                  </label>
                  <input
                    type="text"
                    name="indirizzo"
                    onChange={handleDettagliInput}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    placeholder="Via, numero civico, città"
                  />
                </div>
              </div>
            )}

            {/* Campi specifici per Collaboratore */}
            {info.ruolo.nome === "collaboratore" && (
              <div className="space-y-6 p-6 bg-green-50 rounded-lg border border-green-200">
                <h3 className="text-lg font-semibold text-green-900 mb-4">Informazioni Collaboratore</h3>
                
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-700 mb-3">
                    Seleziona almeno una specializzazione <span className="text-red-500">*</span>
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[
                      { value: "commerciale", label: "Commerciale", icon: "💼" },
                      { value: "smm", label: "Social Media Manager", icon: "📱" },
                      { value: "web designer", label: "Web Designer", icon: "🎨" },
                      { value: "seo", label: "SEO", icon: "🔍" },
                      { value: "google ads", label: "Google ADS", icon: "📢" },
                      { value: "meta ads", label: "Meta ADS", icon: "📱" },
                      { value: "fotografo", label: "Fotografo", icon: "📷" },
                      { value: "videomaker", label: "Videomaker", icon: "🎥" },
                      { value: "supporto", label: "Supporto", icon: "🤝" }
                    ].map((ruolo) => (
                      <label
                        key={ruolo.value}
                        className="flex items-center space-x-3 p-3 bg-white border-2 border-gray-200 rounded-lg cursor-pointer hover:border-green-400 transition-colors"
                      >
                        <input
                          type="checkbox"
                          name="subRoles"
                          value={ruolo.value}
                          onChange={(e) => {
                            const currentRoles = info.ruolo.dettagli.subRoles || [];
                            const newRoles = e.target.checked
                              ? [...currentRoles, ruolo.value]
                              : currentRoles.filter(r => r !== ruolo.value);
                            setInfo(prev => ({
                              ...prev,
                              ruolo: {
                                ...prev.ruolo,
                                dettagli: {
                                  ...prev.ruolo.dettagli,
                                  subRoles: newRoles
                                }
                              }
                            }));
                          }}
                          checked={(info.ruolo.dettagli.subRoles || []).includes(ruolo.value)}
                          className="w-5 h-5 text-green-600 border-gray-300 rounded focus:ring-green-500"
                        />
                        <span className="text-sm font-medium text-gray-700">
                          {ruolo.icon} {ruolo.label}
                        </span>
                      </label>
                    ))}
                  </div>
                  {info.ruolo.dettagli.subRoles && info.ruolo.dettagli.subRoles.length > 0 && (
                    <div className="mt-2 text-sm text-green-700">
                      ✓ {info.ruolo.dettagli.subRoles.length} specializzazione/i selezionate
                    </div>
                  )}
                </div>

                {session?.user?.isSuperAdmin && (
                <label className="flex items-start gap-3 rounded-lg border-2 border-purple-200 bg-white p-4 cursor-pointer hover:border-purple-400 transition-colors">
                  <input
                    type="checkbox"
                    checked={Boolean(info.ruolo.dettagli.isAdmin)}
                    onChange={(e) => setInfo((prev) => ({
                      ...prev,
                      ruolo: {
                        ...prev.ruolo,
                        dettagli: {
                          ...prev.ruolo.dettagli,
                          isAdmin: e.target.checked,
                        },
                      },
                    }))}
                    className="mt-0.5 h-5 w-5 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-purple-900">Anche amministratore</span>
                    <span className="mt-1 block text-xs text-gray-600">Mostra nello stesso account sia la dashboard operativa sia gli strumenti di amministrazione.</span>
                  </span>
                </label>
                )}
              </div>
            )}

            {/* Informazioni Personali */}
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-gray-900">Informazioni Personali</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-700">Nome</label>
                  <input
                    type="text"
                    name="nome"
                    onChange={handleInput}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    placeholder="Il tuo nome"
                  />
                </div>
                
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-gray-700">Cognome</label>
                  <input
                    type="text"
                    name="cognome"
                    onChange={handleInput}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                    placeholder="Il tuo cognome"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-gray-700">
                  Email <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  onChange={handleInput}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  placeholder="nome@esempio.com"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-gray-700">
                  Numero Telefonico
                </label>
                <input
                  type="text"
                  name="numerotelefonico"
                  onChange={handleInput}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  placeholder="+39 123 456 7890"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-gray-700">
                  Partita IVA {(info.ruolo.nome === "azienda" || info.ruolo.nome === "collaboratore") && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="text"
                  name="partitaIva"
                  onChange={handleInput}
                  required={info.ruolo.nome === "azienda" || info.ruolo.nome === "collaboratore"}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  placeholder="IT12345678901"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-gray-700">
                  Password <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  name="password"
                  onChange={handleInput}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                  placeholder="Inserisci una password sicura"
                />
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-center">
                  <div className="text-red-500 mr-2">⚠️</div>
                  <p className="text-red-700 font-medium">{error}</p>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <div className="pt-4">
              <button
                type="submit"
                disabled={pending}
                className="w-full btn-primary py-4 text-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {pending ? (
                  <div className="flex items-center justify-center">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                    Registrazione in corso...
                  </div>
                ) : (
                  'Registra Account'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Registrazione;

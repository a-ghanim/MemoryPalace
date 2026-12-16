import { useEffect, useState } from "react";
import { useMemoryPalace, PALACE_TEMPLATES, PalaceTemplate, LayoutAlgorithm } from "@/lib/stores/useMemoryPalace";
import { SAMPLES } from "@/data/samples";
import { useAuth } from "@/lib/hooks/useAuth";
import AuthModal from "./AuthModal";

const MAX_LENGTH = 8000;

export default function ContentInput() {
  const { user, logout } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const inputContent = useMemoryPalace((state) => state.inputContent);
  const setInputContent = useMemoryPalace((state) => state.setInputContent);
  const generatePalace = useMemoryPalace((state) => state.generatePalace);
  const selectedTemplate = useMemoryPalace((state) => state.selectedTemplate);
  const setTemplate = useMemoryPalace((state) => state.setTemplate);
  const layoutAlgorithm = useMemoryPalace((state) => state.layoutAlgorithm);
  const setLayoutAlgorithm = useMemoryPalace((state) => state.setLayoutAlgorithm);
  const savedPalaces = useMemoryPalace((state) => state.savedPalaces);
  const fetchSavedPalaces = useMemoryPalace((state) => state.fetchSavedPalaces);
  const loadPalace = useMemoryPalace((state) => state.loadPalace);
  const deletePalace = useMemoryPalace((state) => state.deletePalace);
  const isLoading = useMemoryPalace((state) => state.isLoading);
  const openSample = useMemoryPalace((state) => state.openSample);
  const notice = useMemoryPalace((state) => state.notice);

  useEffect(() => {
    if (user) {
      fetchSavedPalaces();
    }
  }, [fetchSavedPalaces, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inputContent.trim() && !isLoading) {
      await generatePalace();
    }
  };

  const templateIcons: Record<PalaceTemplate, string> = {
    mansion: "🏛️",
    museum: "🏺",
    garden: "🌳",
    library: "📚",
  };

  const layoutOptions: { id: LayoutAlgorithm; name: string; icon: string }[] = [
    { id: "circular", name: "Circular", icon: "○" },
    { id: "linear", name: "Linear", icon: "—" },
    { id: "spiral", name: "Spiral", icon: "@" },
    { id: "grid", name: "Grid", icon: "#" },
    { id: "random", name: "Random", icon: "?" },
  ];

  const handleDeletePalace = async (id: string, name: string) => {
    if (confirm(`Delete "${name}"? This can't be undone.`)) {
      await deletePalace(id);
    }
  };

  return (
    <div 
      className="fixed inset-0 overflow-auto" 
      style={{ 
        backgroundColor: '#f5f0e1',
        backgroundImage: 'radial-gradient(circle, #bbb 1.5px, transparent 1.5px)',
        backgroundSize: '24px 24px'
      }}
    >
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        {user?.username ? (
          <div className="flex items-center gap-3 bg-white/90 backdrop-blur-sm px-4 py-2 rounded-lg shadow-md">
            <span className="paper-text text-sm" style={{ color: '#666' }}>
              {user.username}
            </span>
            <button
              onClick={() => logout()}
              className="paper-btn text-sm"
              style={{ padding: '0.25rem 0.75rem' }}
            >
              Sign out
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowAuthModal(true)}
            className="paper-btn paper-btn-primary text-sm shadow-md"
            style={{ padding: '0.5rem 1rem' }}
          >
            Sign in
          </button>
        )}
      </div>
      
      <div className="w-full max-w-3xl mx-auto mt-20 mb-12 px-3 sm:px-8">
        <div className="p-5 sm:p-8 paper-card">
        <div className="text-center mb-8">
          <h1 className="text-4xl sm:text-5xl paper-title mb-3">Memory Palace</h1>
          <p className="paper-text text-lg" style={{ color: '#666' }}>
            Turn what you want to remember into rooms you can walk through.
          </p>
        </div>

        {user && savedPalaces.length > 0 && (
          <div className="mb-6">
            <span className="paper-label">Your saved palaces</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-56 overflow-y-auto pb-1 pr-1">
              {savedPalaces.map((palace) => (
                <div key={palace.id} className="flex gap-1">
                  <button
                    onClick={() => loadPalace(palace.id)}
                    disabled={isLoading}
                    className="paper-btn text-left flex items-center gap-2 flex-1 min-w-0"
                    style={{ padding: '0.75rem 1rem' }}
                  >
                    <span className="text-lg">{templateIcons[palace.template]}</span>
                    <span className="min-w-0">
                      <span className="block font-medium truncate">{palace.name}</span>
                      <span style={{ color: '#666', fontSize: '0.85rem' }}>
                        {new Date(palace.updatedAt).toLocaleDateString()}
                      </span>
                    </span>
                  </button>
                  <button
                    onClick={() => handleDeletePalace(palace.id, palace.name)}
                    aria-label={`Delete ${palace.name}`}
                    className="paper-text px-3 hover:text-red-600"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {notice && (
          <p role="alert" className="paper-text text-sm mb-6" style={{ color: '#a22' }}>{notice}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <span className="paper-label">Choose your palace style</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(Object.keys(PALACE_TEMPLATES) as PalaceTemplate[]).map((templateId) => {
                const template = PALACE_TEMPLATES[templateId];
                const isSelected = selectedTemplate === templateId;
                return (
                  <button
                    key={templateId}
                    type="button"
                    onClick={() => setTemplate(templateId)}
                    className={`paper-btn text-left ${isSelected ? 'paper-btn-primary' : ''}`}
                    style={{ padding: '1rem' }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{templateIcons[templateId]}</span>
                      <div>
                        <div className="font-medium">{template.name}</div>
                        <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>{template.description}</div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="paper-label">Layout pattern</span>
            <div className="grid grid-cols-5 gap-2">
              {layoutOptions.map((layout) => (
                <button
                  key={layout.id}
                  type="button"
                  onClick={() => setLayoutAlgorithm(layout.id)}
                  className={`paper-btn text-center ${layoutAlgorithm === layout.id ? 'paper-btn-primary' : ''}`}
                  style={{ padding: '0.5rem 0.1rem' }}
                >
                  <div aria-hidden className="text-xl font-mono">{layout.icon}</div>
                  <div className="text-xs sm:text-sm">{layout.name}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="paper-label">Walk through an example</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SAMPLES.map((sample) => (
                <button
                  key={sample.name}
                  type="button"
                  disabled={isLoading}
                  onClick={() => openSample(sample)}
                  className="paper-btn text-left flex items-center gap-2"
                  style={{ padding: '0.75rem' }}
                >
                  <span className="text-xl">{sample.icon}</span>
                  <span style={{ fontSize: '0.95rem' }}>{sample.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="content" className="paper-label">
              Or use your own text
            </label>
            <textarea
              id="content"
              value={inputContent}
              onChange={(e) => setInputContent(e.target.value)}
              placeholder="Paste notes, a list or a few paragraphs."
              maxLength={MAX_LENGTH}
              className="paper-input resize-none"
              style={{ height: '10rem' }}
            />
            {inputContent.length > MAX_LENGTH * 0.8 && (
              <p className="paper-text text-sm mt-1" style={{ color: '#666' }}>
                {inputContent.length.toLocaleString()} of {MAX_LENGTH.toLocaleString()} characters
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!inputContent.trim() || isLoading}
            className="w-full paper-btn paper-btn-primary"
          >
            {isLoading ? "Writing memory tricks, about 20 seconds…" : "Build palace"}
          </button>
        </form>

        <hr className="paper-divider" />

        <div className="paper-text text-sm space-y-1" style={{ color: '#555' }}>
          <p>
            Each memory stands on its own object, such as a throne or a mirror, and comes with an odd little scene set on
            it. Walk the rooms a few times, then review from memory.
          </p>
          <p>An AI model wrote the scenes, for the examples and for your text. Check anything that matters.</p>
        </div>
        </div>
      </div>
    </div>
  );
}

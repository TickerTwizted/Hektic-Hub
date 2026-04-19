
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { CategoryType, Brand } from './types';
import { BRANDS, CATEGORY_ICONS } from './constants';
import { BrandCard } from './components/BrandCard';
import { BrandModal } from './components/BrandModal';
import { AdminMenu } from './components/AdminMenu';
import { ArrowRight, ShieldCheck, Loader2 } from 'lucide-react';

import { db, auth } from './firebase';
import { collection, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged, User, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut } from 'firebase/auth';

const App: React.FC = () => {
  const [activeCategory, setActiveCategory] = useState<CategoryType | 'all'>('all');
  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(null);
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isUserMode, setIsUserMode] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [brands, setBrands] = useState<Brand[]>(BRANDS);
  const [isAssetsLoading, setIsAssetsLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const ADMIN_EMAILS = ['twiztedimages@live.com', 'orchestraofdeath@gmail.com'];

  // Handle URL parameters for QR code access
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'templates') {
      setIsUserMode(true);
      setIsAdminOpen(true);
    }
  }, []);

  // Handle Initial Landing
  useEffect(() => {
    // Rule: The application MUST default to the main ecosystem view on landing.
    // Clearing all hashes on load as requested by the user to ensure landing page priority.
    // This overrides any previous deep-linking attempts that were causing disruptive landing.
    if (window.location.hash) {
      window.history.pushState("", document.title, window.location.pathname + window.location.search);
    }
    
    // Safety: Ensure no modal is selected on initial load
    setSelectedBrand(null);
    setActiveCategory('all');
  }, []);

  // Handle Dynamic Hash Changes (Only for manual clicks while the app is already open)
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash;
      // We only allow deep-linking if the user explicitly triggers a change, not on cold boot
      if (hash === '#/pocketopia/privacy-policy') {
        const pocketopia = brands.find(b => b.id === 'pocketopia');
        if (pocketopia) {
          setSelectedBrand(pocketopia);
        }
      } else if (!hash) {
        setSelectedBrand(null);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [brands]);

  // Track Auth State
  useEffect(() => {
    console.log("App: Setting up onAuthStateChanged");
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      console.log("App: Auth state changed:", currentUser?.email);
      setUser(currentUser);
      setIsAuthReady(true);
      
      // Automatic admin entry if logged in as the specific admin email
      if (currentUser?.email && ADMIN_EMAILS.includes(currentUser.email)) {
        // setIsAdminOpen(true); // Disable auto-open to respect user's request for main menu first
        setIsPasswordModalOpen(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Load custom assets from Firestore on mount
  useEffect(() => {
    console.log("App: Setting up assets onSnapshot observer...");
    setIsAssetsLoading(true);
    
    const unsubscribe = onSnapshot(collection(db, 'assets'), (snapshot) => {
      console.log(`App: Assets snapshot received. Count: ${snapshot.size}`);
      const overrides: Record<string, any> = {};
      
      snapshot.forEach((doc) => {
        const id = doc.id;
        const data = doc.data();
        
        // Handle split assets (format: brandId_field)
        if (id.includes('_')) {
          const lastUnderscoreIndex = id.lastIndexOf('_');
          const brandId = id.substring(0, lastUnderscoreIndex);
          const field = id.substring(lastUnderscoreIndex + 1);
          
          if (!overrides[brandId]) overrides[brandId] = {};
          
          // ROBUST EXTRACTION: Try 'value', then 'field', then the first relevant key
          let extractedValue = data.value !== undefined ? data.value : data[field];
          if (extractedValue === undefined) {
             const keys = Object.keys(data).filter(k => k !== 'brandId' && k !== 'updatedAt');
             if (keys.length > 0) extractedValue = data[keys[0]];
          }

          if (extractedValue !== undefined && extractedValue !== null && extractedValue !== '') {
            overrides[brandId][field] = extractedValue;
          }
        } else {
          // Backward compatibility for the old single-doc format (Legacy Hub Data)
          if (!overrides[id]) overrides[id] = {};
          Object.keys(data).forEach(key => {
            // Apply legacy field only if split field hasn't taken it yet
            if (overrides[id][key] === undefined && data[key] !== null && data[key] !== '') {
              overrides[id][key] = data[key];
            }
          });
        }
      });

      setBrands(() => {
        console.log("App: Merging cloud overrides into brands state");
        return BRANDS.map(b => {
          const override = overrides[b.id];
          if (!override) return b;

          const merged = { ...b };
          
          // Field Priority List - Expanded to include all user-customizable brand attributes
          const syncFields = [
            'name', 'category', 'theme', 'imageUrl', 'videoUrl', 'videoThumbnailUrl', 
            'packagesImageUrl', 'description', 'longDescription', 'links', 'appPortfolio', 'portfolio'
          ] as const;

          syncFields.forEach(field => {
            const val = override[field];
            if (val !== undefined && val !== null && val !== '') {
              // Deep merge for theme to prevent losing sub-fields if only one is updated
              if (field === 'theme' && typeof val === 'object') {
                merged.theme = { ...merged.theme, ...val };
              } else {
                (merged as any)[field] = val;
              }
            }
          });

          return merged;
        });
      });
      setIsAssetsLoading(false);
    }, (error) => {
      console.error("Firestore Snapshot Error:", error);
      setIsAssetsLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleUpdateBrands = (updatedBrands: Brand[]) => {
    setBrands(updatedBrands);
  };

  const filteredBrands = useMemo(() => {
    return brands.filter(brand => {
      const matchesCategory = activeCategory === 'all' || brand.category === activeCategory;
      return matchesCategory;
    });
  }, [activeCategory, brands]);

  const categories: CategoryType[] = ['services', 'entertainment', 'streaming', 'affiliations'];

  const handleCloseModal = () => {
    setSelectedBrand(null);
    // If we are closing the privacy policy, clear the hash so refresh doesn't re-trigger it
    if (window.location.hash === '#/pocketopia/privacy-policy') {
      window.history.pushState("", document.title, window.location.pathname + window.location.search);
    }
  };

  const handleAdminClick = () => {
    if (user?.email && ADMIN_EMAILS.includes(user.email)) {
      setIsAdminOpen(true);
    } else {
      setIsPasswordModalOpen(true);
      setLoginError(null);
    }
  };

  const GroupedView = () => (
    <div className="space-y-12 sm:space-y-20">
      {categories.map(cat => {
        const brandsInCat = filteredBrands.filter(b => b.category === cat);
        if (brandsInCat.length === 0) return null;

        return (
          <section key={cat} className="space-y-4 sm:space-y-8">
            <div className="flex items-center gap-4 border-b border-white/10 pb-4">
              <div className="p-2 sm:p-3 bg-red-600/10 border border-red-600/30 rounded-xl text-red-600">
                {CATEGORY_ICONS[cat]}
              </div>
              <div className="flex-1">
                <h3 className="font-futuristic text-lg sm:text-2xl font-black uppercase tracking-widest flex items-center gap-3">
                  {cat}
                </h3>
              </div>
              <button 
                onClick={() => setActiveCategory(cat)}
                className="group flex items-center gap-2 text-[10px] sm:text-xs font-futuristic text-gray-500 hover:text-red-600 transition-colors uppercase tracking-widest"
              >
                Expand <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
            
            <div className="grid grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-6">
              {brandsInCat.map(brand => (
                <BrandCard 
                  key={brand.id} 
                  brand={brand} 
                  onClick={(b) => {
                    if (b.id === 'rise-of-darkus') {
                      window.open('https://a.co/d/04Bezv58', '_blank');
                    } else {
                      setSelectedBrand(b);
                    }
                  }} 
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-black text-white selection:bg-red-600 selection:text-white pb-20">
      <div className="bg-red-600 h-1 flex items-center justify-center overflow-hidden hover:h-8 transition-all duration-500 group relative z-[50]">
         <button 
           onClick={handleAdminClick}
           className="opacity-0 group-hover:opacity-100 flex items-center gap-2 text-[10px] font-futuristic font-black uppercase text-black tracking-widest transition-opacity"
         >
           <ShieldCheck className="w-3 h-3" /> Enter Command Center
         </button>
      </div>

      <header className="sticky top-0 z-40 bg-black/80 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div 
            className="flex items-center gap-3 cursor-pointer group"
            onClick={() => {
              setActiveCategory('all');
              setSelectedBrand(null);
              window.history.pushState("", document.title, window.location.pathname + window.location.search);
            }}
          >
            <div className="w-10 h-10 bg-red-600 rounded-lg flex items-center justify-center font-futuristic font-black text-xl shadow-[0_0_15px_rgba(220,38,38,0.6)] group-hover:scale-110 transition-transform">
              H
            </div>
            <h1 className="font-futuristic text-2xl font-black tracking-tighter uppercase hidden sm:block group-hover:text-red-500 transition-colors">
              Hektic <span className="text-red-600">Hub</span>
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-8">
            <button 
              onClick={() => setActiveCategory('all')}
              className={`font-futuristic text-xs uppercase tracking-widest transition-colors ${activeCategory === 'all' ? 'text-red-600' : 'text-gray-400 hover:text-white'}`}
            >
              All Access
            </button>
            {(Object.keys(CATEGORY_ICONS) as CategoryType[]).map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`font-futuristic text-xs uppercase tracking-widest transition-colors ${activeCategory === cat ? 'text-red-600' : 'text-gray-400 hover:text-white'}`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={handleAdminClick}
              className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-full glass-card hover:bg-red-600/10 hover:border-red-600/50 transition-all text-[10px] font-futuristic font-bold text-gray-400 hover:text-red-500"
            >
              <ShieldCheck className="w-4 h-4" /> LOGIN
            </button>
          </div>
        </div>
      </header>

      <section className="relative h-[40vh] sm:h-[50vh] flex flex-col items-center justify-center text-center overflow-hidden">
        <div className="absolute inset-0 z-0">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] sm:w-[600px] h-[300px] sm:h-[600px] bg-red-600/10 rounded-full blur-[80px] sm:blur-[120px] animate-pulse-red" />
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-10" />
        </div>

        <div className="relative z-10 max-w-4xl px-6">
          <h2 className="font-futuristic text-3xl md:text-7xl font-black mb-4 sm:mb-6 leading-none tracking-tight">
            THE <span className="text-red-600 red-glow">HEKTIC</span> ECOSYSTEM
          </h2>
          <p className="text-base sm:text-xl text-gray-400 font-light max-w-2xl mx-auto leading-relaxed">
            A premier collective curated for the modern visionary.
          </p>
        </div>
      </section>

      <div className="md:hidden sticky top-20 z-30 bg-black/80 backdrop-blur-md p-4 flex gap-3 overflow-x-auto no-scrollbar border-b border-white/10">
        <button 
          onClick={() => setActiveCategory('all')}
          className={`whitespace-nowrap px-4 py-2 rounded-full text-xs font-futuristic font-bold transition-all ${activeCategory === 'all' ? 'bg-red-600 text-black' : 'glass-card text-gray-400'}`}
        >
          ALL
        </button>
        {(Object.keys(CATEGORY_ICONS) as CategoryType[]).map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`whitespace-nowrap px-4 py-2 rounded-full text-xs font-futuristic font-bold transition-all ${activeCategory === cat ? 'bg-red-600 text-black' : 'glass-card text-gray-400'}`}
          >
            {cat.toUpperCase()}
          </button>
        ))}
      </div>

      <main className="max-w-7xl mx-auto px-6 mt-8 sm:mt-12 min-h-[40vh]">
        {activeCategory === 'all' ? (
          <GroupedView />
        ) : (
          <>
            <div className="flex items-center justify-between mb-6 sm:mb-8">
              <div className="flex items-center gap-4">
                <div className="p-2 bg-red-600 rounded-lg">
                  {CATEGORY_ICONS[activeCategory as CategoryType]}
                </div>
                <h3 className="font-futuristic text-xl sm:text-2xl font-bold uppercase tracking-widest">
                  {activeCategory}
                </h3>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-6">
              {filteredBrands.map(brand => (
                <BrandCard 
                  key={brand.id} 
                  brand={brand} 
                  onClick={(b) => {
                    if (b.id === 'rise-of-darkus') {
                      window.open('https://a.co/d/04Bezv58', '_blank');
                    } else {
                      setSelectedBrand(b);
                    }
                  }} 
                />
              ))}
            </div>
          </>
        )}

        {filteredBrands.length === 0 && (
          <div className="py-20 text-center glass-card rounded-2xl w-full">
            <p className="text-gray-500 font-futuristic text-lg">No brands found.</p>
            <button onClick={() => {setActiveCategory('all');}} className="mt-4 text-red-500 hover:underline text-sm font-bold">
              Reset filters
            </button>
          </div>
        )}
      </main>

      <footer className="mt-40 pt-20 pb-10 border-t border-white/10 px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12">
          <div className="space-y-6 text-center md:text-left">
            <h4 className="font-futuristic text-xl font-black uppercase">Hektic <span className="text-red-600">Hub</span></h4>
            <p className="text-gray-500 text-sm leading-relaxed max-w-xs mx-auto md:mx-0">
              The central nervous system of our creative enterprise.
            </p>
          </div>
          <div className="text-center md:text-left">
            <h5 className="font-futuristic text-xs uppercase tracking-[0.2em] mb-6 text-gray-400">Navigation</h5>
            <ul className="space-y-3 text-sm font-light">
              <li><a href="#" className="hover:text-red-500 transition-colors">The Ecosystem</a></li>
              <li><a href="#" className="hover:text-red-500 transition-colors">Our Story</a></li>
              <li><a href="#" className="hover:text-red-500 transition-colors">Partnerships</a></li>
            </ul>
          </div>
          <div className="text-center md:text-left">
            <h5 className="font-futuristic text-xs uppercase tracking-[0.2em] mb-6 text-gray-400">Join the Hub</h5>
            <div className="flex gap-2 max-w-xs mx-auto md:mx-0">
              <input type="email" placeholder="Email Address" className="bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-red-600 flex-1 min-w-0" />
              <button className="bg-red-600 px-4 py-2 rounded-lg text-sm font-bold uppercase font-futuristic hover:bg-red-700 transition-colors">
                Link
              </button>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-20 pt-10 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4 text-[10px] sm:text-xs text-gray-600 font-mono">
          <p>© MMXXIV HEKTIC HUB. ALL RIGHTS RESERVED.</p>
          <div className="flex gap-4 sm:gap-8">
            <a href="#" className="hover:text-white transition-colors uppercase">TERMS</a>
            <a href="#" className="hover:text-white transition-colors uppercase">SECURITY</a>
          </div>
        </div>
      </footer>

      {selectedBrand && <BrandModal brand={selectedBrand} onClose={handleCloseModal} />}
      
      {isAssetsLoading && (
        <div className="fixed inset-0 z-[200] bg-black flex flex-col items-center justify-center space-y-4">
          <div className="w-16 h-16 bg-red-600 rounded-2xl flex items-center justify-center animate-pulse shadow-[0_0_50px_rgba(220,38,38,0.5)]">
            <ShieldCheck className="w-8 h-8 text-white" />
          </div>
          <div className="space-y-1 text-center">
            <h3 className="font-futuristic text-xl font-black uppercase tracking-[0.3em] text-white">Initializing</h3>
            <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest animate-pulse">Connecting to Hub...</p>
          </div>
        </div>
      )}
      
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/90 backdrop-blur-md" onClick={() => setIsPasswordModalOpen(false)} />
          <div className="relative w-full max-w-md glass-card rounded-3xl border border-white/10 p-8 space-y-8 animate-in fade-in zoom-in duration-300">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 bg-red-600 rounded-2xl mx-auto flex items-center justify-center shadow-[0_0_30px_rgba(220,38,38,0.4)]">
                <ShieldCheck className="w-8 h-8 text-white" />
              </div>
              <h3 className="font-futuristic text-2xl font-black uppercase tracking-widest mt-4">Command Center</h3>
              <p className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.2em]">Authorized Personnel Only</p>
            </div>

            <div className="space-y-6">
              {(!user || !user.email || !ADMIN_EMAILS.includes(user.email)) ? (
                <div className="space-y-4">
                  <div className="flex border-b border-white/10 mb-2">
                    <button 
                      onClick={() => setAuthMode('signin')}
                      className={`flex-1 py-2 text-[8px] font-futuristic font-bold uppercase tracking-widest transition-all ${authMode === 'signin' ? 'text-red-500 border-b-2 border-red-500' : 'text-gray-500'}`}
                    >
                      Sign In
                    </button>
                    <button 
                      onClick={() => setAuthMode('signup')}
                      className={`flex-1 py-2 text-[8px] font-futuristic font-bold uppercase tracking-widest transition-all ${authMode === 'signup' ? 'text-red-500 border-b-2 border-red-500' : 'text-gray-500'}`}
                    >
                      Create Account
                    </button>
                  </div>

                  <div className="space-y-3">
                    <input 
                      type="email"
                      placeholder="EMAIL ADDRESS"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] text-white font-mono focus:outline-none focus:border-red-500 transition-all uppercase"
                    />
                    <input 
                      type="password"
                      placeholder="PASSWORD"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-[10px] text-white font-mono focus:outline-none focus:border-red-500 transition-all uppercase"
                    />
                  </div>

                  <button 
                    type="button"
                    disabled={isLoggingIn || !email || !password}
                    onClick={async () => {
                      setIsLoggingIn(true);
                      setLoginError(null);
                      try {
                        if (authMode === 'signin') {
                          await signInWithEmailAndPassword(auth, email, password);
                        } else {
                          await createUserWithEmailAndPassword(auth, email, password);
                        }
                      } catch (error: any) {
                        console.error("Auth failed:", error);
                        setLoginError(error.message || "Failed to authenticate.");
                      } finally {
                        setIsLoggingIn(false);
                      }
                    }}
                    className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-white/5 border border-white/10 font-futuristic text-[10px] font-bold uppercase tracking-widest hover:bg-white/10 transition-all disabled:opacity-50"
                  >
                    {isLoggingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin text-red-500" />
                    ) : (
                      <ShieldCheck className="w-4 h-4 text-red-500" />
                    )}
                    {isLoggingIn ? 'Processing...' : (authMode === 'signin' ? 'Sign In' : 'Initialize Account')}
                  </button>

                  <button 
                    onClick={() => {
                      setIsAdminOpen(false);
                      setIsPasswordModalOpen(false);
                    }}
                    className="w-full text-center text-[8px] font-futuristic text-gray-600 uppercase tracking-widest hover:text-white transition-colors py-2"
                  >
                    Continue as Guest
                  </button>

                  {loginError && (
                    <p className="text-[10px] text-red-400 font-bold uppercase tracking-widest text-center">
                      {loginError}
                    </p>
                  )}
                  {user && user.email && !ADMIN_EMAILS.includes(user.email) && (
                    <div className="space-y-2">
                      <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest text-center">
                        Connected as: {user.email} (Non-Admin)
                      </p>
                      <button 
                        type="button"
                        onClick={() => signOut(auth)}
                        className="w-full text-[10px] text-red-500 font-bold uppercase tracking-widest hover:underline"
                      >
                        Sign Out to Switch Account
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4 text-center">
                   <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest">
                     Admin Session Verified
                   </p>
                   <button 
                    onClick={() => {
                      setIsAdminOpen(true);
                      setIsPasswordModalOpen(false);
                    }}
                    className="w-full px-6 py-4 rounded-2xl bg-red-600 font-futuristic text-[10px] font-bold uppercase tracking-widest hover:bg-red-700 transition-all shadow-[0_0_20px_rgba(220,38,38,0.3)]"
                  >
                    Enter Command Center
                  </button>
                </div>
              )}

              <div className="flex gap-3">
                <button 
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="w-full px-6 py-4 rounded-2xl glass-card font-futuristic text-[10px] font-bold uppercase tracking-widest hover:bg-white/5 transition-all"
                >
                  Exit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isAdminOpen && (
        <AdminMenu 
          brands={brands} 
          onUpdateBrands={handleUpdateBrands} 
          onClose={() => {
            setIsAdminOpen(false);
            // Clear URL params if we were in user mode
            if (isUserMode) {
              window.history.replaceState({}, '', window.location.pathname);
              setIsUserMode(false);
            }
          }} 
          isUserMode={isUserMode}
          user={user}
          isAuthReady={isAuthReady}
          isAssetsLoading={isAssetsLoading}
        />
      )}
    </div>
  );
};

export default App;

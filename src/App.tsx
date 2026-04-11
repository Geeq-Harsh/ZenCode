import { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged, signInWithPopup, GoogleAuthProvider, User } from 'firebase/auth';
import { auth, db } from './firebase';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { UserProfile } from './types';
import Dashboard from './components/Dashboard';
import ProjectEditor from './components/ProjectEditor';
import ProfileSetup from './components/ProfileSetup';
import { LogIn, Code2, Loader2 } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (authUser) => {
      setUser(authUser);
      
      // Clean up existing profile listener
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (authUser) {
        unsubscribeProfile = onSnapshot(doc(db, 'users', authUser.uid), (docSnap) => {
          if (docSnap.exists()) {
            setProfile(docSnap.data() as UserProfile);
          } else {
            setProfile(null);
          }
          setLoading(false);
        }, (error) => {
          console.error("Profile listener failed:", error);
          setLoading(false);
        });
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  const handleLogin = async () => {
    setLoginError(null);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error("Login failed:", error);
      if (error.code === 'auth/unauthorized-domain') {
        setLoginError("This domain is not authorized in Firebase. Please add your Vercel URL to 'Authorized Domains' in the Firebase Console.");
      } else if (error.code === 'auth/popup-closed-by-user') {
        setLoginError("Login popup was closed. Please try again.");
      } else {
        setLoginError(error.message || "Login failed. Please check your connection.");
      }
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#0a0a0a] text-white">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#0a0a0a] text-white p-4 relative overflow-hidden">
        {/* Background Effects */}
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
          <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 blur-[120px] rounded-full" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-purple-600/10 blur-[120px] rounded-full" />
        </div>

        <div className="max-w-md w-full text-center space-y-12 relative z-10">
          <div className="flex flex-col items-center space-y-6">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-blue-500/20 transform hover:rotate-12 transition-transform duration-500">
              <Code2 className="w-12 h-12 text-white" />
            </div>
            <div className="space-y-2">
              <h1 className="text-6xl font-black tracking-tighter bg-clip-text text-transparent bg-gradient-to-b from-white to-gray-500">ZenCode</h1>
              <p className="text-gray-400 text-lg font-medium">Collaborative AI IDE for the next generation.</p>
            </div>
          </div>
          
          <button
            onClick={handleLogin}
            className="group relative w-full py-4 px-6 bg-white text-black font-bold rounded-2xl flex items-center justify-center space-x-3 hover:bg-gray-100 transition-all active:scale-[0.98] shadow-xl hover:shadow-white/10"
          >
            <LogIn className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            <span>Continue with Google</span>
          </button>

          {loginError && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-400 text-sm font-medium"
            >
              {loginError}
            </motion.div>
          )}
          
          <div className="grid grid-cols-3 gap-8 pt-12 border-t border-white/5">
            <div className="text-center group cursor-default">
              <div className="text-2xl font-black text-blue-500 group-hover:scale-110 transition-transform">Real-time</div>
              <div className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.2em] mt-1">Collab</div>
            </div>
            <div className="text-center group cursor-default">
              <div className="text-2xl font-black text-purple-500 group-hover:scale-110 transition-transform">AI</div>
              <div className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.2em] mt-1">Assistance</div>
            </div>
            <div className="text-center group cursor-default">
              <div className="text-2xl font-black text-emerald-500 group-hover:scale-110 transition-transform">ML</div>
              <div className="text-[10px] text-gray-500 font-bold uppercase tracking-[0.2em] mt-1">Matching</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <ProfileSetup user={user} onComplete={(p) => setProfile(p)} />;
  }

  return (
    <Router>
      <div className="h-screen w-screen bg-[#0a0a0a] text-white overflow-hidden">
        <Routes>
          <Route path="/" element={<Dashboard user={user} profile={profile} />} />
          <Route path="/project/:projectId" element={<ProjectEditor user={user} profile={profile} />} />
          <Route path="/project/:projectId/call" element={<ProjectEditor user={user} profile={profile} initialTab="video" />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
    </Router>
  );
}

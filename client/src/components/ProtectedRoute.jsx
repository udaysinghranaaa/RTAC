import { Navigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#040711] flex flex-col items-center justify-center gap-3 text-slate-400">
        <div className="h-10 w-10 rounded-xl bg-white/[0.04] border border-white/10 flex items-center justify-center shadow-lg shadow-indigo-500/10">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
        </div>
        <p className="text-xs font-mono tracking-wider uppercase text-slate-400">
          Verifying session...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

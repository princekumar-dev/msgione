import { Link } from 'react-router-dom';
import { BellOff, Home } from 'lucide-react';
import GlassPanel from '../components/GlassPanel.jsx';

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <GlassPanel padding="p-10 sm:p-16 text-center max-w-md w-full">
        <div className="w-16 h-16 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-6">
          <BellOff className="h-8 w-8 text-slate-400" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tighter text-slate-900 dark:text-white mb-2">Page not found</h1>
        <p className="text-slate-500 dark:text-slate-400 mb-6">The page you're looking for doesn't exist.</p>
        <Link to="/dashboard" className="btn-royal text-white px-6 py-2.5 inline-flex items-center gap-2">
          <Home className="h-4 w-4" /> Back to Dashboard
        </Link>
      </GlassPanel>
    </div>
  );
}

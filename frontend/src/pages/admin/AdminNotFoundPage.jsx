import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export function AdminNotFoundPage() {
  return (
    <div className="mx-auto max-w-lg py-20 px-6 text-center">
      <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
        <Compass className="w-7 h-7" />
      </div>
      <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
        Admin Console · 404
      </p>
      <h1 className="mt-2 text-2xl font-bold text-zinc-900">Admin view not found</h1>
      <p className="mt-2 text-sm text-zinc-600">
        The requested management page does not exist or is currently unavailable.
      </p>
      <div className="mt-6 flex items-center justify-center gap-3">
        <Link
          to="/admin"
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
        <Link
          to="/admin/courses"
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 transition-colors"
        >
          Publications
        </Link>
      </div>
    </div>
  );
}

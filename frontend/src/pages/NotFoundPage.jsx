import { Link } from 'react-router-dom';
import { Button } from '../components/common/UI';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-accent-600">404 Error</p>
      <h1 className="mt-3 text-4xl font-extrabold text-slate-900">Page not found</h1>
      <p className="mt-3 text-slate-600">
        The page you are looking for does not exist or may have been unpublished.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Link to="/">
          <Button variant="primary">Go Home</Button>
        </Link>
        <Link to="/courses">
          <Button variant="secondary">Browse Publications</Button>
        </Link>
      </div>
    </div>
  );
}

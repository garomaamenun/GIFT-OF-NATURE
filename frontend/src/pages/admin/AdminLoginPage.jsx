import { useState } from 'react';
import { GraduationCap, Lock } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/common/UI';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../services/api';

export function AdminLoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const signedInAdmin = await login(identifier.trim(), password);
      navigate(signedInAdmin?.must_change_credentials ? '/admin/account' : '/admin', {
        replace: true,
      });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Invalid credentials. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl border border-slate-200">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-navy-900 text-white flex items-center justify-center mx-auto mb-3 shadow-md">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900">Admin Sign In</h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage publications, stories, PDF materials, and portfolio content.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {errorMsg}
            </div>
          )}

          <div>
            <label htmlFor="admin-identifier" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Username or Email
            </label>
            <input
              id="admin-identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-accent-600 outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-accent-600 outline-none"
            />
          </div>

          <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full mt-2">
            <Lock className="w-4 h-4" /> Sign In to Dashboard
          </Button>
        </form>

        <div className="mt-6 text-center">
          <Link to="/" className="text-xs font-medium text-slate-500 hover:text-navy-800">
            ← Return to public website
          </Link>
        </div>
      </div>
    </div>
  );
}

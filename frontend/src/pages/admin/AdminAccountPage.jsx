import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { Button, useToast } from '../../components/common/UI';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../services/api';
import { authApi } from '../../services/queries';
import { formatDate } from '../../utils/format';

const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,80}$/;

export function AdminAccountPage() {
  const { admin, updateAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const mustChange = Boolean(admin?.must_change_credentials);

  const [username, setUsername] = useState(admin?.username || '');
  const [email, setEmail] = useState(admin?.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (admin) {
      setUsername(admin.username || '');
      setEmail(admin.email || '');
    }
  }, [admin?.id, admin?.username, admin?.email]);

  const trimmedUsername = username.trim();
  const trimmedEmail = email.trim().toLowerCase();
  const usernameChanged = admin ? trimmedUsername !== admin.username : false;
  const emailChanged = admin ? trimmedEmail !== (admin.email || '').toLowerCase() : false;
  const passwordChanged = newPassword.length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!currentPassword) {
      setErrorMsg('Please enter your current password to confirm these changes.');
      return;
    }

    if (usernameChanged && !USERNAME_PATTERN.test(trimmedUsername)) {
      setErrorMsg(
        'Username must be 3–80 characters and contain only letters, numbers, dots, underscores, or hyphens.'
      );
      return;
    }

    if (mustChange && !passwordChanged) {
      setErrorMsg('You must set a new password before continuing to the admin dashboard.');
      return;
    }

    if (!usernameChanged && !emailChanged && !passwordChanged) {
      setErrorMsg('Update your username, email, or password before saving.');
      return;
    }

    if (passwordChanged) {
      if (newPassword.length < 10) {
        setErrorMsg('New password must be at least 10 characters long.');
        return;
      }
      if (newPassword === currentPassword) {
        setErrorMsg('New password must be different from your current password.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMsg('New password and confirmation do not match.');
        return;
      }
    }

    const payload = {
      current_password: currentPassword,
    };
    if (usernameChanged) payload.new_username = trimmedUsername;
    if (emailChanged) payload.new_email = trimmedEmail;
    if (passwordChanged) payload.new_password = newPassword;

    setSubmitting(true);
    try {
      const res = await authApi.updateCredentials(payload);
      updateAdmin(res.admin);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Account credentials updated successfully.');
      if (mustChange) {
        navigate('/admin', { replace: true });
      }
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Could not update credentials. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Account & Security</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Update your administrator username, email address, and sign-in password.
        </p>
      </div>

      {mustChange && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 flex items-start gap-3 text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold">Password change required</p>
            <p className="mt-0.5 text-amber-900">
              For your security, you must set a new password before accessing the rest of the admin
              console. You can also customize your username and email below.
            </p>
          </div>
        </div>
      )}

      {/* Current Account Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-navy-50 text-navy-800 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-slate-900 truncate">{admin?.username}</p>
            <p className="text-sm text-slate-500 truncate">{admin?.email}</p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200">
            Active
          </span>
          {admin?.created_at && (
            <p className="text-[11px] text-slate-400 mt-1">
              Since {formatDate(admin.created_at)}
            </p>
          )}
        </div>
      </section>

      {/* Update Credentials Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <KeyRound className="w-4 h-4 text-accent-600" />
          <h2 className="font-bold text-slate-900">Update Credentials</h2>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="account-username"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Username
            </label>
            <input
              id="account-username"
              type="text"
              required
              minLength={3}
              maxLength={80}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-accent-600 outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Letters, numbers, dots, underscores, or hyphens.
            </p>
          </div>

          <div>
            <label
              htmlFor="account-email"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="account-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-accent-600 outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Used for signing in to the admin console.
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-4">
          <div>
            <label
              htmlFor="current-password"
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Current Password <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                id="current-password"
                type={showCurrent ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter your current password to verify changes"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-accent-600 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-password"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                New Password {mustChange && <span className="text-red-500">*</span>}
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showNew ? 'text' : 'password'}
                  required={mustChange}
                  minLength={10}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={mustChange ? 'Min 10 characters' : 'Leave blank to keep current'}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-10 text-sm focus:border-accent-600 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  aria-label={showNew ? 'Hide new password' : 'Show new password'}
                >
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">At least 10 characters.</p>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Confirm New Password {passwordChanged && <span className="text-red-500">*</span>}
              </label>
              <input
                id="confirm-password"
                type={showNew ? 'text' : 'password'}
                required={passwordChanged}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-accent-600 outline-none"
              />
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="text-[11px] text-red-600 mt-1">Passwords do not match.</p>
              )}
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Saving refreshes your session cookies automatically.
          </p>
          <Button type="submit" variant="primary" loading={submitting}>
            <Save className="w-4 h-4" /> Save Credentials
          </Button>
        </div>
      </form>
    </div>
  );
}

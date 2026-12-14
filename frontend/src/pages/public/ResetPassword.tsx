import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import api from '../../lib/api';

// Opened from the link in the reset email: /reset-password?token=...
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) return setError('Password must be at least 6 characters');
    if (password !== confirm) return setError("The passwords don't match");
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setError((err as any)?.response?.data?.message || "Couldn't reset the password. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="Enter a new password for your account">
      {!token ? (
        <p className="text-center text-gray-300">
          This link is missing its reset code. <Link to="/forgot-password" className="text-apple-blue hover:underline whitespace-nowrap">Ask for a new link</Link>.
        </p>
      ) : done ? (
        <div role="status" className="text-center space-y-5">
          <ShieldCheck size={40} strokeWidth={1.5} className="mx-auto text-green-400" aria-hidden="true" />
          <p className="text-gray-300">Your password has been updated.</p>
          <Link to="/login"><Button className="w-full" size="lg">Sign in</Button></Link>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {error && (
            <div role="alert" className="p-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl text-center">
              {error}{' '}
              {/expired|invalid/i.test(error) && <Link to="/forgot-password" className="underline whitespace-nowrap">Get a new link</Link>}
            </div>
          )}
          <label htmlFor="new-password" className="sr-only">New password</label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            placeholder="New password (6+ characters)"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          <label htmlFor="confirm-password" className="sr-only">Confirm new password</label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            placeholder="Confirm new password"
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? 'Saving...' : 'Save new password'}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

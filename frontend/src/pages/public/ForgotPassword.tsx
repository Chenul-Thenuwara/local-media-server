import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import AuthLayout from '../../layouts/AuthLayout';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import api from '../../lib/api';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setSent(res.data?.message || 'Check your email for a link to reset your password.');
    } catch (err) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setError((err as any)?.response?.data?.message || "Couldn't send the email. Try again later.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset Password"
      subtitle="Enter your email to receive a reset link"
    >
      {sent ? (
        <div role="status" className="text-center space-y-4">
          <MailCheck size={40} strokeWidth={1.5} className="mx-auto text-apple-blue" aria-hidden="true" />
          <p className="text-gray-300">{sent}</p>
          <p className="text-sm text-gray-500">Didn't get it? Check your spam folder, or try again in a minute.</p>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          {error && (
            <div role="alert" className="p-3 text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl text-center">
              {error}
            </div>
          )}
          <label htmlFor="forgot-email" className="sr-only">Email address</label>
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="Email address"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" size="lg" disabled={loading}>
            {loading ? 'Sending...' : 'Send reset link'}
          </Button>
        </form>
      )}

      <div className="mt-8 pt-6 border-t border-white/10 text-center text-sm text-gray-500">
        <Link to="/login" className="text-apple-blue font-medium hover:underline">
          Back to Sign In
        </Link>
      </div>
    </AuthLayout>
  );
}

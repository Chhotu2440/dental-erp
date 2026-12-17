import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useStore } from '../../context/StoreContext';
import SeoHead from '../../components/SeoHead';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { loginStaff } = useStore();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/auth/staff-login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      loginStaff(res.token, res.user);
      navigate('/admin');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <SeoHead title="Staff & Admin Portal Login | Mediverse" canonicalPath="/admin/login" />
      <form onSubmit={submit} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-lg space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-800 text-white flex items-center justify-center mx-auto shadow">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Mediverse Staff &amp; Admin Portal</h1>
          <p className="text-xs text-slate-500">Sign in with your assigned Mediverse staff email &amp; password</p>
        </div>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs font-semibold">{error}</div>}

        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Staff Email</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@mediverse.in"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-brand-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 focus:border-brand-600 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-xl bg-brand-800 hover:bg-brand-900 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow"
        >
          <Lock className="w-4 h-4" /> {loading ? 'Signing In...' : 'Sign In to Operations Console'}
        </button>
      </form>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { GitBranch, Mail, Lock, User, AlertCircle, CheckCircle, UserPlus } from 'lucide-react';
import { API_BASE_URL } from './config';

function Register() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await axios.post(`${API_BASE_URL}/auth/register`, {
        username,
        email,
        password,
      });

      navigate('/login', {
        state: { message: 'Registration successful! Please sign in.' },
      });
    } catch {
      setError('Registration failed. Email or username may already exist.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d1117] text-[#e6edf3] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-3">
            <div className="bg-[#21262d] border border-[#30363d] p-2.5 rounded-xl">
              <GitBranch className="w-7 h-7 text-[#58a6ff]" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">CollaborativeCoder</h1>
          </div>
          <p className="text-sm text-[#8b949e]">Create your account to start pair debugging</p>
        </div>

        <div className="bg-[#161b22] rounded-xl border border-[#30363d] p-6 sm:p-8 shadow-2xl">
          <h2 className="text-xl font-semibold mb-6">Create Account</h2>

          {error && (
            <div className="mb-5 p-3.5 bg-[#f85149]/10 border border-[#f85149]/40 rounded-lg flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#f85149] flex-shrink-0 mt-0.5" />
              <p className="text-sm text-[#ff7b72]">{error}</p>
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#8b949e] uppercase tracking-wider mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b949e]" />
                <input
                  type="text"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                  placeholder="octocat"
                  required
                  minLength={3}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-sm text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#58a6ff] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8b949e] uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b949e]" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  className="w-full pl-10 pr-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-sm text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#58a6ff] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8b949e] uppercase tracking-wider mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8b949e]" />
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  required
                  minLength={6}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-[#0d1117] border border-[#30363d] rounded-lg text-sm text-[#e6edf3] placeholder-[#6e7681] focus:outline-none focus:border-[#58a6ff] transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-[#238636] hover:bg-[#2ea043] disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Creating Account...
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  Create Account
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#30363d] space-y-2.5">
            <div className="flex items-center gap-2 text-xs text-[#8b949e]">
              <CheckCircle className="w-3.5 h-3.5 text-[#3fb950]" />
              <span>Import GitHub repositories & Pull Requests</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#8b949e]">
              <CheckCircle className="w-3.5 h-3.5 text-[#3fb950]" />
              <span>Real-time pair debugging & inline PR reviews</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#8b949e]">
              <CheckCircle className="w-3.5 h-3.5 text-[#3fb950]" />
              <span>Sandboxed multi-language execution</span>
            </div>
          </div>

          <div className="mt-5 text-center">
            <p className="text-sm text-[#8b949e]">
              Already have an account?{' '}
              <button
                onClick={() => navigate('/login')}
                className="text-[#58a6ff] hover:underline font-medium"
              >
                Sign in
              </button>
            </p>
          </div>
        </div>

        <div className="mt-5 text-center">
          <button
            onClick={() => navigate('/')}
            className="text-xs text-[#8b949e] hover:text-[#e6edf3] transition-colors"
          >
            Back to Workspace Launcher
          </button>
        </div>
      </div>
    </div>
  );
}

export default Register;

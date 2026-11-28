import { useNavigate, useLocation } from 'react-router-dom';
import {
  GitBranch,
  Code2,
  GitPullRequest,
  Sparkles,
  LogOut,
} from 'lucide-react';

export function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const username = localStorage.getItem('username');

  const logout = () => {
    localStorage.clear();
    navigate('/login');
  };

  const navItems = [
    { path: '/', label: 'Overview', icon: Sparkles },
    { path: '/cp', label: 'CP & Pair Coding', icon: Code2 },
    { path: '/github', label: 'GitHub Reviews', icon: GitPullRequest },
  ];

  return (
    <nav className="sticky top-0 z-40 bg-[#16181D]/90 backdrop-blur border-b border-[#272A34]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <button
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="bg-[#0D0E11] border border-[#272A34] p-1.5 rounded-lg">
            <GitBranch className="w-5 h-5 text-[#7C3AED]" />
          </div>
          <span className="text-base font-semibold tracking-tight text-[#F3F4F6]">
            CollaborativeCoder
          </span>
        </button>

        {/* Top Mode Switcher Toggles */}
        <div className="flex items-center bg-[#0D0E11] border border-[#272A34] rounded-lg p-1 gap-1">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#7C3AED] text-[#F3F4F6] shadow-sm'
                    : 'text-[#9CA3AF] hover:text-[#F3F4F6]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          {username ? (
            <>
              <div className="hidden md:flex items-center gap-2 bg-[#0D0E11] border border-[#272A34] px-3 py-1.5 rounded-lg">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                <span className="text-xs font-medium text-[#F3F4F6]">{username}</span>
              </div>
              <button
                onClick={logout}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-[#272A34]/60 rounded-lg transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate('/login')}
                className="px-3 py-1.5 text-xs font-medium text-[#F3F4F6] hover:bg-[#272A34]/60 border border-[#272A34] rounded-lg transition-colors"
              >
                Sign in
              </button>
              <button
                onClick={() => navigate('/register')}
                className="px-3 py-1.5 text-xs font-medium bg-[#7C3AED] hover:bg-[#6D28D9] text-[#F3F4F6] rounded-lg transition-colors"
              >
                Get Started
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}

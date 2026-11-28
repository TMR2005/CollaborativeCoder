import { useNavigate } from 'react-router-dom';
import {
  Code2,
  GitPullRequest,
  ArrowRight,
  Users,
  GitCompare,
  Share2,
  MousePointer2,
  CheckCircle2,
} from 'lucide-react';
import { Navbar } from './components/Navbar';

function Home() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#0D0E11] text-[#F3F4F6] font-sans">
      <Navbar />

      {/* SaaS Hero Section */}
      <section className="relative overflow-hidden border-b border-[#272A34]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#7C3AED]/15 border border-[#7C3AED]/40 text-[#C4B5FD] text-xs font-medium mb-6">
            <span>Real-Time Multiplayer IDE · Pair Coding & GitHub PR Reviews</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight max-w-4xl mx-auto leading-tight mb-5">
            One platform for{' '}
            <span className="text-[#10B981]">live coding</span> and{' '}
            <span className="text-[#7C3AED]">GitHub PR reviews</span>.
          </h1>

          <p className="text-base sm:text-lg text-[#9CA3AF] max-w-2xl mx-auto mb-9 leading-relaxed">
            Switch seamlessly between a distraction-free Competitive Programming &amp; Pair Coding sandbox and a full GitHub Pull Request review workspace with live cursor presence.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={() => navigate('/cp')}
              className="w-full sm:w-auto px-6 py-3 bg-[#10B981] hover:bg-[#059669] text-[#0D0E11] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <Code2 className="w-4 h-4" />
              Open CP &amp; Pair Coding
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate('/github')}
              className="w-full sm:w-auto px-6 py-3 bg-[#7C3AED] hover:bg-[#6D28D9] text-[#F3F4F6] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <GitPullRequest className="w-4 h-4" />
              Open GitHub PR Reviews
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Two Dedicated Workspaces Comparison */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2">
            Two Purpose-Built Workspaces
          </h2>
          <p className="text-sm text-[#9CA3AF]">
            Use the top navigation bar anytime to switch between coding and reviewing.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-14">
          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="p-2.5 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30">
                  <Code2 className="w-6 h-6 text-[#10B981]" />
                </div>
                <span className="text-xs font-mono text-[#10B981] bg-[#10B981]/10 px-2.5 py-1 rounded-full">
                  /cp
                </span>
              </div>
              <h3 className="text-xl font-bold mb-2">CP &amp; Pair Programming</h3>
              <p className="text-sm text-[#9CA3AF] mb-5">
                Built for technical interviews, competitive programming, and quick algorithm pair sessions.
              </p>
              <ul className="space-y-2.5 text-sm text-[#F3F4F6] mb-6">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  <span>Sandboxed execution across 8 languages with stdin/stdout</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  <span>Real-time execution timing and memory metrics</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  <span>Live collaborator cursors, selections, and room chat</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => navigate('/cp')}
              className="w-full py-2.5 bg-[#10B981] hover:bg-[#059669] text-[#0D0E11] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              Go to CP Workspace
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="p-2.5 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/40">
                  <GitPullRequest className="w-6 h-6 text-[#A78BFA]" />
                </div>
                <span className="text-xs font-mono text-[#C4B5FD] bg-[#7C3AED]/15 px-2.5 py-1 rounded-full">
                  /github
                </span>
              </div>
              <h3 className="text-xl font-bold mb-2">GitHub Pair Debugging &amp; PR Reviews</h3>
              <p className="text-sm text-[#9CA3AF] mb-5">
                Built for reviewing Pull Requests and debugging multi-file repositories together without compiler clutter.
              </p>
              <ul className="space-y-2.5 text-sm text-[#F3F4F6] mb-6">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7C3AED]" />
                  <span>Import any GitHub repo or PR with folder-wise explorer</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7C3AED]" />
                  <span>Side-by-side DiffEditor &amp; clickable file:line review notes</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#7C3AED]" />
                  <span>Export .patch, .md reports, GitHub Gists, or PR comments</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => navigate('/github')}
              className="w-full py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-[#F3F4F6] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              Go to GitHub Reviews
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Core Platform Capabilities */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-5">
            <MousePointer2 className="w-5 h-5 text-[#7C3AED] mb-3" />
            <h4 className="font-semibold text-sm mb-1">Live Cursor &amp; Hover Presence</h4>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              See teammates&apos; colored cursors, text selections, and exact file:line location in real time.
            </p>
          </div>
          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-5">
            <GitCompare className="w-5 h-5 text-[#10B981] mb-3" />
            <h4 className="font-semibold text-sm mb-1">Instant Diff &amp; Line Jump</h4>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Toggle side-by-side diffs and click any review note&apos;s file:line to jump straight to that line.
            </p>
          </div>
          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-5">
            <Users className="w-5 h-5 text-[#7C3AED] mb-3" />
            <h4 className="font-semibold text-sm mb-1">1-Click Invite Links</h4>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Copy a room&apos;s direct URL or Room ID to bring multiple teammates into the same session instantly.
            </p>
          </div>
          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-5">
            <Share2 className="w-5 h-5 text-[#10B981] mb-3" />
            <h4 className="font-semibold text-sm mb-1">GitHub Export Pipeline</h4>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Download unified patches and Markdown review reports, or push directly to GitHub Gists and PR comments.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
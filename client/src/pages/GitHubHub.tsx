import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  GitPullRequest,
  FolderGit2,
  Plus,
  ArrowRight,
  Clock,
  MessageSquareCode,
} from 'lucide-react';
import type { RoomSummary, UserRoomsResponse } from '../types';
import { API_BASE_URL } from '../config';
import { Navbar } from '../components/Navbar';
import { generateRoomCode } from '../utils/roomCode';

export function GitHubHub() {
  const [githubTarget, setGithubTarget] = useState('');
  const [roomId, setRoomId] = useState('');
  const [recentReviews, setRecentReviews] = useState<RoomSummary[]>([]);
  const navigate = useNavigate();
  const userId = localStorage.getItem('userId');

  useEffect(() => {
    if (!userId) return;
    axios
      .get<UserRoomsResponse>(`${API_BASE_URL}/user-rooms/${userId}`)
      .then(res => {
        const details = res.data.roomDetails || [];
        setRecentReviews(details.filter(r => r.type === 'github'));
      })
      .catch(err => console.error(err));
  }, [userId]);

  const launchFromGitHub = () => {
    if (!githubTarget.trim()) return;
    navigate(`/review/${generateRoomCode()}?import=${encodeURIComponent(githubTarget.trim())}`);
  };

  const createBlankReview = () => {
    navigate(`/review/${generateRoomCode()}`);
  };

  const joinReviewRoom = () => {
    const raw = roomId.trim();
    if (!raw) return;
    const match = raw.match(/\/(?:review|editor)\/([^/?#]+)/);
    const code = match ? match[1] : raw.toUpperCase();
    navigate(`/review/${code}`);
  };

  return (
    <div className="min-h-screen bg-[#0D0E11] text-[#F3F4F6] font-sans">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#C4B5FD] bg-[#7C3AED]/15 border border-[#7C3AED]/40 px-2.5 py-1 rounded-full mb-3">
              <GitPullRequest className="w-3.5 h-3.5" />
              GitHub Pair Debugging &amp; PR Reviews
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Review Pull Requests &amp; Repos Together
            </h1>
            <p className="text-sm text-[#9CA3AF] mt-1">
              Folder-wise explorer, side-by-side diffs, live cursor hover awareness, line-level review notes, and 1-click patch/Gist/PR export.
            </p>
          </div>
          <button
            onClick={createBlankReview}
            className="px-4 py-2.5 bg-[#16181D] hover:bg-[#1E2028] border border-[#272A34] text-[#F3F4F6] text-sm font-medium rounded-lg transition-colors flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" />
            Blank Review Room
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-8">
          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-6">
            <div className="flex items-center gap-2 mb-2">
              <FolderGit2 className="w-4 h-4 text-[#7C3AED]" />
              <h2 className="text-base font-semibold">Import GitHub Repo or PR</h2>
            </div>
            <p className="text-xs text-[#9CA3AF] mb-4">
              Enter <code className="bg-[#0D0E11] px-1.5 py-0.5 rounded text-[#F3F4F6]">owner/repo</code> or a Pull Request URL to start reviewing.
            </p>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="e.g. vercel/next.js or https://github.com/owner/repo/pull/42"
                value={githubTarget}
                onChange={e => setGithubTarget(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && launchFromGitHub()}
                className="w-full px-3.5 py-2.5 bg-[#0D0E11] border border-[#272A34] rounded-lg text-sm font-mono text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#7C3AED]"
              />
              <button
                onClick={launchFromGitHub}
                disabled={!githubTarget.trim()}
                className="w-full py-2.5 px-4 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-[#F3F4F6] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                <GitPullRequest className="w-4 h-4" />
                Import &amp; Open Review Room
              </button>
            </div>
          </div>

          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-6 flex flex-col justify-between">
            <div>
              <h2 className="text-base font-semibold mb-2">Join a Teammate&apos;s Review</h2>
              <p className="text-xs text-[#9CA3AF] mb-4">
                Paste a review Room ID or invite link to jump straight into their session with live cursors.
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Paste Room ID or /review/... link"
                value={roomId}
                onChange={e => setRoomId(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && joinReviewRoom()}
                className="flex-1 px-3.5 py-2.5 bg-[#0D0E11] border border-[#272A34] rounded-lg text-sm font-mono text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#7C3AED]"
              />
              <button
                onClick={joinReviewRoom}
                disabled={!roomId.trim()}
                className="px-4 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-[#F3F4F6] text-sm font-medium rounded-lg flex items-center gap-1.5 transition-colors"
              >
                Join
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Recent GitHub Review Workspaces */}
        <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#9CA3AF]" />
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Recent GitHub Reviews
              </h3>
            </div>
            <span className="text-xs text-[#9CA3AF]">{recentReviews.length} rooms</span>
          </div>

          {!userId ? (
            <p className="text-sm text-[#9CA3AF] py-6 text-center">
              Sign in to view your recent GitHub review sessions.
            </p>
          ) : recentReviews.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {recentReviews.map(room => (
                <button
                  key={room.roomId}
                  onClick={() => navigate(`/review/${room.roomId}`)}
                  className="group p-4 bg-[#0D0E11] hover:bg-[#1E2028] border border-[#272A34] hover:border-[#7C3AED]/70 rounded-lg transition-all text-left flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-1">
                      {room.prNumber ? (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/40">
                          PR #{room.prNumber}
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#7C3AED]/20 text-[#C4B5FD] border border-[#7C3AED]/40">
                          Repo
                        </span>
                      )}
                      {room.openNotes > 0 && (
                        <span className="text-[10px] text-[#9CA3AF] flex items-center gap-0.5">
                          <MessageSquareCode className="w-3 h-3" />
                          {room.openNotes}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-[#F3F4F6] group-hover:text-[#C4B5FD] truncate">
                      {room.repo || `${room.roomId.substring(0, 12)}...`}
                    </p>
                    <p className="text-[11px] text-[#9CA3AF] truncate">
                      {room.fileCount} files
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#7C3AED] flex-shrink-0 group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#9CA3AF] py-6 text-center">
              No recent GitHub reviews yet. Import a repo or PR above to get started.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

export default GitHubHub;

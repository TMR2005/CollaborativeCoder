import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Code2,
  Plus,
  ArrowRight,
  Clock,
  Terminal,
  Cpu,
  Users,
} from 'lucide-react';
import type { RoomSummary, UserRoomsResponse } from '../types';
import { API_BASE_URL } from '../config';
import { Navbar } from '../components/Navbar';
import { generateRoomCode } from '../utils/roomCode';

export function CpWorkspace() {
  const [roomId, setRoomId] = useState('');
  const [recentCpRooms, setRecentCpRooms] = useState<RoomSummary[]>([]);
  const navigate = useNavigate();
  const userId = localStorage.getItem('userId');

  useEffect(() => {
    if (!userId) return;
    axios
      .get<UserRoomsResponse>(`${API_BASE_URL}/user-rooms/${userId}`)
      .then(res => {
        const details = res.data.roomDetails || [];
        setRecentCpRooms(details.filter(r => r.type === 'cp'));
      })
      .catch(err => console.error(err));
  }, [userId]);

  const createNewCpRoom = () => {
    navigate(`/editor/${generateRoomCode()}`);
  };

  const joinCpRoom = () => {
    const raw = roomId.trim();
    if (!raw) return;
    const match = raw.match(/\/(?:editor|review)\/([^/?#]+)/);
    const code = match ? match[1] : raw.toUpperCase();
    navigate(`/editor/${code}`);
  };

  return (
    <div className="min-h-screen bg-[#0D0E11] text-[#F3F4F6] font-sans">
      <Navbar />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#10B981] bg-[#10B981]/15 border border-[#10B981]/30 px-2.5 py-1 rounded-full mb-3">
              <Code2 className="w-3.5 h-3.5" />
              CP &amp; Pair Programming
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Competitive Coding &amp; Live Execution
            </h1>
            <p className="text-sm text-[#9CA3AF] mt-1">
              Multiplayer Monaco editor with live cursors, stdin/stdout, and sandboxed OneCompiler / Judge0 execution.
            </p>
          </div>
          <button
            onClick={createNewCpRoom}
            className="px-4 py-2.5 bg-[#10B981] hover:bg-[#059669] text-[#0D0E11] text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" />
            New CP Room
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
          <div className="md:col-span-2 bg-[#16181D] border border-[#272A34] rounded-xl p-6">
            <h2 className="text-base font-semibold mb-2">Join an Existing CP Session</h2>
            <p className="text-xs text-[#9CA3AF] mb-4">
              Paste a Room ID or invite link shared by your teammate.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Paste Room ID or /editor/... link"
                value={roomId}
                onChange={e => setRoomId(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && joinCpRoom()}
                className="flex-1 px-3.5 py-2.5 bg-[#0D0E11] border border-[#272A34] rounded-lg text-sm font-mono text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#7C3AED]"
              />
              <button
                onClick={joinCpRoom}
                disabled={!roomId.trim()}
                className="px-4 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-40 text-[#F3F4F6] text-sm font-medium rounded-lg flex items-center gap-1.5 transition-colors"
              >
                Join
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold mb-2">
                <Cpu className="w-4 h-4 text-[#10B981]" />
                Supported Runtimes
              </div>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Python, JavaScript, TypeScript, C++, C, Java, Go, and Rust with stdin/stdout streaming and execution timing.
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#9CA3AF] mt-4 pt-3 border-t border-[#272A34]">
              <Terminal className="w-3.5 h-3.5 text-[#7C3AED]" />
              <span>Ctrl+Enter to compile &amp; run</span>
            </div>
          </div>
        </div>

        {/* Recent CP Workspaces */}
        <div className="bg-[#16181D] border border-[#272A34] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#9CA3AF]" />
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#9CA3AF]">
                Recent CP Workspaces
              </h3>
            </div>
            <span className="text-xs text-[#9CA3AF]">{recentCpRooms.length} rooms</span>
          </div>

          {!userId ? (
            <p className="text-sm text-[#9CA3AF] py-6 text-center">
              Sign in to keep track of your recent CP rooms.
            </p>
          ) : recentCpRooms.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {recentCpRooms.map(room => (
                <button
                  key={room.roomId}
                  onClick={() => navigate(`/editor/${room.roomId}`)}
                  className="group p-4 bg-[#0D0E11] hover:bg-[#1E2028] border border-[#272A34] hover:border-[#7C3AED]/70 rounded-lg transition-all text-left flex items-center justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] uppercase font-semibold px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                        {room.language}
                      </span>
                      <Users className="w-3 h-3 text-[#9CA3AF]" />
                    </div>
                    <p className="font-mono text-sm text-[#F3F4F6] group-hover:text-[#C4B5FD]">
                      {room.roomId.substring(0, 12)}...
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#9CA3AF] group-hover:text-[#7C3AED] group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-[#9CA3AF] py-6 text-center">
              No recent CP workspaces yet. Click &ldquo;New CP Room&rdquo; above to start coding.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}

export default CpWorkspace;

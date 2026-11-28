export interface CodeResult {
  output: string;
  status?: string;
  time?: string | null;
  memory?: string | null;
  provider?: string;
  error?: string;
}

export interface RoomFile {
  path: string;
  content: string;
  originalContent?: string;
  language: string;
  patch?: string;
  status?: 'added' | 'modified' | 'removed' | 'renamed' | 'unchanged' | string;
}

export interface GitHubContext {
  owner: string;
  repo: string;
  branch?: string;
  prNumber?: number;
  prTitle?: string;
  prUrl?: string;
  importedAt?: string;
}

export interface ReviewComment {
  id: string;
  filePath: string;
  line: number;
  author: string;
  body: string;
  resolved: boolean;
  createdAt: string;
}

export interface Collaborator {
  socketId: string;
  username: string;
}

export interface RemoteCursor {
  socketId: string;
  username: string;
  filePath?: string;
  lineNumber: number;
  column: number;
  selection?: {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
  };
}

export interface ChatMessage {
  username: string;
  message: string;
  time: string;
}

export interface RoomData {
  roomId?: string;
  code: string;
  language: string;
  activeFile?: string;
  files?: RoomFile[];
  githubContext?: GitHubContext;
  reviewComments?: ReviewComment[];
}

export interface AuthResponse {
  token: string;
  userId: string;
  username: string;
}

export interface RoomSummary {
  roomId: string;
  type: 'github' | 'cp';
  repo: string | null;
  prNumber: number | null;
  prTitle: string | null;
  language: string;
  fileCount: number;
  openNotes: number;
}

export interface UserRoomsResponse {
  rooms: string[];
  roomDetails?: RoomSummary[];
}

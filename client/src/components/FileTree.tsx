import { useState, useMemo, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileCode2,
} from 'lucide-react';
import type { RoomFile } from '../types';

interface TreeNode {
  name: string;
  path: string;
  isFolder: boolean;
  file?: RoomFile;
  children: TreeNode[];
}

function buildFileTree(files: RoomFile[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', isFolder: true, children: [] };

  for (const file of files) {
    const parts = file.path.split('/').filter(Boolean);
    let current = root;

    parts.forEach((part, index) => {
      const isLast = index === parts.length - 1;
      const nodePath = parts.slice(0, index + 1).join('/');
      let existing = current.children.find(
        c => c.name === part && c.isFolder === !isLast
      );

      if (!existing) {
        existing = {
          name: part,
          path: nodePath,
          isFolder: !isLast,
          file: isLast ? file : undefined,
          children: [],
        };
        current.children.push(existing);
      }
      current = existing;
    });
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach(n => {
      if (n.isFolder) sortNodes(n.children);
    });
  };

  sortNodes(root.children);
  return root.children;
}

function hasModifiedDescendant(node: TreeNode): boolean {
  if (!node.isFolder && node.file) {
    return node.file.content !== node.file.originalContent;
  }
  return node.children.some(hasModifiedDescendant);
}

interface FileTreeProps {
  files: RoomFile[];
  activeFilePath: string;
  onSelectFile: (file: RoomFile) => void;
}

export function FileTree({ files, activeFilePath, onSelectFile }: FileTreeProps) {
  const tree = useMemo(() => buildFileTree(files), [files]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // Auto-expand parent folders of the active file
  useEffect(() => {
    if (!activeFilePath) return;
    const parts = activeFilePath.split('/').filter(Boolean);
    if (parts.length <= 1) return;

    setExpanded(prev => {
      const next = { ...prev };
      for (let i = 1; i < parts.length; i++) {
        const folderPath = parts.slice(0, i).join('/');
        next[folderPath] = true;
      }
      return next;
    });
  }, [activeFilePath]);

  const toggleFolder = (path: string) => {
    setExpanded(prev => ({ ...prev, [path]: !prev[path] }));
  };

  const renderNode = (node: TreeNode, depth: number) => {
    if (node.isFolder) {
      const isOpen = Boolean(expanded[node.path]);
      const isDirty = hasModifiedDescendant(node);

      return (
        <div key={`folder:${node.path}`}>
          <button
            onClick={() => toggleFolder(node.path)}
            style={{ paddingLeft: `${depth * 12 + 8}px` }}
            className="w-full pr-3 py-1.5 text-left flex items-center justify-between gap-1.5 text-xs text-[#8b949e] hover:bg-[#21262d]/60 hover:text-[#e6edf3] transition-colors"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 text-[#8b949e]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 flex-shrink-0 text-[#8b949e]" />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 flex-shrink-0 text-[#58a6ff]" />
              ) : (
                <Folder className="w-3.5 h-3.5 flex-shrink-0 text-[#58a6ff]" />
              )}
              <span className="truncate font-medium">{node.name}</span>
            </div>
            {isDirty && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#d29922] flex-shrink-0" />
            )}
          </button>

          {isOpen && (
            <div>{node.children.map(child => renderNode(child, depth + 1))}</div>
          )}
        </div>
      );
    }

    const file = node.file!;
    const isActive = file.path === activeFilePath;
    const isModified = file.content !== file.originalContent;

    return (
      <button
        key={`file:${file.path}`}
        onClick={() => onSelectFile(file)}
        style={{ paddingLeft: `${depth * 12 + 24}px` }}
        className={`w-full pr-3 py-1.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
          isActive
            ? 'bg-[#1f6feb]/15 text-[#e6edf3] border-l-2 border-[#58a6ff]'
            : 'text-[#8b949e] hover:bg-[#21262d]/60 hover:text-[#e6edf3]'
        }`}
        title={file.path}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 flex-shrink-0 text-[#58a6ff]" />
          <span className="truncate font-mono">{node.name}</span>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {file.status === 'added' && (
            <span className="text-[10px] font-bold text-[#3fb950]">A</span>
          )}
          {isModified && (
            <span className="w-2 h-2 rounded-full bg-[#d29922]" title="Modified" />
          )}
        </div>
      </button>
    );
  };

  return <div className="py-1">{tree.map(node => renderNode(node, 0))}</div>;
}

import type * as Monaco from 'monaco-editor';
import type { RemoteCursor } from '../types';

export function colorIndexForUser(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % 5;
}

export function applyRemoteCursorDecorations(
  editor: Monaco.editor.IStandaloneCodeEditor | null,
  monaco: typeof Monaco | null,
  cursors: RemoteCursor[],
  previousDecorationIds: string[],
  activeFilePath?: string
): string[] {
  if (!editor || !monaco) return previousDecorationIds;

  const visibleCursors = activeFilePath
    ? cursors.filter(c => !c.filePath || c.filePath === activeFilePath)
    : cursors;

  const decorations: Monaco.editor.IModelDeltaDecoration[] = [];

  for (const cursor of visibleCursors) {
    const idx = colorIndexForUser(cursor.username);
    const line = Math.max(1, cursor.lineNumber || 1);
    const col = Math.max(1, cursor.column || 1);

    decorations.push({
      range: new monaco.Range(line, col, line, col),
      options: {
        className: `remote-cursor-line-${idx}`,
        hoverMessage: { value: `**${cursor.username}** (Line ${line}, Col ${col})` },
        after: {
          content: cursor.username,
          inlineClassName: `remote-cursor-label-${idx}`,
        },
        stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
      },
    });

    if (
      cursor.selection &&
      (cursor.selection.startLineNumber !== cursor.selection.endLineNumber ||
        cursor.selection.startColumn !== cursor.selection.endColumn)
    ) {
      decorations.push({
        range: new monaco.Range(
          cursor.selection.startLineNumber,
          cursor.selection.startColumn,
          cursor.selection.endLineNumber,
          cursor.selection.endColumn
        ),
        options: {
          className: `remote-selection-${idx}`,
          hoverMessage: { value: `Selected by **${cursor.username}**` },
        },
      });
    }
  }

  return editor.deltaDecorations(previousDecorationIds, decorations);
}

import * as monaco from 'monaco-editor'
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import { loader } from '@monaco-editor/react'

// Bundle Monaco locally (no CDN) so the studio works offline.
// The SQL basic-language contribution is part of the full monaco entry.
;(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker() {
    return new editorWorker()
  },
}

let configured = false

export function setupMonaco() {
  if (configured) return monaco
  configured = true
  loader.config({ monaco })

  monaco.editor.defineTheme('studio-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: '1d4ed8', fontStyle: 'bold' },
      { token: 'keyword.sql', foreground: '1d4ed8', fontStyle: 'bold' },
      { token: 'operator', foreground: '475569' },
      { token: 'number', foreground: 'b45309' },
      { token: 'string', foreground: '047857' },
      { token: 'comment', foreground: '94a3b8', fontStyle: 'italic' },
      { token: 'identifier', foreground: '0f172a' },
      { token: 'delimiter', foreground: '64748b' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#0f172a',
      'editor.lineHighlightBackground': '#f8fafc',
      'editor.selectionBackground': '#dbeafe',
      'editor.inactiveSelectionBackground': '#eff6ff',
      'editorLineNumber.foreground': '#94a3b8',
      'editorLineNumber.activeForeground': '#1d4ed8',
      'editorCursor.foreground': '#1d4ed8',
      'editorIndentGuide.background1': '#eef2f7',
      'editorGutter.background': '#ffffff',
      'editorWidget.background': '#ffffff',
      'editorWidget.border': '#e2e8f0',
      'editorSuggestWidget.background': '#ffffff',
      'editorSuggestWidget.border': '#e2e8f0',
      'editorHoverWidget.background': '#ffffff',
      'editorHoverWidget.border': '#e2e8f0',
    },
  })

  monaco.languages.registerCompletionItemProvider('sql', {
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position)
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      }
      const keywords = [
        'SELECT',
        'DISTINCT',
        'FROM',
        'JOIN',
        'INNER JOIN',
        'LEFT JOIN',
        'RIGHT JOIN',
        'FULL OUTER JOIN',
        'CROSS JOIN',
        'ON',
        'WHERE',
        'GROUP BY',
        'HAVING',
        'ORDER BY',
        'LIMIT',
        'OFFSET',
        'ASC',
        'DESC',
        'IS NULL',
        'IS NOT NULL',
        'BETWEEN',
        'IN',
        'LIKE',
        'COUNT',
        'SUM',
        'AVG',
        'MIN',
        'MAX',
        'AND',
        'OR',
        'AS',
      ]
      return {
        suggestions: keywords.map((keyword) => ({
          label: keyword,
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: keyword,
          range,
        })),
      }
    },
  })

  return monaco
}

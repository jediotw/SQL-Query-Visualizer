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
      { token: 'keyword', foreground: '4f46e5', fontStyle: 'bold' },
      { token: 'keyword.sql', foreground: '4f46e5', fontStyle: 'bold' },
      { token: 'operator', foreground: '475569' },
      { token: 'number', foreground: 'b45309' },
      { token: 'string', foreground: '047857' },
      { token: 'comment', foreground: '94a3b8', fontStyle: 'italic' },
      { token: 'identifier', foreground: '1e293b' },
      { token: 'delimiter', foreground: '64748b' },
    ],
    colors: {
      'editor.background': '#ffffff',
      'editor.foreground': '#1e293b',
      'editor.lineHighlightBackground': '#f8fafc',
      'editor.selectionBackground': '#e0e7ff',
      'editor.inactiveSelectionBackground': '#eef2ff',
      'editorLineNumber.foreground': '#94a3b8',
      'editorLineNumber.activeForeground': '#4f46e5',
      'editorCursor.foreground': '#4f46e5',
      'editorIndentGuide.background1': '#eef2f7',
      'editorGutter.background': '#ffffff',
      'editorWidget.background': '#ffffff',
      'editorWidget.border': '#e3e8ef',
      'editorSuggestWidget.background': '#ffffff',
      'editorSuggestWidget.border': '#e3e8ef',
      'editorHoverWidget.background': '#ffffff',
      'editorHoverWidget.border': '#e3e8ef',
    },
  })

  monaco.editor.defineTheme('studio-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: 'a5b4fc', fontStyle: 'bold' },
      { token: 'keyword.sql', foreground: 'a5b4fc', fontStyle: 'bold' },
      { token: 'operator', foreground: 'cbd5e1' },
      { token: 'number', foreground: 'fbbf24' },
      { token: 'string', foreground: '6ee7b7' },
      { token: 'comment', foreground: '74839a', fontStyle: 'italic' },
      { token: 'identifier', foreground: 'dbe3ef' },
      { token: 'delimiter', foreground: '94a3b8' },
    ],
    colors: {
      'editor.background': '#111827',
      'editor.foreground': '#dbe3ef',
      'editor.lineHighlightBackground': '#172033',
      'editor.selectionBackground': '#312e81',
      'editor.inactiveSelectionBackground': '#1e1b4b',
      'editorLineNumber.foreground': '#64748b',
      'editorLineNumber.activeForeground': '#a5b4fc',
      'editorCursor.foreground': '#a5b4fc',
      'editorIndentGuide.background1': '#1e293b',
      'editorGutter.background': '#111827',
      'editorWidget.background': '#111827',
      'editorWidget.border': '#24314a',
      'editorSuggestWidget.background': '#111827',
      'editorSuggestWidget.border': '#24314a',
      'editorHoverWidget.background': '#111827',
      'editorHoverWidget.border': '#24314a',
      'scrollbarSlider.background': '#33415566',
      'scrollbarSlider.hoverBackground': '#33415599',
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

/** Switch the editor palette to match the app theme. */
export function applyMonacoTheme(theme: 'light' | 'dark') {
  monaco.editor.setTheme(theme === 'dark' ? 'studio-dark' : 'studio-light')
}

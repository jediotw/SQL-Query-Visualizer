import { useCallback, useEffect, useRef, useState } from 'react'
import Editor from '@monaco-editor/react'
import type { editor as MonacoEditor } from 'monaco-editor'
import { Code2, Copy, Info, Play, RotateCcw, ShieldAlert, Sparkles } from 'lucide-react'
import { useStudio } from '../../store/studio'
import { generateSql } from '../../engine/sqlGenerator'
import { setupMonaco } from '../../monaco'
import { Badge, Button, Spinner, Tooltip, cn } from '../ui'

export function SqlDock() {
  const mode = useStudio((s) => s.mode)
  const trace = useStudio((s) => s.trace)
  const spec = useStudio((s) => s.spec)
  const activeStageIndex = useStudio((s) => s.activeStageIndex)
  const editorSql = useStudio((s) => s.editorSql)
  const editorMeta = useStudio((s) => s.editorMeta)
  const setEditorSql = useStudio((s) => s.setEditorSql)
  const setMode = useStudio((s) => s.setMode)
  const runEditor = useStudio((s) => s.runEditor)
  const showToast = useStudio((s) => s.showToast)

  const monaco = setupMonaco()
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null)
  const decorationsRef = useRef<string[]>([])
  const [mounted, setMounted] = useState(false)

  const stage = trace?.stages[Math.min(activeStageIndex, Math.max(0, (trace?.stages.length ?? 1) - 1))]
  const sql = mode === 'editor' ? editorSql : trace?.sql ?? generateSql(spec).sql
  const editable = mode === 'editor'

  const applyHighlight = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const model = editor.getModel()
    if (!model) return
    if (!stage || stage.sqlLineStart < 1) {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, [])
      return
    }
    const maxLine = model.getLineCount()
    const start = Math.max(1, Math.min(stage.sqlLineStart, maxLine))
    const end = Math.max(start, Math.min(stage.sqlLineEnd, maxLine))
    decorationsRef.current = editor.deltaDecorations(decorationsRef.current, [
      {
        range: new monaco.Range(start, 1, end, model.getLineMaxColumn(end)),
        options: {
          isWholeLine: true,
          className: 'sql-stage-line',
          linesDecorationsClassName: 'sql-stage-gutter',
        },
      },
    ])
    editor.revealLineInCenterIfOutsideViewport(start, monaco.editor.ScrollType.Smooth)
  }, [monaco, stage])

  useEffect(() => {
    if (!mounted) return
    applyHighlight()
  }, [applyHighlight, mounted, sql])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sql)
      showToast('SQL copied to the clipboard.')
    } catch {
      showToast('Clipboard access is not available in this browser.')
    }
  }

  const loadBuilderSql = () => {
    setEditorSql(trace?.sql ?? generateSql(spec).sql)
    showToast('Loaded the builder’s SQL. Edit it, then press Run.')
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          <Code2 size={12} className="text-slate-400" />
          <span className="text-[10px] font-semibold text-slate-700">{editable ? 'SQL editor' : 'Generated SQL'}</span>
          {editable ? (
            <Badge tone={editorMeta.dirty ? 'amber' : 'blue'}>{editorMeta.dirty ? 'unsaved' : 'editable'}</Badge>
          ) : (
            <Badge tone="slate">read only</Badge>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Tooltip label="Copy the SQL">
            <Button variant="ghost" size="icon-sm" className="text-slate-400" onClick={copy} disabled={!sql.trim()}>
              <Copy size={12} />
            </Button>
          </Tooltip>
          {editable ? (
            <>
              <Button variant="ghost" size="xs" className="text-slate-500" onClick={loadBuilderSql}>
                <RotateCcw size={11} /> Builder SQL
              </Button>
              <Button variant="primary" size="xs" onClick={() => void runEditor()} disabled={!sql.trim()}>
                <Play size={11} /> Run
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="xs" className="bg-white" onClick={() => setMode('editor')}>
              <Sparkles size={11} /> Edit in SQL
            </Button>
          )}
        </div>
      </div>

      {editable && (editorMeta.error || editorMeta.unsupported.length > 0 || editorMeta.notes.length > 0) && (
        <div className="max-h-[92px] space-y-1 overflow-y-auto border-b border-slate-100 bg-slate-50/60 px-3 py-1.5">
          {editorMeta.error && (
            <div className="flex items-start gap-1.5 text-[9px] leading-4 text-rose-700">
              <ShieldAlert size={11} className="mt-0.5 shrink-0" />
              <span>{editorMeta.error}</span>
            </div>
          )}
          {editorMeta.unsupported.map((item) => (
            <div key={item} className="flex items-start gap-1.5 text-[9px] leading-4 text-amber-700">
              <ShieldAlert size={11} className="mt-0.5 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
          {editorMeta.notes.map((note) => (
            <div key={note} className="flex items-start gap-1.5 text-[9px] leading-4 text-slate-500">
              <Info size={11} className="mt-0.5 shrink-0 text-slate-400" />
              <span>{note}</span>
            </div>
          ))}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <Editor
          height="100%"
          language="sql"
          theme="studio-light"
          value={sql}
          loading={
            <div className="flex h-full items-center justify-center gap-2 text-[10px] text-slate-400">
              <Spinner /> Loading the SQL editor…
            </div>
          }
          onMount={(editor) => {
            editorRef.current = editor
            setMounted(true)
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
              void useStudio.getState().runEditor()
            })
            applyHighlight()
          }}
          onChange={(next) => {
            if (editable) setEditorSql(next ?? '')
          }}
          options={{
            readOnly: !editable,
            domReadOnly: !editable,
            minimap: { enabled: false },
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
            fontSize: 12,
            lineHeight: 19,
            scrollBeyondLastLine: false,
            automaticLayout: true,
            padding: { top: 8, bottom: 8 },
            renderLineHighlight: 'all',
            lineNumbersMinChars: 2,
            glyphMargin: false,
            folding: false,
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            overviewRulerBorder: false,
            wordWrap: 'on',
            tabSize: 2,
            smoothScrolling: true,
            scrollbar: { verticalScrollbarSize: 9, horizontalScrollbarSize: 9 },
            suggest: { showKeywords: true, showWords: true },
          }}
        />
        {!sql.trim() && (
          <div className="pointer-events-none absolute left-16 top-9 text-[11px] text-slate-400">
            Write a SELECT statement, or load the builder’s SQL.
          </div>
        )}
        <div
          className={cn(
            'pointer-events-none absolute bottom-1 right-3 rounded bg-white/80 px-1.5 py-0.5 font-mono text-[8px] text-slate-400',
            editable ? 'text-slate-400' : 'text-slate-300',
          )}
        >
          {editable ? '⌘/Ctrl + Enter to run' : 'switch modes in the header to edit'}
        </div>
      </div>
    </div>
  )
}

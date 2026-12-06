import Editor, { loader } from '@monaco-editor/react'
import { FileCode2 } from 'lucide-react'
import * as monacoInstance from 'monaco-editor/editor/editor.api.js'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'

globalThis.MonacoEnvironment = { getWorker: () => new EditorWorker() }
loader.config({ monaco: monacoInstance })

const keywords = [
  'and', 'break', 'continue', 'do', 'else', 'elseif', 'end', 'export', 'false',
  'for', 'function', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat',
  'return', 'then', 'true', 'type', 'until', 'while',
]

function configureGoaLanguage(monaco) {
  if (monaco.languages.getLanguages().some((language) => language.id === 'goa')) return

  monaco.languages.register({ id: 'goa' })
  monaco.languages.setMonarchTokensProvider('goa', {
    keywords,
    tokenizer: {
      root: [
        [/--\[\[/, 'comment', '@longComment'],
        [/--.*$/, 'comment'],
        [/\[\[/, 'string', '@longString'],
        [/[a-zA-Z_]\w*/, { cases: { '@keywords': 'keyword', '@default': 'identifier' } }],
        [/\d+(\.\d+)?([eE][-+]?\d+)?/, 'number'],
        [/"([^"\\]|\\.)*$/, 'string.invalid'],
        [/"([^"\\]|\\.)*"/, 'string'],
        [/'([^'\\]|\\.)*$/, 'string.invalid'],
        [/'([^'\\]|\\.)*'/, 'string'],
        [/[{}()[\]]/, '@brackets'],
        [/[;,.]/, 'delimiter'],
        [/[=+*\x2f%<>~#^:-]+/, 'operator'],
      ],
      longComment: [[/.*?\]\]/, 'comment', '@pop'], [/./, 'comment']],
      longString: [[/.*?\]\]/, 'string', '@pop'], [/./, 'string']],
    },
  })
  monaco.languages.setLanguageConfiguration('goa', {
    comments: { lineComment: '--', blockComment: ['--[[', ']]'] },
    brackets: [['{', '}'], ['[', ']'], ['(', ')']],
    autoClosingPairs: [
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
  })
}

export default function StudioScriptEditor({ value, onChange, dialect, onDialectChange, storageError }) {
  return (
    <div className="flex min-h-[400px] flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-white/8 px-3">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-300">
          <FileCode2 className="text-sky-300" size={14} />
          <span>main.goa</span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-500">Local draft</span>
        </div>
        <label className="flex items-center gap-2 text-[10px] font-semibold text-zinc-500">
          Runtime
          <select
            aria-label="Goa runtime"
            className="h-7 rounded border border-white/10 bg-zinc-900 px-2 text-[10px] text-zinc-200 outline-none focus:border-emerald-400/50"
            onChange={(event) => onDialectChange(event.target.value)}
            value={dialect}
          >
            <option value="luau">Goa · Luau</option>
            <option value="lua55">Goa · Lua 5.5</option>
          </select>
        </label>
      </div>
      <div className="min-h-[400px] flex-1">
        <Editor
          beforeMount={configureGoaLanguage}
          language="goa"
          onChange={(nextValue) => onChange(nextValue ?? '')}
          options={{
            ariaLabel: 'Goa script editor',
            automaticLayout: true,
            fontSize: 13,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            tabSize: 2,
            wordWrap: 'on',
          }}
          theme="vs-dark"
          value={value}
        />
      </div>
      <div className="min-h-8 border-t border-white/8 px-3 py-2 text-[10px] leading-relaxed text-zinc-500">
        {storageError || 'Saved on this device. Script drafts are not executed or included when publishing a world.'}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Heading2, Heading3, Italic, Link2, List, ListOrdered, Quote, Redo2, Undo2 } from 'lucide-react'
import { cn, richText } from '@/lib/format'

type Props = { value: string; onChange: (html: string) => void; invalid?: boolean; placeholder?: string; minHeight?: string; id?: string }

export function RichTextEditor({ value, onChange, invalid, minHeight = 'min-h-64', id }: Props) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { openOnClick: false, autolink: true, defaultProtocol: 'https' } })],
    content: value,
    editorProps: {
      attributes: {
        ...(id ? { id } : {}),
        class: cn(richText, 'max-w-none px-4 py-3 focus:outline-none', minHeight),
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? '' : editor.getHTML()),
  })

  // Load content that arrives after mount (edit page fetch).
  useEffect(() => {
    if (editor && value && editor.isEmpty) editor.commands.setContent(value, { emitUpdate: false })
  }, [editor, value])

  return (
    <div className={cn('overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-inset transition focus-within:ring-2',
      invalid ? 'ring-red-400 focus-within:ring-red-500' : 'ring-ink-200 focus-within:ring-brand-500')}>
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  )
}

function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'), italic: e.isActive('italic'), h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }), ul: e.isActive('bulletList'), ol: e.isActive('orderedList'),
      quote: e.isActive('blockquote'), link: e.isActive('link'), undo: e.can().undo(), redo: e.can().redo(),
    }),
  })
  const chain = () => editor.chain().focus()
  const [linkUrl, setLinkUrl] = useState<string | null>(null)
  function toggleLink() {
    if (state.link) return chain().unsetLink().run()
    setLinkUrl('')
  }
  function applyLink() {
    const url = linkUrl?.trim()
    if (url) chain().extendMarkRange('link').setLink({ href: /^(https?:|mailto:)/.test(url) ? url : `https://${url}` }).run()
    setLinkUrl(null)
  }
  const tools = [
    { icon: Bold, label: 'Bold', on: state.bold, run: () => chain().toggleBold().run() },
    { icon: Italic, label: 'Italic', on: state.italic, run: () => chain().toggleItalic().run() },
    { icon: Heading2, label: 'Heading', on: state.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
    { icon: Heading3, label: 'Subheading', on: state.h3, run: () => chain().toggleHeading({ level: 3 }).run() },
    { icon: List, label: 'Bulleted list', on: state.ul, run: () => chain().toggleBulletList().run() },
    { icon: ListOrdered, label: 'Numbered list', on: state.ol, run: () => chain().toggleOrderedList().run() },
    { icon: Quote, label: 'Quote', on: state.quote, run: () => chain().toggleBlockquote().run() },
    { icon: Link2, label: state.link ? 'Remove link' : 'Add link', on: state.link, run: toggleLink },
  ]
  return (
    <div className="border-b border-ink-100 bg-ink-50/60">
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 px-2 py-1.5">
      {tools.map(({ icon: Icon, label, on, run }) => (
        <button key={label} type="button" title={label} aria-label={label} aria-pressed={on} onClick={run}
          className={cn('flex size-8 items-center justify-center rounded-lg transition',
            on ? 'bg-ink-900 text-white' : 'text-ink-600 hover:bg-white hover:text-ink-950')}>
          <Icon className="size-4" />
        </button>
      ))}
      <span className="mx-1 h-5 w-px bg-ink-200" />
      <button type="button" title="Undo" aria-label="Undo" disabled={!state.undo} onClick={() => chain().undo().run()}
        className="flex size-8 items-center justify-center rounded-lg text-ink-600 hover:bg-white disabled:opacity-30"><Undo2 className="size-4" /></button>
      <button type="button" title="Redo" aria-label="Redo" disabled={!state.redo} onClick={() => chain().redo().run()}
        className="flex size-8 items-center justify-center rounded-lg text-ink-600 hover:bg-white disabled:opacity-30"><Redo2 className="size-4" /></button>
    </div>
    {linkUrl !== null && (
      <div className="flex items-center gap-2 border-t border-ink-100 px-3 py-2">
        <input autoFocus value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="Paste a link, then press Enter" aria-label="Link address"
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink() } if (e.key === 'Escape') setLinkUrl(null) }}
          className="h-8 min-w-0 flex-1 rounded-lg bg-white px-3 text-sm ring-1 ring-ink-200 focus:outline-none focus:ring-2 focus:ring-brand-500" />
        <button type="button" onClick={applyLink} className="h-8 rounded-lg bg-ink-900 px-3 text-sm font-semibold text-white">Add link</button>
        <button type="button" onClick={() => setLinkUrl(null)} className="h-8 rounded-lg px-2 text-sm text-ink-600 hover:bg-white">Cancel</button>
      </div>
    )}
    </div>
  )
}

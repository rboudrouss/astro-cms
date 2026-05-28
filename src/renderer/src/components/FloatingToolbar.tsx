import type { Editor } from '@tiptap/react'

type ToolbarButton = {
  label: string
  title: string
  name: string
  action: (editor: Editor) => void
}

const BUTTONS: ToolbarButton[] = [
  {
    label: 'B',
    title: 'Bold (Ctrl+B)',
    name: 'bold',
    action: (e) => e.chain().focus().toggleBold().run()
  },
  {
    label: 'I',
    title: 'Italic (Ctrl+I)',
    name: 'italic',
    action: (e) => e.chain().focus().toggleItalic().run()
  },
  {
    label: '</>',
    title: 'Code',
    name: 'code',
    action: (e) => e.chain().focus().toggleCode().run()
  },
  {
    label: '🔗',
    title: 'Link (Ctrl+K)',
    name: 'link',
    action: (e) => {
      if (e.isActive('link')) {
        e.chain().focus().unsetLink().run()
        return
      }
      const url = window.prompt('URL')
      if (url) {
        e.chain().focus().setLink({ href: url }).run()
      }
    }
  },
  {
    label: '•',
    title: 'Bullet list',
    name: 'bulletList',
    action: (e) => e.chain().focus().toggleBulletList().run()
  },
  {
    label: '1.',
    title: 'Ordered list',
    name: 'orderedList',
    action: (e) => e.chain().focus().toggleOrderedList().run()
  },
  {
    label: '>',
    title: 'Blockquote',
    name: 'blockquote',
    action: (e) => e.chain().focus().toggleBlockquote().run()
  }
]

const btnBase: React.CSSProperties = {
  padding: '2px 6px',
  border: 'none',
  borderRadius: '3px',
  cursor: 'pointer',
  fontSize: '13px',
  lineHeight: '1.4',
  background: 'transparent',
  color: '#333'
}

const btnActive: React.CSSProperties = {
  ...btnBase,
  background: '#e0e7ff',
  color: '#3b5bdb'
}

export function FloatingToolbar({ editor }: { editor: Editor }): React.JSX.Element {
  return (
    <div
      data-testid="floating-toolbar"
      style={{
        display: 'flex',
        gap: '2px',
        padding: '4px',
        background: 'white',
        border: '1px solid #e0e0e0',
        borderRadius: '6px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.12)'
      }}
    >
      {BUTTONS.map((btn) => {
        const active = editor.isActive(btn.name)
        return (
          <button
            key={btn.name}
            type="button"
            title={btn.title}
            data-active={active}
            style={active ? btnActive : btnBase}
            onMouseDown={(e) => {
              e.preventDefault()
              btn.action(editor)
            }}
          >
            {btn.label}
          </button>
        )
      })}
    </div>
  )
}

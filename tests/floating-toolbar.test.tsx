import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FloatingToolbar } from '../src/renderer/src/components/FloatingToolbar'
import { InlineEditor } from '../src/renderer/src/components/InlineEditor'
import type { TextSelectionMessage } from '../src/shared/types'

function createMockEditor(marks: Record<string, boolean> = {}) {
  const chain: Record<string, () => typeof chain> & { run: () => void } = {
    focus: () => chain,
    toggleBold: () => chain,
    toggleItalic: () => chain,
    toggleCode: () => chain,
    toggleLink: () => chain,
    unsetLink: () => chain,
    setLink: () => chain,
    toggleBulletList: () => chain,
    toggleOrderedList: () => chain,
    toggleBlockquote: () => chain,
    run: () => {}
  }

  return {
    chain: () => chain,
    isActive: (mark: string) => marks[mark] ?? false,
    getAttributes: () => ({ href: '' })
  } as never
}

const fakeSelection: TextSelectionMessage = {
  type: 'astro-cms:text-selected',
  tagName: 'p',
  textContent: 'Hello world',
  innerHTML: '<p>Hello world</p>',
  rect: { top: 100, left: 50, width: 400, height: 30 },
  computedStyles: {
    fontSize: '16px',
    fontFamily: 'sans-serif',
    fontWeight: '400',
    fontStyle: 'normal',
    color: 'rgb(0,0,0)',
    lineHeight: '1.5',
    textAlign: 'left',
    letterSpacing: 'normal',
    textDecoration: 'none',
    padding: '0px',
    margin: '0px'
  }
}

const fakeIframeRect = new DOMRect(0, 0, 800, 600)

describe('FloatingToolbar', () => {
  it('renders all mark buttons', () => {
    render(<FloatingToolbar editor={createMockEditor()} />)
    expect(screen.getByTitle('Bold (Ctrl+B)')).toBeInTheDocument()
    expect(screen.getByTitle('Italic (Ctrl+I)')).toBeInTheDocument()
    expect(screen.getByTitle('Code')).toBeInTheDocument()
    expect(screen.getByTitle('Link (Ctrl+K)')).toBeInTheDocument()
    expect(screen.getByTitle('Bullet list')).toBeInTheDocument()
    expect(screen.getByTitle('Ordered list')).toBeInTheDocument()
    expect(screen.getByTitle('Blockquote')).toBeInTheDocument()
  })

  it('highlights active marks', () => {
    render(<FloatingToolbar editor={createMockEditor({ bold: true, italic: true })} />)
    const boldBtn = screen.getByTitle('Bold (Ctrl+B)')
    const italicBtn = screen.getByTitle('Italic (Ctrl+I)')
    expect(boldBtn.getAttribute('data-active')).toBe('true')
    expect(italicBtn.getAttribute('data-active')).toBe('true')
  })

  it('toggles bold on click', async () => {
    const user = userEvent.setup()
    const editor = createMockEditor()
    const toggleBoldSpy = vi.fn()
    const chain = editor.chain();
    (chain as Record<string, unknown>).toggleBold = () => {
      toggleBoldSpy()
      return chain
    }
    render(<FloatingToolbar editor={editor} />)
    await user.click(screen.getByTitle('Bold (Ctrl+B)'))
    expect(toggleBoldSpy).toHaveBeenCalled()
  })

  it('toggles italic on click', async () => {
    const user = userEvent.setup()
    const editor = createMockEditor()
    const toggleItalicSpy = vi.fn()
    const chain = editor.chain();
    (chain as Record<string, unknown>).toggleItalic = () => {
      toggleItalicSpy()
      return chain
    }
    render(<FloatingToolbar editor={editor} />)
    await user.click(screen.getByTitle('Italic (Ctrl+I)'))
    expect(toggleItalicSpy).toHaveBeenCalled()
  })
})

describe('FloatingToolbar in InlineEditor', () => {
  it('renders the floating toolbar above the inline editor', async () => {
    await act(async () => {
      render(
        <InlineEditor
          selection={fakeSelection}
          iframeRect={fakeIframeRect}
          onSave={vi.fn()}
          onCancel={vi.fn()}
        />
      )
    })

    expect(screen.getByTestId('floating-toolbar')).toBeInTheDocument()
  })
})

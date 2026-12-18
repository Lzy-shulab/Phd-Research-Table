import { memo } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const markdownPlugins = [remarkGfm]

export default memo(function CodexMarkdown({ text }: { text: string }) {
  return <Markdown skipHtml remarkPlugins={markdownPlugins} components={{
    a: ({ children, href }) => <span className="codex-reference" title={href}>{children}</span>,
    img: ({ alt }) => alt ? <span>{alt}</span> : null,
    table: ({ children }) => <div className="codex-table"><table>{children}</table></div>
  }}>{text}</Markdown>
})

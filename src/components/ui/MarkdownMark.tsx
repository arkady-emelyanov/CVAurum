/** The Markdown mark (github.com/dcurtis/markdown-mark, public domain). */
export function MarkdownMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 208 128" fill="none" aria-hidden className={className}>
      <rect width="198" height="118" x="5" y="5" ry="15" stroke="currentColor" strokeWidth="14" />
      <path fill="currentColor" d="M30 98V30h20l20 25 20-25h20v68H90V59L70 84 50 59v39zm125 0-30-33h20V30h20v35h20z" />
    </svg>
  )
}

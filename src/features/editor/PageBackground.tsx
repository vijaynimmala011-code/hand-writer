import type { PageRuling, PaperColor } from './editorUiTypes'

interface PageBackgroundProps {
  paperColor: PaperColor
  ruling: PageRuling
}

export function PageBackground({ paperColor, ruling }: PageBackgroundProps) {
  return (
    <div
      aria-hidden="true"
      className={`page-background page-background--${paperColor} page-background--${ruling}`}
    />
  )
}

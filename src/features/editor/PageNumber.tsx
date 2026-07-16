interface PageNumberProps {
  number: number
  visible: boolean
}

export function PageNumber({ number, visible }: PageNumberProps) {
  if (!visible) return null
  return <div aria-hidden="true" className="page-number">{number}</div>
}

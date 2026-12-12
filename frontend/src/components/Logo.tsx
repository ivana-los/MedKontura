/**
 * МедКонтура ВИ logo. Two PNG variants (public/): dark ink for the light theme and light ink for the
 * dark theme; `compact` drops the tagline so it stays readable in the small header.
 */
export default function Logo({ className = 'h-10', compact = false }: { className?: string; compact?: boolean }) {
  const base = compact ? '/logo-compact' : '/logo'
  return (
    <>
      <img src={`${base}-light.png`} alt="МедКонтура ВИ" className={`${className} w-auto dark:hidden`} />
      <img src={`${base}-dark.png`} alt="" aria-hidden="true" className={`${className} hidden w-auto dark:block`} />
    </>
  )
}

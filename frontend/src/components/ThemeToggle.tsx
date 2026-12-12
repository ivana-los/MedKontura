import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../hooks/useTheme'

/** Light / dark switch. Shows the mode you would switch TO. */
export default function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggle } = useTheme()
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      className={`btn !px-2.5 ${className}`}
      onClick={toggle}
      aria-pressed={dark}
      title={dark ? 'Светол режим' : 'Темен режим'}
      aria-label={dark ? 'Префрли на светол режим' : 'Префрли на темен режим'}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  )
}

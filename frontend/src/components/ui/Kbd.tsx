/** Keyboard key cap, e.g. <Kbd>Ctrl</Kbd> + <Kbd>Z</Kbd> */
export default function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="kbd">{children}</kbd>
}

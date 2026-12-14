/** Server-rendered inline script: runs while the HTML is parsed, so a dark category never flashes light. */
export function ThemeScript({ theme }: { theme: 'light' | 'dark' }) {
  if (theme !== 'dark') return null
  return <script dangerouslySetInnerHTML={{ __html: "document.documentElement.dataset.theme='dark'" }} />
}

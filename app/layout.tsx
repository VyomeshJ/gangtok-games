import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/fraunces/index.css'
import '@fontsource-variable/nunito-sans/index.css'
import './globals.css'
export const metadata: Metadata = {
  title: 'Gangtok Games',
  description: 'A little family adventure in the hills. Four players, two teams, three games.',
}
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fff8e9',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}

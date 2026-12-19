import { RoomClient } from '@/components/RoomClient'
export const metadata = {
  title: 'Play · Gangtok Games',
  robots: { index: false, follow: false, nocache: true },
}
export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return <RoomClient code={code.toUpperCase()} />
}

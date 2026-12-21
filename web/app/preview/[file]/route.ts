import type { NextRequest } from 'next/server'
import { demoFile } from '@/lib/demo-files'

export async function GET(
  req: NextRequest,
  context: RouteContext<'/preview/[file]'>,
) {
  const { file } = await context.params
  if (file === 'demo.html') return new Response(null, { status: 404 })
  return demoFile(req, file)
}

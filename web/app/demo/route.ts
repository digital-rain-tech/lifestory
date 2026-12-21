import type { NextRequest } from 'next/server'
import { demoFile } from '@/lib/demo-files'

export const GET = (req: NextRequest) => demoFile(req, 'demo.html')

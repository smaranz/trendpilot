import { NextResponse } from 'next/server';
import { getLatestStoredChat } from '@/lib/group-chat-manager';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const chat = getLatestStoredChat();
  return NextResponse.json(chat);
}

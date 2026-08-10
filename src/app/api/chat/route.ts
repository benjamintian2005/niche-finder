import {
  streamText,
  convertToModelMessages,
  createUIMessageStreamResponse,
  toUIMessageStream,
  isStepCount,
  type UIMessage,
} from 'ai';
import { google } from '@ai-sdk/google';
import { chatTools } from '@/ai/tools';
import { SYSTEM_PROMPT } from '@/ai/system-prompt';

export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();

  const result = streamText({
    // Free-tier Google Gemini API (no Vercel AI Gateway credits required).
    model: google('gemini-flash-latest'),
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools: chatTools,
    stopWhen: isStepCount(5),
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}

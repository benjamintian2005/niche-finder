'use client';

import { useChat } from '@ai-sdk/react';
import type { UIMessage } from 'ai';
import { useEffect, useRef, useState } from 'react';
import { MessageText } from './message-text';
import { SourcesTable } from './sources-table';

const EXAMPLE_QUESTIONS = [
  'What is blowing up right now?',
  'Which niches are growing fastest?',
  'What niche should I start a channel in?',
  'Which true crime Shorts are growing fastest?',
];

const TOOL_STATUS: Record<string, string> = {
  getTopGrowingVideos: 'Checking the fastest growing videos…',
  getNicheLeaderboard: 'Comparing niches…',
  getSmallChannelBreakouts: 'Looking for small channels that are growing fast…',
  searchNiches: 'Matching your question to a tracked niche…',
};

function hasText(message: UIMessage): boolean {
  return message.parts.some((part) => part.type === 'text' && part.text.trim() !== '');
}

function hasFailedLookup(message: UIMessage): boolean {
  return message.parts.some((part) => 'state' in part && part.state === 'output-error');
}

// What to show while waiting. Null once the answer itself is being written.
function pendingStatus(message: UIMessage | undefined): string | null {
  const part = message?.role === 'assistant' ? message.parts.at(-1) : undefined;
  if (part?.type === 'text' && part.text.trim() !== '') return null;
  if (part?.type.startsWith('tool-') && 'state' in part && part.state?.startsWith('input-')) {
    return TOOL_STATUS[part.type.replace(/^tool-/, '')] ?? 'Checking the tracked data…';
  }
  return 'Thinking…';
}

function Message({ message, isWriting }: { message: UIMessage; isWriting: boolean }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 rounded-lg px-3 py-2 max-w-lg wrap-anywhere whitespace-pre-wrap">
          {message.parts.map((part) => (part.type === 'text' ? part.text : ''))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {hasText(message) && (
        <div className="max-w-2xl space-y-3">
          {message.parts.map((part, i) =>
            part.type === 'text' && part.text.trim() !== '' ? <MessageText key={i} text={part.text} /> : null,
          )}
        </div>
      )}
      {hasFailedLookup(message) && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Some of the tracked data could not be loaded for this answer.
        </p>
      )}
      {!isWriting && <SourcesTable message={message} />}
    </div>
  );
}

export function ChatPanel() {
  const [input, setInput] = useState('');
  const { messages, sendMessage, regenerate, status, error } = useChat();
  const latestTurn = useRef<HTMLDivElement>(null);

  const isBusy = status === 'submitted' || status === 'streaming';
  const lastMessage = messages.at(-1);
  const statusText = isBusy ? pendingStatus(lastMessage) : null;
  const endedWithoutText = !isBusy && !error && lastMessage?.role === 'assistant' && !hasText(lastMessage);

  // Everything from the newest question on. Earlier turns stay above it.
  const turnStart = messages.findLastIndex((m) => m.role === 'user');
  const questionCount = messages.filter((m) => m.role === 'user').length;

  // Bring each follow-up question to the top of the window so its answer is in view.
  useEffect(() => {
    if (questionCount > 1) latestTurn.current?.scrollIntoView({ block: 'start' });
  }, [questionCount]);

  function ask(question: string) {
    if (isBusy || !question.trim()) return;
    sendMessage({ text: question });
  }

  const renderMessage = (message: UIMessage) => (
    <Message key={message.id} message={message} isWriting={isBusy && message === lastMessage} />
  );

  return (
    <div className="flex flex-col w-full max-w-3xl mx-auto pt-10 px-4 min-h-screen">
      <header className="mb-6">
        <h1 className="text-xl font-semibold">Niche Finder</h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Ask which faceless YouTube niches (channels with no on-camera host) are growing. Answers use view
          counts this site collects on a schedule, and the numbers behind each one are listed below it.
        </p>
      </header>

      <main className="flex-1 pb-28">
        {messages.length === 0 && (
          <section>
            <h2 className="text-sm font-semibold">Questions to start with</h2>
            <ul className="mt-2 border-t border-zinc-200 dark:border-zinc-800">
              {EXAMPLE_QUESTIONS.map((question) => (
                <li key={question} className="border-b border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => ask(question)}
                    className="w-full py-3 text-left cursor-pointer hover:underline outline-offset-2"
                  >
                    {question}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
              You can also name a niche. Tracked ones include Reddit stories, history, space, psychology facts,
              movie recaps and finance.
            </p>
          </section>
        )}

        <div className="space-y-6">{messages.slice(0, Math.max(turnStart, 0)).map(renderMessage)}</div>

        {turnStart >= 0 && (
          <div
            ref={latestTurn}
            className={questionCount > 1 ? 'pt-6 space-y-6 min-h-[calc(100dvh-7rem)]' : 'space-y-6'}
          >
            {messages.slice(turnStart).map(renderMessage)}

            {statusText && (
              <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
                {statusText}
              </p>
            )}

            {error && (
              <div role="alert" className="text-sm">
                <p>
                  That question did not get a full answer. The model or the database may be unavailable or over
                  its limit for now.
                </p>
                <button type="button" onClick={() => regenerate()} className="mt-2 underline cursor-pointer">
                  Try again
                </button>
              </div>
            )}

            {endedWithoutText && (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No written answer came back. Try asking a narrower question.
              </p>
            )}
          </div>
        )}
      </main>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (isBusy || !input.trim()) return;
          ask(input);
          setInput('');
        }}
        className="fixed bottom-0 inset-x-0 bg-background border-t border-zinc-200 dark:border-zinc-800 py-4"
      >
        <div className="max-w-3xl mx-auto px-4 flex gap-2">
          <input
            className="flex-1 min-w-0 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-2 bg-transparent"
            value={input}
            aria-label="Your question"
            placeholder="Ask about a niche or a trend"
            onChange={(e) => setInput(e.currentTarget.value)}
          />
          <button
            type="submit"
            disabled={isBusy}
            className="px-4 py-2 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 cursor-pointer disabled:opacity-50 disabled:cursor-default"
          >
            Ask
          </button>
        </div>
      </form>
    </div>
  );
}

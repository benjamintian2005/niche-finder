'use client';

import { useChat } from '@ai-sdk/react';
import { useState } from 'react';
import { SourcesTable } from './sources-table';

function MessageText({ text }: { text: string }) {
  return <div className="whitespace-pre-wrap">{text}</div>;
}

export function ChatPanel() {
  const [input, setInput] = useState('');
  const { messages, sendMessage, status } = useChat();

  const lastAssistantMessage = [...messages].reverse().find((m) => m.role === 'assistant');
  const isBusy = status === 'submitted' || status === 'streaming';

  return (
    <div className="flex flex-col w-full max-w-3xl mx-auto py-10 px-4 min-h-screen">
      <header className="mb-6">
        <h1 className="text-xl font-semibold">Niche Finder</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Ask what&apos;s trending in faceless YouTube Automation niches. Answers are backed by real tracked
          stats, shown below each response.
        </p>
      </header>

      <div className="flex-1 space-y-4 pb-32">
        {messages.map((message) => (
          <div key={message.id} className={message.role === 'user' ? 'text-right' : ''}>
            <div
              className={
                message.role === 'user'
                  ? 'inline-block bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 rounded-lg px-3 py-2 max-w-lg text-left'
                  : 'inline-block max-w-2xl text-left'
              }
            >
              {message.parts.map((part, i) => {
                if (part.type === 'text') {
                  return <MessageText key={`${message.id}-${i}`} text={part.text} />;
                }
                if (part.type.startsWith('tool-') && 'state' in part) {
                  const toolName = part.type.replace(/^tool-/, '');
                  if (part.state === 'input-available' || part.state === 'input-streaming') {
                    return (
                      <div key={`${message.id}-${i}`} className="text-xs text-zinc-400 italic">
                        Checking {toolName}…
                      </div>
                    );
                  }
                }
                return null;
              })}
            </div>
          </div>
        ))}

        {isBusy && <div className="text-sm text-zinc-400 italic">Thinking…</div>}

        {lastAssistantMessage && <SourcesTable message={lastAssistantMessage} />}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!input.trim()) return;
          sendMessage({ text: input });
          setInput('');
        }}
        className="fixed bottom-0 left-0 right-0 bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 p-4"
      >
        <div className="max-w-3xl mx-auto flex gap-2">
          <input
            className="flex-1 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-2 bg-transparent"
            value={input}
            placeholder="What is blowing up right now on YouTube?"
            onChange={(e) => setInput(e.currentTarget.value)}
          />
          <button
            type="submit"
            disabled={isBusy}
            className="px-4 py-2 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-50"
          >
            Ask
          </button>
        </div>
      </form>
    </div>
  );
}

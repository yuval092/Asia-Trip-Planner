"use client";

// ───────────────────────────────────────────────────────────────────────────
// v4.0 Pillar 4 — AI Planning Assistant View
//
// Chat interface that sends the user's itinerary + score + settings to
// /api/ai/plan and renders the markdown reply. Session-only history (useState).
// ───────────────────────────────────────────────────────────────────────────

import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import { useItineraryStore } from "@/stores/itineraryStore";
import { useScoreStore } from "@/stores/scoreStore";
import { useUIStore } from "@/stores/uiStore";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Send, Trash2, Sparkles, AlertCircle, User, Bot, CheckCircle2, Wand2, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import type { RegionVisit } from "@/types";
import { EXAMPLES } from "@/lib/data/examples";

interface AIAction {
  type: "add" | "remove" | "reorder" | "set_duration" | "set_start_date" | "clear" | "load_example";
  region_id?: string;
  duration_days?: number;
  gap_days_before?: number;
  visit_index?: number;
  from_index?: number;
  to_index?: number;
  start_date?: string;
  example_id?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  isError?: boolean;
  createdAt: number;
  actions?: AIAction[]; // Task 10: parsed structured actions
  actionsApplied?: boolean; // true after the user clicks "Apply"
}

const SEED_PROMPTS: string[] = [
  "Create a 6-week Thailand itinerary focusing on beaches and food, starting in March 2027",
  "My transport score is low — what's dragging it down and how do I fix it?",
  "I want more hiking. Which regions should I add or extend? Apply the changes.",
  "Remove Nepal from my itinerary and add Japan instead, 2 weeks",
];

function newId(): string {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Task 10: Parse structured JSON action block from the AI response.
 *  The AI appends a ```json {"actions":[...]} ``` block at the end. We find the
 *  LAST such block (in case the AI also included code examples earlier). */
function parseActions(content: string): { markdown: string; actions: AIAction[] } {
  // Find all ```json ... ``` blocks and take the last one.
  const re = /```json\s*([\s\S]*?)```/g;
  let lastMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    lastMatch = m;
  }
  if (!lastMatch) return { markdown: content, actions: [] };
  try {
    const parsed = JSON.parse(lastMatch[1]);
    if (parsed && Array.isArray(parsed.actions)) {
      // Remove the matched JSON block from the markdown
      const markdown = content.replace(lastMatch[0], "").trim();
      return { markdown, actions: parsed.actions as AIAction[] };
    }
  } catch {
    // invalid JSON, ignore
  }
  return { markdown: content, actions: [] };
}

/** Task 10: Apply AI actions to the itinerary store. */
function useApplyActions() {
  return useCallback((actions: AIAction[]) => {
    const store = useItineraryStore.getState();
    let applied = 0;
    for (const action of actions) {
      try {
        switch (action.type) {
          case "add": {
            if (!action.region_id) break;
            const duration = action.duration_days ?? 7;
            const gap = action.gap_days_before ?? 0;
            if (action.visit_index !== undefined) {
              store.insertVisitAtIndex(action.region_id, action.visit_index, duration);
              if (gap > 0) {
                // Set gap on the newly inserted visit
                const visits = useItineraryStore.getState().visits;
                const newVisit = visits[action.visit_index];
                if (newVisit) store.setVisitGap(newVisit.visit_id, gap);
              }
            } else {
              store.addVisit(action.region_id, duration);
              if (gap > 0) {
                const visits = useItineraryStore.getState().visits;
                const newVisit = visits[visits.length - 1];
                if (newVisit) store.setVisitGap(newVisit.visit_id, gap);
              }
            }
            applied++;
            break;
          }
          case "remove": {
            if (action.visit_index === undefined) break;
            const visits = useItineraryStore.getState().visits;
            if (action.visit_index >= 0 && action.visit_index < visits.length) {
              store.removeVisit(visits[action.visit_index].visit_id);
              applied++;
            }
            break;
          }
          case "reorder": {
            if (action.from_index === undefined || action.to_index === undefined) break;
            store.reorderVisits(action.from_index, action.to_index);
            applied++;
            break;
          }
          case "set_duration": {
            if (action.visit_index === undefined || !action.duration_days) break;
            const visits = useItineraryStore.getState().visits;
            if (action.visit_index >= 0 && action.visit_index < visits.length) {
              store.setVisitDuration(visits[action.visit_index].visit_id, action.duration_days);
              applied++;
            }
            break;
          }
          case "set_start_date": {
            if (!action.start_date) break;
            store.setStartDate(action.start_date);
            applied++;
            break;
          }
          case "clear": {
            store.clearItinerary();
            applied++;
            break;
          }
          case "load_example": {
            if (!action.example_id) break;
            const example = EXAMPLES.find((e) => e.id === action.example_id);
            if (example) {
              const exampleVisits: RegionVisit[] = example.visits.map((v) => ({
                visit_id: uuidv4(),
                region_id: v.region_id,
                start_date: "",
                end_date: "",
                duration_days: v.duration_days,
                gap_days_before: v.gap_days_before,
                is_transit: false,
                is_manual_override: false,
              }));
              store.loadItinerary(exampleVisits, example.startDate);
              applied++;
            }
            break;
          }
        }
      } catch (err) {
        console.error("[AI action] failed:", action, err);
      }
    }
    if (applied > 0) {
      toast.success(`Applied ${applied} change${applied > 1 ? "s" : ""} to itinerary`);
      useUIStore.getState().setView("itinerary");
    } else {
      toast.info("No actions to apply");
    }
    return applied;
  }, []);
}

function LoadingDots() {
  return (
    <div className="flex items-center gap-1.5 px-1">
      <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-bounce [animation-delay:-0.3s]" />
      <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-bounce [animation-delay:-0.15s]" />
      <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-bounce" />
    </div>
  );
}

export function AIAssistantView() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  // Tracks the text of the most recent user message so the error bubble can
  // offer a one-click "Retry" that re-sends it (e.g. after a 429).
  const [lastUserText, setLastUserText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const visits = useItineraryStore((s) => s.visits);
  const tripStartDate = useItineraryStore((s) => s.tripStartDate);
  const settings = useItineraryStore((s) => s.settings);
  const score = useScoreStore((s) => s.result);

  // Auto-scroll to bottom on new message
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, isStreaming]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [input]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      const userMsg: ChatMessage = {
        id: newId(),
        role: "user",
        content: trimmed,
        createdAt: Date.now(),
      };

      // Build a compact history payload (only role + content, last 6 turns)
      const historyPayload = messages
        .filter((m) => !m.isError)
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userMsg]);
      setLastUserText(trimmed);
      setInput("");
      setIsStreaming(true);

      try {
        const res = await fetch("/api/ai/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            itinerary: { visits, tripStartDate, settings },
            score,
            history: historyPayload,
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          // 429 now comes from the upstream LLM provider (the backend already
          // retries with backoff before returning this), so the message should
          // reflect that the AI service is busy rather than blaming the user.
          const errText =
            res.status === 429
              ? "The AI service is busy right now. I've already retried a few times on the server — please wait a few seconds and try again."
              : data?.error || `Request failed with status ${res.status}`;
          setMessages((prev) => [
            ...prev,
            {
              id: newId(),
              role: "assistant",
              content: errText,
              isError: true,
              createdAt: Date.now(),
            },
          ]);
          return;
        }

        const content: string = data?.content ?? "(empty response)";
        // Task 10: parse structured actions from the response
        const parsed = parseActions(content);
        setMessages((prev) => [
          ...prev,
          {
            id: newId(),
            role: "assistant",
            content: parsed.markdown,
            actions: parsed.actions,
            createdAt: Date.now(),
          },
        ]);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setMessages((prev) => [
          ...prev,
          {
            id: newId(),
            role: "assistant",
            content: `Network error: ${message}. Check your connection and try again.`,
            isError: true,
            createdAt: Date.now(),
          },
        ]);
      } finally {
        setIsStreaming(false);
      }
    },
    [isStreaming, messages, visits, tripStartDate, settings, score],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleSeedClick = (prompt: string) => {
    sendMessage(prompt);
  };

  const handleClearChat = () => {
    if (messages.length === 0) return;
    if (confirm("Clear the entire chat history?")) {
      setMessages([]);
      toast.success("Chat cleared");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter to send, Shift+Enter for newline
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="h-full flex flex-col bg-app">
      {/* Header strip with context summary + Clear button */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b border-surface-3 bg-surface-0 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg brand-gradient flex items-center justify-center text-white shadow-sm shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-text-primary leading-tight truncate">
              AI Planning Assistant
            </div>
            <div className="text-[11px] text-text-tertiary leading-tight truncate">
              {visits.length} stop{visits.length === 1 ? "" : "s"} · score{" "}
              {Math.round(score.total * 100)}/100 · budget ${settings.budget_usd.toLocaleString()}
            </div>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 text-xs text-text-secondary hover:text-rose-600"
          onClick={handleClearChat}
          disabled={messages.length === 0}
          title="Clear chat history"
        >
          <Trash2 className="w-3.5 h-3.5 mr-1.5" />
          <span className="hidden sm:inline">Clear chat</span>
        </Button>
      </div>

      {/* Messages area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-6">
          {isEmpty ? (
            <EmptyState onSeedClick={handleSeedClick} disabled={isStreaming} />
          ) : (
            <div className="space-y-4">
              {messages.map((m, idx) => (
                <MessageBubble
                  key={m.id}
                  message={m}
                  // Only the most recent error bubble gets a Retry button.
                  onRetry={
                    m.isError && idx === messages.length - 1 && lastUserText
                      ? () => sendMessage(lastUserText)
                      : undefined
                  }
                  retryDisabled={isStreaming}
                />
              ))}
              {isStreaming && (
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg brand-gradient flex items-center justify-center text-white shrink-0">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                  <div className="bg-surface-1 border border-surface-3 rounded-2xl rounded-tl-sm px-4 py-3">
                    <LoadingDots />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Input area */}
      <div className="border-t border-surface-3 bg-surface-0 shrink-0">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-3">
          <div className="flex items-end gap-2 bg-surface-1 border border-surface-3 rounded-2xl px-3 py-2 focus-within:border-rose-400 focus-within:ring-2 focus-within:ring-rose-100 dark:focus-within:ring-rose-950/40 transition-all">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask about your trip — routes, weather, budget, activities…"
              rows={1}
              disabled={isStreaming}
              className="flex-1 resize-none bg-transparent text-sm text-text-primary placeholder:text-text-tertiary outline-none max-h-40 py-1.5 disabled:opacity-60"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!input.trim() || isStreaming}
              className="h-9 w-9 shrink-0 brand-gradient text-white border-0 shadow-sm hover:opacity-90 disabled:opacity-40"
              title="Send (Enter)"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <div className="text-[10px] text-text-tertiary mt-1.5 px-1 flex items-center justify-between">
            <span>Enter to send · Shift+Enter for newline</span>
            <span className="hidden sm:inline">Context: {visits.length} stops · score {Math.round(score.total * 100)}/100</span>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Empty state with seed prompts ───────────────────────────────────────────

function EmptyState({
  onSeedClick,
  disabled,
}: {
  onSeedClick: (prompt: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-col items-center text-center py-8 sm:py-12">
      <div className="w-14 h-14 rounded-2xl brand-gradient flex items-center justify-center text-white shadow-lg mb-4">
        <Sparkles className="w-7 h-7" />
      </div>
      <h2 className="font-heading text-xl font-bold text-text-primary mb-1.5">
        Plan smarter with AI
      </h2>
      <p className="text-sm text-text-secondary max-w-md mb-6">
        Ask anything about your Asia backpacking trip. The assistant sees your current itinerary,
        score breakdown, and preferences — and explains concrete changes you can make.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl">
        {SEED_PROMPTS.map((prompt, i) => (
          <button
            key={i}
            onClick={() => onSeedClick(prompt)}
            disabled={disabled}
            className="text-left p-3 rounded-xl border border-surface-3 bg-surface-1 hover:border-rose-300 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 transition-all group disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-6 h-6 rounded-md bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 flex items-center justify-center text-xs font-bold shrink-0 group-hover:scale-110 transition-transform">
                {i + 1}
              </div>
              <span className="text-xs text-text-secondary group-hover:text-text-primary leading-relaxed">
                {prompt}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Single message bubble ───────────────────────────────────────────────────

function MessageBubble({
  message,
  onRetry,
  retryDisabled,
}: {
  message: ChatMessage;
  onRetry?: () => void;
  retryDisabled?: boolean;
}) {
  const isUser = message.role === "user";
  const isError = message.isError;
  const applyActions = useApplyActions();
  const [applied, setApplied] = useState(false);

  return (
    <div className={cn("flex items-start gap-3", isUser && "flex-row-reverse")}>
      {/* Avatar */}
      <div
        className={cn(
          "w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0 shadow-sm",
          isUser ? "bg-surface-3" : isError ? "bg-rose-500" : "brand-gradient",
        )}
      >
        {isUser ? (
          <User className="w-3.5 h-3.5" />
        ) : isError ? (
          <AlertCircle className="w-3.5 h-3.5" />
        ) : (
          <Bot className="w-3.5 h-3.5" />
        )}
      </div>

      {/* Bubble */}
      <div
        className={cn(
          "max-w-[85%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm",
          isUser
            ? "bg-surface-3 text-text-primary rounded-tr-sm"
            : isError
              ? "bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-tl-sm"
              : "bg-surface-1 border border-surface-3 text-text-primary rounded-tl-sm",
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>
        ) : isError ? (
          <div>
            <p className="leading-relaxed">{message.content}</p>
            {onRetry && (
              <Button
                size="sm"
                variant="outline"
                className="mt-3 h-8 text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                onClick={onRetry}
                disabled={retryDisabled}
              >
                <RotateCw className="w-3.5 h-3.5 mr-1.5" />
                Retry
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:font-heading prose-headings:text-text-primary prose-headings:mt-0 prose-headings:mb-2 prose-p:text-text-secondary prose-p:my-1.5 prose-li:text-text-secondary prose-li:my-0.5 prose-a:text-rose-600 prose-code:text-rose-600 prose-code:bg-surface-2 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none prose-strong:text-text-primary prose-ul:my-2 prose-ol:my-2">
              <ReactMarkdown>{message.content}</ReactMarkdown>
            </div>
            {/* Task 10: Apply Actions button */}
            {message.actions && message.actions.length > 0 && (
              <div className="mt-3 pt-3 border-t border-surface-3">
                {applied ? (
                  <div className="flex items-center gap-2 text-xs text-emerald-600 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    Applied {message.actions.length} change{message.actions.length > 1 ? "s" : ""} to your itinerary
                  </div>
                ) : (
                  <Button
                    size="sm"
                    className="brand-gradient text-white border-0"
                    onClick={() => {
                      applyActions(message.actions!);
                      setApplied(true);
                    }}
                  >
                    <Wand2 className="w-3.5 h-3.5 mr-1.5" />
                    Apply {message.actions.length} change{message.actions.length > 1 ? "s" : ""} to itinerary
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

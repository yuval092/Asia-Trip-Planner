"use client";

import { useState, useEffect, useMemo, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";
import { BookOpen, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface DocPage {
  id: string;
  title: string;
  emoji: string;
  content: string;
}

const DOCS: Array<{ id: string; title: string; emoji: string; path: string }> = [
  { id: "whats-new-v5", title: "What's New in v5.0", emoji: "✨", path: "/docs/whats-new-v5.md" },
  { id: "user-guide", title: "User Guide", emoji: "📘", path: "/docs/user-guide.md" },
  { id: "dev-guide", title: "Developer Guide", emoji: "🛠️", path: "/docs/dev-guide.md" },
  { id: "data-schemas", title: "Data Schemas", emoji: "🗂️", path: "/docs/data-schemas.md" },
  { id: "troubleshooting", title: "Troubleshooting", emoji: "🩺", path: "/docs/troubleshooting.md" },
];

/**
 * Highlight all case-insensitive occurrences of `query` inside `text` by
 * wrapping them in <mark> tags. Returns a React node array.
 */
function Highlight({ text, query }: { text: string; query: string }): ReactNode {
  if (!query) return text;
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  if (!q || !lower.includes(q)) return text;
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < text.length) {
    const idx = lower.indexOf(q, i);
    if (idx === -1) {
      out.push(text.slice(i));
      break;
    }
    if (idx > i) out.push(text.slice(i, idx));
    out.push(
      <mark key={key++} className="bg-yellow-200 dark:bg-yellow-500/40 rounded px-0.5">
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    i = idx + q.length;
  }
  return out;
}

/** Recursively walk a React node tree, highlighting matches in string leaves. */
function highlightNode(node: ReactNode, query: string): ReactNode {
  if (!query) return node;
  if (typeof node === "string") return <Highlight text={node} query={query} />;
  if (typeof node === "number") return node;
  if (Array.isArray(node)) return node.map((c, i) => <span key={i}>{highlightNode(c, query)}</span>);
  if (node && typeof node === "object" && "props" in node) {
    const el = node as { props: { children?: ReactNode }; type: unknown };
    return {
      ...el,
      props: { ...el.props, children: highlightNode(el.props.children, query) },
    } as ReactNode;
  }
  return node;
}

export function DocsView() {
  const [active, setActive] = useState("user-guide");
  const [pages, setPages] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function load() {
      const out: Record<string, string> = {};
      for (const doc of DOCS) {
        try {
          const res = await fetch(doc.path);
          if (res.ok) out[doc.id] = await res.text();
          else out[doc.id] = `# ${doc.title}\n\nDocumentation file not found.`;
        } catch {
          out[doc.id] = `# ${doc.title}\n\nCould not load documentation.`;
        }
      }
      setPages(out);
    }
    load();
  }, []);

  const content = pages[active] || "Loading…";

  // Filter doc sections by search. Split on ALL heading levels (# .. ######)
  // using a regex with a capture group, so the heading line is preserved as
  // its own token. Then keep only sections whose body mentions the query.
  const { filteredContent, hasResults } = useMemo(() => {
    if (!search) return { filteredContent: content, hasResults: true };
    const q = search.toLowerCase();
    // Split on any ATX heading line, keeping the heading as a delimiter token.
    const tokens = content.split(/^(#{1,6}\s.+)$/m);
    // tokens[0] is the pre-heading preamble (often empty or front matter).
    // Each heading is followed by its body until the next heading.
    const sections: { heading: string; body: string }[] = [];
    let preamble = tokens[0] || "";
    for (let i = 1; i < tokens.length; i += 2) {
      const heading = tokens[i] || "";
      const body = tokens[i + 1] || "";
      sections.push({ heading, body });
    }
    const matched = sections.filter(
      (s) => s.heading.toLowerCase().includes(q) || s.body.toLowerCase().includes(q),
    );
    if (matched.length === 0) return { filteredContent: "", hasResults: false };
    return {
      filteredContent: preamble + matched.map((s) => s.heading + s.body).join(""),
      hasResults: true,
    };
  }, [content, search]);

  // ReactMarkdown component overrides: highlight query matches inside text-bearing nodes.
  const markdownComponents = useMemo(() => {
    if (!search) return {};
    const wrap = ({ children }: { children?: ReactNode }) => (
      <>{highlightNode(children, search)}</>
    );
    return {
      p: wrap,
      li: wrap,
      h1: wrap,
      h2: wrap,
      h3: wrap,
      h4: wrap,
      h5: wrap,
      h6: wrap,
      td: wrap,
      th: wrap,
      code: wrap,
      strong: wrap,
      em: wrap,
      a: wrap,
      blockquote: wrap,
    } as const;
  }, [search]);

  return (
    <div className="h-full flex bg-app">
      <aside className="w-56 shrink-0 border-r border-surface-3 bg-surface-0 p-2 hidden sm:block">
        <div className="px-2 py-2 text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1.5">
          <BookOpen className="w-3 h-3" /> Documentation
        </div>
        {DOCS.map((doc) => (
          <button
            key={doc.id}
            onClick={() => setActive(doc.id)}
            className={cn(
              "w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors mb-0.5",
              active === doc.id ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold" : "text-text-secondary hover:bg-surface-2",
            )}
          >
            <span>{doc.emoji}</span>
            {doc.title}
          </button>
        ))}
      </aside>

      <div className="flex-1 overflow-y-auto">
        <div className="sticky top-0 bg-surface-0 border-b border-surface-3 p-3 z-10">
          <div className="relative max-w-md">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary" />
            <Input
              placeholder="Search documentation…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-sm"
            />
          </div>
        </div>
        <div className="max-w-3xl mx-auto p-6">
          <select value={active} onChange={(e) => setActive(e.target.value)} className="sm:hidden w-full p-2 border border-surface-3 rounded-lg bg-surface-0 text-text-primary text-sm mb-4">
            {DOCS.map((d) => <option key={d.id} value={d.id}>{d.emoji} {d.title}</option>)}
          </select>
          {search && !hasResults ? (
            <div className="text-center text-text-tertiary text-sm py-12">
              No matches for &ldquo;{search}&rdquo; in this document.
            </div>
          ) : (
            <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:font-heading prose-headings:text-text-primary prose-p:text-text-secondary prose-li:text-text-secondary prose-a:text-rose-600 prose-code:text-rose-600 prose-code:bg-surface-2 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none prose-table:text-sm prose-th:text-text-primary prose-th:font-semibold prose-td:text-text-secondary">
              <ReactMarkdown components={markdownComponents}>{filteredContent}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

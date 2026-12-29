import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Download, Printer, FileText } from 'lucide-react';
import type { Artifact } from '../../types/agent';
import { downloadTextFile, exportDocumentAsWord } from '../../utils/exporters';
import { isSafeHttpUrl } from '../../utils/urlGuard';

interface DocumentRendererProps {
  artifact: Artifact;
}

export function DocumentRenderer({ artifact }: DocumentRendererProps) {
  const handleDownloadMd = () => {
    const name = artifact.filename.endsWith('.md')
      ? artifact.filename
      : artifact.filename.replace(/\.[^.]+$/, '') + '.md';
    downloadTextFile(artifact.content, name, 'text/markdown;charset=utf-8');
  };

  const handleDownloadWord = () => {
    exportDocumentAsWord(artifact.content, artifact.title, artifact.filename);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
          <FileText className="w-3.5 h-3.5" />
          <span className="tabular-nums">
            {artifact.content.trim().split(/\s+/).filter(Boolean).length} words
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF / Print
          </button>
          <button
            type="button"
            onClick={handleDownloadMd}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            .md
          </button>
          <button
            type="button"
            onClick={handleDownloadWord}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Word (.doc)
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6 sm:p-8 bg-zinc-50 dark:bg-zinc-950/60">
        <article className="mx-auto max-w-3xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-7 py-8 sm:px-10 sm:py-10 shadow-sm text-zinc-800 dark:text-zinc-200">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ children }) => (
                <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50 mt-2 mb-4">
                  {children}
                </h1>
              ),
              h2: ({ children }) => (
                <h2 className="text-xl font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-7 mb-3 pb-1.5 border-b border-zinc-200 dark:border-zinc-800">
                  {children}
                </h2>
              ),
              h3: ({ children }) => (
                <h3 className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100 mt-5 mb-2">
                  {children}
                </h3>
              ),
              p: ({ children }) => (
                <p className="text-sm leading-7 mb-4 text-zinc-700 dark:text-zinc-300">{children}</p>
              ),
              ul: ({ children }) => (
                <ul className="list-disc pl-5 space-y-1.5 mb-4 text-sm text-zinc-700 dark:text-zinc-300">
                  {children}
                </ul>
              ),
              ol: ({ children }) => (
                <ol className="list-decimal pl-5 space-y-1.5 mb-4 text-sm text-zinc-700 dark:text-zinc-300">
                  {children}
                </ol>
              ),
              blockquote: ({ children }) => (
                <blockquote className="my-4 px-4 py-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded-lg text-sm italic text-zinc-600 dark:text-zinc-300">
                  {children}
                </blockquote>
              ),
              table: ({ children }) => (
                <div className="overflow-x-auto my-5 border border-zinc-200 dark:border-zinc-800 rounded-lg">
                  <table className="w-full text-xs border-collapse">{children}</table>
                </div>
              ),
              thead: ({ children }) => (
                <thead className="bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200">
                  {children}
                </thead>
              ),
              th: ({ children }) => (
                <th className="px-3 py-2 text-left font-semibold border-b border-zinc-200 dark:border-zinc-700">
                  {children}
                </th>
              ),
              td: ({ children }) => (
                <td className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800">
                  {children}
                </td>
              ),
              a: ({ href, children }) => {
                const safe = href && isSafeHttpUrl(href) ? href : undefined;
                if (!safe) return <span>{children}</span>;
                return (
                  <a
                    href={safe}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-blue-600 dark:text-blue-400 underline underline-offset-2 hover:text-blue-700"
                  >
                    {children}
                  </a>
                );
              },
              code: ({ children, className }) =>
                className ? (
                  <code className="block p-3.5 my-4 rounded-lg bg-zinc-900 text-zinc-100 font-mono text-xs overflow-x-auto">
                    {children}
                  </code>
                ) : (
                  <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-xs">
                    {children}
                  </code>
                ),
            }}
          >
            {artifact.content}
          </ReactMarkdown>
        </article>
      </div>
    </div>
  );
}

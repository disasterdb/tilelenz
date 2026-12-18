import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Search } from 'lucide-react';
import type { ArchiveInfo } from '../../types/pmtiles';

interface MetadataTabProps {
  archive: ArchiveInfo | null;
}

export const MetadataTab: React.FC<MetadataTabProps> = ({ archive }) => {
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const formatted = useMemo(() => {
    if (!archive) return '';
    return JSON.stringify(archive.metadata || {}, null, 2);
  }, [archive]);

  const filteredLines = useMemo(() => {
    const q = query.trim().toLowerCase();
    const lines = formatted.split('\n');
    if (!q) return lines;
    return lines.filter((line) => line.toLowerCase().includes(q));
  }, [formatted, query]);

  if (!archive) {
    return (
      <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
        Open an archive to inspect its embedded TileJSON metadata.
      </div>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const blob = new Blob([formatted], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${archive.displayName.replace(/\.pmtiles$/i, '')}-metadata.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0">
        <div className="flex items-center h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 gap-2 focus-within:border-blue-600">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter JSON lines..."
            className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {formatted.length} bytes JSON
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>Save</span>
            </button>
          </div>
        </div>
      </div>

      {/* Attribution callout if present */}
      {archive.metadata.attribution && !query && (
        <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
          <span className="font-semibold text-slate-800 dark:text-slate-100 mr-1.5">
            Attribution:
          </span>
          <span>{archive.metadata.attribution}</span>
        </div>
      )}

      {/* Raw JSON panel */}
      <div className="flex-1 overflow-auto panel-scroll p-3 bg-slate-50 dark:bg-slate-950">
        {filteredLines.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-8">
            No metadata lines match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <pre className="text-[11px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-all">
            {filteredLines.join('\n')}
          </pre>
        )}
      </div>
    </div>
  );
};

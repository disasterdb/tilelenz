import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Columns2,
  FolderOpen,
  Moon,
  Sun,
  Loader2,
  ArrowRight,
  Clock,
  Layers,
  X,
} from 'lucide-react';
import type { RecentArchive, SampleArchive } from '../types/pmtiles';
import { SAMPLE_ARCHIVES } from '../lib/pmtilesService';

interface TopBarProps {
  currentUrlInput: string;
  activeLabel: string;
  loading: boolean;
  darkMode: boolean;
  compareMode: boolean;
  recentArchives: RecentArchive[];
  onLoadUrl: (url: string) => void;
  onLoadFile: (file: File) => void;
  onToggleDarkMode: () => void;
  onToggleCompare: () => void;
  onClearRecent: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  currentUrlInput,
  activeLabel,
  loading,
  darkMode,
  compareMode,
  recentArchives,
  onLoadUrl,
  onLoadFile,
  onToggleDarkMode,
  onToggleCompare,
  onClearRecent,
}) => {
  const [urlValue, setUrlValue] = useState(currentUrlInput);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUrlValue(currentUrlInput);
  }, [currentUrlInput]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlValue.trim();
    if (!trimmed) return;
    setMenuOpen(false);
    onLoadUrl(trimmed);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onLoadFile(file);
    }
    e.target.value = '';
  };

  const handleSelectSample = (sample: SampleArchive) => {
    setMenuOpen(false);
    setUrlValue(sample.url);
    onLoadUrl(sample.url);
  };

  return (
    <header className="relative z-40 h-14 w-full shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 flex items-center justify-between gap-4">
      {/* Zone 1: Brand icon + wordmark */}
      <div className="flex items-center shrink-0">
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
        >
          <img
            src="/icon-192.png"
            alt="Tilelens"
            width={28}
            height={28}
            className="w-7 h-7 rounded-[7px] object-cover border border-slate-200/80 dark:border-white/15 shrink-0"
          />
          <span className="font-display font-semibold tracking-tight">Tilelens</span>
        </a>
      </div>

      {/* Zone 2: Source URL omnibar + local file picker + samples dropdown */}
      <div ref={menuRef} className="relative flex-1 max-w-2xl min-w-0 flex items-center gap-2">
        <form
          onSubmit={handleSubmit}
          className="flex-1 min-w-0 flex items-center h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15 transition-colors px-2.5 gap-2"
        >
          <input
            type="text"
            value={urlValue}
            onChange={(e) => setUrlValue(e.target.value)}
            placeholder="Paste remote .pmtiles URL or drop a file anywhere..."
            aria-label="PMTiles archive URL"
            className="flex-1 min-w-0 bg-transparent text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none truncate"
          />
          {urlValue && !loading && (
            <button
              type="button"
              onClick={() => setUrlValue('')}
              aria-label="Clear URL"
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="submit"
            disabled={loading || !urlValue.trim()}
            aria-label="Open URL"
            className="h-6 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {loading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <>
                <span>Open</span>
                <ArrowRight className="w-3 h-3" />
              </>
            )}
          </button>
        </form>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pmtiles"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Choose local PMTiles file"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Open local .pmtiles file (zero upload)"
        >
          <FolderOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <span className="hidden sm:inline">Local File</span>
        </button>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Samples</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${menuOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {/* Dropdown menu for Samples & Recent */}
        {menuOpen && (
          <div className="absolute right-0 top-11 w-[420px] max-w-[92vw] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden z-50">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Sample Archives
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                Active: {activeLabel}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {SAMPLE_ARCHIVES.map((sample) => {
                const isActive = currentUrlInput === sample.url;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSelectSample(sample)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-50/70 dark:bg-blue-950/40'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        {sample.title}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {sample.formatLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {sample.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {recentArchives.length > 0 && (
              <div className="border-t border-slate-200 dark:border-slate-800">
                <div className="px-4 py-2.5 flex items-center justify-between bg-slate-50/60 dark:bg-slate-950/40">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Recently Opened
                  </span>
                  <button
                    type="button"
                    onClick={onClearRecent}
                    className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto panel-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
                  {recentArchives.map((item) => (
                    <button
                      key={item.url}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setUrlValue(item.url);
                        onLoadUrl(item.url);
                      }}
                      className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {item.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                        {item.url}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Zone 3: Compare view + Theme switch */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleCompare}
          className={`h-9 px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
            compareMode
              ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
          title="Compare two PMTiles archives side-by-side"
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Compare</span>
        </button>

        <button
          type="button"
          onClick={onToggleDarkMode}
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};

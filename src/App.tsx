import React, { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { TOOLS_CATALOG, TOOL_FAMILIES } from './lib/pdfUtils';
import type { ToolFamilyId, ToolId } from './types/tools';
import { ToolCircleLogo } from './components/ToolLogos';
import { Workbench } from './components/Workbench';

export default function App() {
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(null);
  const [familyFilter, setFamilyFilter] = useState<'all' | ToolFamilyId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const activeTool = useMemo(
    () => TOOLS_CATALOG.find((t) => t.id === activeToolId) || null,
    [activeToolId]
  );

  const visibleFamilies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TOOL_FAMILIES.map((fam) => {
      if (familyFilter !== 'all' && familyFilter !== fam.id) return { ...fam, tools: [] };
      const list = TOOLS_CATALOG.filter(
        (t) =>
          t.family === fam.id &&
          (!q || `${t.name} ${t.blurb}`.toLowerCase().includes(q))
      );
      return { ...fam, tools: list };
    }).filter((fam) => fam.tools.length > 0);
  }, [familyFilter, searchQuery]);

  const openTool = (id: ToolId) => {
    setActiveToolId(id);
  };

  const goHome = () => {
    setActiveToolId(null);
  };

  return (
    <div className="relative min-h-screen">
      <div className="cosmic-backdrop" aria-hidden="true" />
      <div className="cosmic-scrim" aria-hidden="true" />

      <div className="app-layer">
        {/* Top Bar Contract: Brand wordmark — Nav links — 1 primary CTA */}
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-8 px-4 py-5 sm:px-6">
          <button
            type="button"
            onClick={goHome}
            className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            FileNote
          </button>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#e6dfff] md:flex">
            <button
              type="button"
              onClick={goHome}
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              All Tools
            </button>
            <button
              type="button"
              onClick={() => openTool('merge-pdf')}
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Merge PDF
            </button>
            <button
              type="button"
              onClick={() => openTool('ocr-pdf')}
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              OCR PDF
            </button>
            <button
              type="button"
              onClick={() => openTool('word-to-pdf')}
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Convert
            </button>
            <a
              href="#how-it-works"
              onClick={() => setActiveToolId(null)}
              className="hover:text-white hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          </nav>

          <button
            type="button"
            onClick={() => openTool('merge-pdf')}
            className="btn-obsidian inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 sm:px-5 sm:py-2.5 sm:text-sm"
          >
            <span>Open Studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
          {activeTool ? (
            <Workbench tool={activeTool} onBack={goHome} />
          ) : (
            <>
              {/* Hero Frame matching the cosmic dusk window */}
              <section className="hero-window mt-2 rounded-3xl px-6 py-10 sm:px-10 sm:py-12">
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold text-[#3f3561]">
                    Complete PDF Workbench · 16 Live Tools · Zero Permanent Storage
                  </p>
                  <h1 className="mt-3 text-4xl font-extrabold leading-[1.08] text-[#141124] sm:text-5xl">
                    Built for Every Document Workflow.
                  </h1>
                  <p className="mt-4 max-w-xl text-base text-[#362e54] sm:text-lg">
                    Merge, split, OCR, repair, convert, crop, compress, and secure your PDFs in one calm twilight studio.
                  </p>

                  <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <label className="flex flex-1 items-center gap-2.5 rounded-full border border-[#141124]/15 bg-white/85 px-4 py-3 text-[#141124] shadow-sm focus-within:border-[#7f5af0]">
                      <Search className="h-4 w-4 shrink-0 text-[#534a78]" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Find a tool, like OCR, repair, crop, or merge..."
                        className="w-full min-w-0 bg-transparent text-sm font-medium text-[#141124] placeholder-[#5e5582] focus:outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => openTool('ocr-pdf')}
                      className="btn-obsidian inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                    >
                      <span>Try OCR PDF</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="mt-5 text-xs font-medium text-[#3b3159]">
                    Browser &amp; transient processing · Real DOCX &amp; OCR output · No sign-up required
                  </p>
                </div>
              </section>

              {/* Interactive Family Filter Segmented Bar */}
              <div
                role="group"
                aria-label="Filter tools by category"
                className="mt-8 flex flex-wrap items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => setFamilyFilter('all')}
                  aria-pressed={familyFilter === 'all'}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    familyFilter === 'all'
                      ? 'bg-[#f4a88e] text-[#141124] shadow-sm'
                      : 'border border-white/15 bg-[#1a1433]/75 text-[#e6dfff] hover:bg-[#251d47]'
                  }`}
                >
                  All tools
                </button>
                {TOOL_FAMILIES.map((fam) => (
                  <button
                    key={fam.id}
                    type="button"
                    onClick={() => setFamilyFilter(fam.id)}
                    aria-pressed={familyFilter === fam.id}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      familyFilter === fam.id
                        ? 'bg-[#f4a88e] text-[#141124] shadow-sm'
                        : 'border border-white/15 bg-[#1a1433]/75 text-[#e6dfff] hover:bg-[#251d47]'
                    }`}
                  >
                    {fam.name}
                  </button>
                ))}
              </div>

              {/* Tool Families Grid */}
              {visibleFamilies.length === 0 ? (
                <div className="cosmic-card mt-8 rounded-2xl p-8 text-center">
                  <p className="text-base font-medium text-[#e6dfff]">
                    No tool matches &ldquo;{searchQuery}&rdquo;. Try merge, OCR, repair, Word, or crop.
                  </p>
                </div>
              ) : (
                <div className="mt-8 space-y-10">
                  {visibleFamilies.map((fam) => (
                    <section key={fam.id}>
                      <div className="mb-4 flex items-baseline justify-between border-b border-white/10 pb-2">
                        <h2 className="text-xl font-bold text-white">{fam.name}</h2>
                        <span className="font-mono-num text-xs text-[#c8bfe6]">
                          {fam.tools.length} tool{fam.tools.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {fam.tools.map((tool) => (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => openTool(tool.id)}
                            className="cosmic-card group flex items-start gap-4 rounded-2xl p-5 text-left"
                          >
                            <ToolCircleLogo toolId={tool.id} size={52} />
                            <div className="min-w-0 flex-1">
                              <h3 className="text-base font-bold text-white transition-colors group-hover:text-[#f4a88e]">
                                {tool.name}
                              </h3>
                              <p className="mt-1 text-sm leading-snug text-[#c8bfe6]">
                                {tool.blurb}
                              </p>
                              <p className="mt-2.5 text-xs font-medium text-[#b497ff]">
                                {fam.name} · Ready
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </>
          )}
        </main>

        <footer
          id="how-it-works"
          className="border-t border-white/10 bg-[#0d0a1c]/80 py-8 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 text-sm text-[#c8bfe6] sm:flex-row sm:px-6">
            <div>
              <strong className="font-semibold text-white">FileNote</strong> · Complete document toolkit
            </div>
            <div>
              Client-side editing for organization, OCR, and conversions; transient isolated memory for structural repair and encryption.
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

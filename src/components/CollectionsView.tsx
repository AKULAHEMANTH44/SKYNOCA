import React, { useEffect, useState } from 'react';
import { STATIC_COLLECTIONS } from '../data/collections';
import type { StaticCollectionItem } from '../types/studio';
import { Download, X } from 'lucide-react';

export const CollectionsView: React.FC = () => {
  const [selected, setSelected] = useState<StaticCollectionItem | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  return (
    <div className="space-y-8 animate-panel-in">
      <div className="border-b border-[var(--line-hairline)] pb-6">
        <p className="text-xs font-mono text-[var(--accent-noca)]">
          Static Hardware &amp; Optical Archive
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
          Reference Collections
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
          All rotating 1-minute animations and visual illusions stay completely removed for a calm,
          distraction-free workspace. Click any bundled offline plate to inspect or download it.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {STATIC_COLLECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelected(item)}
            className="text-left bg-[var(--surface-panel)] border border-[var(--line-hairline)] hover:border-[var(--accent-noca)] rounded-lg overflow-hidden flex flex-col transition-colors"
          >
            <div className="relative aspect-[16/10] w-full bg-[var(--surface-elevated)] overflow-hidden">
              <img
                src={item.plateImage}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 flex-1 flex flex-col gap-2">
              <div className="text-xs font-mono text-[var(--accent-noca)]">
                {item.code} · {item.lineage}
              </div>
              <h2 className="text-lg font-semibold text-[var(--ink-primary)]">{item.title}</h2>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                {item.description}
              </p>
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selected.title}
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full bg-[var(--surface-panel)] border border-[var(--line-strong)] rounded-xl overflow-hidden shadow-2xl"
          >
            <div className="relative aspect-[16/10] w-full bg-[var(--surface-canvas)]">
              <img
                src={selected.plateImage}
                alt={selected.title}
                className="w-full h-full object-contain"
              />
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close plate preview"
                className="absolute top-3 right-3 h-9 w-9 rounded-md bg-[var(--surface-panel)]/90 border border-[var(--line-strong)] text-[var(--ink-primary)] flex items-center justify-center hover:border-[var(--accent-noca)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono text-[var(--accent-noca)]">
                  {selected.code} · {selected.lineage}
                </div>
                <h3 className="text-lg font-semibold text-[var(--ink-primary)]">
                  {selected.title}
                </h3>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {selected.description}
                </p>
              </div>
              <a
                href={selected.plateImage}
                download={`${selected.id}.jpg`}
                className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Plate</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import type {
  ActionMacro,
  CustomInstalledApp,
  CustomVoiceMacro,
  LaunchedWebAction,
  LocalContact,
  MacroStep,
  SandboxPolicy,
  ScreenAnnotation,
} from '../types/studio';
import {
  buildPowerShellCompanionScript,
  buildPythonCompanionScript,
  buildShellCompanionScript,
} from '../lib/desktopScripts';
import { triggerLocalDownload } from '../lib/localVault';
import {
  Camera,
  Check,
  Code2,
  Copy,
  Crosshair,
  Download,
  Maximize2,
  Mic,
  Monitor,
  MonitorOff,
  Play,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';

interface SkydivePanelProps {
  screenActive: boolean;
  screenStream: MediaStream | null;
  lastCapturedUrl: string | null;
  policy: SandboxPolicy;
  onTogglePolicy: (key: keyof SandboxPolicy) => void;
  onStartScreenShare: () => Promise<void>;
  onStopScreenShare: () => void;
  onCaptureScreenFrame: () => Promise<string | null>;
  macros: ActionMacro[];
  customMacros: CustomVoiceMacro[];
  launchedSites: LaunchedWebAction[];
  contacts: LocalContact[];
  customApps?: CustomInstalledApp[];
  onRunMacroStep: (step: MacroStep) => Promise<string>;
  onMacroCompleted: (macroId: string) => void;
  onAddAnnotation: (ann: ScreenAnnotation) => void;
  onDeleteAnnotation: (id: string) => void;
  annotations: ScreenAnnotation[];
  onClearAnnotations: () => void;
  onToggleVoiceListen: () => void;
  listening: boolean;
  speechSupported: boolean;
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export const SkydivePanel: React.FC<SkydivePanelProps> = ({
  screenActive,
  screenStream,
  lastCapturedUrl,
  policy,
  onTogglePolicy,
  onStartScreenShare,
  onStopScreenShare,
  onCaptureScreenFrame,
  macros,
  customMacros,
  launchedSites,
  contacts,
  customApps = [],
  onRunMacroStep,
  onMacroCompleted,
  onAddAnnotation,
  onDeleteAnnotation,
  annotations,
  onClearAnnotations,
  onToggleVoiceListen,
  listening,
  speechSupported,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const probeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number; xPct: number; yPct: number } | null>(null);
  const [streamResolution, setStreamResolution] = useState<string>('');
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [pendingStep, setPendingStep] = useState<{ macro: ActionMacro; stepIndex: number } | null>(null);
  const [macroLog, setMacroLog] = useState<string[]>([]);
  const [runningMacroId, setRunningMacroId] = useState<string | null>(null);
  const [noteLabel, setNoteLabel] = useState('Target element');
  const [previewScriptLang, setPreviewScriptLang] = useState<'py' | 'sh' | 'ps1' | null>(null);
  const [copiedId, setCopiedId] = useState<string>('');

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (screenStream && screenActive) {
      video.srcObject = screenStream;
      const updateRes = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          setStreamResolution(`${video.videoWidth}×${video.videoHeight}`);
        }
      };
      video.onloadedmetadata = updateRes;
      void video.play().then(updateRes).catch(() => {});
    } else {
      video.srcObject = null;
      setStreamResolution('');
    }
  }, [screenStream, screenActive]);

  const flashCopied = (key: string) => {
    setCopiedId(key);
    setTimeout(() => setCopiedId((cur) => (cur === key ? '' : cur)), 1500);
  };

  const handleSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    let naturalW = Math.round(rect.width);
    let naturalH = Math.round(rect.height);
    let hex = '#0d1116';

    const video = videoRef.current;
    const probe = probeCanvasRef.current;
    if (screenActive && video && video.videoWidth > 0 && probe) {
      naturalW = video.videoWidth;
      naturalH = video.videoHeight;
      probe.width = video.videoWidth;
      probe.height = video.videoHeight;
      const ctx = probe.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, probe.width, probe.height);
        const px = Math.min(probe.width - 1, Math.round(relX * probe.width));
        const py = Math.min(probe.height - 1, Math.round(relY * probe.height));
        const data = ctx.getImageData(px, py, 1, 1).data;
        hex = rgbToHex(data[0], data[1], data[2]);
      }
    }

    onAddAnnotation({
      id: `ann-${Date.now()}`,
      x: Math.round(relX * naturalW),
      y: Math.round(relY * naturalH),
      xPct: Number((relX * 100).toFixed(1)),
      yPct: Number((relY * 100).toFixed(1)),
      hex,
      label: noteLabel.trim() || 'Target point',
      createdAt: new Date().toISOString(),
    });
  };

  const handleSurfaceMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const video = videoRef.current;
    const baseW = screenActive && video?.videoWidth ? video.videoWidth : Math.round(rect.width);
    const baseH = screenActive && video?.videoHeight ? video.videoHeight : Math.round(rect.height);
    setHoverCoord({
      x: Math.round(relX * baseW),
      y: Math.round(relY * baseH),
      xPct: Number((relX * 100).toFixed(1)),
      yPct: Number((relY * 100).toFixed(1)),
    });
  };

  const executeMacroFrom = async (macro: ActionMacro, startIndex: number) => {
    setRunningMacroId(macro.id);
    for (let i = startIndex; i < macro.steps.length; i++) {
      const step = macro.steps[i];
      if (policy.requireStepApproval && i > startIndex) {
        setPendingStep({ macro, stepIndex: i });
        return;
      }
      const res = await onRunMacroStep(step);
      setMacroLog((prev) =>
        [
          `${new Date().toLocaleTimeString()} · ${macro.name} → ${step.label}: ${res}`,
          ...prev,
        ].slice(0, 40)
      );
    }
    setPendingStep(null);
    setRunningMacroId(null);
    onMacroCompleted(macro.id);
  };

  const handleStartMacro = async (macro: ActionMacro) => {
    if (policy.requireStepApproval) {
      setRunningMacroId(macro.id);
      setPendingStep({ macro, stepIndex: 0 });
      return;
    }
    await executeMacroFrom(macro, 0);
  };

  const handleApprovePending = async () => {
    if (!pendingStep) return;
    const { macro, stepIndex } = pendingStep;
    const step = macro.steps[stepIndex];
    const res = await onRunMacroStep(step);
    setMacroLog((prev) =>
      [
        `${new Date().toLocaleTimeString()} · ${macro.name} → ${step.label}: ${res}`,
        ...prev,
      ].slice(0, 40)
    );

    if (stepIndex + 1 < macro.steps.length) {
      setPendingStep({ macro, stepIndex: stepIndex + 1 });
    } else {
      setPendingStep(null);
      setRunningMacroId(null);
      onMacroCompleted(macro.id);
    }
  };

  const getScriptContent = (lang: 'py' | 'sh' | 'ps1'): string => {
    const payload = { macros: customMacros, launchedSites, annotations, contacts, customApps };
    if (lang === 'py') return buildPythonCompanionScript(payload);
    if (lang === 'sh') return buildShellCompanionScript(payload);
    return buildPowerShellCompanionScript(payload);
  };

  const handleExportDesktopScript = (format: 'py' | 'sh' | 'ps1' | 'json') => {
    if (format === 'json') {
      triggerLocalDownload(
        'skynoca-action-plan.json',
        JSON.stringify(
          {
            mode: 'skynoca-local-plan',
            apiKeysUsed: 0,
            localLlmsUsed: 0,
            sandboxPolicy: policy,
            annotations,
            customMacros,
            macros,
            contactsCount: contacts.length,
            customAppsCount: customApps.length,
            exportedAt: new Date().toISOString(),
          },
          null,
          2
        ),
        'application/json'
      );
      return;
    }

    const mime =
      format === 'py' ? 'text/x-python' : format === 'sh' ? 'text/x-shellscript' : 'text/plain';
    triggerLocalDownload(`skynoca_helper.${format}`, getScriptContent(format), mime);
  };

  const policyRows: Array<{ key: keyof SandboxPolicy; title: string; desc: string }> = [
    {
      key: 'allowScreenCapture',
      title: 'Allow Local Screen Watch',
      desc: 'Permits browser display capture strictly in device memory.',
    },
    {
      key: 'allowLocalFileBridge',
      title: 'Allow Local File & Vault Writes',
      desc: 'Permits saving snapshots and logs inside private IndexedDB.',
    },
    {
      key: 'allowMailHandoff',
      title: 'Allow Mail App Handoff',
      desc: 'Permits launching your computer default mail app via mailto links.',
    },
    {
      key: 'requireStepApproval',
      title: 'Noca Step-by-Step Approval Gate',
      desc: 'Requires explicit click approval before each workflow step executes.',
    },
    {
      key: 'blockExternalNetwork',
      title: 'Strict Zero-Network Policy',
      desc: 'Zero external API keys, zero LLMs, and zero cloud transmission.',
    },
  ];

  const previewCode = previewScriptLang ? getScriptContent(previewScriptLang) : '';

  return (
    <div className="space-y-8 animate-panel-in">
      <canvas ref={probeCanvasRef} className="hidden" />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--line-hairline)] pb-6">
        <div>
          <p className="text-xs font-mono text-[var(--accent-noca)]">
            Skydive Live Screen Hub × Noca Sandbox · No API Keys · No Local LLMs
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)] mt-1">
            Desktop Screen Watch &amp; Workflow Runner
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] max-w-2xl mt-2">
            Watch your computer screen live, pick exact pixel coordinates and colors, capture
            snapshots directly into your local Kaggle Vault, run multi-step deterministic workflows
            behind Noca sandbox approval gates, and inspect or download native Python, Shell, and
            PowerShell helper scripts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleVoiceListen}
            disabled={!speechSupported}
            className={`h-9 px-3.5 rounded-md border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 ${
              listening
                ? 'border-rose-500/60 bg-rose-600 text-white'
                : 'border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[var(--ink-primary)]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{listening ? 'Stop Mic' : 'Voice Control'}</span>
          </button>
          {screenActive ? (
            <button
              type="button"
              onClick={onStopScreenShare}
              className="h-9 px-4 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <MonitorOff className="w-3.5 h-3.5" />
              <span>Stop Screen Watch</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onStartScreenShare()}
              disabled={!policy.allowScreenCapture}
              className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] disabled:opacity-40 text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Share Screen</span>
            </button>
          )}
        </div>
      </div>

      {/* Main split: Live Screen Stage + Coordinate Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-[var(--ink-secondary)] flex flex-wrap items-center gap-2">
              <span className={screenActive ? 'text-[var(--accent-noca)]' : 'text-[var(--ink-muted)]'}>
                {screenActive ? 'Live Screen Active' : 'Standby — No stream running'}
              </span>
              {streamResolution && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-[var(--ink-secondary)]">{streamResolution}</span>
                </>
              )}
              {hoverCoord && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-[var(--ink-primary)]">
                    ({hoverCoord.x}, {hoverCoord.y}) · {hoverCoord.xPct}%, {hoverCoord.yPct}%
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))}
                className="h-7 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-elevated)] hover:border-[var(--line-strong)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1 whitespace-nowrap"
                title="Toggle viewport fit"
              >
                <Maximize2 className="w-3 h-3" />
                <span>{fitMode === 'contain' ? 'Fit' : 'Fill'}</span>
              </button>
              <input
                type="text"
                value={noteLabel}
                onChange={(e) => setNoteLabel(e.target.value)}
                placeholder="Marker label"
                className="h-7 px-2.5 rounded bg-[var(--surface-canvas)] border border-[var(--line-hairline)] focus:border-[var(--accent-noca)] focus:outline-none text-[11px] text-[var(--ink-primary)] w-32"
              />
              <button
                type="button"
                onClick={() => void onCaptureScreenFrame()}
                disabled={!screenActive}
                className="h-7 px-3 rounded border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] disabled:opacity-40 text-[11px] font-medium text-[var(--ink-primary)] flex items-center gap-1 whitespace-nowrap"
              >
                <Camera className="w-3 h-3 text-[var(--accent-noca)]" />
                <span>Capture to Vault</span>
              </button>
            </div>
          </div>

          <div
            onClick={handleSurfaceClick}
            onMouseMove={handleSurfaceMove}
            onMouseLeave={() => setHoverCoord(null)}
            className="relative aspect-[16/9] w-full bg-[var(--surface-canvas)] flex items-center justify-center cursor-crosshair overflow-hidden"
          >
            {screenActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full pointer-events-none ${
                  fitMode === 'contain' ? 'object-contain' : 'object-cover'
                }`}
              />
            ) : lastCapturedUrl ? (
              <img
                src={lastCapturedUrl}
                alt="Last captured desktop screen frame"
                className={`w-full h-full pointer-events-none ${
                  fitMode === 'contain' ? 'object-contain' : 'object-cover'
                }`}
              />
            ) : (
              <div className="text-center px-6 space-y-3 max-w-md">
                <Monitor className="w-8 h-8 mx-auto text-[var(--accent-noca)]" />
                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  Share any window, tab, or desktop display locally
                </p>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  Click &ldquo;Share Screen&rdquo; above or say &ldquo;Share my screen&rdquo;. Every
                  video frame stays strictly inside your browser memory with zero uploads, zero API
                  keys, and zero LLMs.
                </p>
              </div>
            )}

            {annotations.map((ann, idx) => (
              <div
                key={ann.id}
                style={{ left: `${ann.xPct}%`, top: `${ann.yPct}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1"
              >
                <span className="w-5 h-5 rounded-full border-2 border-[var(--accent-noca)] bg-[var(--surface-canvas)]/85 text-[10px] font-mono text-[var(--ink-primary)] flex items-center justify-center">
                  {idx + 1}
                </span>
              </div>
            ))}
          </div>

          <div className="px-4 py-3 border-t border-[var(--line-hairline)] text-[11px] text-[var(--ink-muted)] flex flex-wrap items-center justify-between gap-2">
            <span>
              Click anywhere on the viewport to record exact screen coordinates and pixel hex colors
              for desktop scripts.
            </span>
            <span className="font-mono">
              OS cursor control outside the browser uses the local scripts on the right.
            </span>
          </div>
        </div>

        {/* Right: Coordinate Markers & Script Export */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
            <div className="px-4 py-3 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                Picked Coordinates ({annotations.length})
              </span>
              {annotations.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAnnotations}
                  className="text-[11px] text-[var(--ink-muted)] hover:text-rose-500 flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              )}
            </div>
            <div className="divide-y divide-[var(--line-hairline)] max-h-[220px] overflow-y-auto">
              {annotations.length === 0 ? (
                <div className="p-5 text-xs text-[var(--ink-muted)] text-center">
                  Click the screen viewport to log coordinate targets and colors.
                </div>
              ) : (
                annotations.map((ann, idx) => (
                  <div key={ann.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="text-[var(--ink-primary)] font-medium truncate">
                        {idx + 1}. {ann.label}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
                        ({ann.x}, {ann.y}) · {ann.xPct}%, {ann.yPct}%
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(
                            `${ann.label}: (${ann.x}, ${ann.y}) ${ann.hex}`
                          );
                          flashCopied(ann.id);
                        }}
                        title="Copy coordinate & hex"
                        className="flex items-center gap-1 font-mono text-[11px] text-[var(--ink-secondary)] hover:text-[var(--accent-noca)]"
                      >
                        <span
                          className="w-3 h-3 rounded-sm border border-[var(--line-strong)]"
                          style={{ backgroundColor: ann.hex }}
                        />
                        <span>{copiedId === ann.id ? 'Copied' : ann.hex}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnnotation(ann.id)}
                        aria-label={`Remove marker ${ann.label}`}
                        className="p-1 text-[var(--ink-muted)] hover:text-rose-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-3 border-t border-[var(--line-hairline)] space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['py', 'Python .py'],
                    ['sh', 'Shell .sh'],
                    ['ps1', 'PS1 .ps1'],
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleExportDesktopScript(fmt)}
                    className="h-8 px-2 rounded border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-primary)] flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Download className="w-3 h-3" /> {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewScriptLang((cur) => (cur ? null : 'py'))}
                  className="h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Code2 className="w-3 h-3 text-[var(--accent-noca)]" />
                  <span>{previewScriptLang ? 'Hide Preview' : 'Inspect Script'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportDesktopScript('json')}
                  className="h-8 px-2.5 rounded border border-[var(--line-hairline)] bg-[var(--surface-canvas)] hover:border-[var(--accent-noca)] text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" /> Export JSON Plan
                </button>
              </div>
            </div>
          </div>

          {/* Noca Sandbox Policy Gate */}
          <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
            <div className="px-4 py-3 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
              <span>Noca Sandbox Isolation Policy</span>
            </div>
            <div className="divide-y divide-[var(--line-hairline)]">
              {policyRows.map((row) => (
                <button
                  key={row.key}
                  type="button"
                  onClick={() => onTogglePolicy(row.key)}
                  className="w-full text-left px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--surface-elevated)]/60 transition-colors"
                >
                  <div>
                    <div className="text-xs font-medium text-[var(--ink-primary)]">{row.title}</div>
                    <div className="text-[11px] text-[var(--ink-muted)] leading-snug mt-0.5">
                      {row.desc}
                    </div>
                  </div>
                  <span
                    className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                      policy[row.key]
                        ? 'border-[var(--accent-noca)] bg-[var(--accent-noca-soft)] text-[var(--accent-noca)]'
                        : 'border-[var(--line-strong)] text-transparent'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Companion Script Preview */}
      {previewScriptLang && (
        <div className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              {(
                [
                  ['py', 'Python (.py)'],
                  ['sh', 'Shell (.sh)'],
                  ['ps1', 'PowerShell (.ps1)'],
                ] as const
              ).map(([lang, label]) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setPreviewScriptLang(lang)}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                    previewScriptLang === lang
                      ? 'bg-[var(--accent-noca)] text-[var(--accent-noca-fg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(previewCode);
                  flashCopied('script-preview');
                }}
                className="h-8 px-3 rounded border border-[var(--line-strong)] bg-[var(--surface-panel)] hover:border-[var(--accent-noca)] text-xs text-[var(--ink-primary)] flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedId === 'script-preview' ? 'Copied' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportDesktopScript(previewScriptLang)}
                className="h-8 px-3 rounded bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewScriptLang(null)}
                aria-label="Close script preview"
                className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <pre className="p-4 text-[11px] font-mono text-[var(--ink-primary)] bg-[var(--surface-canvas)] overflow-x-auto max-h-[320px] overflow-y-auto leading-relaxed">
            {previewCode}
          </pre>
        </div>
      )}

      {/* Pending Step Approval Banner (Noca Gate) */}
      {pendingStep && (
        <div className="bg-[var(--surface-elevated)] border border-[var(--accent-noca)] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-xs font-mono text-[var(--accent-noca)]">
              Noca Approval Required · Step {pendingStep.stepIndex + 1} of{' '}
              {pendingStep.macro.steps.length}
            </div>
            <div className="text-sm font-semibold text-[var(--ink-primary)]">
              {pendingStep.macro.steps[pendingStep.stepIndex].label}
            </div>
            <div className="text-xs text-[var(--ink-secondary)]">
              {pendingStep.macro.steps[pendingStep.stepIndex].detail}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setPendingStep(null);
                setRunningMacroId(null);
              }}
              className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleApprovePending()}
              className="h-9 px-4 rounded-md bg-[var(--accent-noca)] hover:bg-[var(--accent-noca-hover)] text-[var(--accent-noca-fg)] text-xs font-semibold"
            >
              Approve &amp; Execute
            </button>
          </div>
        </div>
      )}

      {/* Multi-Step Desktop Workflows + Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-3 gap-4">
          {macros.map((macro) => {
            const isRunning = runningMacroId === macro.id;
            return (
              <div
                key={macro.id}
                className="bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-[11px] font-mono text-[var(--accent-noca)] tabular-nums">
                    {macro.steps.length} steps · {macro.runCount} runs
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{macro.name}</h3>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {macro.description}
                  </p>
                  {macro.lastRunAt && (
                    <p className="text-[11px] font-mono text-[var(--ink-muted)] tabular-nums">
                      Last: {new Date(macro.lastRunAt).toLocaleTimeString()}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleStartMacro(macro)}
                  disabled={Boolean(runningMacroId && !isRunning)}
                  className="h-9 px-3.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-elevated)] hover:border-[var(--accent-noca)] disabled:opacity-40 text-xs font-medium text-[var(--ink-primary)] flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 text-[var(--accent-noca)]" />
                  <span>{isRunning ? 'Awaiting approval…' : 'Run Workflow'}</span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-5 bg-[var(--surface-panel)] border border-[var(--line-hairline)] rounded-lg overflow-hidden">
          <div className="px-4 py-3 text-xs font-medium text-[var(--ink-secondary)] bg-[var(--surface-elevated)] border-b border-[var(--line-hairline)] flex items-center justify-between">
            <span>Workflow Execution Log</span>
            {macroLog.length > 0 && (
              <button
                type="button"
                onClick={() => setMacroLog([])}
                className="text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                Clear
              </button>
            )}
          </div>
          <div className="divide-y divide-[var(--line-hairline)] max-h-[210px] overflow-y-auto">
            {macroLog.length === 0 ? (
              <div className="p-5 text-xs text-[var(--ink-muted)] text-center">
                No workflow steps executed yet.
              </div>
            ) : (
              macroLog.map((line, i) => (
                <div key={i} className="px-4 py-2.5 text-[11px] font-mono text-[var(--ink-primary)]">
                  {line}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

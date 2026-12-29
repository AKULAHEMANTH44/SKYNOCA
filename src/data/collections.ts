import type {
  ActionMacro,
  AutonomousRule,
  CustomVoiceMacro,
  LocalContact,
  SandboxPolicy,
  StaticCollectionItem,
} from '../types/studio';

export const DEFAULT_CUSTOM_VOICE_MACROS: CustomVoiceMacro[] = [
  {
    id: 'vm-morning-desk',
    name: 'Morning Desk',
    triggerPhrase: 'morning desk',
    description: 'Opens Gmail and Kaggle in your browser, then verifies local vault SHA-256 checksums.',
    runCount: 0,
    actions: [
      { id: 'a1', kind: 'open-url', label: 'Open Gmail', value: 'https://mail.google.com' },
      { id: 'a2', kind: 'open-url', label: 'Open Kaggle', value: 'https://www.kaggle.com' },
      { id: 'a3', kind: 'audit-vault', label: 'Audit local vault', value: '' },
    ],
  },
  {
    id: 'vm-research-nvidia',
    name: 'NVIDIA Research',
    triggerPhrase: 'nvidia research',
    description: 'Searches Google for NVIDIA docs and opens GitHub in your browser with one spoken phrase.',
    runCount: 0,
    actions: [
      { id: 'a4', kind: 'search-web', label: 'Search NVIDIA docs', value: 'NVIDIA developer documentation' },
      { id: 'a5', kind: 'open-url', label: 'Open GitHub', value: 'https://github.com' },
    ],
  },
  {
    id: 'vm-vault-checkup',
    name: 'Data Checkup',
    triggerPhrase: 'data checkup',
    description: 'Cleans duplicate CSV rows, checks SHA-256 digests, and logs a local report note.',
    runCount: 0,
    actions: [
      { id: 'a6', kind: 'dedupe-csv', label: 'Deduplicate CSV datasets', value: '' },
      { id: 'a7', kind: 'audit-vault', label: 'Verify SHA-256 digests', value: '' },
      { id: 'a8', kind: 'save-note', label: 'Save summary note', value: 'Data checkup completed offline.' },
    ],
  },
];

export const DEFAULT_SANDBOX_POLICY: SandboxPolicy = {
  allowScreenCapture: true,
  allowLocalFileBridge: true,
  allowMailHandoff: true,
  requireStepApproval: true,
  blockExternalNetwork: true,
};

export const DEFAULT_MACROS: ActionMacro[] = [
  {
    id: 'macro-screen-archive',
    name: 'Screen Snapshot & Audit',
    description:
      'Captures your active screen frame into IndexedDB, verifies SHA-256 checksums across the vault, and records a local log note.',
    runCount: 0,
    steps: [
      { id: 's1', kind: 'capture-screen', label: 'Capture Screen Frame', detail: 'Grab active frame locally into Kaggle Vault' },
      { id: 's2', kind: 'audit-vault', label: 'Verify SHA-256 Integrity', detail: 'Re-hash every vault dataset on device' },
      { id: 's3', kind: 'log-note', label: 'Write Local Audit Note', detail: 'Append timestamped workflow summary note' },
    ],
  },
  {
    id: 'macro-data-hygiene',
    name: 'Vault Hygiene & Export',
    description:
      'Deduplicates all CSV datasets deterministically, rebuilds Kaggle metadata manifests, and downloads the updated vault index.',
    runCount: 0,
    steps: [
      { id: 's4', kind: 'dedupe-csv', label: 'Deduplicate CSV Rows', detail: 'Remove exact duplicate rows offline' },
      { id: 's5', kind: 'audit-vault', label: 'Re-Verify Digests', detail: 'Confirm SHA-256 integrity after cleanup' },
      { id: 's6', kind: 'export-manifest', label: 'Export Vault Index', detail: 'Download kaggle-local-vault-index.json' },
    ],
  },
  {
    id: 'macro-mail-handoff',
    name: 'Status Report Mail Handoff',
    description:
      'Audits the local vault, copies a fresh summary digest to clipboard, and opens your Mail Composer ready to hand off to your mail app.',
    runCount: 0,
    steps: [
      { id: 's7', kind: 'audit-vault', label: 'Check Vault Integrity', detail: 'Verify stored datasets locally' },
      { id: 's8', kind: 'copy-digest', label: 'Copy Summary Digest', detail: 'Copy concise local report text to clipboard' },
      { id: 's9', kind: 'open-mail', label: 'Open Mail Composer', detail: 'Prepare draft for your installed mail app' },
    ],
  },
];

export const GALLERY_PLATES = {
  skydiveHorizon: '/src/assets/images/collection_skydive_horizon_1798214688135.jpg',
  penroseMonolith: '/src/assets/images/collection_penrose_monolith_1798214687682.jpg',
  moireLattice: '/src/assets/images/collection_moire_lattice_1798214688418.jpg',
  nocaOptics: '/src/assets/images/collection_noca_optics_1798214687668.jpg',
} as const;

export const STATIC_COLLECTIONS: StaticCollectionItem[] = [
  {
    id: 'skydive-aperture',
    code: 'Plate 01',
    title: 'Stratospheric Aperture',
    subtitle: 'Still aerial framing inspired by high-altitude optics',
    lineage: 'Skydive Horizon Study',
    description:
      'A calm, stationary optical reference photograph framing stratospheric cloud layers through a circular bezel.',
    plateImage: GALLERY_PLATES.skydiveHorizon,
  },
  {
    id: 'penrose-monolith',
    code: 'Plate 02',
    title: 'Anodized Penrose Study',
    subtitle: 'Architectural black aluminum geometry on basalt',
    lineage: 'Geometric Sculpture Collection',
    description:
      'Static studio photography of matte anodized metalwork inspired by impossible-triangle sculpture.',
    plateImage: GALLERY_PLATES.penroseMonolith,
  },
  {
    id: 'moire-plates',
    code: 'Plate 03',
    title: 'Etched Diffraction Plates',
    subtitle: 'Layered obsidian glass optical reference',
    lineage: 'Laboratory Optics Archive',
    description:
      'Physical stacked diffraction glass illuminated cleanly in gallery conditions without screen flicker or motion.',
    plateImage: GALLERY_PLATES.moireLattice,
  },
  {
    id: 'noca-condenser',
    code: 'Plate 04',
    title: 'Sapphire Condenser Array',
    subtitle: 'Precision silicon wafer and lens assembly',
    lineage: 'NVIDIA-Inspired Hardware Reference',
    description:
      'Macro hardware photography showcasing dark graphite circuitry and sapphire optical lenses.',
    plateImage: GALLERY_PLATES.nocaOptics,
  },
];

export const DEFAULT_CONTACTS: LocalContact[] = [
  { id: 'contact-self', name: 'Myself', email: 'spiderman2142004@gmail.com' },
];

export const DEFAULT_AUTONOMOUS_RULES: AutonomousRule[] = [
  {
    id: 'rule-integrity-audit',
    kind: 'integrity-audit',
    name: 'SHA-256 Vault Integrity Audit',
    description:
      'Recomputes Web Crypto SHA-256 digests for every dataset in local storage and confirms integrity.',
    enabled: true,
    intervalSeconds: 45,
    runCount: 0,
  },
  {
    id: 'rule-dedup-csv',
    kind: 'auto-deduplicate-csv',
    name: 'Automatic CSV Row Deduplication',
    description:
      'Scans local CSV datasets for exact duplicate records and cleans them deterministically with zero API calls.',
    enabled: true,
    intervalSeconds: 90,
    runCount: 0,
  },
  {
    id: 'rule-manifest-refresh',
    kind: 'manifest-refresh',
    name: 'Kaggle Manifest Synchronization',
    description:
      'Rebuilds dataset-metadata.json schema counts, numeric profiles, and timestamps inside IndexedDB.',
    enabled: true,
    intervalSeconds: 60,
    runCount: 0,
  },
  {
    id: 'rule-statistical-digest',
    kind: 'statistical-digest',
    name: 'On-Device Statistical Digest Report',
    description:
      'Generates a compact local JSON audit digest summarizing rows, numeric ranges, and storage usage.',
    enabled: false,
    intervalSeconds: 120,
    runCount: 0,
  },
  {
    id: 'rule-vault-health',
    kind: 'vault-health-log',
    name: 'Local Workstation Health Log',
    description:
      'Records periodic deterministic checks confirming zero external network calls and intact IndexedDB state.',
    enabled: true,
    intervalSeconds: 120,
    runCount: 0,
  },
];

export const SEED_DATASETS: Array<{
  id: string;
  name: string;
  slug: string;
  format: 'csv' | 'json';
  tags: string[];
  description: string;
  content: string;
}> = [
  {
    id: 'seed-skydive-telemetry',
    name: 'skydive_stratospheric_descent.csv',
    slug: 'noca-local/skydive-stratospheric-descent',
    format: 'csv',
    tags: ['skydive', 'telemetry', 'altitude', 'offline'],
    description:
      'Sample barometric descent profile recording altitude, vertical velocity, dynamic pressure, and aperture angle across 16 sampling horizons.',
    content: [
      'frame,altitude_m,velocity_ms,pressure_kpa,aperture_deg,optical_index',
      '1,14200,12.4,14.1,18.2,1.02',
      '2,13150,48.9,16.4,21.5,1.08',
      '3,11840,74.2,20.1,26.8,1.15',
      '4,10400,88.6,25.2,31.4,1.22',
      '5,9120,96.1,30.6,35.9,1.28',
      '6,7850,98.4,36.8,39.2,1.33',
      '7,6420,92.0,44.7,42.0,1.39',
      '8,5100,81.3,53.4,45.6,1.44',
      '9,3980,69.5,61.9,48.2,1.49',
      '10,2950,58.2,70.5,51.0,1.52',
      '11,2100,44.7,78.4,54.8,1.55',
      '12,1450,26.4,85.2,58.4,1.58',
      '13,920,11.8,90.9,60.1,1.61',
      '14,510,6.2,95.4,62.0,1.63',
      '15,180,4.1,99.1,63.4,1.65',
      '16,0,0.0,101.3,64.0,1.66',
    ].join('\n'),
  },
  {
    id: 'seed-optical-diffraction',
    name: 'moire_diffraction_bench.csv',
    slug: 'noca-local/moire-diffraction-bench',
    format: 'csv',
    tags: ['optics', 'hardware', 'nvidia-inspired', 'local-vault'],
    description:
      'Optical plate benchmark measurements comparing grating pitch, phase offset, contrast ratio, and wavelength.',
    content: [
      'plate_id,pitch_um,phase_deg,contrast_ratio,drift_hz,refraction_nm',
      'PL-01,12.5,0.0,0.88,1.20,532',
      'PL-02,12.5,7.5,0.91,1.65,532',
      'PL-03,14.0,15.0,0.84,2.10,545',
      'PL-04,14.0,22.5,0.94,2.45,545',
      'PL-05,16.2,30.0,0.96,3.05,550',
      'PL-06,16.2,37.5,0.92,3.40,550',
      'PL-07,18.0,45.0,0.89,3.88,560',
      'PL-08,18.0,52.5,0.85,4.12,560',
      'PL-09,20.5,60.0,0.93,4.55,568',
      'PL-10,20.5,67.5,0.90,4.90,568',
      'PL-11,22.0,75.0,0.87,5.20,572',
      'PL-12,24.0,90.0,0.95,5.84,578',
    ].join('\n'),
  },
  {
    id: 'seed-condenser-manifest',
    name: 'noca_condenser_array.json',
    slug: 'noca-local/noca-condenser-array',
    format: 'json',
    tags: ['hardware', 'optics', 'sapphire', 'kaggle-schema'],
    description:
      'Structured specification of sapphire condenser lenses and thermal dissipation profiles packaged in Kaggle-ready local JSON schema.',
    content: JSON.stringify(
      [
        { lens: 'SC-A1', aperture_mm: 24.0, focal_mm: 48.2, transmittance_pct: 98.6, temp_c: 31.4, coating: 'AR-532' },
        { lens: 'SC-A2', aperture_mm: 24.0, focal_mm: 48.0, transmittance_pct: 98.9, temp_c: 30.8, coating: 'AR-532' },
        { lens: 'SC-B1', aperture_mm: 32.5, focal_mm: 64.5, transmittance_pct: 97.8, temp_c: 33.1, coating: 'AR-BB' },
        { lens: 'SC-B2', aperture_mm: 32.5, focal_mm: 64.3, transmittance_pct: 98.2, temp_c: 32.7, coating: 'AR-BB' },
        { lens: 'SC-C1', aperture_mm: 40.0, focal_mm: 80.1, transmittance_pct: 99.1, temp_c: 29.5, coating: 'DLC-G' },
        { lens: 'SC-C2', aperture_mm: 40.0, focal_mm: 80.0, transmittance_pct: 99.2, temp_c: 29.3, coating: 'DLC-G' },
      ],
      null,
      2
    ),
  },
];

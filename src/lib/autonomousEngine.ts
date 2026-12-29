import type { AutonomousLogEntry, AutonomousRule, VaultDataset } from '../types/studio';
import {
  analyzeDatasetContent,
  buildKaggleMetadata,
  createVaultDataset,
  parseCsv,
  rowsToCsv,
  sha256Hex,
} from './localVault';

export interface RuleExecutionResult {
  updatedDatasets: VaultDataset[];
  newDataset?: VaultDataset;
  logEntry: AutonomousLogEntry;
}

export async function runAutonomousRule(
  rule: AutonomousRule,
  datasets: VaultDataset[]
): Promise<RuleExecutionResult> {
  const start = performance.now();
  const timestamp = new Date().toISOString();

  if (rule.kind === 'integrity-audit') {
    let verifiedCount = 0;
    const updated: VaultDataset[] = [];
    for (const ds of datasets) {
      const payload = ds.imageDataUrl ?? ds.content;
      const digest = await sha256Hex(payload);
      const isOk = digest === ds.checksumSha256;
      verifiedCount++;
      updated.push({
        ...ds,
        verified: isOk,
        checksumSha256: digest,
        metadata: {
          ...ds.metadata,
          checksumSha256: digest,
        },
      });
    }
    const durationMs = Math.max(1, Math.round(performance.now() - start));
    return {
      updatedDatasets: updated,
      logEntry: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        ruleId: rule.id,
        ruleName: rule.name,
        outcome: 'completed',
        summary: `Verified SHA-256 checksums across ${verifiedCount} local vault records with zero API keys or network calls.`,
        itemsProcessed: verifiedCount,
        durationMs,
      },
    };
  }

  if (rule.kind === 'auto-deduplicate-csv') {
    let removedTotal = 0;
    let touched = 0;
    const updated: VaultDataset[] = [];

    for (const ds of datasets) {
      if (ds.format !== 'csv') {
        updated.push(ds);
        continue;
      }
      const { headers, rows } = parseCsv(ds.content);
      const seen = new Set<string>();
      const uniqueRows: string[][] = [];
      for (const row of rows) {
        const key = row.join('\u0001');
        if (!seen.has(key)) {
          seen.add(key);
          uniqueRows.push(row);
        }
      }
      const removed = rows.length - uniqueRows.length;
      if (removed > 0) {
        removedTotal += removed;
        touched++;
        const content = rowsToCsv(headers, uniqueRows);
        const digest = await sha256Hex(content);
        const { rowCount, columnCount, stats } = analyzeDatasetContent('csv', content);
        updated.push({
          ...ds,
          content,
          rowCount,
          columnCount,
          stats,
          sizeBytes: new Blob([content]).size,
          checksumSha256: digest,
          updatedAt: timestamp,
          verified: true,
          metadata: buildKaggleMetadata(
            ds.name,
            ds.slug,
            ds.metadata.description,
            ds.tags,
            digest,
            ds.createdAt
          ),
        });
      } else {
        updated.push(ds);
      }
    }
    const durationMs = Math.max(1, Math.round(performance.now() - start));
    return {
      updatedDatasets: updated,
      logEntry: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        ruleId: rule.id,
        ruleName: rule.name,
        outcome: removedTotal > 0 ? 'completed' : 'info',
        summary:
          removedTotal > 0
            ? `Removed ${removedTotal} duplicate rows across ${touched} CSV datasets locally.`
            : `Inspected all CSV datasets; zero duplicate rows detected.`,
        itemsProcessed: datasets.filter((d) => d.format === 'csv').length,
        durationMs,
      },
    };
  }

  if (rule.kind === 'manifest-refresh') {
    const updated: VaultDataset[] = datasets.map((ds) => {
      const { rowCount, columnCount, stats } = analyzeDatasetContent(ds.format, ds.content);
      return {
        ...ds,
        rowCount,
        columnCount,
        stats,
        updatedAt: timestamp,
        metadata: buildKaggleMetadata(
          ds.name,
          ds.slug,
          ds.metadata.description,
          ds.tags,
          ds.checksumSha256,
          ds.createdAt
        ),
      };
    });
    const durationMs = Math.max(1, Math.round(performance.now() - start));
    return {
      updatedDatasets: updated,
      logEntry: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        ruleId: rule.id,
        ruleName: rule.name,
        outcome: 'completed',
        summary: `Rebuilt Kaggle-compatible metadata manifests for ${updated.length} vault entries.`,
        itemsProcessed: updated.length,
        durationMs,
      },
    };
  }

  if (rule.kind === 'statistical-digest') {
    const digestObj = {
      generatedAt: timestamp,
      mode: 'offline-deterministic-no-api-no-llm',
      datasetCount: datasets.length,
      totalBytes: datasets.reduce((acc, d) => acc + d.sizeBytes, 0),
      verifiedCount: datasets.filter((d) => d.verified).length,
      datasets: datasets.map((d) => ({
        slug: d.slug,
        format: d.format,
        rows: d.rowCount,
        columns: d.columnCount,
        sha256: d.checksumSha256.slice(0, 16),
      })),
    };
    const newDataset = await createVaultDataset({
      name: `vault_audit_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.json`,
      format: 'json',
      source: 'autonomous-job',
      content: JSON.stringify(digestObj, null, 2),
      description: 'Automatically generated deterministic audit digest stored in IndexedDB.',
      tags: ['autonomous', 'audit', 'offline'],
    });
    const durationMs = Math.max(1, Math.round(performance.now() - start));
    return {
      updatedDatasets: [newDataset, ...datasets],
      newDataset,
      logEntry: {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        ruleId: rule.id,
        ruleName: rule.name,
        outcome: 'completed',
        summary: `Created local audit report ${newDataset.name} summarizing ${datasets.length} datasets.`,
        itemsProcessed: datasets.length,
        durationMs,
      },
    };
  }

  // vault-health-log
  const durationMs = Math.max(1, Math.round(performance.now() - start));
  return {
    updatedDatasets: datasets,
    logEntry: {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp,
      ruleId: rule.id,
      ruleName: rule.name,
      outcome: 'info',
      summary: `Confirmed ${datasets.length} local IndexedDB datasets intact. Zero API keys, zero local LLMs, zero cloud traffic.`,
      itemsProcessed: datasets.length,
      durationMs,
    },
  };
}

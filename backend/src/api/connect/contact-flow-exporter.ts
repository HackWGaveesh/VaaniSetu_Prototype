/**
 * Contact Flow Exporter — Utility to print or export contact flow JSON.
 * Use for documentation or to inject Lambda ARN before importing into AWS Connect.
 */

import * as fs from 'fs';
import * as path from 'path';

// From backend/src/api/connect/ go up to repo root then connect/
const DEFAULT_FLOW_PATH = path.join(__dirname, '../../../../connect/contact-flow.json');

export interface ExportOptions {
  flowPath?: string;
  lambdaArn?: string;
  outPath?: string;
}

/**
 * Load contact flow JSON and optionally replace Lambda ARN placeholder.
 * Returns the flow object; if outPath is set, writes the result to file.
 */
export function exportContactFlow(options: ExportOptions = {}): Record<string, unknown> {
  const flowPath = options.flowPath || DEFAULT_FLOW_PATH;
  let flow: Record<string, unknown>;

  try {
    const raw = fs.readFileSync(flowPath, 'utf-8');
    flow = JSON.parse(raw) as Record<string, unknown>;
  } catch (e) {
    throw new Error(`Failed to read contact flow from ${flowPath}: ${e}`);
  }

  const lambdaArn = options.lambdaArn;
  if (lambdaArn) {
    const str = JSON.stringify(flow);
    const replaced = str.replace(/REPLACE_WITH_YOUR_LAMBDA_ARN/g, lambdaArn);
    flow = JSON.parse(replaced) as Record<string, unknown>;
  }

  if (options.outPath) {
    fs.writeFileSync(options.outPath, JSON.stringify(flow, null, 2), 'utf-8');
  }

  return flow;
}

/**
 * Print contact flow JSON to stdout (e.g. for piping or inspection).
 */
export function printContactFlow(flowPath?: string, lambdaArn?: string): void {
  const flow = exportContactFlow({ flowPath, lambdaArn });
  console.log(JSON.stringify(flow, null, 2));
}

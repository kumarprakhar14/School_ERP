#!/usr/bin/env node
/**
 * SchoolChakra vulnerability registry validator.
 *
 * Validates a registry JSON file against the contract documented in
 * assets/vulnerability-registry.schema.json and references/reporting-and-registry-templates.md.
 * Zero dependencies; mirrors the JSON Schema (draft 2020-12) checks without needing a JSON Schema
 * library. Read-only: never modifies the registry.
 *
 * Usage:
 *   node scripts/validate-registry.mjs <path-to-vulnerability-registry.json> [--json]
 *   node scripts/validate-registry.mjs security/vulnerability-registry.json
 *
 * Exit codes: 0 valid, 1 invalid, 2 usage/IO error.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DOMAINS = [
  'Multi-Tenancy',
  'Auth/Session',
  'RBAC',
  'Finance',
  'Academic',
  'Privacy',
  'File/Import',
  'Frontend',
  'Mobile',
  'Notifications',
  'Infra/CI',
  'Functional/Contract',
];

export const SEVERITIES = ['Critical', 'High', 'Medium', 'Low', 'Info'];
export const STATUSES = ['OPEN', 'IN_PROGRESS', 'FIX_PR_OPEN', 'VERIFIED_FIXED', 'REOPENED', 'ACCEPTED_RISK', 'FALSE_POSITIVE'];
export const ENVIRONMENTS = ['static', 'unit', 'local_db', 'staging'];

const DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const DATETIME_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}(T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2}))?$/;
const ID_RE = /^SC-(BASE|[0-9]{4})-[0-9]{3,}$/;
const BASELINE_REF_RE = /^SC-BASE-[0-9]{3}$/;
const CWE_RE = /^CWE-[0-9]+$/;
const CVSS_RE = /^CVSS:[34]\.[01]\/[A-Za-z:/]+$/;

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

function isValidDate(v) {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function isValidDateTime(v) {
  if (typeof v !== 'string' || !DATETIME_RE.test(v)) return false;
  const datePart = v.slice(0, 10);
  if (!isValidDate(datePart)) return false;
  if (v.length > 10) {
    const m = v.match(/T(\d{2}):(\d{2}):(\d{2})/);
    if (!m) return false;
    const [hh, mm, ss] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (hh > 23 || mm > 59 || ss > 59) return false;
    const off = v.match(/([+-])(\d{2}):(\d{2})$/);
    if (off && (Number(off[2]) > 23 || Number(off[3]) > 59)) return false;
  }
  return true;
}

function isStringArray(v, { minItems = 0, pattern = null, nonEmptyItems = true } = {}) {
  if (!Array.isArray(v) || v.length < minItems) return false;
  return v.every((item) => {
    if (typeof item !== 'string') return false;
    if (nonEmptyItems && item.trim().length === 0) return false;
    if (pattern && !pattern.test(item)) return false;
    return true;
  });
}

function validateCvssObject(cvss, p, errors) {
  if (!isObject(cvss)) {
    errors.push({ path: `${p}.cvss`, message: 'must be an object with "vector" and "baseScore" for non-Info findings' });
    return false;
  }
  let ok = true;
  if (typeof cvss.vector !== 'string' || !CVSS_RE.test(cvss.vector)) {
    errors.push({ path: `${p}.cvss.vector`, message: 'must be a CVSS v3.1/v4.0 vector starting with "CVSS:3.1/" or "CVSS:4.0/" (e.g., CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H)' });
    ok = false;
  }
  if (typeof cvss.baseScore !== 'number' || Number.isNaN(cvss.baseScore) || cvss.baseScore < 0 || cvss.baseScore > 10) {
    errors.push({ path: `${p}.cvss.baseScore`, message: 'must be a number between 0 and 10' });
    ok = false;
  }
  if (cvss.modifier !== undefined && typeof cvss.modifier !== 'string') {
    errors.push({ path: `${p}.cvss.modifier`, message: 'must be a string when present' });
    ok = false;
  }
  if (cvss.finalSeverityRationale !== undefined && typeof cvss.finalSeverityRationale !== 'string') {
    errors.push({ path: `${p}.cvss.finalSeverityRationale`, message: 'must be a string when present' });
    ok = false;
  }
  return ok;
}

function validateAcceptedRisk(ar, p, errors, warnings) {
  if (!isObject(ar)) {
    errors.push({ path: p, message: 'must be an object with owner, rationale, compensatingControl, expiresAt' });
    return;
  }
  for (const key of ['owner', 'rationale', 'compensatingControl']) {
    if (!isNonEmptyString(ar[key])) errors.push({ path: `${p}.${key}`, message: 'is required and must be a non-empty string' });
  }
  if (!isValidDate(ar.expiresAt)) {
    errors.push({ path: `${p}.expiresAt`, message: 'is required and must be a valid YYYY-MM-DD date' });
  } else {
    const today = new Date().toISOString().slice(0, 10);
    if (ar.expiresAt < today) {
      warnings.push({ path: `${p}.expiresAt`, message: `accepted-risk expiry ${ar.expiresAt} is in the past (review/renew or reopen the finding)` });
    }
  }
}

/**
 * Validate a parsed registry object.
 * @returns {{valid: boolean, errors: Array<{path: string, message: string}>, warnings: Array<{path: string, message: string}>, summary: object}}
 */
export function validateRegistry(data) {
  const errors = [];
  const warnings = [];
  const summary = { findings: 0, bySeverity: {}, byStatus: {} };

  if (!isObject(data)) {
    errors.push({ path: '$', message: 'registry root must be a JSON object' });
    return { valid: false, errors, warnings, summary };
  }

  if (data.schemaVersion !== '1.0') errors.push({ path: '$.schemaVersion', message: 'must equal "1.0"' });
  if (!isNonEmptyString(data.project)) errors.push({ path: '$.project', message: 'is required and must be a non-empty string' });
  if (!isObject(data.baseline)) {
    errors.push({ path: '$.baseline', message: 'is required and must be an object with "commit" and "date"' });
  } else {
    if (!isNonEmptyString(data.baseline.commit) || data.baseline.commit.trim().length < 4) {
      errors.push({ path: '$.baseline.commit', message: 'is required and must be a commit SHA/ref (at least 4 characters)' });
    }
    if (!isValidDate(data.baseline.date)) {
      errors.push({ path: '$.baseline.date', message: 'is required and must be a valid YYYY-MM-DD date' });
    }
  }
  if (!isValidDateTime(data.updatedAt)) {
    errors.push({ path: '$.updatedAt', message: 'is required and must be an ISO date (YYYY-MM-DD) or date-time' });
  }
  if (!Array.isArray(data.findings)) {
    errors.push({ path: '$.findings', message: 'is required and must be an array' });
    return { valid: false, errors, warnings, summary };
  }

  summary.findings = data.findings.length;
  const seenIds = new Set();
  const today = new Date().toISOString().slice(0, 10);

  data.findings.forEach((f, index) => {
    const p = `$.findings[${index}]`;
    if (!isObject(f)) {
      errors.push({ path: p, message: 'finding must be an object' });
      return;
    }

    if (typeof f.id !== 'string' || !ID_RE.test(f.id)) {
      errors.push({ path: `${p}.id`, message: 'is required and must match ^SC-(BASE|[0-9]{4})-[0-9]{3,}$ (e.g., SC-2026-001 or SC-BASE-001)' });
    } else if (seenIds.has(f.id)) {
      errors.push({ path: `${p}.id`, message: `duplicate finding id "${f.id}"; ids must be unique and immutable` });
    } else {
      seenIds.add(f.id);
    }
    if (!isNonEmptyString(f.title) || f.title.trim().length < 3) errors.push({ path: `${p}.title`, message: 'is required and must be at least 3 characters' });
    if (!DOMAINS.includes(f.domain)) errors.push({ path: `${p}.domain`, message: `is required and must be one of: ${DOMAINS.join(', ')}` });

    const severityValid = SEVERITIES.includes(f.severity);
    if (!severityValid) errors.push({ path: `${p}.severity`, message: `is required and must be one of: ${SEVERITIES.join(', ')}` });
    const statusValid = STATUSES.includes(f.status);
    if (!statusValid) errors.push({ path: `${p}.status`, message: `is required and must be one of: ${STATUSES.join(', ')}` });
    if (severityValid) summary.bySeverity[f.severity] = (summary.bySeverity[f.severity] || 0) + 1;
    if (statusValid) summary.byStatus[f.status] = (summary.byStatus[f.status] || 0) + 1;

    // cvss
    const cvssIsString = typeof f.cvss === 'string';
    if (severityValid && f.severity === 'Info') {
      const allowedString = cvssIsString && ['N/A', 'Not scored'].includes(f.cvss);
      if (!allowedString && !isObject(f.cvss)) {
        errors.push({ path: `${p}.cvss`, message: 'for Info findings must be a CVSS object, "N/A", or "Not scored"' });
      } else if (isObject(f.cvss)) {
        validateCvssObject(f.cvss, p, errors);
      }
    } else if (severityValid) {
      if (cvssIsString) {
        errors.push({ path: `${p}.cvss`, message: 'must be a CVSS object (vector + baseScore) for Critical/High/Medium/Low findings; string values are only allowed for Info' });
      } else {
        validateCvssObject(f.cvss, p, errors);
      }
    } else if (f.cvss !== undefined && !isObject(f.cvss) && !(typeof f.cvss === 'string' && ['N/A', 'Not scored'].includes(f.cvss))) {
      errors.push({ path: `${p}.cvss`, message: 'must be a CVSS object or one of "N/A"/"Not scored"' });
    }

    // cwe / owasp
    const cweOk = Array.isArray(f.cwe) && f.cwe.every((c) => typeof c === 'string' && CWE_RE.test(c)) && new Set(f.cwe).size === f.cwe.length;
    if (!cweOk) errors.push({ path: `${p}.cwe`, message: 'is required and must be an array of unique CWE IDs like "CWE-639"' });
    const owaspOk = isStringArray(f.owasp) && new Set(f.owasp).size === f.owasp.length;
    if (!owaspOk) errors.push({ path: `${p}.owasp`, message: 'is required and must be an array of unique non-empty OWASP mapping strings (e.g., "API1:2023", "A01:2021")' });

    // required strings/dates
    if (!isValidDateTime(f.discoveredAt)) errors.push({ path: `${p}.discoveredAt`, message: 'is required and must be a valid ISO date/date-time' });
    if (!isNonEmptyString(f.discoveredCommit) || f.discoveredCommit.trim().length < 4) {
      errors.push({ path: `${p}.discoveredCommit`, message: 'is required and must be a commit SHA/ref (at least 4 characters)' });
    }
    if (!Array.isArray(f.affectedPaths) || f.affectedPaths.length < 1 || !f.affectedPaths.every((x) => isNonEmptyString(x))) {
      errors.push({ path: `${p}.affectedPaths`, message: 'is required and must be a non-empty array of non-empty strings' });
    }
    if (!Array.isArray(f.affectedEndpoints) || !f.affectedEndpoints.every((x) => isNonEmptyString(x))) {
      errors.push({ path: `${p}.affectedEndpoints`, message: 'is required and must be an array of non-empty strings (may be empty for non-endpoint findings)' });
    }
    if (!isNonEmptyString(f.owner)) errors.push({ path: `${p}.owner`, message: 'is required and must be a non-empty string (use "unassigned" if unknown)' });
    if (!isValidDate(f.targetSlaDate)) errors.push({ path: `${p}.targetSlaDate`, message: 'is required and must be a valid YYYY-MM-DD date' });
    if (!(f.retestCommit === null || (typeof f.retestCommit === 'string' && f.retestCommit.trim().length >= 4))) {
      errors.push({ path: `${p}.retestCommit`, message: 'is required and must be null or a commit SHA/ref (at least 4 characters)' });
    }
    if (!(f.regressionTestPath === null || (typeof f.regressionTestPath === 'string' && f.regressionTestPath.trim().length >= 3))) {
      errors.push({ path: `${p}.regressionTestPath`, message: 'is required and must be null or a repo-relative test path' });
    }
    if (!ENVIRONMENTS.includes(f.environmentVerified)) {
      errors.push({ path: `${p}.environmentVerified`, message: `is required and must be one of: ${ENVIRONMENTS.join(', ')}` });
    }
    if (typeof f.notes !== 'string') errors.push({ path: `${p}.notes`, message: 'is required and must be a string (may be empty except where noted)' });

    // conditional requirements (mirroring allOf in the JSON schema)
    if (severityValid && f.severity !== 'Info') {
      if (Array.isArray(f.cwe) && f.cwe.length < 1) errors.push({ path: `${p}.cwe`, message: 'must contain at least one CWE ID for non-Info findings' });
      if (Array.isArray(f.owasp) && f.owasp.length < 1) errors.push({ path: `${p}.owasp`, message: 'must contain at least one mapping for non-Info findings' });
    }

    if (statusValid && f.status === 'VERIFIED_FIXED') {
      if (!(typeof f.retestCommit === 'string' && f.retestCommit.trim().length >= 4)) {
        errors.push({ path: `${p}.retestCommit`, message: 'VERIFIED_FIXED requires a non-null retestCommit' });
      }
      if (!(typeof f.regressionTestPath === 'string' && f.regressionTestPath.trim().length >= 3)) {
        errors.push({ path: `${p}.regressionTestPath`, message: 'VERIFIED_FIXED requires a non-null regressionTestPath' });
      }
      if (!['unit', 'local_db', 'staging'].includes(f.environmentVerified)) {
        errors.push({ path: `${p}.environmentVerified`, message: 'VERIFIED_FIXED requires environmentVerified of "unit", "local_db", or "staging" (static-only is not sufficient)' });
      }
    }
    if (statusValid && f.status === 'ACCEPTED_RISK') {
      validateAcceptedRisk(f.acceptedRisk, `${p}.acceptedRisk`, errors, warnings);
    }
    if (statusValid && f.status === 'FALSE_POSITIVE') {
      if (typeof f.notes !== 'string' || f.notes.trim().length < 10) {
        errors.push({ path: `${p}.notes`, message: 'FALSE_POSITIVE requires notes (>= 10 chars) stating the verified mitigating control/evidence' });
      }
    }

    // optional fields
    if (f.baselineRef !== undefined && (typeof f.baselineRef !== 'string' || !BASELINE_REF_RE.test(f.baselineRef))) {
      errors.push({ path: `${p}.baselineRef`, message: 'when present must match ^SC-BASE-[0-9]{3}$' });
    }
    if (f.lastVerifiedAt !== undefined && !isValidDateTime(f.lastVerifiedAt)) {
      errors.push({ path: `${p}.lastVerifiedAt`, message: 'when present must be a valid ISO date/date-time' });
    }
    if (f.lastVerifiedCommit !== undefined && (typeof f.lastVerifiedCommit !== 'string' || f.lastVerifiedCommit.trim().length < 4)) {
      errors.push({ path: `${p}.lastVerifiedCommit`, message: 'when present must be a commit SHA/ref (at least 4 characters)' });
    }
    if (f.retestEvidence !== undefined && typeof f.retestEvidence !== 'string') {
      errors.push({ path: `${p}.retestEvidence`, message: 'when present must be a string' });
    }
    if (f.standards !== undefined && !(typeof f.standards === 'string' || Array.isArray(f.standards) || isObject(f.standards))) {
      errors.push({ path: `${p}.standards`, message: 'when present must be a string, array, or object' });
    }

    // non-blocking warnings
    if (statusValid && ['OPEN', 'IN_PROGRESS', 'FIX_PR_OPEN', 'REOPENED'].includes(f.status) && isValidDate(f.targetSlaDate) && f.targetSlaDate < today) {
      warnings.push({ path: `${p}.targetSlaDate`, message: `${f.id || 'finding'} is ${f.status} and past its target SLA date ${f.targetSlaDate}` });
    }
  });

  return { valid: errors.length === 0, errors, warnings, summary };
}

function parseArgs(argv) {
  const args = { file: null, json: false, help: false };
  for (const a of argv) {
    if (a === '--json') args.json = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (!args.file) args.file = a;
    else if (!a.startsWith('-')) {
      // second positional argument is treated as an error in main
      args.extra = a;
    }
  }
  return args;
}

function usage() {
  return [
    'Usage: node scripts/validate-registry.mjs <path-to-vulnerability-registry.json> [--json]',
    '',
    'Validates the SchoolChakra vulnerability registry contract (required fields, enums, conditionals).',
    'Exit codes: 0 valid, 1 invalid, 2 usage or IO error.',
  ].join('\n');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(usage());
    process.exit(0);
  }
  if (!args.file || args.extra) {
    console.error(usage());
    process.exit(2);
  }

  const filePath = path.resolve(process.cwd(), args.file);
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    console.error(`ERROR: cannot read registry file "${filePath}": ${err.message}`);
    process.exit(2);
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    if (args.json) {
      console.log(JSON.stringify({ valid: false, errors: [{ path: '$', message: `invalid JSON: ${err.message}` }], warnings: [], summary: {} }, null, 2));
    } else {
      console.error(`INVALID: ${filePath}`);
      console.error(`  - $: invalid JSON: ${err.message}`);
    }
    process.exit(1);
  }

  const result = validateRegistry(data);
  const output = { file: filePath, ...result };

  if (args.json) {
    console.log(JSON.stringify(output, null, 2));
  } else if (result.valid) {
    const sev = Object.entries(result.summary.bySeverity).map(([k, v]) => `${k}=${v}`).join(' ') || 'none';
    const st = Object.entries(result.summary.byStatus).map(([k, v]) => `${k}=${v}`).join(' ') || 'none';
    console.log(`OK: ${filePath}`);
    console.log(`  findings: ${result.summary.findings} (severity: ${sev}; status: ${st})`);
    if (result.warnings.length) {
      console.log(`  warnings: ${result.warnings.length}`);
      for (const w of result.warnings) console.log(`    ! ${w.path}: ${w.message}`);
    }
  } else {
    console.log(`INVALID: ${filePath}`);
    console.log(`  errors: ${result.errors.length}`);
    for (const e of result.errors) console.log(`  - ${e.path}: ${e.message}`);
    if (result.warnings.length) {
      console.log(`  warnings: ${result.warnings.length}`);
      for (const w of result.warnings) console.log(`    ! ${w.path}: ${w.message}`);
    }
  }

  process.exit(result.valid ? 0 : 1);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) main();

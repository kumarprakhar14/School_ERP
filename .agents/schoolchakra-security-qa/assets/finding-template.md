# Finding Template — SchoolChakra Security & QA

Copy this template for every reported finding. Replace bracketed text. Keep evidence redacted and synthetic (see `references/reporting-and-registry-templates.md` §5). Delete instruction lines beginning with `>`.

---

## [SC-YYYY-NNN] — [Concise imperative title]

> Example: `SC-2026-001 — Missing transaction and row lock in deletePayment`

| Field | Value |
|---|---|
| **Category / Domain** | [Multi-Tenancy \| Auth/Session \| RBAC \| Finance \| Academic \| Privacy \| File/Import \| Frontend \| Mobile \| Notifications \| Infra/CI \| Functional/Contract] |
| **Status** | [Verified \| Potential (Needs Live Check) \| False Positive / Mitigated \| Retested — Fixed \| Accepted Risk] |
| **Severity** | [Critical \| High \| Medium \| Low \| Info] |
| **CVSS** | [v3.1/v4.0 vector — base score X.X; business-impact modifier: ...; final: Severity] |
| **Confidence** | [High \| Medium \| Low] — [justification / missing evidence] |
| **Audit commit** | [current HEAD SHA; baseline ref if any, e.g., `SC-BASE-003` at `0beff4e`] |
| **Environment verified** | [static \| unit \| local_db \| staging] |

### Standards mapping

- **OWASP API Security Top 10:2023:** [e.g., API1:2023 BOLA]
- **OWASP Top 10:2021 (2025 notes):** [e.g., A01:2021 Broken Access Control]
- **OWASP ASVS v4.0.3/v5.0 (L2):** [e.g., V4.2.x — descriptive]
- **OWASP MASVS v2.0 (mobile only):** [e.g., MASVS-NETWORK-1]
- **CWE:** [e.g., CWE-362, CWE-682]
- **DPDP Act 2023 technical alignment (privacy only):** [principle — not legal advice]

### Affected locations

| Type | Location |
|---|---|
| Code | `backend/src/[path/file.js]:[line]` (`[functionName]`) |
| Endpoint | `[METHOD /api/...]` |
| Data | `[Prisma Model / field / migration folder]` |
| UI / Mobile | `[frontend/src/... or mobile/...]` |
| Config | `[file or env var NAME only — never value]` |

### Preconditions

- Role / tenant: [e.g., authenticated `TEACHER` in `SCHOOL_A` assigned only to `section-A1-1`]
- Feature / plan: [e.g., `attendance` enabled; current `AcademicYear`]
- Environment: [local/staging; `NODE_ENV`; replica count; DB state]
- Other: [e.g., synthetic invoice with pending UPI payment; two concurrent requests]

### Summary

[2-4 sentences: what is wrong, where, who can do what, and why it matters.]

### Controlled reproduction steps (synthetic data only)

1. Provision/confirm fixtures: [reference `assets/synthetic-tenant-spec.md` tags used, e.g., `USER_A_TEACHER_2`]
2. [Minimal non-destructive request/action — no real PII, no weaponized payload]
3. [Second action / concurrent request bounded 5-20 on local/staging]
4. Observe: [status code, response keys/counts, DB row delta, log line (redacted)]

> Stop at first proof. Do not escalate privileges/load beyond demonstrating the finding. Never run against production.

### Observed vs expected (redacted)

| Aspect | Observed | Expected |
|---|---|---|
| HTTP status / body summary | [e.g., `200`; `rows=2`; keys `data,total`] | [e.g., `403` or filtered `rows=0`] |
| DB delta | [e.g., `InvoiceA1.paidAmount` unchanged while `Payment` row deleted; sum mismatch 40000 paise] | [invariant holds] |
| Server log / error | [redacted summary; no tokens/PII] | [clean operation / no leak] |

### False-positive check

- [ ] Server-side counterpart verified: [file/function/guard]
- [ ] DB constraint/index verified: [name/definition or "absent"]
- [ ] Middleware order verified: [route stack]
- [ ] Raw SQL parameterization / allowlist verified (if applicable)
- [ ] Client-only vs server enforcement checked (UI guard is not a control)
- [ ] Existing tests / mitigations reviewed: [paths]
- **Conclusion:** [why not mitigated / what control reduces severity / what remains unverified]

### Root cause and business impact

- **Root cause:** [specific code/design cause]
- **Impact:** [data/tenant/financial/privacy/availability/reputation; which roles/schools; minors' PII or fee ledger implications]
- **Scale / exploitability notes:** [any preconditions; rate/limits; what is *not* claimed]

### Recommended remediation

1. [Root-cause fix in SchoolChakra idiom — e.g., wrap in `$transaction` + `lockInvoiceForUpdate(tx, invoiceId, schoolId)`, use `AppError` + `next(err)`, validate `req.validatedQuery`, add Zod param UUID, migration for `LOWER("utr")` partial unique index]
2. [Schema/migration/API/frontend/mobile/shared changes if any]
3. [Hardening / defense in depth, clearly distinguished from the required fix]

### Regression test to add

- **Path:** [`backend/tests/...` \| `backend/tests/integration/...` \| `packages/shared/tests/...` \| `mobile/tests/...` \| `frontend/tests/...`]
- **Case(s):**
  1. Original failing scenario now rejected/correct.
  2. Adjacent variants: [casing/whitespace, concurrency/replay, other role, School B ID, expired school, disabled feature, archived parent].

### Verification / retest criteria

- [ ] Original reproduction now passes (evidence: [method, environment])
- [ ] Adjacent variants above pass
- [ ] Automated regression tests fail without fix / pass with fix
- [ ] Relevant suites green: [backend `npm test` + real-DB integration; shared; mobile; frontend lint/build/Playwright]
- [ ] Docs/`AGENTS.md` updated if contracts changed
- [ ] Registry row updated (`VERIFIED_FIXED`, `retestCommit`, `regressionTestPath`, `environmentVerified`)

### Registry row (reference)

```json
{
  "id": "SC-YYYY-NNN",
  "title": "...",
  "domain": "...",
  "severity": "...",
  "cvss": { "vector": "CVSS:3.1/...", "baseScore": 0.0, "modifier": "..." },
  "cwe": ["CWE-..."],
  "owasp": ["API1:2023", "A01:2021"],
  "status": "OPEN",
  "discoveredAt": "YYYY-MM-DD",
  "discoveredCommit": "...",
  "affectedPaths": ["..."],
  "affectedEndpoints": ["..."],
  "owner": "unassigned",
  "targetSlaDate": "YYYY-MM-DD",
  "retestCommit": null,
  "regressionTestPath": null,
  "environmentVerified": "local_db",
  "notes": "..."
}
```

---

### Optional sections

- **Related findings / baseline refs:** [IDs]
- **Evidence attachments:** [paths to redacted logs/screenshots in engagement output — never real PII]
- **SLA and owner:** [owner; target date by severity: Critical 24-72h, High 7d, Medium 30d, Low 90d]

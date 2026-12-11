import React, { useEffect, useMemo, useState } from "react";
import useBaseUrl from "@docusaurus/useBaseUrl";
import bundledSpec from "../../../static/api/dblab-openapi-v5.json";
import { renderInlineCode } from "../InlineCodeText";
import styles from "./styles.module.css";

export interface OpenApiSpec {
  openapi: string;
  info: {
    title: string;
    version: string;
    summary?: string;
    description?: string;
  };
  paths: Record<string, Record<string, OpenApiOperation>>;
  components?: {
    schemas?: Record<string, SchemaObject>;
    parameters?: Record<string, ParameterObject>;
    responses?: Record<string, ResponseObject>;
  };
}

interface SchemaObject {
  $ref?: string;
  type?: string | string[];
  format?: string;
  description?: string;
  enum?: unknown[];
  default?: unknown;
  example?: unknown;
  properties?: Record<string, SchemaObject>;
  required?: string[];
  items?: SchemaObject;
  oneOf?: SchemaObject[];
  anyOf?: SchemaObject[];
  allOf?: SchemaObject[];
  additionalProperties?: boolean | SchemaObject;
}

interface ParameterObject {
  $ref?: string;
  name: string;
  in: "path" | "query" | "header" | "cookie";
  required?: boolean;
  description?: string;
  schema?: SchemaObject;
}

interface ResponseObject {
  $ref?: string;
  description?: string;
  content?: Record<string, { schema?: SchemaObject; example?: unknown }>;
}

interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  security?: Array<Record<string, string[]>>;
  parameters?: ParameterObject[];
  requestBody?: {
    required?: boolean;
    description?: string;
    content?: Record<string, { schema?: SchemaObject; example?: unknown }>;
  };
  responses?: Record<string, ResponseObject>;
}

export interface OperationEntry {
  key: string;
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE" | "HEAD";
  path: string;
  operationId: string;
  summary: string;
  description: string;
  tags: string[];
  noAuth: boolean;
  parameters: ParameterObject[];
  requestSchema?: SchemaObject;
  requestRequired?: boolean;
  responses: Array<{ status: string; description: string; schema?: SchemaObject; contentTypes?: string[] }>;
}

export function isBinaryStreamOperation(op: OperationEntry): boolean {
  if (op.path === "/pull/stream") return true;
  return op.responses.some(
    (r) => r.status.startsWith("2") && Boolean(r.contentTypes?.includes("application/octet-stream"))
  );
}

function binaryOutputFilename(op: OperationEntry): string {
  return op.path === "/pull/stream" ? "snapshot.zfs" : "output.bin";
}

export const HTTP_METHODS = ["get", "post", "put", "patch", "delete", "head"] as const;
const METHOD_FILTERS = ["ALL", "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"] as const;
type SnippetTab = "curl" | "fetch" | "python";

function resolveRef<T>(spec: OpenApiSpec, node: T | undefined, depth = 0): T | undefined {
  if (!node || typeof node !== "object" || depth > 8) return node;
  const ref = (node as { $ref?: string }).$ref;
  if (!ref || !ref.startsWith("#/")) return node;
  const parts = ref.slice(2).split("/");
  let cur: unknown = spec;
  for (const part of parts) {
    if (!cur || typeof cur !== "object") return node;
    cur = (cur as Record<string, unknown>)[part.replace(/~1/g, "/").replace(/~0/g, "~")];
  }
  return resolveRef(spec, cur as T, depth + 1);
}

function mergeAllOf(spec: OpenApiSpec, raw: SchemaObject | undefined, depth = 0): SchemaObject | undefined {
  const schema = resolveRef(spec, raw, depth);
  if (!schema || depth > 6) return schema;
  if (!schema.allOf || schema.allOf.length === 0) return schema;
  const mergedProps: Record<string, SchemaObject> = { ...(schema.properties ?? {}) };
  const mergedReq = new Set<string>(schema.required ?? []);
  let desc = schema.description;
  for (const part of schema.allOf) {
    const resolved = mergeAllOf(spec, part, depth + 1);
    if (!resolved) continue;
    if (!desc && resolved.description) desc = resolved.description;
    if (resolved.properties) {
      Object.assign(mergedProps, resolved.properties);
    }
    for (const r of resolved.required ?? []) mergedReq.add(r);
  }
  return {
    type: "object",
    description: desc,
    properties: mergedProps,
    required: Array.from(mergedReq),
  };
}

function schemaTypeLabel(spec: OpenApiSpec, raw: SchemaObject | undefined): string {
  const s = mergeAllOf(spec, raw);
  if (!s) return "any";
  if (s.enum && s.enum.length > 0) return `enum(${s.enum.slice(0, 4).join(" | ")}${s.enum.length > 4 ? " | ..." : ""})`;
  if (s.oneOf) return s.oneOf.map((o) => schemaTypeLabel(spec, o)).join(" | ");
  if (s.anyOf) return s.anyOf.map((o) => schemaTypeLabel(spec, o)).join(" | ");
  const t = Array.isArray(s.type) ? s.type.join(" | ") : s.type;
  if (t === "array") return `${schemaTypeLabel(spec, s.items)}[]`;
  if (t && s.format) return `${t} (${s.format})`;
  if (t) return t;
  if (s.properties) return "object";
  return "any";
}

function buildExample(spec: OpenApiSpec, raw: SchemaObject | undefined, depth = 0): unknown {
  if (!raw || depth > 4) return {};
  const s = mergeAllOf(spec, raw, depth);
  if (!s) return {};
  if (s.example !== undefined) return s.example;
  if (s.default !== undefined) return s.default;
  if (s.enum && s.enum.length > 0) return s.enum[0];
  if (s.oneOf && s.oneOf.length > 0) return buildExample(spec, s.oneOf[0], depth + 1);
  if (s.anyOf && s.anyOf.length > 0) return buildExample(spec, s.anyOf[0], depth + 1);
  const t = Array.isArray(s.type) ? s.type.find((x) => x !== "null") ?? "string" : s.type;
  if (t === "boolean") return true;
  if (t === "integer" || t === "number") return 0;
  if (t === "array") return s.items ? [buildExample(spec, s.items, depth + 1)] : [];
  if (t === "object" || s.properties) {
    const out: Record<string, unknown> = {};
    const props = s.properties ?? {};
    const keys = Object.keys(props).slice(0, 8);
    for (const k of keys) {
      out[k] = buildExample(spec, props[k], depth + 1);
    }
    return out;
  }
  if (s.format === "date-time") return "2026-12-08T12:00:00Z";
  if (s.format === "uri") return "https://dblab.example.com";
  return "string";
}

function renderPathWithParams(
  template: string,
  pathValues: Record<string, string>,
  queryValues: Record<string, string>
): string {
  const filled = template.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = pathValues[name]?.trim();
    return value ? encodeURIComponent(value) : `{${name}}`;
  });
  const qs = Object.entries(queryValues)
    .filter(([, v]) => v.trim().length > 0)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v.trim())}`)
    .join("&");
  return qs ? `${filled}?${qs}` : filled;
}

export function buildSnippet(
  lang: SnippetTab,
  op: OperationEntry,
  baseUrl: string,
  pathValues: Record<string, string>,
  queryValues: Record<string, string>,
  bodyText: string
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const fullPath = renderPathWithParams(op.path, pathValues, queryValues);
  const url = `${cleanBase}${fullPath}`;
  const hasBody = op.method !== "GET" && op.method !== "DELETE" && op.method !== "HEAD" && bodyText.trim().length > 0;
  const isBinary = isBinaryStreamOperation(op);
  const outputFile = binaryOutputFilename(op);

  if (lang === "curl") {
    const lines = [op.method === "HEAD" ? `curl -sI "${url}"` : `curl -s -X ${op.method} "${url}"`];
    if (!op.noAuth) lines.push(`  -H "Verification-Token: $DBLAB_TOKEN"`);
    if (hasBody) {
      lines.push(`  -H "Content-Type: application/json"`);
      lines.push(`  -d '${bodyText.replace(/'/g, "'\\''")}'`);
    }
    if (isBinary) lines.push(`  --output ${outputFile}`);
    return lines.join(" \\\n");
  }

  if (lang === "fetch") {
    const headerLines: string[] = [];
    if (!op.noAuth) headerLines.push(`    "Verification-Token": process.env.DBLAB_TOKEN ?? "",`);
    if (hasBody) headerLines.push(`    "Content-Type": "application/json",`);
    return [
      `const res = await fetch("${url}", {`,
      `  method: "${op.method}",`,
      ...(headerLines.length > 0 ? [`  headers: {`, ...headerLines, `  },`] : []),
      ...(hasBody ? [`  body: JSON.stringify(${bodyText.trim()}),`] : []),
      `});`,
      ...(op.method === "HEAD"
        ? [`console.log(res.status, Object.fromEntries(res.headers.entries()));`]
        : isBinary
          ? [
              `if (!res.ok) throw new Error(\`HTTP \${res.status}\`);`,
              `const bytes = new Uint8Array(await res.arrayBuffer());`,
              `console.log(\`Received \${bytes.byteLength} bytes\`);`,
            ]
          : [
              `if (res.status === 204) {`,
              `  console.log("No Content (204)");`,
              `} else {`,
              `  const envelope = await res.json();`,
              `  if (!envelope.ok) throw new Error(envelope.error?.code ?? "DBLAB_ERROR");`,
              `  console.log(envelope.data);`,
              `}`,
            ]),
    ].join("\n");
  }

  return [
    `import json, os, requests`,
    ``,
    `resp = requests.request(`,
    `    "${op.method}",`,
    `    "${url}",`,
    ...(op.noAuth ? [] : [`    headers={"Verification-Token": os.environ["DBLAB_TOKEN"]},`]),
    ...(hasBody
      ? [`    json=json.loads('''${bodyText.trim().replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'''),`]
      : []),
    ...(isBinary ? [`    stream=True,`] : []),
    `    timeout=30,`,
    `)`,
    ...(op.method === "HEAD"
      ? [`print(resp.status_code, dict(resp.headers))`]
      : isBinary
        ? [
            `resp.raise_for_status()`,
            `with open("${outputFile}", "wb") as f:`,
            `    for chunk in resp.iter_content(chunk_size=1024 * 1024):`,
            `        if chunk:`,
            `            f.write(chunk)`,
          ]
        : [
            `if resp.status_code == 204:`,
            `    print(resp.status_code)`,
            `else:`,
            `    envelope = resp.json()`,
            `    print(envelope["exitCode"], envelope.get("data") or envelope.get("error"))`,
          ]),
  ].join("\n");
}

export function extractOperations(spec: OpenApiSpec): {
  operations: OperationEntry[];
  tags: Array<[string, number]>;
  pathCount: number;
} {
  const ops: OperationEntry[] = [];
  const tagCounts = new Map<string, number>();
  const paths = spec.paths ?? {};
  for (const [p, methods] of Object.entries(paths)) {
    const pathParams = (Array.isArray((methods as unknown as { parameters?: ParameterObject[] }).parameters)
      ? (methods as unknown as { parameters: ParameterObject[] }).parameters
      : []
    )
      .map((pr) => resolveRef(spec, pr))
      .filter((x): x is ParameterObject => Boolean(x));

    for (const m of HTTP_METHODS) {
      const rawOp = methods[m];
      if (!rawOp) continue;
      const opParams = (rawOp.parameters ?? [])
        .map((pr) => resolveRef(spec, pr))
        .filter((x): x is ParameterObject => Boolean(x));
      const mergedParams = [...pathParams, ...opParams];
      const opTags = rawOp.tags && rawOp.tags.length > 0 ? rawOp.tags : ["general"];
      for (const t of opTags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);

      const reqContent = rawOp.requestBody?.content?.["application/json"];
      const responses = Object.entries(rawOp.responses ?? {}).map(([status, rRaw]) => {
        const resolved = resolveRef(spec, rRaw);
        return {
          status,
          description: resolved?.description ?? "",
          schema: resolved?.content?.["application/json"]?.schema,
          contentTypes: resolved?.content ? Object.keys(resolved.content) : [],
        };
      });

      ops.push({
        key: `${m.toUpperCase()} ${p}`,
        method: m.toUpperCase() as OperationEntry["method"],
        path: p,
        operationId: rawOp.operationId ?? "",
        summary: rawOp.summary ?? "",
        description: rawOp.description ?? "",
        tags: opTags,
        noAuth: Array.isArray(rawOp.security) && rawOp.security.length === 0,
        parameters: mergedParams,
        requestSchema: reqContent?.schema,
        requestRequired: rawOp.requestBody?.required,
        responses,
      });
    }
  }
  return {
    operations: ops,
    tags: Array.from(tagCounts.entries()),
    pathCount: Object.keys(paths).length,
  };
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={`${styles.chevronSvg} ${open ? styles.chevronSvgOpen : ""}`}
    >
      <path
        d="M4.25 6.25L8 10L11.75 6.25"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SchemaFieldRow({
  spec,
  name,
  field,
  required,
  depth,
}: {
  spec: OpenApiSpec;
  name: string;
  field?: SchemaObject;
  required: boolean;
  depth: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const childSchema = useMemo(() => {
    if (!field || depth >= 4) return undefined;
    if (field.properties && Object.keys(field.properties).length > 0) return field;
    const t = Array.isArray(field.type) ? field.type.find((x) => x !== "null") : field.type;
    if (t === "array" && field.items) {
      const itemMerged = mergeAllOf(spec, field.items);
      if (itemMerged?.properties && Object.keys(itemMerged.properties).length > 0) return itemMerged;
    }
    return undefined;
  }, [spec, field, depth]);

  const childCount = childSchema?.properties ? Object.keys(childSchema.properties).length : 0;

  return (
    <div className={styles.schemaItem}>
      <div className={styles.schemaItemHeader}>
        <span className={styles.schemaFieldName}>
          {name}
          {required && <span className={styles.requiredMark}>*</span>}
        </span>
        <span className={styles.schemaFieldType}>{schemaTypeLabel(spec, field)}</span>
        {childSchema && childCount > 0 && (
          <button
            type="button"
            className={styles.schemaToggle}
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
          >
            {expanded ? "Hide fields" : `${childCount} ${childCount === 1 ? "field" : "fields"}`}
          </button>
        )}
      </div>
      {field?.description && <span className={styles.schemaFieldDesc}>{renderInlineCode(field.description)}</span>}
      {expanded && childSchema && (
        <div className={styles.schemaNested}>
          <SchemaFields spec={spec} schema={childSchema} depth={depth + 1} />
        </div>
      )}
    </div>
  );
}

function SchemaFields({
  spec,
  schema,
  depth = 0,
}: {
  spec: OpenApiSpec;
  schema?: SchemaObject;
  depth?: number;
}) {
  const merged = mergeAllOf(spec, schema);
  if (!merged) return <p className={styles.opDesc}>No schema defined.</p>;
  const props = merged.properties;
  if (!props || Object.keys(props).length === 0) {
    return (
      <div className={styles.schemaItem}>
        <span className={styles.schemaFieldType}>{schemaTypeLabel(spec, merged)}</span>
        {merged.description && <span className={styles.schemaFieldDesc}>{renderInlineCode(merged.description)}</span>}
      </div>
    );
  }
  const reqSet = new Set(merged.required ?? []);
  return (
    <div className={styles.schemaTree}>
      {Object.entries(props).map(([name, fieldRaw]) => {
        const field = mergeAllOf(spec, fieldRaw);
        return (
          <SchemaFieldRow
            key={name}
            spec={spec}
            name={name}
            field={field}
            required={reqSet.has(name)}
            depth={depth}
          />
        );
      })}
    </div>
  );
}

export function OperationCard({
  spec,
  op,
  baseUrl,
  token,
  defaultOpen = false,
  forceOpen = false,
}: {
  spec: OpenApiSpec;
  op: OperationEntry;
  baseUrl: string;
  token: string;
  defaultOpen?: boolean;
  forceOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen || forceOpen);
  useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>("curl");
  const [respTab, setRespTab] = useState<string>(op.responses[0]?.status ?? "200");
  const [copied, setCopied] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [pathVals, setPathVals] = useState<Record<string, string>>({});
  const [queryVals, setQueryVals] = useState<Record<string, string>>({});
  const defaultBody = useMemo(
    () => (op.requestSchema ? JSON.stringify(buildExample(spec, op.requestSchema), null, 2) : ""),
    [spec, op.requestSchema]
  );
  const [bodyText, setBodyText] = useState<string>(defaultBody);
  const [tryLoading, setTryLoading] = useState(false);
  const [tryResult, setTryResult] = useState<{
    status: number | null;
    elapsedMs: number;
    body: string;
    error?: string;
  } | null>(null);

  const isBinaryStream = isBinaryStreamOperation(op);

  const snippet = useMemo(
    () => buildSnippet(snippetTab, op, baseUrl, pathVals, queryVals, bodyText),
    [snippetTab, op, baseUrl, pathVals, queryVals, bodyText]
  );

  const curlSnippet = useMemo(
    () => buildSnippet("curl", op, baseUrl, pathVals, queryVals, bodyText),
    [op, baseUrl, pathVals, queryVals, bodyText]
  );

  const activeResponse = op.responses.find((r) => r.status === respTab) ?? op.responses[0];
  const missingRequired = op.parameters.some(
    (p) => (p.in === "path" || (p.in === "query" && p.required)) && !(p.in === "path" ? pathVals : queryVals)[p.name]?.trim()
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCopyCurl = async () => {
    try {
      await navigator.clipboard.writeText(curlSnippet);
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSend = async () => {
    if (isBinaryStream) return;
    setTryLoading(true);
    setTryResult(null);
    const start = Date.now();
    const cleanBase = baseUrl.replace(/\/+$/, "");
    const url = `${cleanBase}${renderPathWithParams(op.path, pathVals, queryVals)}`;
    try {
      const headers: Record<string, string> = { Accept: "application/json" };
      if (!op.noAuth && token.trim()) headers["Verification-Token"] = token.trim();
      const sendBody = op.method !== "GET" && op.method !== "DELETE" && op.method !== "HEAD" && bodyText.trim().length > 0;
      if (sendBody) headers["Content-Type"] = "application/json";
      const res = await fetch(url, {
        method: op.method,
        headers,
        body: sendBody ? bodyText : undefined,
      });
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        // Leave non-JSON response as text
      }
      setTryResult({ status: res.status, elapsedMs: Date.now() - start, body: pretty });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTryResult({
        status: null,
        elapsedMs: Date.now() - start,
        body: "",
        error: `${msg}. If your DBLab server runs on localhost or another origin, enable CORS on the reverse proxy or run the curl snippet in your terminal.`,
      });
    } finally {
      setTryLoading(false);
    }
  };

  const methodClass =
    op.method === "GET"
      ? styles.methodGET
      : op.method === "POST"
        ? styles.methodPOST
        : op.method === "DELETE"
          ? styles.methodDELETE
          : op.method === "HEAD"
            ? styles.methodHEAD
            : styles.methodPATCH;

  return (
    <div id={op.operationId || undefined} className={`${styles.opCard} ${open ? styles.opCardOpen : ""}`}>
      <button
        type="button"
        className={styles.opHeader}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className={`${styles.methodBadge} ${methodClass}`}>{op.method}</span>
        <span className={styles.opPath}>{op.path}</span>
        <span className={styles.opSummary}>{renderInlineCode(op.summary)}</span>
        {op.tags[0] && <span className={styles.opTag}>{op.tags[0]}</span>}
        <ChevronIcon open={open} />
      </button>

      {open && (
        <div className={styles.opBody}>
          <div className={styles.opLayout}>
            <div className={styles.opMainCol}>
              {op.description && <p className={styles.opDesc}>{renderInlineCode(op.description)}</p>}
              <div className={styles.metaBadges}>
                {op.operationId && (
                  <a href={`#${op.operationId}`} className={styles.metaBadgeLink}>
                    #{op.operationId}
                  </a>
                )}
                <span className={styles.metaBadge}>
                  auth: <code>{op.noAuth ? "none (public)" : "Verification-Token"}</code>
                </span>
              </div>

              {op.parameters.length > 0 && (
                <div className={styles.sectionBox}>
                  <h4 className={styles.sectionTitle}>Parameters</h4>
                  <div className={styles.tableWrap}>
                    <table className={styles.paramTable}>
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>In</th>
                          <th>Type</th>
                          <th>Description</th>
                        </tr>
                      </thead>
                      <tbody>
                        {op.parameters.map((p) => (
                          <tr key={`${p.in}:${p.name}`}>
                            <td>
                              <code>{p.name}</code>
                              {p.required && <span className={styles.requiredMark}>*</span>}
                            </td>
                            <td>
                              <span className={styles.paramIn}>{p.in}</span>
                            </td>
                            <td>
                              <code className={styles.paramType}>{schemaTypeLabel(spec, p.schema)}</code>
                            </td>
                            <td>{p.description ? renderInlineCode(p.description) : "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {op.requestSchema && (
                <div className={styles.sectionBox}>
                  <h4 className={styles.sectionTitle}>
                    Request body (application/json){op.requestRequired ? " *" : ""}
                  </h4>
                  <SchemaFields spec={spec} schema={op.requestSchema} />
                </div>
              )}

              {op.responses.length > 0 && (
                <div className={styles.sectionBox}>
                  <h4 className={styles.sectionTitle}>Responses</h4>
                  <div className={styles.tabRow}>
                    {op.responses.map((r) => (
                      <button
                        key={r.status}
                        type="button"
                        className={`${styles.pillBtn} ${respTab === r.status ? styles.pillBtnActive : ""}`}
                        onClick={() => setRespTab(r.status)}
                      >
                        {r.status}
                      </button>
                    ))}
                  </div>
                  {activeResponse && (
                    <>
                      <p className={styles.opDesc} style={{ marginBottom: 10 }}>
                        {renderInlineCode(activeResponse.description)}
                      </p>
                      {activeResponse.schema && <SchemaFields spec={spec} schema={activeResponse.schema} />}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className={styles.opSideCol}>
              <div className={styles.sectionBox}>
                <h4 className={styles.sectionTitle}>
                  <span>Code snippet</span>
                  <button type="button" className={styles.smallBtn} onClick={handleCopy}>
                    {copied ? "Copied" : "Copy"}
                  </button>
                </h4>
                <div className={styles.tabRow}>
                  {(["curl", "fetch", "python"] as SnippetTab[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`${styles.pillBtn} ${snippetTab === t ? styles.pillBtnActive : ""}`}
                      onClick={() => setSnippetTab(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className={styles.codeBox}>
                  <pre className={styles.codePre}>{snippet}</pre>
                </div>
              </div>

              <div className={styles.sectionBox}>
                <h4 className={styles.sectionTitle}>
                  <span>Try it out</span>
                  <button
                    type="button"
                    className={styles.runBtn}
                    onClick={handleSend}
                    disabled={tryLoading || missingRequired || isBinaryStream}
                    title={
                      isBinaryStream
                        ? "Inline browser execution is disabled for binary stream endpoints"
                        : missingRequired
                          ? "Fill in the required parameters first"
                          : undefined
                    }
                  >
                    {tryLoading ? "Sending..." : `Send ${op.method}`}
                  </button>
                </h4>

                {op.parameters.length > 0 && (
                  <div className={styles.tryGrid}>
                    {op.parameters
                      .filter((p) => p.in === "path" || p.in === "query")
                      .map((p) => (
                        <div key={`${p.in}:${p.name}`} className={styles.fieldGroup}>
                          <label className={styles.fieldLabel}>
                            {p.name} ({p.in})
                            {p.required ? " *" : ""}
                          </label>
                          <input
                            className={styles.input}
                            placeholder={p.description?.replace(/`/g, "").slice(0, 48) || p.name}
                            value={p.in === "path" ? pathVals[p.name] ?? "" : queryVals[p.name] ?? ""}
                            onChange={(e) => {
                              const v = e.target.value;
                              if (p.in === "path") {
                                setPathVals((prev) => ({ ...prev, [p.name]: v }));
                              } else {
                                setQueryVals((prev) => ({ ...prev, [p.name]: v }));
                              }
                            }}
                          />
                        </div>
                      ))}
                  </div>
                )}

                {isBinaryStream && (
                  <div className={styles.noticeBox}>
                    <div className={styles.noticeHeader}>
                      <p className={styles.opDesc}>
                        {op.path === "/pull/stream"
                          ? "This endpoint streams raw binary ZFS bytes (application/octet-stream), not JSON. Inline Send is disabled to avoid exhausting browser memory or corrupting binary data. Run curl in your terminal instead:"
                          : "This endpoint returns a raw binary payload (application/octet-stream). Inline Send is disabled to avoid buffering binary data as text in the browser. Run curl in your terminal instead:"}
                      </p>
                      <button type="button" className={styles.smallBtn} onClick={handleCopyCurl}>
                        {copiedCurl ? "Copied" : "Copy curl"}
                      </button>
                    </div>
                    <div className={styles.codeBox}>
                      <pre className={styles.codePre}>{curlSnippet}</pre>
                    </div>
                  </div>
                )}

                {op.method !== "GET" && op.method !== "DELETE" && op.method !== "HEAD" && (
                  <div className={styles.fieldGroup}>
                    <label className={styles.fieldLabel}>Request body (JSON)</label>
                    <textarea
                      className={styles.textarea}
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                    />
                  </div>
                )}

                {tryResult && (
                  <div className={styles.responseBox}>
                    <div className={styles.responseHeader}>
                      <span>
                        Status:{" "}
                        <strong>{tryResult.status !== null ? `HTTP ${tryResult.status}` : "Request failed"}</strong>
                      </span>
                      <span>{tryResult.elapsedMs} ms</span>
                    </div>
                    {tryResult.error ? (
                      <p className={styles.opDesc}>{tryResult.error}</p>
                    ) : (
                      <pre className={styles.codePre}>{tryResult.body || "(empty response body)"}</pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function DblabApiExplorer({ initialSpec }: { initialSpec?: OpenApiSpec } = {}): JSX.Element {
  const yamlUrl = useBaseUrl("/api/dblab-openapi-v5.yaml");
  const spec = initialSpec ?? (bundledSpec as unknown as OpenApiSpec);

  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("ALL");
  const [tagFilter, setTagFilter] = useState<string>("ALL");
  const [baseUrl, setBaseUrl] = useState("http://localhost:2345/api/v5");
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [hashOpId, setHashOpId] = useState<string>("");

  useEffect(() => {
    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, "");
      if (h) {
        setHashOpId(h);
        const el = document.getElementById(h);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const { operations, tags, pathCount } = useMemo(() => extractOperations(spec), [spec]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return operations.filter((op) => {
      if (methodFilter !== "ALL" && op.method !== methodFilter) return false;
      if (tagFilter !== "ALL" && !op.tags.includes(tagFilter)) return false;
      if (!q) return true;
      return (
        op.path.toLowerCase().includes(q) ||
        op.summary.toLowerCase().includes(q) ||
        op.operationId.toLowerCase().includes(q) ||
        op.description.toLowerCase().includes(q) ||
        op.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [operations, methodFilter, tagFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, OperationEntry[]>();
    for (const op of filtered) {
      const groupTag = op.tags[0] ?? "general";
      const list = map.get(groupTag);
      if (list) list.push(op);
      else map.set(groupTag, [op]);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className={styles.explorer}>
      <div className={styles.workbench}>
        <div className={styles.workbenchHeader}>
          <div className={styles.statsRow}>
            <span className={styles.statPill}>
              OpenAPI <strong>{spec.openapi}</strong>
            </span>
            <span className={styles.statPill}>
              API <strong>v{spec.info.version}</strong>
            </span>
            <span className={styles.statPill}>
              <strong>{pathCount}</strong> paths
            </span>
            <span className={styles.statPill}>
              <strong>{operations.length}</strong> operations
            </span>
          </div>
          <a className={styles.downloadLink} href={yamlUrl} target="_blank" rel="noopener noreferrer">
            Download OpenAPI 3.1 YAML
          </a>
        </div>

        <div className={styles.connectionGrid}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="dblab-engine-url">
              DBLAB_ENGINE_URL (used for snippets and Try it out)
            </label>
            <input
              id="dblab-engine-url"
              className={styles.input}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="http://localhost:2345/api/v5"
            />
          </div>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="dblab-token">
              Verification-Token (Send only; snippets always use $DBLAB_TOKEN)
            </label>
            <div className={styles.inputRow}>
              <input
                id="dblab-token"
                type={showToken ? "text" : "password"}
                className={styles.input}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Optional token for Try it out"
                autoComplete="off"
              />
              <button
                type="button"
                className={styles.smallBtn}
                onClick={() => setShowToken((v) => !v)}
              >
                {showToken ? "Hide" : "Show"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.filterBar}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search paths, operation IDs, tags, or descriptions (e.g. checkpoint, verify, joe, pull, cdc)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className={styles.methodPills}>
          {METHOD_FILTERS.map((m) => (
            <button
              key={m}
              type="button"
              className={`${styles.pillBtn} ${methodFilter === m ? styles.pillBtnActive : ""}`}
              onClick={() => setMethodFilter(m)}
            >
              {m === "ALL" ? "All" : m}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.tagRow}>
        <button
          type="button"
          className={`${styles.tagBtn} ${tagFilter === "ALL" ? styles.tagBtnActive : ""}`}
          onClick={() => setTagFilter("ALL")}
        >
          all ({operations.length})
        </button>
        {tags.map(([tag, count]) => (
          <button
            key={tag}
            type="button"
            className={`${styles.tagBtn} ${tagFilter === tag ? styles.tagBtnActive : ""}`}
            onClick={() => setTagFilter(tag)}
          >
            {tag} ({count})
          </button>
        ))}
      </div>

      <div className={styles.listMeta}>
        <span>
          Showing <strong>{filtered.length}</strong> of {operations.length} operations
        </span>
        {(search || methodFilter !== "ALL" || tagFilter !== "ALL") && (
          <button
            type="button"
            className={styles.smallBtn}
            onClick={() => {
              setSearch("");
              setMethodFilter("ALL");
              setTagFilter("ALL");
            }}
          >
            Reset filters
          </button>
        )}
      </div>

      <div className={styles.opList}>
        {grouped.map(([tag, ops]) => (
          <section key={tag} className={styles.tagGroup}>
            <div className={styles.tagGroupHeader}>
              <h3 className={styles.tagGroupHeading}>{tag}</h3>
              <span className={styles.tagGroupCount}>
                {ops.length} {ops.length === 1 ? "endpoint" : "endpoints"}
              </span>
            </div>
            <div className={styles.tagGroupCards}>
              {ops.map((op) => (
                <OperationCard
                  key={op.key}
                  spec={spec}
                  op={op}
                  baseUrl={baseUrl}
                  token={token}
                  forceOpen={Boolean(hashOpId && op.operationId === hashOpId)}
                />
              ))}
            </div>
          </section>
        ))}
        {filtered.length === 0 && (
          <div className={styles.loadingBox}>No operations match your current search or filters.</div>
        )}
      </div>
    </div>
  );
}

export default DblabApiExplorer;

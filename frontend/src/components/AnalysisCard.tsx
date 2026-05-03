import { useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from "recharts";
import type { AnalysisResult, AnalysisStage } from "../api/analysis";
import { downloadStageReport } from "../api/reports";

const STAGE_LABEL: Record<AnalysisStage, string> = {
  declaration: "Декларация",
  view: "Взгляд",
  reality: "Реальность",
  conclusion: "Заключение",
};

const STAGE_BADGE: Record<AnalysisStage, string> = {
  declaration: "badge-cyan",
  view: "badge-purple",
  reality: "badge-amber",
  conclusion: "badge-green",
};

const STAGE_BG: Record<AnalysisStage, string> = {
  declaration: "#0891b2",
  view: "#7c3aed",
  reality: "#d97706",
  conclusion: "#16a34a",
};

interface Props {
  result: AnalysisResult;
  projectId: number;
  onDelete?: (id: number) => void;
}

export default function AnalysisCard({ result, projectId, onDelete }: Props) {
  const r = result.result_json as Record<string, unknown> | null | undefined;
  const isPending = !result.conclusion_text && !result.result_json;
  const [showJson, setShowJson] = useState(false);

  return (
    <div className="analysis-card" style={{ animation: "fadeIn .3s ease" }}>
      <div className="analysis-card-accent" style={{ background: `linear-gradient(90deg, ${STAGE_BG[result.stage]}, ${STAGE_BG[result.stage]}88)` }} />

      <div className="analysis-card-body">
        <div className="flex items-center gap-sm" style={{ flexWrap: "wrap" }}>
          <span className={`badge ${STAGE_BADGE[result.stage]}`} style={{ fontSize: ".78rem", padding: ".2rem .65rem" }}>
            {STAGE_LABEL[result.stage]}
          </span>
          <span className="text-xs text-gray">
            {new Date(result.created_at).toLocaleString("ru")}
          </span>

          {isPending && (
            <span className="flex items-center gap-xs" style={{ marginLeft: 4 }}>
              <div className="spinner spinner-sm" style={{ borderTopColor: STAGE_BG[result.stage] }} />
              <span className="text-xs" style={{ color: "var(--amber-600)", fontWeight: 600 }}>Обработка...</span>
            </span>
          )}

          <div style={{ marginLeft: "auto", display: "flex", gap: ".4rem" }}>
            {!isPending && result.stage !== "conclusion" && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => downloadStageReport(projectId, result.id, result.stage)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                DOCX
              </button>
            )}
            {onDelete && (
              <button
                className="btn-icon-ghost"
                title="Удалить результат"
                onClick={() => { if (confirm("Удалить этот результат анализа?")) onDelete(result.id); }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {isPending && (
          <div className="mt-lg" style={{ textAlign: "center", padding: "1rem 0" }}>
            <div style={{
              height: 4,
              borderRadius: 2,
              background: "var(--gray-100)",
              overflow: "hidden",
              maxWidth: 300,
              margin: "0 auto",
            }}>
              <div style={{
                height: "100%",
                width: "40%",
                borderRadius: 2,
                background: `linear-gradient(90deg, ${STAGE_BG[result.stage]}44, ${STAGE_BG[result.stage]})`,
                animation: "shimmer 1.5s infinite",
                backgroundSize: "200% 100%",
              }} />
            </div>
            <p className="text-xs text-gray" style={{ marginTop: ".75rem" }}>Ожидаем результат анализа...</p>
          </div>
        )}

        {result.conclusion_text && (
          <div className="analysis-section" style={{ borderTop: "none", marginTop: ".75rem", paddingTop: 0 }}>
            <div className="analysis-section-title">Резюме</div>
            <div
              style={{ color: "var(--gray-800)", lineHeight: 1.7, fontSize: ".9rem" }}
              dangerouslySetInnerHTML={{ __html: renderMarkdown(result.conclusion_text) }}
            />
          </div>
        )}

        {r && (
          <>
            {r.sentiment && typeof r.sentiment === "object" && <SentimentChart sentiment={r.sentiment as Record<string, SentimentData>} stageColor={STAGE_BG[result.stage]} />}

            {Array.isArray(r.thematic_codes) && (r.thematic_codes as unknown[]).length > 0 && (
              <div className="analysis-section">
                <div className="analysis-section-title">Тематическое кодирование</div>
                <ThemeRadar themes={r.thematic_codes as ThemeEntry[]} stageColor={STAGE_BG[result.stage]} />
                <div className="flex-col gap-sm" style={{ marginTop: "1rem" }}>
                  {(r.thematic_codes as ThemeEntry[]).map(
                    (t, i) => (
                      <div key={i}>
                        <div className="flex items-center gap-xs">
                          <span style={{
                            width: 6, height: 6, borderRadius: "50%",
                            background: STAGE_BG[result.stage],
                            flexShrink: 0,
                          }} />
                          <strong style={{ fontSize: ".88rem" }}>{t.theme}</strong>
                        </div>
                        {t.description && (
                          <p style={{ margin: ".15rem 0 0 14px", color: "var(--gray-500)", fontSize: ".84rem" }}>
                            {t.description}
                          </p>
                        )}
                        {t.quotes?.map((q, qi) => (
                          <blockquote
                            key={qi}
                            style={{
                              borderLeft: `3px solid ${STAGE_BG[result.stage]}44`,
                              margin: ".3rem 0 .3rem 14px",
                              paddingLeft: ".6rem",
                              color: "var(--gray-600)",
                              fontSize: ".82rem",
                              fontStyle: "italic",
                              lineHeight: 1.5,
                            }}
                          >
                            {q}
                          </blockquote>
                        ))}
                      </div>
                    )
                  )}
                </div>
              </div>
            )}

            {result.stage === "declaration" && r.goals && <DeclarationViz data={r} />}

            {r.issues_and_recommendations && typeof r.issues_and_recommendations === "object" && (
              <div className="analysis-section">
                <div className="analysis-section-title">Проблемы и рекомендации</div>
                <div className="flex gap-lg" style={{ flexWrap: "wrap" }}>
                  {Array.isArray((r.issues_and_recommendations as { problems?: unknown[] }).problems) && (
                    <div style={{ flex: "1 1 250px" }}>
                      <div className="flex items-center gap-xs mb-md">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--red-500)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                        <span className="text-sm font-semibold" style={{ color: "var(--red-600)" }}>Проблемы</span>
                      </div>
                      <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                        {((r.issues_and_recommendations as { problems: string[] }).problems).map((p, i) => (
                          <li key={i} style={{ fontSize: ".86rem", color: "var(--gray-700)", marginBottom: ".3rem", lineHeight: 1.5 }}>
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {Array.isArray((r.issues_and_recommendations as { recommendations?: unknown[] }).recommendations) && (
                    <div style={{ flex: "1 1 250px" }}>
                      <div className="flex items-center gap-xs mb-md">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--green-500)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span className="text-sm font-semibold" style={{ color: "var(--green-600)" }}>Рекомендации</span>
                      </div>
                      <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                        {((r.issues_and_recommendations as { recommendations: string[] }).recommendations).map((rec, i) => (
                          <li key={i} style={{ fontSize: ".86rem", color: "var(--gray-700)", marginBottom: ".3rem", lineHeight: 1.5 }}>
                            {rec}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="analysis-section">
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowJson(!showJson)}
                style={{ gap: ".35rem" }}
              >
                <svg
                  width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                  style={{ transform: showJson ? "rotate(90deg)" : "none", transition: "transform .15s" }}
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
                {showJson ? "Скрыть" : "Показать"} JSON
              </button>
              {showJson && (
                <pre style={{
                  background: "var(--gray-50)",
                  padding: ".75rem",
                  borderRadius: "var(--radius-sm)",
                  fontSize: ".75rem",
                  maxHeight: 300,
                  overflow: "auto",
                  marginTop: ".5rem",
                  color: "var(--gray-700)",
                  border: "1px solid var(--gray-200)",
                  animation: "fadeIn .2s ease",
                }}>
                  {JSON.stringify(r, null, 2)}
                </pre>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface SentimentData {
  sentiment: string;
  score: number;
  positive_aspects?: string[];
  negative_aspects?: string[];
}

interface ThemeEntry {
  theme: string;
  description: string;
  quotes?: string[];
}

function SentimentChart({ sentiment, stageColor }: { sentiment: Record<string, SentimentData>; stageColor: string }) {
  const SENTIMENT_COLORS: Record<string, string> = { positive: "#22c55e", neutral: "#f59e0b", negative: "#ef4444" };
  const ROLE_LABELS: Record<string, string> = {
    "ИНТЕРВЬЮЕР": "Интервьюер", "РЕСПОНДЕНТ": "Респондент",
    "interviewer": "Интервьюер", "respondent": "Респондент",
  };

  const entries = Object.entries(sentiment).filter(
    ([, v]) => v && typeof v === "object" && "sentiment" in v
  );
  if (entries.length === 0) return null;

  const barData = entries.map(([role, data]) => ({
    role: ROLE_LABELS[role] ?? role,
    positive: (data.positive_aspects?.length ?? 0),
    negative: (data.negative_aspects?.length ?? 0),
    score: typeof data.score === "number" ? data.score : 0,
    sentimentLabel: data.sentiment === "positive" ? "Позитивный" : data.sentiment === "negative" ? "Негативный" : "Нейтральный",
    sentimentColor: SENTIMENT_COLORS[data.sentiment] ?? SENTIMENT_COLORS.neutral,
  }));

  return (
    <div className="analysis-section">
      <div className="analysis-section-title">Анализ тональности</div>
      <div className="flex gap-lg" style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 200px" }}>
          {barData.map((d, i) => (
            <div key={i} style={{ marginBottom: ".75rem" }}>
              <div className="flex items-center gap-sm mb-sm">
                <span className="font-semibold text-sm">{d.role}</span>
                <span className="badge" style={{ background: d.sentimentColor + "18", color: d.sentimentColor }}>
                  {d.sentimentLabel}
                </span>
                {d.score !== 0 && (
                  <span className="text-xs text-gray">({d.score > 0 ? "+" : ""}{d.score.toFixed(1)})</span>
                )}
              </div>
              {(d.positive > 0 || d.negative > 0) && (<>
                <div style={{ display: "flex", gap: 4, height: 8, borderRadius: 4, overflow: "hidden", background: "var(--gray-100)" }}>
                  {d.positive > 0 && (
                    <div style={{ flex: d.positive, background: "#22c55e", borderRadius: 4, transition: "flex .3s" }} title={`${d.positive} позит.`} />
                  )}
                  {d.negative > 0 && (
                    <div style={{ flex: d.negative, background: "#ef4444", borderRadius: 4, transition: "flex .3s" }} title={`${d.negative} негат.`} />
                  )}
                </div>
                <div className="flex gap-md mt-sm" style={{ fontSize: ".78rem", color: "var(--gray-500)" }}>
                  <span style={{ color: "#16a34a" }}>{d.positive} позит.</span>
                  <span style={{ color: "#dc2626" }}>{d.negative} негат.</span>
                </div>
              </>)}
            </div>
          ))}
        </div>

        {barData.some((d) => d.positive > 0 || d.negative > 0) && (
          <div style={{ flex: "1 1 280px", height: 180 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData.filter((d) => d.positive > 0 || d.negative > 0)} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                <XAxis dataKey="role" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }}
                  formatter={(value, name) => [String(value), name === "positive" ? "Позитивные" : "Негативные"]}
                />
                <Bar dataKey="positive" name="positive" radius={[4, 4, 0, 0]} fill="#22c55e" />
                <Bar dataKey="negative" name="negative" radius={[4, 4, 0, 0]} fill="#ef4444" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {entries.map(([role, data]) => {
        const pos = data.positive_aspects ?? [];
        const neg = data.negative_aspects ?? [];
        if (pos.length === 0 && neg.length === 0) return null;
        return (
          <details key={role} style={{ marginTop: ".6rem" }}>
            <summary style={{ cursor: "pointer", fontSize: ".82rem", color: stageColor, fontWeight: 500 }}>
              {ROLE_LABELS[role] ?? role}: детали
            </summary>
            <div className="flex gap-lg mt-sm" style={{ flexWrap: "wrap" }}>
              {pos.length > 0 && (
                <div style={{ flex: "1 1 200px" }}>
                  <div className="text-xs font-semibold mb-sm" style={{ color: "#16a34a" }}>Положительное</div>
                  <ul style={{ margin: 0, paddingLeft: "1rem" }}>
                    {pos.map((p, i) => <li key={i} style={{ fontSize: ".82rem", color: "var(--gray-600)", marginBottom: 2 }}>{p}</li>)}
                  </ul>
                </div>
              )}
              {neg.length > 0 && (
                <div style={{ flex: "1 1 200px" }}>
                  <div className="text-xs font-semibold mb-sm" style={{ color: "#dc2626" }}>Отрицательное</div>
                  <ul style={{ margin: 0, paddingLeft: "1rem" }}>
                    {neg.map((n, i) => <li key={i} style={{ fontSize: ".82rem", color: "var(--gray-600)", marginBottom: 2 }}>{n}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function ThemeRadar({ themes, stageColor }: { themes: ThemeEntry[]; stageColor: string }) {
  if (themes.length < 3) return null; // radar needs at least 3 axes

  const radarData = themes.map((t) => ({
    theme: t.theme.length > 18 ? t.theme.slice(0, 16) + "..." : t.theme,
    fullTheme: t.theme,
    quotes: t.quotes?.length ?? 0,
    weight: (t.quotes?.length ?? 0) + 1, // at least 1
  }));

  return (
    <div style={{ width: "100%", height: 250, marginBottom: ".5rem" }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="70%">
          <PolarGrid stroke="#e5e7eb" />
          <PolarAngleAxis dataKey="theme" tick={{ fontSize: 11, fill: "#6b7280" }} />
          <PolarRadiusAxis tick={{ fontSize: 10 }} />
          <Tooltip
            contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }}
            formatter={(value) => [String(value), "Цитат"]}
            labelFormatter={(_label, payload) => {
              const item = (payload as unknown as ReadonlyArray<{ payload?: { fullTheme?: string } }>)?.[0]?.payload;
              return item?.fullTheme ?? String(_label);
            }}
          />
          <Radar dataKey="weight" stroke={stageColor} fill={stageColor} fillOpacity={0.25} strokeWidth={2} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}

function DeclarationViz({ data }: { data: Record<string, unknown> }) {
  const goals = Array.isArray(data.goals) ? data.goals as string[] : [];
  const competencies = Array.isArray(data.competencies) ? data.competencies as string[] : [];
  const compliance = Array.isArray(data.compliance_issues) ? data.compliance_issues as string[] : [];
  const recommendations = Array.isArray(data.recommendations) ? data.recommendations as string[] : [];
  const structureSummary = typeof data.structure_summary === "string" ? data.structure_summary : null;

  if (goals.length === 0 && competencies.length === 0) return null;

  const chartData = [
    { metric: "Кол-во", goals: goals.length, competencies: competencies.length, compliance: compliance.length, recommendations: recommendations.length },
  ];

  return (
    <div className="analysis-section">
      <div className="analysis-section-title">Анализ документа</div>
      <div className="flex gap-lg" style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 300px", height: 200 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} barGap={6}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontSize: 12 }} />
              <Bar dataKey="goals" name="Цели" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="competencies" name="Компетенции" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="compliance" name="Проблемы" fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Bar dataKey="recommendations" name="Рекомендации" fill="#22c55e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={{ flex: "1 1 240px", display: "flex", flexDirection: "column", gap: ".5rem" }}>
          {goals.length > 0 && (
            <div style={{ background: "var(--brand-50)", borderRadius: "var(--radius-sm)", padding: ".6rem .8rem" }}>
              <div className="text-xs font-bold" style={{ color: "var(--brand-700)", marginBottom: ".3rem" }}>Цели программы ({goals.length})</div>
              <ul style={{ margin: 0, paddingLeft: "1rem" }}>
                {goals.slice(0, 3).map((g, i) => <li key={i} style={{ fontSize: ".82rem", color: "var(--gray-700)", marginBottom: 2 }}>{g}</li>)}
                {goals.length > 3 && <li style={{ fontSize: ".78rem", color: "var(--gray-400)" }}>...ещё {goals.length - 3}</li>}
              </ul>
            </div>
          )}
          {competencies.length > 0 && (
            <div style={{ background: "var(--purple-50)", borderRadius: "var(--radius-sm)", padding: ".6rem .8rem" }}>
              <div className="text-xs font-bold" style={{ color: "var(--purple-600)", marginBottom: ".3rem" }}>Компетенции ({competencies.length})</div>
              <ul style={{ margin: 0, paddingLeft: "1rem" }}>
                {competencies.slice(0, 3).map((c, i) => <li key={i} style={{ fontSize: ".82rem", color: "var(--gray-700)", marginBottom: 2 }}>{c}</li>)}
                {competencies.length > 3 && <li style={{ fontSize: ".78rem", color: "var(--gray-400)" }}>...ещё {competencies.length - 3}</li>}
              </ul>
            </div>
          )}
        </div>
      </div>

      {structureSummary && (
        <div className="mt-md" style={{ background: "var(--gray-50)", borderRadius: "var(--radius-sm)", padding: ".6rem .8rem", borderLeft: "3px solid #0891b2" }}>
          <div className="text-xs font-bold mb-sm" style={{ color: "#0e7490" }}>Структура программы</div>
          <p style={{ margin: 0, fontSize: ".86rem", color: "var(--gray-700)", lineHeight: 1.6 }}>{structureSummary}</p>
        </div>
      )}

      {(compliance.length > 0 || recommendations.length > 0) && (
        <div className="flex gap-lg mt-md" style={{ flexWrap: "wrap" }}>
          {compliance.length > 0 && (
            <div style={{ flex: "1 1 250px" }}>
              <div className="flex items-center gap-xs mb-sm">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--red-500)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                </svg>
                <span className="text-sm font-semibold" style={{ color: "var(--red-600)" }}>Проблемы ({compliance.length})</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                {compliance.map((p, i) => (
                  <li key={i} style={{ fontSize: ".86rem", color: "var(--gray-700)", marginBottom: ".3rem", lineHeight: 1.5 }}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {recommendations.length > 0 && (
            <div style={{ flex: "1 1 250px" }}>
              <div className="flex items-center gap-xs mb-sm">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--green-500)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                <span className="text-sm font-semibold" style={{ color: "var(--green-600)" }}>Рекомендации ({recommendations.length})</span>
              </div>
              <ul style={{ margin: 0, paddingLeft: "1.2rem" }}>
                {recommendations.map((rec, i) => (
                  <li key={i} style={{ fontSize: ".86rem", color: "var(--gray-700)", marginBottom: ".3rem", lineHeight: 1.5 }}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function capitalizeFirst(s: string): string {
  return s
    .replace(/^(\d+\.\s*)([а-яёa-z])/u, (_, prefix, ch) => prefix + ch.toUpperCase())
    .replace(/^([а-яёa-z])/u, (ch) => ch.toUpperCase());
}

function renderMarkdown(text: string): string {
  const paragraphs = text.split(/\n{2,}/);
  return paragraphs
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return "";
      const lines = trimmed.split("\n").filter((l) => l.trim());

      if (lines.length === 1) {
        const boldMatch = trimmed.match(/^\*\*(.+?)\*\*:?$/);
        if (boldMatch) {
          const content = capitalizeFirst(boldMatch[1].replace(/:$/, ""));
          const isNumbered = /^\d+\./.test(content);
          return isNumbered
            ? `<div style="font-weight:700;font-size:.9rem;color:var(--gray-900);margin:1rem 0 .25rem;border-left:3px solid var(--gray-300);padding-left:.5rem">${content}</div>`
            : `<div style="font-weight:700;font-size:.93rem;color:var(--gray-800);margin:.5rem 0 .4rem">${content}</div>`;
        }
      }

      if (lines.every((l) => /^[*\-] /.test(l.trim()))) {
        const items = lines
          .map((l) => `<li style="margin-bottom:.3rem">${applyInline(l.replace(/^[*\-] /, "").trim())}</li>`)
          .join("");
        return `<ul style="margin:.3rem 0 .6rem;padding-left:1.3rem;line-height:1.65">${items}</ul>`;
      }

      const content = lines.map((l) => applyInline(l)).join("<br/>");
      return `<p style="margin:.4rem 0;line-height:1.75">${content}</p>`;
    })
    .join("");
}

function applyInline(text: string): string {
  return text
    .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>");
}

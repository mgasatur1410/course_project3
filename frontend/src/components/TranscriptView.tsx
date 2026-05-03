import { useState, useEffect } from "react";
import type { Interview } from "../api/interviews";
import { getTaskStatus } from "../api/interviews";

interface Props {
  interview: Interview;
  projectId: number;
}

const STEP_INFO: Record<string, { label: string; icon: string; pct: number }> = {
  whisper:  { label: "Распознавание речи (Whisper)", icon: "1", pct: 30 },
  gpt:      { label: "GPT обработка чанков",        icon: "2", pct: 70 },
  saving:   { label: "Сохранение результатов",       icon: "3", pct: 95 },
  done:     { label: "Готово",                       icon: "4", pct: 100 },
};

function TranscriptionProgress({ taskId }: { taskId?: string }) {
  const [step, setStep] = useState<string>("");
  const [detail, setDetail] = useState<string>("");

  useEffect(() => {
    if (!taskId) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const data = await getTaskStatus(taskId);
        if (!cancelled) {
          setStep(data.step ?? "");
          setDetail(data.detail ?? "");
        }
      } catch { /* ignore */ }
    };
    poll();
    const interval = setInterval(poll, 3000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [taskId]);

  const info = STEP_INFO[step] ?? null;
  const pct = info?.pct ?? 15;

  const steps = [
    { key: "whisper", label: "Whisper" },
    { key: "gpt", label: "GPT" },
    { key: "saving", label: "Сохранение" },
  ];

  return (
    <div className="card" style={{ animation: "fadeIn .3s ease" }}>
      <div className="flex items-center gap-md mb-md">
        <div className="spinner spinner-md" />
        <div>
          <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>Транскрипция...</h3>
          <p className="text-sm text-gray" style={{ margin: ".2rem 0 0" }}>
            {detail || "Обработка аудио. Обновится автоматически."}
          </p>
        </div>
      </div>

      {/* Step indicators */}
      <div className="flex items-center gap-sm" style={{ marginBottom: ".75rem" }}>
        {steps.map((s, i) => {
          const stepIdx = steps.findIndex((x) => x.key === step);
          const isDone = stepIdx > i || step === "done";
          const isCurrent = s.key === step;
          return (
            <div key={s.key} className="flex items-center gap-xs" style={{ flex: 1 }}>
              <div style={{
                width: 22, height: 22, borderRadius: "50%", fontSize: ".7rem", fontWeight: 700,
                display: "flex", alignItems: "center", justifyContent: "center",
                background: isDone ? "var(--green-500)" : isCurrent ? "var(--brand-500)" : "var(--gray-200)",
                color: isDone || isCurrent ? "#fff" : "var(--gray-400)",
                transition: "all .3s",
              }}>
                {isDone ? "\u2713" : i + 1}
              </div>
              <span style={{
                fontSize: ".75rem", fontWeight: isCurrent ? 600 : 400,
                color: isCurrent ? "var(--brand-600)" : isDone ? "var(--green-600)" : "var(--gray-400)",
              }}>
                {s.label}
              </span>
              {i < steps.length - 1 && (
                <div style={{
                  flex: 1, height: 2, marginLeft: 4,
                  background: isDone ? "var(--green-500)" : "var(--gray-200)",
                  transition: "background .3s",
                }} />
              )}
            </div>
          );
        })}
      </div>

      {/* Progress bar */}
      <div style={{
        height: 6,
        borderRadius: 3,
        background: "var(--gray-100)",
        overflow: "hidden",
      }}>
        <div style={{
          height: "100%",
          width: `${pct}%`,
          borderRadius: 3,
          background: "linear-gradient(90deg, var(--brand-400), var(--brand-600))",
          transition: "width .8s cubic-bezier(.4,0,.2,1)",
        }} />
      </div>
    </div>
  );
}

export default function TranscriptView({ interview }: Props) {
  const segments = interview.transcript_segments;

  if (interview.status === "transcribing") {
    return <TranscriptionProgress taskId={interview.celery_task_id} />;
  }

  if (interview.status === "error") {
    return (
      <div className="card" style={{ borderColor: "var(--red-500)", animation: "fadeIn .3s ease" }}>
        <div className="flex items-center gap-sm mb-md">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--red-500)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--red-600)" }}>
            Ошибка транскрипции
          </h3>
        </div>
        <p className="text-sm" style={{ color: "var(--red-600)", margin: 0 }}>{interview.error_message}</p>
      </div>
    );
  }

  if (!segments || segments.length === 0) {
    return (
      <div className="card">
        <div className="empty-state" style={{ padding: "2rem 1rem" }}>
          <div className="empty-title">Транскрипт недоступен</div>
          <div className="empty-desc">Дождитесь завершения транскрипции</div>
        </div>
      </div>
    );
  }

  const speakers = Array.from(new Set(segments.map((s) => s.speaker)));

  const speakerMeta = (sp: string): { label: string; type: "interviewer" | "respondent" } => {
    const lower = sp.toLowerCase();
    if (lower === "interviewer" || lower.includes("интервьюер")) {
      return { label: "Интервьюер", type: "interviewer" };
    }
    return { label: "Респондент", type: "respondent" };
  };

  function downloadTranscript() {
    if (!interview.transcript_text) return;
    const blob = new Blob([interview.transcript_text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const baseName = interview.original_filename.replace(/\.[^.]+$/, "");
    a.href = url;
    a.download = `transcript_${baseName}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="card" style={{ animation: "fadeIn .3s ease", padding: 0, overflow: "hidden" }}>
      {/* Header */}
      <div style={{ padding: "1rem 1.25rem", borderBottom: "1px solid var(--gray-100)" }}>
        <div className="flex items-center justify-between">
          <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>Транскрипт диалога</h3>
          <button className="btn btn-ghost btn-sm" onClick={downloadTranscript}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Скачать .txt
          </button>
        </div>
        <div className="flex items-center gap-md mt-sm">
          <span className="text-xs text-gray">{interview.original_filename}</span>
          <span className="badge badge-gray">{segments.length} реплик</span>
          <span className="badge badge-gray">{speakers.length} спикер(а)</span>
        </div>

        {/* Speaker legend */}
        <div className="flex gap-sm mt-sm flex-wrap">
          {speakers.map((sp) => {
            const meta = speakerMeta(sp);
            return (
              <span
                key={sp}
                className={`badge ${meta.type === "interviewer" ? "badge-blue" : "badge-gray"}`}
              >
                <span style={{
                  width: 8, height: 8, borderRadius: "50%",
                  background: meta.type === "interviewer" ? "var(--brand-500)" : "var(--gray-400)",
                  flexShrink: 0,
                }} />
                {meta.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Chat bubbles */}
      <div className="chat-transcript" style={{ padding: "1rem 1.25rem" }}>
        {segments.map((seg, idx) => {
          const meta = speakerMeta(seg.speaker);
          return (
            <div
              key={idx}
              className={`chat-bubble ${meta.type}`}
              style={{ animationDelay: `${Math.min(idx * 0.02, 0.5)}s` }}
            >
              <div className="bubble-speaker">{meta.label}</div>
              <div>{seg.text}</div>
              {(seg.start > 0 || seg.end > 0) && (
                <div className="bubble-time">
                  {formatTime(seg.start)} – {formatTime(seg.end)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

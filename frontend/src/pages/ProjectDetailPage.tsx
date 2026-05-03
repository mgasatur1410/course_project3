import React, { useState, useCallback, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getProject } from "../api/projects";
import { getInterviews, uploadInterview, uploadTranscript, uploadTranscriptFile, deleteInterview } from "../api/interviews";
import { getDocuments, uploadDocument, deleteDocument } from "../api/documents";
import { getAnalysisResults, getAvailableSources, triggerAnalysis, deleteAnalysisResult } from "../api/analysis";
import type { AnalysisStage } from "../api/analysis";
import { downloadReport } from "../api/reports";
import TranscriptView from "../components/TranscriptView";
import AnalysisCard from "../components/AnalysisCard";

type Tab = "interviews" | "documents" | "analysis";

const TAB_META: Record<Tab, { label: string; icon: React.ReactNode }> = {
  interviews: {
    label: "Интервью",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
        <path d="M19 10v2a7 7 0 01-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
      </svg>
    ),
  },
  documents: {
    label: "Документы",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" />
      </svg>
    ),
  },
  analysis: {
    label: "Анализ",
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    ),
  },
};

const STAGE_LABEL: Record<AnalysisStage, string> = {
  declaration: "Декларация",
  view: "Взгляд",
  reality: "Реальность",
  conclusion: "Заключение",
};

const STAGE_ICON: Record<AnalysisStage, string> = {
  declaration: "D",
  view: "V",
  reality: "R",
  conclusion: "C",
};

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const qc = useQueryClient();

  const [tab, setTab] = useState<Tab>("interviews");
  const [selectedInterviewId, setSelectedInterviewId] = useState<number | null>(null);

  const [transcriptModal, setTranscriptModal] = useState<{ open: boolean; type: "teacher" | "student" }>({ open: false, type: "teacher" });
  const [transcriptText, setTranscriptText] = useState("");
  const [conclusionModal, setConclusionModal] = useState(false);
  const [selectedSourceIds, setSelectedSourceIds] = useState<number[]>([]);
  const [stageModal, setStageModal] = useState<{ open: boolean; stage: "declaration" | "view" | "reality" | null; selectedId: number | null }>({ open: false, stage: null, selectedId: null });

  const { data: project } = useQuery({ queryKey: ["project", projectId], queryFn: () => getProject(projectId) });
  const { data: interviews = [] } = useQuery({
    queryKey: ["interviews", projectId],
    queryFn: () => getInterviews(projectId),
    refetchInterval: (query) => {
      const data = query.state.data ?? [];
      return data.some((i) => ["uploaded", "transcribing", "analyzing"].includes(i.status)) ? 3000 : false;
    },
  });
  const { data: documents = [] } = useQuery({
    queryKey: ["documents", projectId],
    queryFn: () => getDocuments(projectId),
    refetchInterval: (query) => {
      const data = query.state.data ?? [];
      return data.some((d) => ["uploaded", "parsing", "analyzing"].includes(d.status)) ? 3000 : false;
    },
  });
  const { data: analysisResults = [] } = useQuery({ queryKey: ["analysis", projectId], queryFn: () => getAnalysisResults(projectId), refetchInterval: 5000 });
  const { data: availableSources = [], refetch: refetchSources } = useQuery({ queryKey: ["available-sources", projectId], queryFn: () => getAvailableSources(projectId), enabled: false });

  const uploadInterviewMut = useMutation({
    mutationFn: ({ file, interviewType }: { file: File; interviewType: "teacher" | "student" }) =>
      uploadInterview(projectId, file, interviewType),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["interviews", projectId] }),
  });

  const uploadTranscriptMut = useMutation({
    mutationFn: ({ interviewType, text }: { interviewType: "teacher" | "student"; text: string }) =>
      uploadTranscript(projectId, interviewType, text),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["interviews", projectId] });
      setTranscriptModal({ open: false, type: "teacher" });
      setTranscriptText("");
    },
  });

  const uploadTranscriptFileMut = useMutation({
    mutationFn: ({ interviewType, file }: { interviewType: "teacher" | "student"; file: File }) =>
      uploadTranscriptFile(projectId, interviewType, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["interviews", projectId] });
      setTranscriptModal({ open: false, type: "teacher" });
    },
  });

  const uploadDocMut = useMutation({
    mutationFn: (file: File) => uploadDocument(projectId, file),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["documents", projectId] }),
  });

  const triggerMut = useMutation({
    mutationFn: triggerAnalysis.bind(null, projectId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["analysis", projectId] }),
  });

  const deleteAnalysisMut = useMutation({
    mutationFn: (resultId: number) => deleteAnalysisResult(projectId, resultId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["analysis", projectId] });
      qc.invalidateQueries({ queryKey: ["project", projectId] });
    },
  });

  if (!project) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "60vh" }}>
        <div className="spinner spinner-lg" />
      </div>
    );
  }

  const selectedInterview = interviews.find((i) => i.id === selectedInterviewId) ?? null;

  return (
    <div>
      <div style={{ padding: "1.5rem 2rem 1rem", background: "#fff", borderBottom: "1px solid var(--gray-200)" }}>
        <Link to="/" className="flex items-center gap-xs text-sm" style={{ color: "var(--gray-400)", textDecoration: "none", marginBottom: ".5rem" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
          Все проекты
        </Link>
        <div className="flex items-center justify-between">
          <div>
            <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800, letterSpacing: "-.02em", color: "var(--gray-900)" }}>
              {project.name}
            </h1>
            {project.description && (
              <p style={{ margin: ".25rem 0 0", color: "var(--gray-500)", fontSize: ".9rem" }}>{project.description}</p>
            )}
          </div>
          <span className={`badge ${project.status === "done" ? "badge-green" : project.status === "in_progress" ? "badge-blue" : "badge-gray"}`} style={{ fontSize: ".8rem", padding: ".3rem .8rem" }}>
            {project.status === "new" ? "Новый" : project.status === "in_progress" ? "В работе" : "Завершён"}
          </span>
        </div>
      </div>

      <div style={{ padding: "1.5rem 2rem 3rem", maxWidth: 1100, margin: "0 auto" }}>
        <StageProgress results={analysisResults} />

        <div className="tabs">
          {(["interviews", "documents", "analysis"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`tab ${tab === t ? "active" : ""}`}
            >
              <span className="flex items-center justify-center gap-xs">
                {TAB_META[t].icon}
                {TAB_META[t].label}
                {t === "interviews" && interviews.length > 0 && (
                  <span style={{ background: "var(--gray-200)", borderRadius: "var(--radius-full)", padding: "0 6px", fontSize: ".72rem", fontWeight: 700, color: "var(--gray-600)" }}>
                    {interviews.length}
                  </span>
                )}
                {t === "documents" && documents.length > 0 && (
                  <span style={{ background: "var(--gray-200)", borderRadius: "var(--radius-full)", padding: "0 6px", fontSize: ".72rem", fontWeight: 700, color: "var(--gray-600)" }}>
                    {documents.length}
                  </span>
                )}
                {t === "analysis" && analysisResults.length > 0 && (
                  <span style={{ background: "var(--gray-200)", borderRadius: "var(--radius-full)", padding: "0 6px", fontSize: ".72rem", fontWeight: 700, color: "var(--gray-600)" }}>
                    {analysisResults.length}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>

        {tab === "interviews" && (
          <div style={{ animation: "fadeIn .3s ease" }}>
            <div className="flex gap-lg mb-lg" style={{ flexWrap: "wrap" }}>
              <DropZone
                title="Преподаватель"
                hint="Аудио/видео интервью преподавателя"
                accept="audio/*,video/*"
                loading={uploadInterviewMut.isPending}
                onFile={(file) => uploadInterviewMut.mutate({ file, interviewType: "teacher" })}
                onPasteClick={() => { setTranscriptModal({ open: true, type: "teacher" }); setTranscriptText(""); }}
                color="var(--brand-500)"
              />
              <DropZone
                title="Студент"
                hint="Аудио/видео интервью студента"
                accept="audio/*,video/*"
                loading={uploadInterviewMut.isPending}
                onFile={(file) => uploadInterviewMut.mutate({ file, interviewType: "student" })}
                onPasteClick={() => { setTranscriptModal({ open: true, type: "student" }); setTranscriptText(""); }}
                color="var(--teal-600)"
              />
            </div>

            <div className="flex gap-lg" style={{ flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                {interviews.length === 0 && (
                  <div className="empty-state">
                    <div className="empty-icon">
                      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--gray-300)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                        <path d="M19 10v2a7 7 0 01-14 0v-2" />
                      </svg>
                    </div>
                    <div className="empty-title">Нет интервью</div>
                    <div className="empty-desc">Загрузите аудио/видео или вставьте транскрипт</div>
                  </div>
                )}
                <div className="flex-col gap-sm">
                  {interviews.map((i, idx) => (
                    <div
                      key={i.id}
                      className={`card card-interactive ${selectedInterviewId === i.id ? "selected" : ""}`}
                      onClick={() => setSelectedInterviewId(i.id === selectedInterviewId ? null : i.id)}
                      style={{ animation: `slideInLeft .25s ease ${idx * .04}s both`, padding: ".85rem 1rem" }}
                    >
                      <div className="flex items-center justify-between">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="flex items-center gap-sm">
                            <span className="font-semibold text-sm truncate">{i.original_filename}</span>
                            <StatusBadge status={i.status} />
                          </div>
                          <div className="text-xs text-gray mt-sm">
                            {i.interview_type === "teacher" ? "Преподаватель" : "Студент"}
                            {i.transcript_segments && ` \u00b7 ${i.transcript_segments.length} реплик`}
                          </div>
                          {i.error_message && (
                            <div className="text-xs mt-sm" style={{ color: "var(--red-600)" }}>{i.error_message}</div>
                          )}
                        </div>
                        <button
                          className="btn-icon-ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteInterview(projectId, i.id).then(() =>
                              qc.invalidateQueries({ queryKey: ["interviews", projectId] })
                            );
                          }}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {selectedInterview && (
                <div style={{ flex: "2 1 440px", minWidth: 0, animation: "fadeIn .25s ease" }}>
                  <TranscriptView interview={selectedInterview} projectId={projectId} />
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "documents" && (
          <div style={{ animation: "fadeIn .3s ease" }}>
            <DropZone
              title="Загрузить документ"
              hint="Word, PDF, PowerPoint, Excel"
              accept=".docx,.doc,.pdf,.pptx,.ppt,.xlsx,.xls"
              loading={uploadDocMut.isPending}
              onFile={(file) => uploadDocMut.mutate(file)}
              color="var(--amber-600)"
              fullWidth
            />
            <div className="flex-col gap-sm mt-lg">
              {documents.map((d, idx) => (
                <div key={d.id} className="card" style={{ animation: `fadeIn .25s ease ${idx * .04}s both`, padding: ".85rem 1rem" }}>
                  <div className="flex items-center justify-between">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="flex items-center gap-sm">
                        <DocTypeIcon type={d.document_type} />
                        <span className="font-semibold text-sm truncate">{d.original_filename}</span>
                        <StatusBadge status={d.status} />
                      </div>
                      {d.error_message && <div className="text-xs mt-sm" style={{ color: "var(--red-600)" }}>{d.error_message}</div>}
                    </div>
                    <button
                      className="btn-icon-ghost"
                      onClick={() => deleteDocument(projectId, d.id).then(() => qc.invalidateQueries({ queryKey: ["documents", projectId] }))}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  </div>
                  {d.extracted_text && (
                    <details style={{ marginTop: ".5rem" }}>
                      <summary style={{ cursor: "pointer", fontSize: ".82rem", color: "var(--brand-600)", fontWeight: 500 }}>
                        Показать извлечённый текст
                      </summary>
                      <pre style={{ whiteSpace: "pre-wrap", fontSize: ".8rem", background: "var(--gray-50)", padding: ".75rem", borderRadius: "var(--radius-sm)", maxHeight: 280, overflow: "auto", marginTop: ".4rem", color: "var(--gray-700)" }}>
                        {d.extracted_text}
                      </pre>
                    </details>
                  )}
                </div>
              ))}
              {documents.length === 0 && (
                <div className="empty-state">
                  <div className="empty-icon">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--gray-300)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <div className="empty-title">Нет документов</div>
                  <div className="empty-desc">Загрузите документ образовательной программы</div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "analysis" && (
          <div style={{ animation: "fadeIn .3s ease" }}>
            <div className="card mb-lg" style={{ padding: "1rem 1.25rem" }}>
              <div className="text-xs font-bold text-gray mb-md" style={{ textTransform: "uppercase", letterSpacing: ".04em" }}>
                Запуск этапов анализа
              </div>
              <div className="flex gap-sm flex-wrap">
                {(["declaration", "view", "reality"] as const).map((stage) => (
                  <button
                    key={stage}
                    className="btn btn-primary btn-sm"
                    onClick={() => setStageModal({ open: true, stage, selectedId: null })}
                    disabled={triggerMut.isPending}
                  >
                    <span style={{ width: 18, height: 18, borderRadius: "var(--radius-full)", background: "rgba(255,255,255,.2)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: ".7rem", fontWeight: 800 }}>
                      {STAGE_ICON[stage]}
                    </span>
                    {STAGE_LABEL[stage]}
                  </button>
                ))}
                <button
                  className="btn btn-purple btn-sm"
                  onClick={async () => { await refetchSources(); setSelectedSourceIds([]); setConclusionModal(true); }}
                  disabled={triggerMut.isPending}
                >
                  <span style={{ width: 18, height: 18, borderRadius: "var(--radius-full)", background: "rgba(255,255,255,.2)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: ".7rem", fontWeight: 800 }}>
                    C
                  </span>
                  {STAGE_LABEL.conclusion}
                </button>
                <div style={{ marginLeft: "auto" }}>
                  {(() => {
                    const conclusionDone = analysisResults.some(
                      (r) => r.stage === "conclusion" && r.conclusion_text
                    );
                    return (
                      <button
                        className="btn btn-sm"
                        onClick={() => conclusionDone && downloadReport(projectId, "docx")}
                        title={conclusionDone ? "Скачать полный отчёт DOCX" : "Сформируйте заключение для скачивания отчёта"}
                        style={{
                          background: conclusionDone ? "var(--red-600, #dc2626)" : "var(--red-200, #fecaca)",
                          color: conclusionDone ? "#fff" : "var(--red-400, #f87171)",
                          border: "none",
                          cursor: conclusionDone ? "pointer" : "not-allowed",
                          transition: "background .3s, color .3s",
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        Скачать отчёт
                      </button>
                    );
                  })()}
                </div>
              </div>
            </div>

            <div className="flex-col gap-md">
              {analysisResults.map((r) => (
                <AnalysisCard key={r.id} result={r} projectId={projectId} onDelete={(id) => deleteAnalysisMut.mutate(id)} />
              ))}
              {analysisResults.length === 0 && (
                <div className="empty-state">
                  <div className="empty-icon">
                    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--gray-300)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" />
                    </svg>
                  </div>
                  <div className="empty-title">Нет результатов анализа</div>
                  <div className="empty-desc">Запустите один из этапов анализа выше</div>
                </div>
              )}
            </div>
          </div>
        )}

        {stageModal.open && stageModal.stage && (() => {
          const isDeclaration = stageModal.stage === "declaration";
          const isView = stageModal.stage === "view";
          const items = isDeclaration
            ? documents.filter((d) => ["parsed", "done"].includes(d.status))
            : interviews.filter((i) => isView ? i.interview_type === "teacher" : i.interview_type === "student").filter((i) => ["transcribed", "done"].includes(i.status));
          return (
            <Modal onClose={() => setStageModal({ open: false, stage: null, selectedId: null })}>
              <h3 className="modal-title">{STAGE_LABEL[stageModal.stage]}</h3>
              <p className="modal-desc">Выберите {isDeclaration ? "документ" : "интервью"} для анализа</p>
              {items.length === 0 ? (
                <p className="text-sm text-gray">
                  {isDeclaration ? "Нет обработанных документов. Загрузите документ и дождитесь парсинга." : `Нет транскрибированных интервью (${isView ? "преподаватель" : "студент"}).`}
                </p>
              ) : (
                <div className="flex-col gap-sm" style={{ maxHeight: 340, overflowY: "auto" }}>
                  {items.map((item) => {
                    const isSelected = stageModal.selectedId === item.id;
                    return (
                      <label key={item.id} className={`card card-interactive ${isSelected ? "selected" : ""}`} style={{ padding: ".6rem .8rem", margin: 0 }}>
                        <div className="flex items-center gap-sm">
                          <input type="radio" name="stage-file" checked={isSelected} onChange={() => setStageModal((prev) => ({ ...prev, selectedId: item.id }))} style={{ accentColor: "var(--brand-500)" }} />
                          <div>
                            <div className="font-semibold text-sm">{item.original_filename}</div>
                            <div className="text-xs text-gray">
                              {isDeclaration ? (item as { document_type: string }).document_type?.toUpperCase() : (item as { interview_type: string }).interview_type === "teacher" ? "Преподаватель" : "Студент"} &middot; #{item.id}
                            </div>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setStageModal({ open: false, stage: null, selectedId: null })}>Отмена</button>
                <button
                  className="btn btn-primary"
                  disabled={stageModal.selectedId === null || triggerMut.isPending}
                  onClick={() => {
                    if (stageModal.selectedId === null || !stageModal.stage) return;
                    triggerMut.mutate({
                      stage: stageModal.stage,
                      interview_id: stageModal.stage !== "declaration" ? stageModal.selectedId : undefined,
                      document_id: stageModal.stage === "declaration" ? stageModal.selectedId : undefined,
                    });
                    setStageModal({ open: false, stage: null, selectedId: null });
                  }}
                >
                  {triggerMut.isPending ? "Запуск..." : "Запустить анализ"}
                </button>
              </div>
            </Modal>
          );
        })()}

        {transcriptModal.open && (
          <Modal onClose={() => setTranscriptModal({ open: false, type: "teacher" })}>
            <h3 className="modal-title">
              Транскрипт — {transcriptModal.type === "teacher" ? "преподаватель" : "студент"}
            </h3>

            <div style={{ display: "flex", alignItems: "center", gap: ".75rem", marginBottom: ".75rem", padding: ".75rem", background: "var(--gray-50)", borderRadius: "var(--radius-md)", border: "1px solid var(--gray-200)" }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--gray-400)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/>
              </svg>
              <span className="text-sm" style={{ color: "var(--gray-600)", flex: 1 }}>Загрузить из файла <span style={{ color: "var(--gray-400)" }}>(DOCX или TXT)</span></span>
              <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", margin: 0 }}>
                {uploadTranscriptFileMut.isPending ? "Загрузка..." : "Выбрать файл"}
                <input
                  type="file"
                  accept=".docx,.txt"
                  style={{ display: "none" }}
                  disabled={uploadTranscriptFileMut.isPending}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadTranscriptFileMut.mutate({ interviewType: transcriptModal.type, file: f });
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <p className="modal-desc" style={{ marginTop: 0 }}>
              Или вставьте текст вручную. Формат: <code style={{ background: "var(--gray-100)", padding: "1px 5px", borderRadius: 4, fontSize: ".8rem" }}>[SPEAKER_00]: текст</code>
            </p>
            <textarea
              className="input"
              value={transcriptText}
              onChange={(e) => setTranscriptText(e.target.value)}
              rows={12}
              placeholder={"[SPEAKER_00]: Расскажите о программе...\n[SPEAKER_01]: Программа включает..."}
              style={{ fontFamily: "var(--font-mono)", fontSize: ".82rem" }}
            />
            {(uploadTranscriptMut.isError || uploadTranscriptFileMut.isError) && (
              <p className="text-xs mt-sm" style={{ color: "var(--red-600)" }}>Ошибка при сохранении транскрипта</p>
            )}
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setTranscriptModal({ open: false, type: "teacher" })}>Отмена</button>
              <button
                className="btn btn-success"
                disabled={!transcriptText.trim() || uploadTranscriptMut.isPending}
                onClick={() => uploadTranscriptMut.mutate({ interviewType: transcriptModal.type, text: transcriptText })}
              >
                {uploadTranscriptMut.isPending ? "Сохранение..." : "Сохранить текст"}
              </button>
            </div>
          </Modal>
        )}

        {conclusionModal && (
          <Modal onClose={() => setConclusionModal(false)}>
            <h3 className="modal-title">Итоговое заключение</h3>
            <p className="modal-desc">Выберите результаты для формирования заключения. Если ничего не выбрать — используются все.</p>
            {availableSources.length === 0 ? (
              <p className="text-sm text-gray">Нет готовых результатов. Сначала запустите этапы анализа.</p>
            ) : (
              <div className="flex-col gap-sm" style={{ maxHeight: 340, overflowY: "auto" }}>
                {availableSources.map((src) => {
                  const checked = selectedSourceIds.includes(src.id);
                  return (
                    <label key={src.id} className={`card card-interactive ${checked ? "selected" : ""}`} style={{ padding: ".6rem .8rem", margin: 0 }}>
                      <div className="flex items-center gap-sm" style={{ alignItems: "flex-start" }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setSelectedSourceIds((prev) => e.target.checked ? [...prev, src.id] : prev.filter((x) => x !== src.id))}
                          style={{ marginTop: 3, accentColor: "var(--purple-600)" }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div className="flex items-center gap-xs">
                            <span className="font-semibold text-sm">{STAGE_LABEL[src.stage]}</span>
                            <span className="text-xs text-gray">#{src.id} — {new Date(src.created_at).toLocaleString("ru")}</span>
                          </div>
                          {src.conclusion_text && (
                            <div className="text-xs text-gray mt-sm" style={{ overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                              {src.conclusion_text}
                            </div>
                          )}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setConclusionModal(false)}>Отмена</button>
              <button
                className="btn btn-purple"
                disabled={triggerMut.isPending}
                onClick={() => {
                  triggerMut.mutate({
                    stage: "conclusion",
                    source_result_ids: selectedSourceIds.length > 0 ? selectedSourceIds : undefined,
                  });
                  setConclusionModal(false);
                }}
              >
                {triggerMut.isPending ? "Запуск..." : "Сформировать заключение"}
              </button>
            </div>
          </Modal>
        )}
      </div>
    </div>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function DropZone({
  title, hint, accept, loading, onFile, onPasteClick, color, fullWidth,
}: {
  title: string; hint: string; accept: string; loading: boolean;
  onFile: (f: File) => void; onPasteClick?: () => void; color: string; fullWidth?: boolean;
}) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  }, [onFile]);

  return (
    <div style={{ flex: fullWidth ? "1 1 100%" : "1 1 0", minWidth: fullWidth ? undefined : 220 }}>
      <div
        className={`upload-zone ${dragOver ? "drag-over" : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        style={{ opacity: loading ? .6 : 1, cursor: loading ? "wait" : "pointer" }}
      >
        {loading ? (
          <div className="spinner spinner-md" style={{ margin: "0 auto .5rem", borderTopColor: color }} />
        ) : (
          <svg className="upload-icon" viewBox="0 0 24 24" fill="none" stroke={dragOver ? color : "currentColor"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ width: 36, height: 36, margin: "0 auto .5rem", display: "block" }}>
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        )}
        <div className="upload-title" style={{ color }}>{title}</div>
        <div className="upload-hint">{loading ? "Загрузка..." : hint}</div>
        <div className="upload-hint" style={{ marginTop: 4 }}>Перетащите файл или нажмите</div>
        <input ref={inputRef} type="file" accept={accept} style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </div>
      {onPasteClick && (
        <button className="btn btn-ghost btn-sm w-full mt-sm" onClick={onPasteClick}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" />
            <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
          </svg>
          Вставить готовый транскрипт
        </button>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { cls: string; label: string; processing?: boolean }> = {
    uploaded:     { cls: "badge-gray",   label: "Загружен" },
    transcribing: { cls: "badge-amber",  label: "Транскрипция...", processing: true },
    parsing:      { cls: "badge-amber",  label: "Парсинг...", processing: true },
    transcribed:  { cls: "badge-blue",   label: "Расшифрован" },
    parsed:       { cls: "badge-blue",   label: "Обработан" },
    analyzing:    { cls: "badge-purple", label: "Анализ...", processing: true },
    done:         { cls: "badge-green",  label: "Готово" },
    error:        { cls: "badge-red",    label: "Ошибка" },
  };
  const m = map[status] ?? { cls: "badge-gray", label: status };
  return (
    <span className={`badge ${m.cls}`}>
      {m.processing && <span className="status-dot processing" style={{ background: "currentColor", width: 6, height: 6 }} />}
      {m.label}
    </span>
  );
}

function DocTypeIcon({ type }: { type: string }) {
  const colors: Record<string, string> = { word: "#2563eb", pdf: "#dc2626", pptx: "#d97706", excel: "#16a34a", other: "#6b7280" };
  const labels: Record<string, string> = { word: "W", pdf: "P", pptx: "S", excel: "X", other: "?" };
  return (
    <span style={{
      width: 24, height: 24, borderRadius: "var(--radius-sm)",
      background: (colors[type] ?? colors.other) + "18",
      color: colors[type] ?? colors.other,
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      fontSize: ".7rem", fontWeight: 800, flexShrink: 0,
    }}>
      {labels[type] ?? labels.other}
    </span>
  );
}

const PROGRESS_STAGES: { key: AnalysisStage; label: string }[] = [
  { key: "declaration", label: "Декларация" },
  { key: "view", label: "Взгляд" },
  { key: "reality", label: "Реальность" },
  { key: "conclusion", label: "Заключение" },
];

function StageProgress({ results }: { results: import("../api/analysis").AnalysisResult[] }) {
  const doneSet = new Set(results.filter((r) => r.conclusion_text || r.result_json).map((r) => r.stage));
  const currentIdx = PROGRESS_STAGES.findIndex((s) => !doneSet.has(s.key));

  return (
    <div className="stepper">
      {PROGRESS_STAGES.map((s, i) => {
        const isDone = doneSet.has(s.key);
        const isCurrent = i === currentIdx;
        const circleClass = isDone ? "done" : isCurrent ? "current" : "pending";
        const labelColor = isDone ? "var(--green-600)" : isCurrent ? "var(--brand-600)" : "var(--gray-400)";

        return (
          <React.Fragment key={s.key}>
            <div className="stepper-step">
              <div className={`stepper-circle ${circleClass}`}>
                {isDone ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  i + 1
                )}
              </div>
              <span className="stepper-label" style={{ color: labelColor, fontWeight: isCurrent ? 700 : 500 }}>
                {s.label}
              </span>
            </div>
            {i < PROGRESS_STAGES.length - 1 && (
              <div className={`stepper-line ${isDone ? "done" : ""}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

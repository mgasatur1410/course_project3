import { api } from "./client";

export type AnalysisStage = "declaration" | "view" | "reality" | "conclusion";

export interface AnalysisResult {
  id: number;
  project_id: number;
  stage: AnalysisStage;
  interview_id?: number;
  document_id?: number;
  celery_task_id?: string;
  result_json?: Record<string, unknown>;
  conclusion_text?: string;
  source_result_ids?: number[];
  created_at: string;
}

export const getAnalysisResults = (projectId: number) =>
  api.get<AnalysisResult[]>(`/projects/${projectId}/analysis/`).then((r) => r.data);

export const getAvailableSources = (projectId: number) =>
  api.get<AnalysisResult[]>(`/projects/${projectId}/analysis/available-sources`).then((r) => r.data);

export const triggerAnalysis = (
  projectId: number,
  data: { stage: AnalysisStage; interview_id?: number; document_id?: number; source_result_ids?: number[] }
) => api.post<AnalysisResult>(`/projects/${projectId}/analysis/`, data).then((r) => r.data);

export const deleteAnalysisResult = (projectId: number, resultId: number) =>
  api.delete(`/projects/${projectId}/analysis/${resultId}`);

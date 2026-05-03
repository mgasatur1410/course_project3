import { api } from "./client";

export interface Document {
  id: number;
  project_id: number;
  document_type: "word" | "pdf" | "pptx" | "excel" | "other";
  original_filename: string;
  status: "uploaded" | "parsing" | "parsed" | "analyzing" | "done" | "error";
  celery_task_id?: string;
  error_message?: string;
  extracted_text?: string;
  created_at: string;
  updated_at: string;
}

export const getDocuments = (projectId: number) =>
  api.get<Document[]>(`/projects/${projectId}/documents/`).then((r) => r.data);

export const uploadDocument = (projectId: number, file: File) => {
  const form = new FormData();
  form.append("file", file);
  return api
    .post<Document>(`/projects/${projectId}/documents/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 60000,
    })
    .then((r) => r.data);
};

export const deleteDocument = (projectId: number, documentId: number) =>
  api.delete(`/projects/${projectId}/documents/${documentId}`);

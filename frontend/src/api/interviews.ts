import { api } from "./client";

export interface TranscriptSegment {
  speaker: string;
  start: number;
  end: number;
  text: string;
}

export interface Interview {
  id: number;
  project_id: number;
  interview_type: "teacher" | "student";
  original_filename: string;
  status: "uploaded" | "transcribing" | "transcribed" | "analyzing" | "done" | "error";
  celery_task_id?: string;
  error_message?: string;
  transcript_text?: string;
  transcript_segments?: TranscriptSegment[];
  created_at: string;
  updated_at: string;
}

export const getInterviews = (projectId: number) =>
  api.get<Interview[]>(`/projects/${projectId}/interviews/`).then((r) => r.data);

export const getInterview = (projectId: number, interviewId: number) =>
  api.get<Interview>(`/projects/${projectId}/interviews/${interviewId}`).then((r) => r.data);

export const uploadInterview = (
  projectId: number,
  file: File,
  interviewType: "teacher" | "student"
) => {
  const form = new FormData();
  form.append("file", file);
  form.append("interview_type", interviewType);
  return api
    .post<Interview>(`/projects/${projectId}/interviews/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000,
    })
    .then((r) => r.data);
};

export const uploadTranscript = (
  projectId: number,
  interviewType: "teacher" | "student",
  transcriptText: string
) => {
  const form = new FormData();
  form.append("interview_type", interviewType);
  form.append("transcript_text", transcriptText);
  return api
    .post<Interview>(`/projects/${projectId}/interviews/upload-transcript`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};

export const uploadTranscriptFile = (
  projectId: number,
  interviewType: "teacher" | "student",
  file: File
) => {
  const form = new FormData();
  form.append("interview_type", interviewType);
  form.append("file", file);
  return api
    .post<Interview>(`/projects/${projectId}/interviews/upload-transcript-file`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};

export const deleteInterview = (projectId: number, interviewId: number) =>
  api.delete(`/projects/${projectId}/interviews/${interviewId}`);

export const getTaskStatus = (taskId: string) =>
  api.get<{ task_id: string; state: string; step?: string; detail?: string }>(`/tasks/${taskId}/status`).then((r) => r.data);

import { api } from "./client";

export interface Project {
  id: number;
  name: string;
  description?: string;
  status: "new" | "in_progress" | "done";
  created_at: string;
  updated_at: string;
}

export const getProjects = () =>
  api.get<Project[]>("/projects/").then((r) => r.data);

export const getProject = (id: number) =>
  api.get<Project>(`/projects/${id}`).then((r) => r.data);

export const createProject = (data: { name: string; description?: string }) =>
  api.post<Project>("/projects/", data).then((r) => r.data);

export const updateProject = (
  id: number,
  data: Partial<Pick<Project, "name" | "description" | "status">>
) => api.patch<Project>(`/projects/${id}`, data).then((r) => r.data);

export const deleteProject = (id: number) =>
  api.delete(`/projects/${id}`);

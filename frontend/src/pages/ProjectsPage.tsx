import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getProjects, createProject, deleteProject } from "../api/projects";
import type { Project } from "../api/projects";

const STATUS_LABEL: Record<Project["status"], string> = {
  new: "Новый",
  in_progress: "В работе",
  done: "Завершён",
};

const STATUS_BADGE: Record<Project["status"], string> = {
  new: "badge-gray",
  in_progress: "badge-blue",
  done: "badge-green",
};

type StatusFilter = "all" | "new" | "in_progress" | "done";

export default function ProjectsPage() {
  const qc = useQueryClient();
  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: getProjects,
  });

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const filtered = projects
    .filter(
      (p) =>
        !search ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.description?.toLowerCase().includes(search.toLowerCase())
    )
    .filter((p) => statusFilter === "all" || p.status === statusFilter);

  const createMutation = useMutation({
    mutationFn: createProject,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      setShowForm(false);
      setName("");
      setDescription("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });

  const statusCounts = {
    all: projects.length,
    new: projects.filter((p) => p.status === "new").length,
    in_progress: projects.filter((p) => p.status === "in_progress").length,
    done: projects.filter((p) => p.status === "done").length,
  };

  return (
    <div>
      {/* Hero header */}
      <div className="page-header">
        <div style={{ maxWidth: 960, margin: "0 auto" }}>
          <h1>Проекты экспертизы</h1>
          <p className="page-desc">
            Управление проектами анализа образовательных программ
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 2rem 3rem" }}>
        {/* Stats + New Project */}
        <div className="flex items-center justify-between mb-lg" style={{ animation: "fadeIn .3s ease" }}>
          <div className="flex gap-md">
            {(["all", "new", "in_progress", "done"] as StatusFilter[]).map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`btn btn-sm ${statusFilter === s ? "btn-primary" : "btn-ghost"}`}
              >
                {s === "all" ? "Все" : STATUS_LABEL[s]}
                <span style={{
                  marginLeft: 4,
                  padding: "1px 6px",
                  borderRadius: "var(--radius-full)",
                  background: statusFilter === s ? "rgba(255,255,255,.2)" : "var(--gray-100)",
                  fontSize: ".72rem",
                }}>
                  {statusCounts[s]}
                </span>
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={() => setShowForm(!showForm)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Новый проект
          </button>
        </div>

        {/* Create form */}
        {showForm && (
          <div className="card mb-lg" style={{ animation: "fadeInScale .2s ease" }}>
            <h3 style={{ margin: "0 0 .75rem", fontSize: "1.05rem", fontWeight: 700 }}>Создать проект</h3>
            <div className="flex-col gap-md">
              <input
                className="input"
                placeholder="Название образовательной программы"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
              <textarea
                className="input"
                placeholder="Описание (необязательно)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
              <div className="flex gap-sm">
                <button
                  className="btn btn-success"
                  onClick={() => createMutation.mutate({ name, description: description || undefined })}
                  disabled={!name.trim() || createMutation.isPending}
                >
                  {createMutation.isPending ? "Создание..." : "Создать"}
                </button>
                <button className="btn btn-ghost" onClick={() => setShowForm(false)}>
                  Отмена
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Search */}
        <div className="mb-lg" style={{ animation: "fadeIn .35s ease" }}>
          <div style={{ position: "relative" }}>
            <svg
              width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--gray-400)"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
            >
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              className="input"
              placeholder="Поиск по названию или описанию..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 36 }}
            />
          </div>
        </div>

        {/* Loading */}
        {isLoading && (
          <div style={{ textAlign: "center", padding: "3rem" }}>
            <div className="spinner spinner-md" style={{ margin: "0 auto" }} />
          </div>
        )}

        {/* Project cards */}
        <div className="flex-col gap-md">
          {filtered.map((p, i) => (
            <div
              key={p.id}
              className="card card-interactive"
              style={{ animation: `fadeIn .3s ease ${i * .05}s both` }}
            >
              <div className="flex items-center justify-between">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex items-center gap-sm">
                    <Link
                      to={`/projects/${p.id}`}
                      style={{
                        fontSize: "1.05rem",
                        fontWeight: 700,
                        color: "var(--brand-700)",
                        textDecoration: "none",
                      }}
                    >
                      {p.name}
                    </Link>
                    <span className={`badge ${STATUS_BADGE[p.status]}`}>
                      {STATUS_LABEL[p.status]}
                    </span>
                  </div>
                  {p.description && (
                    <p style={{ margin: ".3rem 0 0", color: "var(--gray-500)", fontSize: ".88rem" }}>
                      {p.description}
                    </p>
                  )}
                  <div className="text-xs text-gray mt-sm">
                    Создан: {new Date(p.created_at).toLocaleDateString("ru")}
                  </div>
                </div>
                <div className="flex gap-sm items-center">
                  <Link to={`/projects/${p.id}`} className="btn btn-sm btn-primary">
                    Открыть
                  </Link>
                  <button
                    className="btn-icon-ghost"
                    title="Удалить проект"
                    onClick={(e) => {
                      e.preventDefault();
                      if (confirm("Удалить проект и все его данные?")) deleteMutation.mutate(p.id);
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Empty states */}
        {!isLoading && projects.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="var(--gray-300)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z" />
              </svg>
            </div>
            <div className="empty-title">Нет проектов</div>
            <div className="empty-desc">Создайте первый проект экспертизы</div>
          </div>
        )}
        {!isLoading && projects.length > 0 && filtered.length === 0 && (
          <div className="empty-state">
            <div className="empty-title">Ничего не найдено</div>
            <div className="empty-desc">Нет проектов, соответствующих фильтру</div>
          </div>
        )}
      </div>
    </div>
  );
}

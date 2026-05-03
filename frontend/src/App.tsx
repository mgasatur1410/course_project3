import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Link, useLocation } from "react-router-dom";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function Sidebar() {
  const location = useLocation();
  const isHome = location.pathname === "/";

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <h1>AI Expert</h1>
        <div className="brand-sub">Экспертиза образовательных программ</div>
      </div>
      <nav className="sidebar-nav">
        <Link to="/" className={`sidebar-link ${isHome ? "active" : ""}`}>
          <svg className="link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
          Все проекты
        </Link>
        {!isHome && (
          <div className="sidebar-link active" style={{ marginTop: 2 }}>
            <svg className="link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 3h6a4 4 0 014 4v14a3 3 0 00-3-3H2z" />
              <path d="M22 3h-6a4 4 0 00-4 4v14a3 3 0 013-3h7z" />
            </svg>
            Текущий проект
          </div>
        )}
      </nav>
      <div style={{ padding: "1rem 1.25rem", borderTop: "1px solid rgba(255,255,255,.08)", marginTop: "auto" }}>
        <div style={{ fontSize: ".7rem", color: "rgba(255,255,255,.3)" }}>
          v0.2.0 — Whisper + YandexGPT
        </div>
      </div>
    </aside>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <div className="app-layout">
          <Sidebar />
          <div className="main-content">
            <Routes>
              <Route path="/" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetailPage />} />
            </Routes>
          </div>
        </div>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

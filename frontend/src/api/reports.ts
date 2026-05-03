const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api";

/** Извлекает имя файла из заголовка Content-Disposition (поддержка UTF-8). */
function extractFilename(response: Response, fallback: string): string {
  const cd = response.headers.get("Content-Disposition") ?? "";
  // filename*=UTF-8''encoded_name
  const utf8Match = cd.match(/filename\*=UTF-8''(.+?)(?:;|$)/i);
  if (utf8Match) return decodeURIComponent(utf8Match[1]);
  // filename="name"
  const plainMatch = cd.match(/filename="?([^";]+)"?/i);
  if (plainMatch) return plainMatch[1];
  return fallback;
}

export const downloadStageReport = async (
  projectId: number,
  resultId: number,
  stageName: string
) => {
  try {
    const response = await fetch(
      `${BASE_URL}/projects/${projectId}/report/analysis/${resultId}/export`
    );
    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        detail = body.detail ?? "";
      } catch {
        detail = await response.text().catch(() => "");
      }
      alert(
        `Ошибка скачивания этапа (${response.status})${detail ? ": " + detail : "."}`
      );
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = extractFilename(response, `stage_${stageName}_${resultId}.docx`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    alert("Не удалось скачать отчёт по этапу. Проверьте соединение с бэкендом.");
  }
};

export const downloadReport = async (projectId: number, format: "docx" = "docx") => {
  try {
    const response = await fetch(`${BASE_URL}/projects/${projectId}/report?format=${format}`);
    if (!response.ok) {
      let detail = "";
      try {
        const body = await response.json();
        detail = body.detail ?? "";
      } catch {
        detail = await response.text().catch(() => "");
      }
      alert(
        `Ошибка скачивания отчёта (${response.status})${detail ? ": " + detail : ""}.\n` +
        `Убедитесь что бэкенд запущен и fpdf2 установлен в окружении.`
      );
      return;
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = extractFilename(response, `report_project_${projectId}.${format}`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    alert("Не удалось скачать отчёт. Проверьте соединение с бэкендом.");
  }
};

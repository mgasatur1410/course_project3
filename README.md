# ИИ-эксперт образовательных программ

Веб-сервис для автоматической AI-экспертизы образовательных программ. Принимает документы программы и аудио/видео интервью с преподавателями и студентами, транскрибирует их, анализирует через YandexGPT и формирует итоговый экспертный отчёт.

---

## Как это работает

Анализ проводится в четыре последовательных этапа:

| Этап | Источник | Что анализируется |
|------|----------|-------------------|
| **Декларация** | Документы программы (Word, PDF, PPTX, Excel) | Цели, компетенции, структура, проблемы соответствия |
| **Взгляд** | Интервью с преподавателем | Тематическое кодирование, тональность, проблемы |
| **Реальность** | Интервью со студентом | Тематическое кодирование, тональность, проблемы |
| **Заключение** | Результаты трёх этапов выше | Итоговое экспертное заключение |

Аудио/видео транскрибируется локально через **faster-whisper** на GPU. Все NLP-задачи (исправление речевых ошибок, определение спикеров, тематический анализ, тональность) выполняются через **YandexGPT**. Результаты экспортируются в DOCX или PDF.

---

## Стек технологий

**Backend**
- Python 3.11, FastAPI, SQLAlchemy 2, Alembic
- PostgreSQL
- Celery 5 + RabbitMQ + Redis
- faster-whisper (CTranslate2, модель `large-v3`, GPU, `batch_size=24`)
- YandexGPT API (4 параллельных задачи на чанк транскрипта)
- python-docx, pdfplumber, python-pptx, openpyxl — парсинг документов
- fpdf2, python-docx — генерация отчётов

**Frontend**
- React 19, TypeScript, Vite 6
- TanStack Query v5
- recharts (bar chart, radar chart)
- react-router-dom v7

---

## Структура проекта

```
project/
├── backend/
│   ├── app/
│   │   ├── core/          # config, database
│   │   ├── models/        # SQLAlchemy models
│   │   ├── schemas/       # Pydantic schemas
│   │   ├── routers/       # FastAPI routers
│   │   ├── services/      # бизнес-логика (транскрипция, анализ, отчёты)
│   │   └── tasks/         # Celery tasks
│   ├── alembic/           # миграции БД
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/           # axios-клиенты
    │   ├── components/    # AnalysisCard, TranscriptView
    │   └── pages/         # ProjectDetailPage, ProjectListPage
    └── package.json
```

---

## Быстрый старт

### Требования

- Python 3.11+ с conda-окружением (`salary-gpu` с PyTorch + CUDA)
- Node.js 20+
- Docker (для RabbitMQ и Redis)
- PostgreSQL

### 1. Переменные окружения

```bash
cp backend/.env.example backend/.env
# Заполните YANDEX_GPT_API_KEY, YANDEX_GPT_FOLDER_ID, DB_URL
```

### 2. База данных

```bash
cd backend
conda activate salary-gpu
pip install -r requirements.txt
alembic upgrade head
```

### 3. Запуск (6 терминалов)

```bash
# Терминал 1 — RabbitMQ
docker run -d --name rabbitmq -p 5672:5672 -p 15672:15672 rabbitmq:3-management

# Терминал 2 — Redis
docker run -d --name redis -p 6379:6379 redis:7

# Терминал 3 — FastAPI
cd backend && conda activate salary-gpu
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Терминал 4 — Celery: транскрипция (GPU)
cd backend && conda activate salary-gpu
celery -A app.tasks.celery_app worker -Q transcription -c 1 -P solo -n worker-transcription

# Терминал 5 — Celery: анализ + документы
cd backend && conda activate salary-gpu
celery -A app.tasks.celery_app worker -Q analysis -c 1 -P solo -n worker-analysis

# Терминал 6 — Frontend
cd frontend && npm install && npm run dev
# → http://localhost:3000
```

---

## Переменные окружения

Полный список в [`backend/.env.example`](backend/.env.example).

| Переменная | Описание | Пример |
|------------|----------|--------|
| `APP_ENV` | Режим приложения | `dev` |
| `DB_URL` | PostgreSQL connection string | `postgresql+psycopg2://user:pass@localhost:5432/ai_edu_expert` |
| `YANDEX_GPT_API_KEY` | API ключ Yandex Cloud | `AQVN...` |
| `YANDEX_GPT_FOLDER_ID` | ID папки Yandex Cloud | `b1g...` |
| `YANDEX_GPT_MODEL` | URI модели | `gpt://b1g.../yandexgpt/latest` |
| `WHISPER_MODEL` | Модель Whisper | `large-v3` |
| `CELERY_BROKER_URL` | RabbitMQ URL | `amqp://guest:guest@localhost:5672//` |
| `CELERY_RESULT_BACKEND` | Redis URL | `redis://localhost:6379/0` |
| `UPLOAD_DIR` | Папка для загрузок | `./uploads` |

---

## API

Документация доступна после запуска по адресу [`http://localhost:8000/docs`](http://localhost:8000/docs).

Основные эндпоинты:

```
GET/POST   /projects/
GET/DELETE /projects/{id}

POST       /projects/{id}/interviews/upload
POST       /projects/{id}/interviews/upload-transcript
GET/DELETE /projects/{id}/interviews/{iid}

POST       /projects/{id}/documents/upload
GET/DELETE /projects/{id}/documents/{did}

POST       /projects/{id}/analysis/
GET        /projects/{id}/analysis/
DELETE     /projects/{id}/analysis/{rid}

GET        /projects/{id}/report?format=docx|pdf
GET        /projects/{id}/report/analysis/{rid}/export
```

---

## Особенности реализации

- **Windows-совместимость**: Celery использует `worker_pool=solo` (нет форка), `broker_heartbeat=0` предотвращает разрыв соединения RabbitMQ во время длительной транскрипции.
- **Параллельная обработка чанков**: транскрипт делится на чанки по 3 минуты, все чанки обрабатываются параллельно через `asyncio.gather` (не более 8 одновременных запросов к YandexGPT).
- **Диаризация**: YandexGPT определяет спикеров по контексту и исправляет артефакты whisper-транскрипции.
- **Экспорт**: итоговый DOCX содержит все этапы с графиками тональности, тематическими кодами и цитатами.

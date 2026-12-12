# MedContour AI

Веб-апликација што со вештачка интелигенција црта контури на органи на CT снимка, а лекарот ги проверува, поправа и одобрува.

> ⚠️ **Истражувачки хакатонски прототип.** Не е медицинско средство, не е клинички валидиран и не служи за дијагноза или терапија.

## Зошто

Рачното цртање контури, слика по слика, одзема многу време. MedContour AI подготвува почетен предлог, за лекарот да **проверува и поправа** наместо да црта од нула. Конечната одлука секогаш е на лекарот.

## Што прави

- Прикачување на CT серија во DICOM формат
- Автоматска сегментација на:
  - лево и десно бело дробно крило
  - срце
  - хранопровод
  - ’рбетен мозок
- Прегледување, уредување и одобрување на контурите
- Извоз на маските како NIfTI во ZIP
- Опционално: проценка на карактеристики на пациентот со надворешен LLM (исклучено ако нема API клуч)

Црниот дроб и другите абдоминални органи **сè уште не се поддржани**.

## Како работи

```
Прелистувач (React)
      │  HTTPS (Cloudflare Tunnel)
      ▼
FastAPI backend ── SQLite
      │
      ▼
AI модул (TotalSegmentator) ── маски и контури
```

1. Корисникот ја прикачува CT серијата.
2. Backend-от ги проверува и подредува сликите.
3. AI модулот ги сегментира органите во позадина.
4. Контурите се прикажуваат врз CT сликата.
5. Лекарот ги поправа, одобрува и извезува.

## Технологии

| Дел | Алатки |
|---|---|
| Frontend | React, TypeScript, Vite, Cornerstone3D, Tailwind CSS |
| Backend | Python, FastAPI, SQLAlchemy, SQLite |
| AI | TotalSegmentator, PyTorch, SimpleITK, scikit-image |
| Пристап однадвор | Cloudflare Tunnel |

## Структура

```
├── ai/                 # читање DICOM, сегментација, контури
├── backend/            # REST API и база
├── frontend/           # кориснички интерфејс
└── docker-compose.yml  # само за развој (без AI)
```

## Инсталација и стартување

Потребни се Python 3.11, Node.js 22 и `cloudflared`. NVIDIA графичка картичка е препорачана.

**1. Frontend**
```bash
cd frontend
npm ci
npm run build
```

**2. Backend и AI**
```bash
cd ../backend
python -m venv .venv
.venv\Scripts\activate          # Linux/macOS: source .venv/bin/activate
```
Инсталирајте PyTorch според [pytorch.org](https://pytorch.org/get-started/locally/), па:
```bash
pip install -r requirements.txt -r ../ai/requirements.txt
uvicorn app.main:app --port 8000
```

**3. Јавен линк (во нов терминал)**
```bash
cloudflared tunnel --url http://localhost:8000
```

Отворете го добиениот `https://....trycloudflare.com` линк.

Лаптопот (host) мора да остане вклучен. При секое ново стартување линкот се менува.

## Најава

За пристап преку линкот се бара:

- **Корисничко име:** `demo`
- **Лозинка:** вредноста на `DEMO_PASSWORD` во `backend/.env` (ја добивате од тимот)

## Тест податоци

| Извор | Содржина | Напомена |
|---|---|---|
| [CHAOS, Zenodo 3362845](https://zenodo.org/records/3362845) (`CHAOS_Test_Sets.zip`, 1,1 GB) | Абдоминални CT и MR снимки во DICOM | Користете само CT серија. Црниот дроб не се сегментира, а белите дробови и срцето се целосно надвор или само делумно на сликата. |
| [Disect Revisited, Free Downloads](https://disectrevisited.com/free-downloads/) (Liver CT) | CT на црн дроб | Во `.dsv` формат, кој апликацијата **не го поддржува**. |

За да се испробаат поддржаните органи, потребна е **CT снимка на граден кош**, на пример од [LIDC-IDRI](https://www.cancerimagingarchive.net/collection/lidc-idri/).

CHAOS податоците се под лиценца [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (автори: Kavur, Selver, Dicle, Barış, Gezer; DOI: 10.5281/zenodo.3362845). За Disect Revisited проверете ги [условите за користење](https://disectrevisited.com/end-user-license-agreement/). Податоците не се дел од овој репозиториум.

## Тестови

```bash
cd backend && python -m pytest -q     # backend
cd .. && python -m pytest ai/tests    # AI, од коренот на проектот
```

## Ограничувања

- DICOM серија со најмалку 10 слики, без накосен gantry
- Cloudflare прима до околу 100 MB по прикачување
- Сегментациите се извршуваат една по една
- Без NVIDIA графичка картичка обработката е значително побавна
- „Reject“ не се зачувува во базата

## Приватност и безбедност

- Користете само **јавни или анонимизирани** снимки. Прикачените DICOM фајлови ги задржуваат оригиналните податоци.
- Не комитирајте `backend/.env`, API клучеви, база, `uploads/`, `work/` или снимки.
- Проценката со LLM праќа CT слики до надворешен сервис.


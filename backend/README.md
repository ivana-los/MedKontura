# MedContour AI: backend (хакатон прототип, не за клиничка употреба)

## Стартување
    cd backend
    python -m venv .venv
    source .venv/bin/activate          # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    cp .env.example .env               # Windows: copy .env.example .env
    uvicorn app.main:app --reload --env-file .env

Swagger (рачно тестирање): http://localhost:8000/docs

Тестови: `python -m pytest -q`
Синтетичка CT серија за проба: `python -m tests.dicom_factory sample_ct`

## Структура
| Датотека | Намена |
|---|---|
| app/main.py | апликација, CORS, рутери |
| app/config.py | environment променливи |
| app/database.py, models.py | SQLite и табели |
| app/schemas.py | облик на барањата и одговорите |
| app/routers/ | HTTP endpoint-и |
| app/services/scan_service.py | DICOM upload, проверки, геометрија |
| app/services/segmentation_service.py | AI повик во позадина |
| app/services/contour_service.py | контури и извоз |
| tests/ | тестови и генератор на синтетички CT |

## API
| Метод | Патека | Тело | Одговор |
|---|---|---|---|
| POST | /api/scans/upload | multipart, поле `files` | 201 {scan_id, num_slices} |
| GET | /api/scans/{scan_id} | | метаподатоци + geometry |
| POST | /api/segment | {scan_id, organ} | 200 готово/failed, 202 processing |
| GET | /api/contours/{scan_id} | | {scan_id, geometry, segmentations[]} |
| POST | /api/contours | {scan_id, organ, slice_index, points, status} | 201 контура |
| PUT | /api/contours/{id} | {points?, status?} | контура |
| DELETE | /api/contours/{id} | | 204 |
| GET | /api/scans/{scan_id}/insights | | кеширана LLM проценка, 404 ако нема |
| POST | /api/scans/{scan_id}/insights | | праќа CT исечоци до LLM, враќа проценка |
| GET | /api/scans/{scan_id}/export | | ZIP: {organ}.nii.gz + manifest.json |

Органи: left_lung, right_lung, heart, esophagus, spinal_cord.

## За frontend
- `points` се [x, y] = [колона, ред] во пиксели.
- `slice_index` е позиција во `geometry.sop_instance_uids`. Слајсот барајте го по SOPInstanceUID,
  зашто Cornerstone може да ги подреди слајсовите обратно.
- World (LPS) = origin + D * (spacing * [x, y, slice_index]), каде D е direction (3x3 по редови).
- Ако POST /api/segment врати 202, на секои 2-3 сек. повикувајте GET /api/contours/{scan_id}
  додека status не стане generated или failed.
- Еден слајс може да има повеќе контури (и дупки).

## За AI модулот
Датотека: `ai/segmentation/segmentation_pipeline.py` (до папката backend/).

    def generate_segmentation(scan_path: str, organ: str) -> dict:
        # scan_path = папка со DICOM датотеки
        return {"mask_path": "/path/to/organ.nii.gz"}   # бинарна маска за бараниот орган

- Контурите ги прави backend-от од маската.
- TotalSegmentator дава белодробни лобуси: спојте ги во left_lung / right_lung.
- При грешка фрлете exception; статусот станува failed.
- Додајте празни `ai/__init__.py` и `ai/segmentation/__init__.py`.

Додека AI не е готов: `USE_MOCK_AI=true`. Резултатите имаат `is_mock: true` и НЕ се анатомија.
Веќе зачуваните mock резултати остануваат; за вистински, прикачете ја студијата повторно.

## Претпоставки и ограничувања
- Нема endpoint за преземање на DICOM датотеките: frontend ги прикажува локалните датотеки.
- Нема автентикација.
- DICOM датотеките на диск остануваат со оригиналните тагови (и податоци за пациент).
  Користете само анонимизирани студии.
- Една CT серија по upload; најмногу 1000 датотеки.
- Веќе генериран орган не се пресметува повторно.
- Задачите се извршуваат една по една; по рестарт прекинатите стануваат failed.

## LLM проценка на пациентот
`POST /api/scans/{id}/insights` рендерира 5 исечоци од CT (4 аксијални + 1 коронален, само пиксели),
ги праќа до Anthropic API и враќа проценка на возраст, пол, знаци на пушење, телесна градба и
можна здравствена историја (со сигурност и образложение). Резултатот се кешира во `uploads/<scan_id>/insights.json`.

- Во `.env`: `ANTHROPIC_API_KEY=...` (опционално `LLM_MODEL`). Без клуч endpoint-от враќа 503.
- `LLM_MOCK=true` враќа лажен одговор за развој.
- Приватност: името, ID-то и другите DICOM заглавија не се праќаат. Повикот се прави само по клик во frontend-от.
- Тоа е проценка, не дијагноза: CT не може сигурно да каже дали некој пуши.
- Нови зависности: `httpx` (веќе беше), `pillow`. Тест: `python -m pytest -q tests/test_patient_insights.py`.

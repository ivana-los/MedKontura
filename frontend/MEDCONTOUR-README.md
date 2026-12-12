# MedContour AI frontend - kako da go ukluchish

Ovoj paket go zamenuva `src/` (i `index.html`, `vite.config.ts`) vo `App/frontend`.

## 1. Instalacija (vo `frontend/`)
```bash
npm i axios lucide-react @cornerstonejs/core @cornerstonejs/tools @cornerstonejs/dicom-image-loader dicom-parser events url
npm i -D tailwindcss @tailwindcss/vite
```
- Izbrishi go `src/App.css` (ne se koristi vekje).
- Kopiraj `.env.example` vo `.env` po potreba.

## 2. Startuvanje
```bash
npm run dev          # http://localhost:5173
```
- Bez backend: stavi `VITE_USE_MOCK=true` vo `.env` (lazen scan_id + generirani konturi).
- So backend: `VITE_API_URL=http://localhost:8000` i vkluchi CORS za `http://localhost:5173`.

## 3. Struktura
```
src/
  components/  FileUpload, CTViewer, OrganSelector, ContourOverlay, ContourEditor,
               ViewerToolbar, SegmentationPanel, SliceNavigator, PatientInfo
  pages/       UploadPage, ViewerPage (glavniot layout i povrzuvanje)
  services/    api.ts      <- EDINSTVENO mesto so Axios povici
  hooks/       useSegmentation (generate / edit / accept / reject / saved), useViewportTick
  types/       index.ts, api.ts  <- formatot na backend JSON
  utils/       cornerstone.ts, dicom.ts, geometry.ts (volumen), organs.ts, projection.ts, mock.ts
```

## 4. PRETPOSTAVKI za backend (smeni gi vo `types/api.ts` + `services/api.ts` ako se razlichni)
1. Upload: multipart, poleto se vika `files` (po edno za sekoj .dcm).  Odgovor: `{ "scan_id": "..." }`
2. Konturot (odgovor na `/api/segment` i format za `/api/contours`):
   ```json
   { "id": "c1", "scan_id": "abc123", "organ": "left_lung", "status": "pending|accepted|rejected",
     "contours": { "<slice index>": [ [[x, y], [x, y], ...] ] } }
   ```
   x, y = pikseli vo slikata (kolona, red). Slice index = redosled po rastechka Z-pozicija
   (ImagePositionPatient), 0 = prviot slice.
3. `GET /api/contours/{scan_id}` vrakja niza od konturi.
4. Accept = POST (prv pat) / PUT (potoa) so `status: "accepted"`; Reject = isto so `status: "rejected"`.
5. Ako backend vrakja maska (PNG/RLE) namesto poligoni, treba da se smeni samo `fromApi()` (+ konverzija maska -> poligoni).

## 5. Kontroli vo viewer-ot
tocka na glushecot = slice, levo kopche = izbrana alatka (W/L, pan, zoom), srednoto = pan, desnoto = zoom,
strelki / PageUp / PageDown = slice (Shift = 10). Vo edit-rezim: povleci tocka, klik na rab = nova tocka,
dvoklik / desen klik na tocka = brishenje, "Add contour" = crtaj nov kontur (Enter / klik na prvata tocka za zatvoranje).

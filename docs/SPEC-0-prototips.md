# 0. posms — Prototips

> Prezentācijas režīmu, `#presenter` un automātisko slaidu dalīšanu aizstāj [SPEC 0.1](SPEC-0.1-eksporta-merki.md).

**Mērķis:** pierādīt, ka Heron pamatideja tehniski strādā: nodarbība JSON formātā ar dzīvu PID
modeli tiek eksportēta kā viens HTML fails, kas darbojas bezsaistē.

**Vārti uz 1. posmu:** `examples/pid-ievads.json` → `pid-ievads.html`, kas atveras ar dubultklikšķi
(`file://`), bez interneta, un visi pieņemšanas kritēriji zemāk ir izpildīti.

**Ārpus 0. posma:** redaktors, serveris, AI, pieteikšanās, H5P, citi modeļi, Reveal.js.

---

## 1. Monorepo pamats

- pnpm workspaces, TypeScript strict, Vite, Vitest, ESLint + Prettier.
- `LICENSE` ar EUPL-1.2 tekstu (oficiālais avots: https://interoperable-europe.ec.europa.eu/collection/eupl/eupl-text-eupl-12 — lejupielādēt autoram, ja nav pieejams).
- `README.md` latviski: kas ir Heron, kā palaist, licence, iedvesmas avots (START, LBTU).
- Skripti: `pnpm dev`, `pnpm test`, `pnpm build`, `pnpm heron export <lesson.json> -o <out.html>`.

## 2. `packages/schema` — shēma v0

Zod shēmas un eksportēti TS tipi + ģenerēts `lesson.schema.json`.

```ts
Lesson {
  schemaVersion: 0
  id: string
  title: string
  language: "lv"
  meta: { authors: string[]; rightsHolder: string; license: string; origin?: string; createdAt: string }
  pages: Page[]
}
Page { id: string; title: string; blocks: Block[] }   // id "presenter" ir rezervēts
Block = { id: string } & (                         // id obligāts, unikāls visā nodarbībā
  | { type: "text"; markdown: string }
  | { type: "formula"; latex: string }            // KaTeX, iekļauts failā
  | { type: "model"; model: "pid-step"; version: 1; config: object; locked?: string[];
      ranges?: { [parametrs]: { min?: number; max?: number } } }   // šaurākas slīdņu robežas šai nodarbībai
  | { type: "quiz"; question: string; options: string[]; correct: number; explanation: string }
  | { type: "teacherNote"; markdown: string }      // redzams tikai prezentētāja skatā
)
```

Validācija eksportējot; kļūdas paziņojumi latviski ar ceļu (piem., `pages[1].blocks[0].config.kp: jābūt 0–50`).

## 3. `packages/models` — PID modelis `<heron-pid-step>`

### Fizikas kodols (tīra funkcija)

Objekts: pirmās kārtas ar aizkavi (FOPDT): `G(s) = K / (τs + 1) · e^(−θs)`.
Regulators: paralēlais PID ar atvasinājuma filtru (N = 10), izejas ierobežojumu un anti-windup (integratora apturēšana piesātinājumā).
Uzdevuma lēciens no 0 uz `setpoint` laikā t = 0. Diskrētas simulācijas soļa **augšējā robeža** ir `dt = min(τ, θ>0 ? θ : τ) / 100`; pie liela ķēdes pastiprinājuma
vai D daļas solis ir smalkāks, soļu skaitam ir griesti (50 000). Bez aizkaves cilpa tiek risināta netieši (implicit),
lai liels Kp·K neradītu skaitliskas svārstības, kuru reālajā sistēmā nav.

Režīms `mode`: `"closed"` (noklusējums) — slēgta ķēde ar PID; `"open"` — tikai objekts, ieeja u = `setpoint`
(PID parametri un uMin/uMax netiek lietoti).

Atvasinājums tiek ņemts no kļūdas (klasiskais paralēlais PID), filtrs `Kd·N·s/(s+N)`, N = 10 1/s.

Pārregulēšanu, kāpuma un nostabilizēšanās laiku rēķina pret **nostabilizēto vērtību**, nevis uzdevumu.

```ts
simulatePidStep(cfg: PidConfig): { t: number[]; y: number[]; u: number[]; sp: number[]; metrics: Metrics }
Metrics { overshootPct: number; riseTime10_90: number | null; settlingTime2pct: number | null; steadyStateError: number; finalValue: number }
```

Konfigurācija (Zod, ar noklusējumiem un robežām):

| Parametrs | Noklusējums | Robežas | Mērvienība |
|---|---|---|---|
| kp | 1 | 0–50 | – |
| ki | 0 | 0–20 | s⁻¹ |
| kd | 0 | 0–20 | s |
| plantGain K | 1 | 0.1–10 | – |
| tau τ | 5 | 0.1–100 | s |
| deadTime θ | 0 | 0–50 | s |
| setpoint | 1 | 0.1–100 | – |
| uMin / uMax | −10 / 10 | −1000–0 / 0–1000, uMin < uMax | – |
| duration | 10·τ + θ, ne vairāk par 1000 | 1–1000 | s |

### Obligātie testi (Vitest)

1. Atvērta ķēde (tikai objekts, u = 1): y(τ) ≈ 0.632·K (±1 %).
2. Tikai P, θ = 0: nostabilizētā kļūda = setpoint / (1 + Kp·K) (±1 %).
3. Ar Ki > 0: nostabilizētā kļūda → 0 (< 0.5 %).
4. Kp = 0, Ki = 0, Kd = 0: y paliek 0.
5. Lielāks Kp (ar θ > 0) dod lielāku pārregulēšanu (monotoni trim vērtībām).
6. Anti-windup: ar šauru uMax pārregulēšana ar anti-windup < bez tā.
7. Nav NaN/Infinity pie robežvērtībām.
8. Liels Kp·K (500) bez aizkaves nerada viltus svārstības; līkne sakrīt ar analītisko atrisinājumu.

### UI komponents

- `ranges` sašaurina slīdņa un skaitļa lauka robežas (modeļa robežu ietvaros; sākuma vērtībai jābūt iekšā).
- Slīdņi + skaitļa lauks katram neslēgtajam (`locked`) parametram; latviski nosaukumi un mērvienības.
- Grafiks: y(t) un sp(t), pēc izvēles u(t) otrā asī; uzreiz pārzīmējas, mainot parametru (< 50 ms).
- Rādītāji zem grafika: pārregulēšana %, kāpuma laiks, nostabilizēšanās laiks, nostabilizētā kļūda.
- Poga "Atiestatīt" atjauno nodarbībā norādītās vērtības.
- "Salīdzināt": iesaldē pašreizējo līkni pelēkā krāsā, lai redzētu izmaiņu efektu.
- Tastatūra: Tab starp slīdņiem, bultiņas maina vērtību; aria-label latviski.
- Izmērs pielāgojas no telefona līdz projektoram.
- `describe()` atgriež tekstu AI vajadzībām: ko modelis rāda, parametri, robežas.

## 4. `packages/player` — atskaņotājs

- **Apmācības režīms** (noklusējums): kreisajā pusē lapu saraksts ar progresu, saturs pa labi; "Iepriekšējā / Nākamā".
- **Prezentācijas režīms** (poga vai taustiņš P): 16:9 slaidi (1280 × 720, mērogoti uz logu) bez ritināšanas.
  Lapu automātiski sadala slaidos: modelis un jautājums dabū savu slaidu, teksts un formulas aizpilda pārējos.
  Bultiņas vai pults (PageUp/PageDown) pāršķir slaidus, pēc lapas pēdējā slaida seko nākamā lapa.
  `teacherNote` slēpts; tas redzams tikai, ja atvērts ar `#presenter`, un tad ir blakus slaidam.
- Quiz: izvēle → pārbaude → skaidrojums; rezultāts saglabājas.
- Progress un atbildes `localStorage` ar atslēgu no `lesson.id`; try/catch ap visu krātuves darbu.
- "Eksportēt manu progresu" (JSON lejupielāde) un "Importēt".
- Lapas adrese ar `#lapas-id`, lai var dalīties ar konkrētu lapu. Skolotāja skats: `#presenter` vai `#presenter/lapas-id`.
  `teacherNote` ir paslēpts, nevis slepens: tas paliek faila pirmkodā.
- Kājenē: autori, tiesību īpašnieks, licence, izcelsme, "Izveidots ar Heron".
- Drukāt (Ctrl+P): sakārtots izdrukas skats; modeļi drukājas kā pašreizējā grafika attēls.

## 5. `packages/export` — viena faila eksports

- CLI: `heron export examples/pid-ievads.json -o dist/pid-ievads.html`.
- Validē JSON pret shēmu, iebūvē atskaņotāju, modeļus, KaTeX (ar fontiem kā data URI), attēlus (data URI) un nodarbības JSON vienā HTML failā (piem., `vite-plugin-singlefile`).
- Nekādu ārēju pieprasījumu: Playwright tests atver failu ar bloķētu tīklu un pārbauda, ka nav nevienas tīkla kļūdas konsolē.
- Mērķa izmērs: < 1 MB PID nodarbībai.

## 6. `examples/pid-ievads.json` — paraugnodarbība

Latviski, 5–7 lapas, 2. kurss, ~45 min:
1. Kas ir regulēšana (teksts, piemērs: temperatūra krāsnī).
2. Objekts ar inerci (modelis: tikai objekts, kp=1, ki=kd=0, θ=0; jautājums par τ).
3. P regulators un nostabilizētā kļūda (modelis ar slēgtiem ki, kd; formula e = sp/(1+Kp·K); quiz).
4. I daļa novērš kļūdu (modelis ar slēgtu kd; teacherNote ar ieteicamām vērtībām).
5. Aizkave un pārregulēšana (θ = 2 s; uzdevums: atrast Kp, pie kura pārregulēšana < 10 %).
6. Kopsavilkums + 3 pašpārbaudes jautājumi.

Meta: autors "Aleksandrs Okuņevs", rightsHolder "Aleksandrs Okuņevs", license "CC-BY-SA-4.0", origin "Heron paraugs".
Fizikālās vērtības tekstā jāsaskaņo ar modeļa testiem.

## Pieņemšanas kritēriji

- [x] `pnpm install && pnpm test && pnpm build` iziet bez kļūdām tīrā klonā.
- [x] Visi 7 PID fizikas testi iziet.
- [x] `pnpm heron export examples/pid-ievads.json -o dist/pid-ievads.html` izveido vienu failu < 1 MB.
- [ ] Fails atveras Chrome, Edge un Firefox no `file://` bez interneta; Playwright tests ar bloķētu tīklu iziet.
      (Chromium un Firefox pārbaudīti ar Playwright; Edge un Chrome uz Windows jāpārbauda autoram.)
- [x] Kp slīdņa maiņa pārzīmē grafiku uzreiz; rādītāji atbilst testiem.
- [x] Slēgtos parametrus skolēns nevar mainīt.
- [x] Quiz atbilde un lapu progress saglabājas pēc lapas pārlādes.
- [x] Prezentācijas režīms strādā ar bultiņām; teacherNote redzams tikai ar `#presenter`.
- [x] Kājenē redzami tiesību metadati.
- [x] Nepareizs JSON dod saprotamu latvisku kļūdu ar ceļu.
- [x] Visām atkarībām licences ir saderīgas ar EUPL-1.2 (`pnpm check:licences` pārbaudīts, saraksts `docs/LICENCES.md`).

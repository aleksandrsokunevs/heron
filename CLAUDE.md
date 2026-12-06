# Heron — projekta konteksts Claude Code

Heron ir open-source rīks interaktīvu mācību materiālu veidošanai tehniskajām profesijām
(mehatronika, pneimatika, elektronika, vadība). Skolotājs ar AI palīdzību izveido nodarbību,
ko var rādīt klasē kā prezentāciju un dot skolēniem patstāvīgam darbam. Kodols ir
**interaktīvi modeļi**: skolotājs maina parametru (piem., PID Kp) un visi uzreiz redz rezultātu.

Iedvesma: LBTU kursa materiāls START.html (viens bezsaistes HTML fails ar uzdevumiem,
teoriju, pašpārbaudēm un veidlapām).

## Pieņemtie lēmumi (nemainīt bez autora ziņas)

| Jautājums | Lēmums |
|---|---|
| Nosaukums | Heron (par godu Hēronam no Aleksandrijas) |
| Koda licence | EUPL-1.2 |
| Satura licence | CC BY-SA 4.0 pēc noklusējuma, maināma katram materiālam |
| Pieeja | Izmantot gatavo atvērtā koda komponentu, kur vien iespējams; savs kods tikai tur, kur risinājuma nav |
| AI API | Gemini (caur adapteri, lai vēlāk var pievienot citus) |
| Izvietošana | Viens Docker konteiners aiz OIDC pieteikšanās (autora serverī: Portainer, Cloudflare Tunnel, Pocket ID) |

## Pamatprincipi

1. **Vispirms fails.** Katru nodarbību var eksportēt kā VIENU patstāvīgu HTML failu, kas strādā
   no `file://` bez servera un interneta (visi JS, CSS, attēli iekļauti).
2. **Viens kods visur.** Modeļi un atskaņotājs ir tas pats kods redaktorā un eksportētajā failā.
3. **Modeļi ir pārbaudīti komponenti.** AI aizpilda modeļu konfigurāciju, bet NEKAD neģenerē
   simulāciju kodu. Fizikai/matemātikai ir testi ar zināmām vērtībām.
4. **Saturs atvērtā formātā.** Nodarbība = JSON dokuments ar versionētu shēmu.
5. **Latviešu valoda pirmajā vietā.** Viss UI teksts latviski, caur i18n atslēgām (angļu vēlāk).
6. **Licenču saderība.** Pirms jebkuras atkarības pievienošanas pārbaudīt licenci.
   Pieņemamas: MIT, BSD, Apache-2.0, ISC, MPL-2.0, LGPL, GPL-3.0, AGPL-3.0, EUPL.
   Fontiem arī OFL-1.1 (autora lēmums 2026-12-04, KaTeX fonti).
   Apšaubāmas: "GPL-2.0-only" — jautāt autoram. Nepieņemamas: bez licences, nekomerciālas (CC NC).
7. **Tiesību metadati.** Katram materiālam: autors, tiesību īpašnieks, licence, izcelsme
   (piem., "ESF 4.2.2.9, atbildīgā skola: RTK"). Eksportā tie tiek iekļauti.

## Tehnoloģijas

- TypeScript (strict), pnpm workspaces monorepo, Vite
- Modeļi: Web Components ar Lit; grafiki tīrā SVG
- Shēma: Zod → TS tipi + JSON Schema
- Redaktors: Tiptap (teksts), MathLive (formulas); SQL bloks: sql.js
- Serveris: Hono + node:sqlite; AI: Gemini caur adapteri (`packages/ai`)
- Testi: Vitest (unit + modeļu fizika), Playwright (eksportētie faili un vietne, Chromium un Firefox)

## Repozitorija struktūra

```
heron/
  packages/
    schema/      # Zod shēma nodarbībai, blokiem, metadatiem
    models/      # Lit Web Components: <heron-pid-step> u.c. + fizikas kodols (tīras funkcijas)
    player/      # atskaņotājs: apmācības un prezentācijas režīms, progress localStorage
    ai/          # AI adapteris (Gemini) un nodarbības melnraksta uzdevums
    export/      # CLI: lesson.json -> mācību fails un prezentācija (SPEC 0.1)
    server/      # Hono + node:sqlite: vietne, pieteikšanās (OIDC), konti, melnraksti, avoti, zīmols, atsauksmes (/data: heron.db, files/)
    site/        # sākumlapa, redaktors (Tiptap, MathLive), avotu glabātuve, modeļu bāze, skolas zīmols, konts, atsauksmes
  examples/      # paraugnodarbības JSON: pid-ievads, pneimatikas-pamati, rc-kedes (skaitļus pārbauda testi); models/ ar modeļu failiem
  docs/          # specifikācijas pa posmiem
```

## Konti (autora lēmumi 2026-12-04)

- Pieteikšanās ar Pocket ID (OIDC), sava sesija 7 dienas. Ieeja: grupa `HERON_GROUP`; administrators: `HERON_ADMIN_GROUP`.
- Melnraksti un avoti ir privāti, arī no administratora. Avotu īpašnieks var kopīgot: citi lieto, bet nemaina.
- Skolas zīmols ir viens visiem, to maina tikai administrators.
- Atsauksmes ir par Heron pašu: sūta no jebkuras lapas, administrators atbild un liek statusu. Nodarbības saturu nesūta.
- Bez OIDC iestatījumiem serveris strādā vienam cilvēkam, bet tikai uz šī datora (127.0.0.1).
- Katrs API ceļš ņem lietotāju no `c.var.user`; jaunam ceļam vajag testu, ka cits lietotājs tam netiek klāt.

## Modeļi (`packages/models`)

- Katram modelim mape ar `simulate.ts` (tīra fizika + tests), `definition.ts` (parametri, robežas, teksts, `preset`, `describe()`) un `element.ts` (skats, manto `ModelElement`). Reģistrs: `registry.ts`, shēmas lauki: `schema.ts`, elementi: `elements.ts`.
- MVP modeļi: pid-step, on-off, cylinder, sequence, resistors, rc-rl, calculator, find-error. Vēlāk: gaisa patēriņš, tranzistors, GRAFCET.
- IT joma (plāns pilotam, autora lēmums 2026-12-05; vajag jaunu `area` "IT"):
  - **CIDR kalkulators** (modelis): IPv4 adrese un prefikss vai maska → tīkla un apraides adrese, mezglu skaits, maska binārā formā, adreses bitu dalījums. Savs kods: tīra funkcija ar testiem.
  - **OSI iekapsulēšana** (modelis): soli pa solim dati no lietotnes līdz fiziskajam slānim un atpakaļ, katrā slānī pievienojas vai noņemas galvene (TCP/UDP, IP, Ethernet). Savs kods: SVG, animācija kā laika funkcija.
  - **SQL bloks** (jauns bloka veids): vaicājums sagatavotā datubāzē → rezultāta tabula vai kļūda, pēc izvēles salīdzinājums ar gaidīto rezultātu. sql.js (MIT); WASM (~1 MB) jāiekļauj eksportā.
  - **Koda bloks** (jauns bloka veids): īsa programma → izvade, kļūdas, salīdzinājums ar gaidīto izvadi. JavaScript; Pyodide (MPL-2.0, desmitiem MB) neiekļaujas vienā bezsaistes failā, tāpēc Python tikai pēc autora lēmuma.
- Skats kopīgojams starp logiem: visu, ko cilvēks maina, sūta `change()`; animācija ir laika funkcija (`Date.now()`), bez ziņām kustības laikā.
- Formulu kalkulators neizmanto `eval`: sava gramatika un vienību tabula (`calculator/`), vienību neatbilstība ir kļūda.
- Izvēlei ar `free: true` skolēns var mainīt vērtību, ja tā nav `locked`.
- Jaunam modelim: paraugs vai `preset`, kas ir derīgs uzreiz, un aplēse `packages/export/src/slide-size.ts` (salīdzina `e2e/models.spec.ts`).

## Modeļu bāze (autora lēmumi 2026-12-05)

- Savs modelis ir **deklaratīvs fails bez koda** (`heron-model`, apraksts `docs/MODELA-FAILS.md`): parametri, formulas kalkulatora gramatikā, simulācija ar RK4, skats no gataviem klučiem un obligāti testi. Dzinējs: `packages/models/src/custom/`. AI raksta tikai šo failu.
- Nodarbības bloks `model: "custom"` glabā visu failu (`config.model`), tāpēc eksports strādā bezsaistē un nemainās līdz ar bāzi.
- Dalīšanās: fails (`.heron-model.json`) un vietnē kā avoti: privāti, īpašnieks var kopīgot, citi lieto, bet nemaina. Serveris pieņem tikai failus, kas iziet savus testus. Publisks kopienas katalogs vēlāk (4. posms).
- AI palīgs: uzdevums jebkuram AI ar kopēšanu un atbildes ielīmēšanu, bez API atslēgām (Gemini adapteris vēlāk).
- "Pieprasīt modeli": atsauksme ar veidu `model`, ja failā modeli nevar aprakstīt un vajag jaunu iebūvētu komponenti.
- Katrs skolotājs izvēlas, kurus iebūvētos un bāzes modeļus redaktors piedāvā (`user_settings`, nosaukums `models`).

## AI (autora lēmumi 2026-12-06)

- Pirmā AI funkcija: **nodarbības melnraksts**. Skolotājs ieraksta tēmu, mērķus un ilgumu, AI atbild ar nodarbības JSON, un Heron to pārbauda ar shēmu (modeļu konfigurācijas ar `describe()` tekstu). Pēc tam melnraksts atveras redaktorā.
- Gemini caur adapteri (`packages/ai`), REST ar `fetch`, bez SDK. Modelis no `GEMINI_MODEL`, noklusējums `gemini-flash-latest`.
- API atslēga ir tikai serverī (`GEMINI_API_KEY` Portainer stack), viena visiem. Pārlūks to nekad neredz. Katram lietotājam ir dienas limits.
- Kopēšanas un ielīmēšanas ceļš jebkuram AI paliek līdzās. Tas strādā arī bez atslēgas vai tad, kad limits ir beidzies.
- Domāšanas līmenis pēc noklusējuma `medium` (ar modeļa noklusējumu melnraksts ilga >90 s). Modeli, domāšanas līmeni un dienas limitu administrators maina lapā Konts (`settings`, nosaukums `ai`); vides mainīgie ir noklusējums, atslēga tikai vidē.
- Melnraksts top fonā (`POST /api/ai/lesson` → darbs, lapa jautā ik pēc 2 s), jo Cloudflare tunelis pieprasījumu pārtrauc pēc 100 s.
- Pie AI pogas ir pastāvīgs teksts, ka teksts tiek nosūtīts Google Gemini un ka personas datus rakstīt nedrīkst.

## Heron zīmols

Papīrs, grafīts un bronza, IBM Plex, eolipila logo (`packages/player/src/logo`, nekrāsot un nestiept). Krāsas ir mainīgajos
`packages/player/src/base.css`; laukumus atdala matlīnijas, ne ēnas. Bronza un `signal` tekstam ir par gaišas, tekstam `--accent`.
Līknes: izeja `signal`, uzdevums pelēks raustīts, vadības signāls bronzā. Ar skolas zīmolu faili ir uz balta fona.

## Konvencijas

- Kods, identifikatori, komentāri un commit ziņas angliski; UI teksts un dokumentācija latviski.
- Modeļa fizika ir tīrās funkcijās (`simulate(config) => series`), atdalīta no UI, lai to var testēt.
- Katram modelim: `config` ar noklusējumiem un min/max robežām (Zod), `describe()` teksts AI vajadzībām,
  testi ar zināmām vērtībām.
- Nekādu ārēju CDN eksportētajā failā. Nekādu `fetch` uz internetu atskaņotājā.
- WebAssembly (`'wasm-unsafe-eval'` drošības politikā) atļauts tikai failos ar SQL bloku un vietnes priekšskatījuma lapās; sql.js un tā WASM eksports ieliek failā tikai tad, ja nodarbībā ir SQL bloks.
- Koda bloka programma darbojas worker procesā, kas izveidots no tās teksta (blob), nekad ar eval (autora lēmums 2026-12-05). `worker-src blob:` atļauts tikai failos ar koda bloku un priekšskatījuma lapās. Worker iekšā tīkla funkcijas ir izslēgtas, bezgalīgu ciklu aptur pēc 2 s. Pārbaude: gaidītā izvade rindu pa rindai.
- Pieejamība: tastatūras vadība slīdņiem, kontrasts, nolasāms projektorā (lieli fonti prezentācijas režīmā).
- Mazi, pārbaudāmi soļi; pēc katra soļa `pnpm test` un `pnpm build`.

## Ceļa karte

0. **Prototips** — PID modelis, atskaņotājs, viena faila eksports, shēmas v0. Vārti: PID nodarbība atveras kā viens fails bezsaistē. → `docs/SPEC-0-prototips.md`
1. **Kodols** — redaktors (Tiptap, 7 bloku tipi), prezentācijas + apmācības režīms, 4 modeļi.
2. **AI un serveris** — OIDC, bibliotēka, avotu glabātuve, Gemini melnraksts, statuss melnraksts/pārbaudīts.
3. **Pilots RTK** — 8 MVP modeļi, 3 demo materiāli, H5P eksports (skolo.lv).
4. **Atvēršana** — publisks repo, dokumentācija, citas skolas.

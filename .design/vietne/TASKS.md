# Būvēšanas uzdevumi: Heron vietne

Avots: `.design/vietne/DESIGN_BRIEF.md`, `.design/vietne/INFORMATION_ARCHITECTURE.md`
Datums: 2026-12-05

**Katra uzdevuma beigās** (projekta noteikums):
- `pnpm test` un `pnpm build`;
- skartie e2e testi ar `scripts/e2e-docker.sh <spec>`;
- commit angliski.

UI teksts tiek pievienots caur `messages.ts`. Jaunu atkarību nav: izvēlnes un dialogi ir `<dialog>`, `popover` un Lit.

**Vizuālais virziens visiem uzdevumiem**: Dieter Rams. Zīmols paliek: papīrs, grafīts, bronza, IBM Plex, matlīnijas, bez ēnām. Siltums ir tekstā.

## Pamats

- [x] **Vietnes josla un lapas galva Modeļos**:
  - Jauns elements `<heron-bar>`: logo, Nodarbības · Modeļi · Avoti ar `aria-current` un bronzas apakšlīniju, labajā pusē "Ieteikt uzlabojumu" un konta poga.
  - Lapas galvas konvencija `site.css`: `h1` + ievads + darbības, kopīgi atstarpju mainīgie `--gap-*`.
  - Vispirms tikai `models.html`, lai apstiprinātu izskatu.
  - Gatavs, kad Modeļu lapa ir ar jauno joslu un galvu, `.top` ar "‹ Sākumlapa" tur vairs nav, un bāzes un zīmola režīmā kontrasts ir ≥ 4.5:1.
  - _Jauna komponente; izmanto `<heron-me>`, logo, base.css mainīgos._
- [x] **Konta izvēlne**:
  - `<heron-me>` kļūst par konta pogu (vārds + neizlasīto skaits) ar izvēlni: Konts, Atsauksmes (admin: "Saņemtās atsauksmes"), Skolas zīmols (admin), Iziet (`signOut`).
  - "Ieteikt uzlabojumu" un dialogs paliek.
  - Tastatūra: Enter/Space atver, bultas pārvietojas, Esc aizver, fokuss atgriežas.
  - E2e: `accounts.spec.ts` (Iziet, atsauksmju saites).
  - _Maina `<heron-me>`. Atkarīgs no: vietnes josla._
- [x] **Josla visās lapās**:
  - Josla un galva Nodarbībās, Avotos, Kontā, Atsauksmēs un Skolas zīmolā; konta lapās neviena sadaļa nav aktīva.
  - `login.html` saņem tikai logo.
  - Avotu "‹ Atpakaļ" kļūst par "‹ Avoti".
  - Gatavs, kad nevienā lapā nav `.top`, katrā lapā ir viens `h1`, un no jebkuras lapas uz jebkuru sadaļu tiek ar vienu klikšķi.
  - _Maina visas lapas. Atkarīgs no: konta izvēlne._

## Galvenais UI

- [x] **Redaktora josla un dialogs "Gatavs"**:
  - Josla: logo (uz Nodarbībām) · nosaukums · statuss · Atsaukt · **Gatavs** (primary) · konta poga; lejupielādes no joslas pazūd.
  - Dialogs "Nodarbība gatava?":
    - pārbaude: "Viss kārtībā" vai problēmas ar "Parādīt", kas atver lapu un fokusē problēmu;
    - trīs faili ar paskaidrojumu un `targetProblem` iemeslu blakus neaktīvam failam.
  - Atstāt `data-download` atribūtus dialoga pogām, lai e2e tikai jāatver dialogs.
  - E2e: `site.spec.ts`, `library.spec.ts`, `model-library.spec.ts`.
  - _Maina `renderHeader`, izmanto `renderProblems`, `targetProblem`; jauns dialogs._
  - Risks: lielākā plūsmas maiņa, tāpēc agri.
- [x] **Salokāms priekšskats**:
  - Stāvokļi: atvērts / paslēpts / plats, pārslēgs ar `aria-pressed`; izvēli atceras `localStorage`.
  - 1024–1279 px pēc noklusējuma paslēpts; iframe paliek DOM (`hidden`).
  - Lapu saraksts ~13rem, formai ≥ 32rem.
  - Gatavs, kad 1280 px forma un priekšskats nav saspiesti, un 1024 px forma aizņem visu vietu.
  - E2e: `site.spec.ts` (`data-preview`), `model-forms.spec.ts`.
  - _Maina `renderPreview`, `editor.css` režģi._
- [x] **Bloku ievietotājs "+" un bloku izvēlne**:
  - "+" starp blokiem (redzams pie hover/fokusa, nosaukums "Pievienot bloku pēc: {bloks}") un vienmēr redzams lapas beigās.
  - Izvēlne (popover):
    - meklēšana;
    - bloku veidi ar vienas rindas aprakstu;
    - modeļi pa jomām + "Modeļu bāze" (izvēlētie);
    - saite "Pārvaldīt modeļus";
    - bultas/Enter/Esc.
  - Bloks tiek ievietots izvēlētajā vietā, forma ritina un fokusē pirmo lauku.
  - Aizstāj `.add` rindu un `details.models`; atstāt `data-add` un `data-model`.
  - E2e: `site.ts` `addModel`, `library.spec.ts`, `rich-text.spec.ts`, `model-library.spec.ts`.
  - _Jauna komponente; maina `addBlock` (ievietošanas vieta)._
  - Risks: sarežģītākā mijiedarbība.
- [x] **Nodarbību lapa ar melnrakstiem augšā**:
  - Galva: "Nodarbības", **Jauna nodarbība**, "Atvērt avota failu".
  - Melnraksti jaunākie augšā, visa rinda atver redaktoru; Dzēst sekundārs.
  - Meklēšana pēc nosaukuma, ja melnrakstu > 8.
  - Vecie pārlūka melnraksti un piezīme paliek.
  - Paraugi un PID demo no augšas pazūd. (pagaidām zem melnrakstiem; uz dialogu un tukšo stāvokli pārceļ nākamie uzdevumi)
  - _Maina `start.ts`, `start.css`._
- [x] **Dialogs "Jauna nodarbība" un parauga kartīte**:
  - Dialogā: tukša nodarbība, paraugi kartītēs, "Atvērt avota failu".
  - Parauga kartītē: nosaukums, fakti, "Sākt no šī" (primary) un sekundāri Atvērt mācību failu / prezentāciju / Lejupielādēt.
  - E2e: "Veidot savu variantu" (6 vietas) → "Sākt no šī" caur dialogu; "Jauna nodarbība" (13 vietas) → dialogs + "Tukša nodarbība". Pievienot palīgu `site.ts`.
  - _Jauna komponente; izmanto `LESSONS`, `lessonFor`, `slidesOf`. Atkarīgs no: Nodarbību lapa._
- [x] **Tukšā stāvokļa paraugs**:
  - Kopīgs paraugs (silts teikums + viena darbība, `site.css`).
  - Nodarbībās bez melnrakstiem: kas ir Heron, Jauna nodarbība, parauga kartītes tieši lapā, "Izmēģini modeli" ar PID.
  - Tas pats paraugs Maniem modeļiem, Avotiem un Atsauksmēm.
  - Gatavs, kad jauns konts pirmajā skatā redz nākamo soli bez ritināšanas 1280×800.
  - _Jauns paraugs. Atkarīgs no: parauga kartīte._
- [x] **Modeļu lapas pārkārtošana un modeļa skats**:
  - Secība: galva (Jauns modelis, Importēt failu, Pieprasīt modeli) → Mani modeļi → Kopīgotie → Iebūvētie.
  - Meklēšana, ja maniem un kopīgotajiem kopā > 8.
  - Modeļa redaktors kā skats `#jauns` / `#{id}` ar "‹ Modeļi" un `hashchange`; AI palīgs salokāms, jaunam modelim atvērts.
  - "Pieprasīt modeli" kā `<dialog>`.
  - E2e: `model-library.spec.ts`.
  - _Maina `models.ts`, `models.css`._

## Mijiedarbības un stāvokļi

- [x] **Dialogu un izvēlņu vienādošana**:
  - Visi `<dialog>` vienādi: Jauna nodarbība, Gatavs, Pieprasīt modeli, Ieteikt uzlabojumu, attēla izvēle.
  - Kopīgi vienādam visiem: atkāpes, virsraksts ar `aria-labelledby`, pogu rinda labajā pusē, Esc, fokuss atpakaļ.
  - Abās izvēlnēs (konta un bloku) tā pati uzvedība.
  - Ietver stāvokļus: hover, focus-visible, disabled ar iemeslu tekstā, ielāde, kļūda.
- [x] **Teksti silti un vienādi**:
  - Visi jaunie un mainītie `messages.ts` teksti iet cauri nosaukumu tabulai (IA): paraugs, melnraksts, avota fails, mācību fails, prezentācija, Gatavs.
  - Uzruna "tu", tukšajos stāvokļos nākamais solis, neaktīvām pogām iemesls.
  - Noņemt nelietotās atslēgas (`start.lessons`, `start.edit`, `edit.download` u.c.).

## Ekrāni un pulēšana

- [ ] **1024 px e2e telefona testu vietā**:
  - Vietnes lapu telefona testus (`model-library.spec.ts`, `site.spec.ts`, `accounts.spec.ts`) aizstāj ar 1024×768 pārbaudi bez sāniskas ritināšanas.
  - 1280×800 ir galvenā pārbaude.
  - Atskaņotāja telefona testi paliek (`training.spec.ts`, `models.spec.ts`, `presentation.spec.ts`).
- [ ] **Pieejamības pārbaude**:
  - Kontrasts bāzes un `:root.branded` režīmā.
  - Viens `h1` katrā lapā; `nav aria-label`, `aria-current`.
  - Izvēlņu `aria-expanded`; dialogu fokuss.
  - "+" redzams pie fokusa; priekšskata pārslēgs; `prefers-reduced-motion`.
  - Pievienot e2e pārbaudi joslai un "Gatavs" dialogam ar tastatūru.

## Pārskats

- [ ] **Dizaina pārskats**: palaist `/design-review` pret briefu; ekrānuzņēmumi 1280 un 1024 px.

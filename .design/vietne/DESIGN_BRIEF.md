# Design Brief: Heron vietne (heron.okunevs.pro)

## Problēma

Skolotājs atver Heron, lai sagatavotu nodarbību, bet vietne viņu nevada:

- **Nav skaidrs, kur esi.** Sākumlapa ir vienīgais centrs. No modeļu bāzes, avotiem, konta vai atsauksmēm var tikai "‹ Atpakaļ", un no vienas sadaļas uz citu jāiet caur sākumu.
- **Sākumlapa runā ar svešinieku, nevis ar tevi.** Augšā ir reklāmas virsraksts, gatavās paraugnodarbības un demo modelis. Paša melnraksti ir zemāk, lai gan atgriežoties tieši tos vajag.
- **Redaktorā ir šauri un nav skaidrs, kas tālāk.** Galvenē vienā rindā ir statuss, atsaukšana, trīs lejupielādes un konts. Trīs kolonnas (lapas, forma, priekšskats) uz klēpjdatora saspiež formu. Bloka pievienošanas pogas ir lapas pašās beigās, un modeļi ir izvelkamā izvēlnē. Nav skaidrs, kad nodarbība ir gatava un kuru failu kam dot.

## Risinājums

Heron kļūst par mierīgu darba vietu ar trim telpām: **Nodarbības, Modeļi, Avoti**. Augšējā josla vienmēr parāda, kur tu esi, un ar vienu klikšķi aizved uz jebkuru citu vietu. Kas attiecas uz tevi pašu (konts, atsauksmes, administratoram skolas zīmols), ir konta izvēlnē.

Atgriežoties tu uzreiz redzi savus melnrakstus un pogu "Jauna nodarbība". Jauna nodarbība sākas no tukšas lapas vai no parauga, tāpēc paraugi kalpo kā sākums, nevis kā skatlogs.

Redaktors ir darba režīms ar savu kompaktu joslu. Forma ir galvenā, un priekšskatu var atvērt, paslēpt vai paplašināt. Bloku pievieno tur, kur to vajag: ar "+" starp blokiem, izvēlnē, kur katram veidam ir īss paskaidrojums un modeļus var meklēt. Kad nodarbība ir gatava, viena poga **"Gatavs"** parāda pārbaudi un trīs failus ar paskaidrojumu, kam katrs domāts.

Panākums: **jauns skolotājs bez palīdzības nonāk no parauga vai tukšas lapas līdz lejupielādētam failam.**

## Pieredzes principi

1. **Darbs pirms skatloga.** Pirmajā vietā ir tas, ko skolotājs dara (savi melnraksti, forma), nevis tas, ko Heron var parādīt. Iepazīstināšana parādās tikai tur, kur vēl nav sava satura.
2. **Silti vārdi, kluss izskats.** Siltumu dod teksts: uzruna "tu", katrā tukšā vietā nākamais solis, īss padoms pie lauka. Izskats paliek papīrs, grafīts un matlīnijas, bez dekora, ēnām un ilustrācijām.
3. **Viena skaidra nākamā darbība.** Katrā skatā ir viena galvenā poga (`primary`). Pārējais ir sekundārs vai izvēlnē. Neaktīva poga vienmēr pasaka, kāpēc tā ir neaktīva.

## Vizuālais virziens

- **Filozofija**: Dieter Rams (funkcionālisms): mazāk, bet labāk. Katram elementam ir iemesls, hierarhiju veido izmērs, svars un atstarpes, nevis krāsa vai rotājums.
- **Tonis**: silts un iedrošinošs vārdos, mierīgs un uzticams izskatā, kā labi sakārtota darbnīca.
- **Atsauces**: Braun ierīču skaidrība, tehnisks rasējums uz papīra, Heron pašu nodarbību failu izskats (atskaņotājs).
- **Pretatsauces**:
  - tipisks SaaS: gradienti, ēnas, peldošas kartītes, ikonas visur, mārketinga valoda;
  - valsts e-pakalpojums: birokrātisks teksts, garas veidlapas, neskaidri soļi;
  - bērnīga izglītības lietotne: spilgtas krāsas, multfilmu tēli, spēļu elementi.

## Esošie paraugi (respektēt un paplašināt)

Tokenu posms ir izlaists: zīmols paliek, un mēs to tikai pulējam un padarām vienādu.

- **Tipogrāfija**: IBM Plex Sans (teksts), IBM Plex Mono (vērtības), bāze `1.0625rem/1.6`. Virsrakstiem `h1` ir 1.15rem (atskaņotāja josla), `h2` ir 1.9rem, `h3` ir 1.25rem. Vietnes lapās virsrakstu hierarhija pašlaik nav vienāda, to jāsakārto.
- **Krāsas** (`packages/player/src/base.css`):
  - pamats: `--paper` #f3efe6, `--raised`, `--panel`, `--hover`, `--line`, `--ink` #1f2a37, `--muted`;
  - akcenti: `--accent` #8a5a1e (bronza tekstam), `--fill`/`--on-fill` (galvenā poga), `--signal` (fokuss);
  - stāvokļi: `--good`/`--bad`/`--note` ar `-fill`;
  - ar skolas zīmolu (`:root.branded`) fons ir balts. Jaunās komponentes jāpārbauda abos režīmos.
- **Laukumi**: atdala matlīnijas (`1px solid var(--line)`), nekad ēnas. Stūri ir 4px.
- **Atstarpes**: skalas nav, vērtības ir rem pa failiem (0.5/0.75/1/1.25/2). Būvējot var ieviest dažus mainīgos (`--gap-*`) `site.css`, ja tas vienādo lapas.
- **Komponentes**:
  - `button`/`.button`/`.primary`/`.danger`/`.icon` (base.css, site.css), `.field` ar `small` padomu, `.warning`, `.errors`;
  - `<heron-me>`: atsauksmju poga, neizlasīto skaits, konta saite, atsauksmes `dialog`;
  - redaktora `nav` (lapu saraksts ar `aria-current`), priekšskata `aside` ar iframe;
  - logo `packages/player/src/logo`: nekrāsot un nestiept.
- **Lapas**: `index` (sākums), `edit`, `library`, `models`, `brand`, `account`, `feedback`, `login`, `preview-*`. Visas ir Lit elementi bez Shadow DOM, i18n ir caur `messages.ts`.

## Komponenšu saraksts

| Komponente | Statuss | Piezīmes |
|---|---|---|
| Vietnes josla `<heron-bar>` | Jauna | Logo (uz Nodarbībām), sadaļas Nodarbības · Modeļi · Avoti ar `aria-current`, labajā pusē konta izvēlne. Aizstāj `.top` ar "‹ Atpakaļ" visās lapās. |
| Konta izvēlne | Maina `<heron-me>` | Poga ar vārdu un neizlasīto skaitu. Izvēlnē ir Konts, Atsauksmes (admin: "Visas atsauksmes" ar skaitu), Skolas zīmols (tikai admin), Iziet. "Ieteikt uzlabojumu" paliek redzams joslā, dialogs paliek. |
| Lapas galva | Jauna konvencija | `h1` (lapas nosaukums: "Modeļu bāze", "Avotu glabātuve"), viena teikuma ievads, vietā galvenā darbība. Vienāda visās lapās. |
| Nodarbību lapa (sākums) | Maina `start.ts` | Augšā "Mani melnraksti" ar "Jauna nodarbība" (primary) un "Atvērt avota failu". Paraugi un PID demo pazūd no augšas (sk. tukšo stāvokli). |
| Tukšais stāvoklis | Jauns paraugs | Silts teikums + nākamā darbība. Nodarbībās bez melnrakstiem: īss "kas ir Heron", demo modelis un paraugi kā sākums. Paraugs lietojams arī modeļos un avotos. |
| "Jauna nodarbība" dialogs | Jauns | Izvēle: tukša nodarbība vai paraugs (nosaukums, fakti: lapas/slaidi/jautājumi). Pie parauga ir arī "Atvērt" un "Lejupielādēt" abus failus. |
| Redaktora josla | Maina `renderHeader` | Logo (uz Nodarbībām), nosaukums, saglabāšanas statuss, Atsaukt, "Gatavs" (primary), konta izvēlne. Lejupielādes no joslas pazūd. |
| "Gatavs" dialogs | Jauns | 1) Pārbaude: problēmas ar pogām "Parādīt" (kā `renderProblems`). 2) Trīs faili ar paskaidrojumu: mācību fails skolēnam, prezentācija tev, avota fails labošanai un nodošanai. Neaktīvam failam blakus ir iemesls (`targetProblem`). |
| Bloka ievietotājs "+" | Jauns | Starp blokiem un beigās ir klusa līnija ar "+", kas redzama pie hover/fokusa. Beigās tā ir vienmēr redzama. Aizstāj `.add` rindu. |
| Bloku izvēlne | Jauna (aizstāj `details.models`) | Popover: bloku veidi ar nosaukumu un vienas rindas aprakstu, modeļi pa jomām + "Modeļu bāze", meklēšana, tastatūra (bultas, Enter, Esc), saite uz Modeļiem. |
| Priekšskata panelis | Maina `renderPreview` | Stāvokļi: atvērts / paslēpts / plats. Poga joslā vai paneļa malā. Izvēle tiek atcerēta (localStorage). No 1024 līdz 1279 px pēc noklusējuma ir paslēpts. |
| Lapu saraksts | Eksistē | Šaurāks (~13rem), problēmas atzīmētas kā tagad. |
| Pogas, lauki, brīdinājumi | Eksistē | Vienādot izmērus un atstarpes starp lapām. |
| Modeļu bāze, avoti, zīmols, konts, atsauksmes | Maina | Jaunā josla un lapas galva, saturs paliek. |

## Galvenās mijiedarbības

- **Navigācija**: klikšķis uz sadaļas vai logo atver lapu (parastas saites, bez SPA). Aktīvā sadaļa ir atzīmēta ar `aria-current="page"` un bronzas apakšlīniju. Redaktors pieder sadaļai Nodarbības.
- **Konta izvēlne**: atveras ar klikšķi, Enter vai Space un aizveras ar Esc vai klikšķi ārpusē. Pēc aizvēršanas fokuss atgriežas uz pogas. Neizlasīto atsauksmju skaits ir redzams uz pogas arī aizvērtā stāvoklī.
- **Jauna nodarbība**: poga atver dialogu. "Tukša" uzreiz atver redaktoru. Paraugs izveido melnrakstu no parauga (kā tagad "Veidot savu variantu") un atver redaktoru.
- **Bloka pievienošana**: "+" atver izvēlni tajā vietā. Izvēlnē meklēšanas lauks saņem fokusu, rakstīšana filtrē. Izvēlētais bloks tiek ievietots šajā vietā, forma ritina pie tā un fokusē pirmo lauku. Esc aizver izvēlni un atgriež fokusu uz "+".
- **Priekšskats**: poga pārslēdz paslēpts → atvērts → plats. Forma aizņem atbrīvoto vietu bez lēcieniem. Iframe paliek ielādēts, kamēr ir paslēpts, lai atvēršana būtu tūlītēja.
- **Gatavs**: dialogs atveras ar pārbaudes rezultātu. Ja problēmu nav, ir zaļa rinda "Viss kārtībā" un aktīvi faili. Ja problēmas ir, "Parādīt" aizver dialogu, atver vajadzīgo lapu un fokusē problēmu. Lejupielāde notiek tieši no dialoga.
- **Saglabāšana**: statuss joslā ("Saglabāts" / "Saglabā…" / kļūda ar iemeslu) kā tagad. Kļūda ir `--bad`, nevis modāls logs.

## Ekrāni

- **Tikai dators.** Dizains ir 1280 px platumam, un tam jāstrādā no 1024 px. Šaurākā ekrānā lapa nedrīkst salūzt (nav sāniskas ritināšanas līdz 1024), bet tā nav optimizēta.
- **1280+**: redaktorā ir lapu saraksts, forma un atvērts priekšskats.
- **1024–1279**: priekšskats pēc noklusējuma ir paslēpts (atverot tas uzklājas pār formu vai saspiež to līdz ≥ 32rem). Josla sadaļu nosaukumus nesaīsina.
- Nodarbību faili skolēniem (atskaņotājs) paliek pilnībā piemēroti telefonam. Tie nav šī darba daļa.
- **E2E**: vietnes lapu telefona platuma testi (`model-library.spec.ts`, `site.spec.ts`, `accounts.spec.ts`) tiek aizstāti ar 1024 px pārbaudi bez sāniskas ritināšanas. Atskaņotāja telefona testi paliek.

## Pieejamība

- Kontrasts: teksts ≥ 4.5:1, lieli virsraksti un vadīklas ≥ 3:1, arī `:root.branded` režīmā. Bronza (`--bronze`) un `--signal` nav teksta krāsas, tekstam lieto `--accent`.
- Josla ir `<nav aria-label="Vietne">`, aktīvā sadaļa ir `aria-current="page"`. Lapā ir viens `h1`.
- Konta izvēlne un bloku izvēlne: poga ar `aria-expanded`, tastatūras vadība, Esc aizver, fokuss atgriežas.
- Dialogi (`Jauna nodarbība`, `Gatavs`) ir `<dialog>` ar `showModal()`, fokusa slazds ir pārlūka, un virsraksts ir `aria-labelledby`.
- Priekšskata pārslēgs ir `aria-pressed` vai `aria-expanded` ar skaidru nosaukumu. Paslēpts panelis ir `hidden` (iframe paliek DOM).
- "+" ievietotājs ir redzams arī pie tastatūras fokusa, ne tikai pie peles, un tā nosaukums ir "Pievienot bloku pēc: {bloks}".
- Neaktīvām pogām ir paskaidrojums tekstā blakus, ne tikai `title`.
- `prefers-reduced-motion`: pārejas tiek izslēgtas.

## Ārpus darba robežām

- Nodarbību faili (mācību fails, prezentācija) un modeļu izskats.
- Tumšais režīms.
- Telefona un planšetes optimizācija vietnei.
- Jauna krāsu palete, fonti vai logo (tokenu posms izlaists).
- Modeļa faila redaktors ar formu JSON vietā (atsevišķs darbs).
- Publisks kopienas katalogs, Gemini integrācija.
- Pieteikšanās lapa (`login.html`) un skolas zīmola lapas saturs: tām tiek tikai jaunā josla un galva.
- Teksta redaktora (Tiptap) iekšējā rīkjosla.

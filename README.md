# Heron

Heron ir atvērtā koda rīks interaktīvu mācību materiālu veidošanai tehniskajām profesijām: mehatronikai,
pneimatikai, elektronikai, vadībai. Nodarbības kodols ir **interaktīvi modeļi**: skolotājs maina parametru,
un visi uzreiz redz rezultātu. Gatavu nodarbību eksportē kā **vienu HTML failu**, kas strādā bez interneta un servera.

Nosaukums dots par godu Hēronam no Aleksandrijas.

![Prezentācijas slaids ar PID modeli](docs/screenshots/prezentacija-pid.png)

> **In English.** Heron is an open-source tool for teachers of technical subjects (mechatronics, pneumatics,
> electronics, control, IT). A lesson is built around tested interactive models, such as a PID loop, a pneumatic
> cylinder or a subnet calculator, and is exported as one self-contained HTML file that works offline: one file for
> students and one for presenting in class. An AI (Gemini) can write a first draft of a lesson. The interface and the
> documentation are in Latvian; the code and its comments are in English. Licence: EUPL-1.2.

> Statuss: darbojas pilotā vienā skolā. Formāts un API vēl var mainīties. Specifikācijas:
> [0. posms](docs/SPEC-0-prototips.md), [0.1 eksporta mērķi](docs/SPEC-0.1-eksporta-merki.md),
> [modeļa fails](docs/MODELA-FAILS.md).

## Ko Heron prot

- **Bloki:** teksts, formula, attēls, interaktīvs modelis, jautājumi pašpārbaudei, skolotāja piezīme, SQL vaicājums
  sagatavotā datubāzē un īsa JavaScript programma ar gaidīto izvadi.
- **Modeļi:** PID regulators, 2-pozīciju regulators, cilindra spēks un ātrums, pneimatikas shēmas soļi, Oma likums un
  dalītāji, RC un RL uzlāde, formulu kalkulators, "Atrodi kļūdu shēmā", apakštīklu (CIDR) kalkulators un OSI
  iekapsulēšana. Katra modeļa fiziku pārbauda testi ar zināmām vērtībām.
- **Savi modeļi** bez koda: deklaratīvs fails ar parametriem, formulām un testiem ([apraksts](docs/MODELA-FAILS.md),
  paraugi mapē `examples/models`). Tos var kopīgot ar kolēģiem.
- **AI melnraksts:** skolotājs ieraksta tēmu un ilgumu, AI uzraksta nodarbību, un Heron to pārbauda pirms atvēršanas
  redaktorā. AI aizpilda tikai modeļu iestatījumus, simulāciju kodu tas neraksta.
- **Avotu glabātuve, konti ar OpenID Connect pieteikšanos, skolas zīmols un atsauksmes.**

## Kā palaist

Vajadzīgs [Node.js](https://nodejs.org) 24 vai jaunāks un [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm build
pnpm start
```

Pārlūkā atver http://127.0.0.1:8080. Bez pieteikšanās iestatījumiem serveris strādā vienam cilvēkam un tikai šajā
datorā. Izstrādei otrā logā palaid `pnpm dev`: tad izmaiņas kodā redzamas uzreiz, un dati nāk no `pnpm start`.

![Redaktors: lapas, bloki un priekšskatījums](docs/screenshots/redaktors.png)

Sākumlapā ir gatavās nodarbības un poga jaunas nodarbības veidošanai. Redaktorā maina tekstu, formulas, jautājumus un modeļa vērtības, blakus uzreiz redzams rezultāts.

Tekstu un formulas redaktorā veido vizuāli: ar rīkjoslu, tabulām un formulu pogām. Poga **Markdown** vai **LaTeX** parāda
pierakstu, ko var arī ielīmēt no citurienes. Formulu teksta vidū Markdown pierakstā liek starp dolāra zīmēm: `$K_p$`.

Melnraksti glabājas serverī, kontā; kamēr serveris izmaiņas nav saņēmis, pārlūkā ir to kopija. Nodarbību pārnes ar
avota failu (JSON): redaktorā lejupielādē, citā Heron atver sākumlapā. Attēli avota failā ir iekšā.

### Titulslaids un izkārtojums

Sadaļā **Par nodarbību** raksta mērķi un nodarbības datumu un izvēlas titulslaidu: tumšu, gaišu, ar attēlu vai bez tā.
Katrai lapai bez modeļa var izvēlēties slaida izkārtojumu: viena sleja, divas slejas, attēls pa kreisi vai pa labi.
Mācību failā mērķis ir pirmās lapas sākumā, izkārtojums to neietekmē.

## Avotu glabātuve

Glabātuvē krāj materiālus, no kuriem top nodarbības: PDF, attēlus (PNG, JPEG, WebP, GIF, AVIF, SVG), EPUB, Word (.docx),
Excel (.xlsx), PowerPoint (.pptx), CSV, Markdown, tekstu un tīmekļa saites. Failu pievieno ar pogu, ievelk lapā vai ielīmē
ar Ctrl+V; viens fails drīkst būt līdz 95 MB. To pašu failu glabātuve otrreiz neglabā.

Katram avotam ir priekšskatījums, piezīmes, birkas un tiesību dati (autors, īpašnieks, licence, izcelsme, saite). Meklēšana
atrod vārdus visos šajos laukos, arī bez garumzīmēm. Faila iekšējā tekstā tā pagaidām nemeklē. PowerPoint failam redzams
tikai teksts un attēli, bez izkārtojuma.

Redaktora bloks **Attēls** ņem attēlu no glabātuves vai uzreiz pievieno jaunu. Autors un licence nodarbībā ierakstās no
glabātuves. Eksportējot lielus attēlus samazina līdz slaida izmēram un iekļauj failā.

## Divi faili no vienas nodarbības

| Fails | Kam | Kas tajā ir |
|---|---|---|
| `<nodarbība>.html` | skolēnam patstāvīgam darbam | lapas, pašpārbaudes, progress; skolotāja piezīmju failā nav |
| `<nodarbība>-prezentacija.html` | skolotājam stundā | slaidi, jautājumi klasei, prezentētāja logs ar piezīmēm |

Abus failus atver ar dubultklikšķi, internets nav vajadzīgs. Prezentācijas failā ir piezīmes un pareizās atbildes,
tāpēc skolēniem dod tikai mācību failu.

Taustiņi prezentācijā:

| Taustiņš | Darbība |
|---|---|
| bultiņas, atstarpe, PageUp/PageDown (pults) | pāršķirt slaidu |
| **S** | prezentētāja logs: piezīmes, nākamais slaids, taimeris, slēgto parametru atslēgšana |
| **F** | pilnekrāns |
| **B** | melns ekrāns |
| **Esc** | slaidu pārskats; tur var arī izdrukāt 1 vai 4 slaidus lapā |

Pilnekrānā pirmais **Esc** nospiediens beidz pilnekrānu, otrais atver pārskatu.

## Skolas zīmols

Bez skolas zīmola faili ir Heron izskatā. Sākumlapas poga **Skolas zīmols** atver logo, krāsu un fontu izvēli. Zīmolu saņem visi priekšskatījumi un lejupielādētie
faili, bet nodarbības avota failā tā nav, tāpēc to pašu nodarbību var izmantot cita skola. Ja skolas krāsa ir pārāk gaiša,
tekstam automātiski ņem tumšāku toni. Grafiku krāsas zīmols nemaina.

Zīmols ir viens visiem vietnes lietotājiem, un to maina tikai administrators. Uz citu Heron to pārnes ar zīmola failu,
un to pašu failu saprot arī komandrinda:

```bash
pnpm heron export examples/pid-ievads.json --brand skolas-zimols.json -o dist
```

Fonts failu palielina par 100–200 KB. Savu fontu pievieno tikai tad, ja tā licence ļauj to izplatīt dokumentā.

### Eksports ar komandrindu

Vispirms vajadzīgs `pnpm build`.

```bash
pnpm heron export examples/pid-ievads.json -o dist
pnpm heron export examples/pid-ievads.json --target training -o dist/pid-ievads.html
pnpm heron export examples/pid-ievads.json --target presentation -o dist/pid-ievads-prezentacija.html
```

Viena lapa ir viens slaids. Ja saturs neietilpst 1280×720, eksports par to brīdina. Lapai vai blokam ar lauku
`"visibleIn": ["training"]` vai `["presentation"]` norāda, kurā failā tas redzams; bez lauka tas ir abos.

## Savs serveris

Viens konteiners rāda vietni un glabā kontus, melnrakstus, avotus, zīmolu un atsauksmes. Dati ir mapē `/data`: datubāze
`heron.db` un faili `files/`.

```bash
docker build -t heron:latest .
```

```bash
docker run --rm -p 127.0.0.1:8080:80 -e HERON_WITHOUT_LOGIN=yes -v heron-data:/data heron:latest
```

Šādi Heron strādā vienam cilvēkam bez pieteikšanās: kurš var atvērt vietni, tas var visu lasīt un dzēst. Vairākiem
lietotājiem vajag OpenID Connect servisu, piemēram, [Pocket ID](https://pocket-id.org). Bez viena vai otra konteiners
nesākas, lai aizmirsts iestatījums neatvērtu datus internetam.

| Mainīgais | Vērtība |
|---|---|
| `HERON_URL` | vietnes adrese, piemēram, `https://heron.skola.lv` |
| `HERON_OIDC_ISSUER` | pieteikšanās servisa adrese |
| `HERON_OIDC_CLIENT_ID`, `HERON_OIDC_CLIENT_SECRET` | klients, kura atgriešanās adrese ir `HERON_URL` + `/auth/callback` |
| `HERON_GROUP` | grupa, kas drīkst lietot Heron; noklusējums `heron` |
| `HERON_ADMIN_GROUP` | administratoru grupa; noklusējums `heron-admin` |

Grupas servisam jādod laukā `groups`. Konts rodas pirmajā pieteikšanās reizē. Grupas pārbauda katrā pieteikšanās reizē,
un pieteikšanās der 7 dienas; ja piekļuve jāslēdz uzreiz, administrators to dara lapā **Konts**.

Melnraksti un avoti ir redzami tikai to īpašniekam, arī administratoram ne. Avotu var kopīgot: tad citi to redz un lieto,
bet nemaina. Atsauksmes par Heron sūta ar pogu **Atsauksme**, un administrators uz tām atbild. Kas pieder kontam, to
glabā arī datubāzes kopijas, tāpēc izdzēsta konta dati pazūd tikai tad, kad beidzas kopiju glabāšanas laiks.

Nodarbības melnrakstu ar AI var izveidot bez iestatījumiem: Heron sagatavo uzdevumu, ko skolotājs ielīmē jebkurā AI
tērzēšanā. Lai Heron pats sūtītu uzdevumu Google Gemini, vajag API atslēgu. Tā paliek serverī, un pārlūks to neredz.

| Mainīgais | Vērtība |
|---|---|
| `GEMINI_API_KEY` | Gemini API atslēga ([Google AI Studio](https://aistudio.google.com/apikey)) |
| `GEMINI_MODEL` | modelis; noklusējums `gemini-flash-latest` |
| `HERON_AI_DAILY_LIMIT` | cik melnrakstu katrs lietotājs var izveidot dienā; noklusējums 20 |

Modeli, domāšanas līmeni (noklusējums vidējs) un dienas limitu administrators var mainīt lapā **Konts**. Tad vides
mainīgie ir tikai noklusējums, uz ko var atgriezties ar pogu **Servera noklusējumi**. Atslēgu maina tikai servera iestatījumos.

Datubāzes kopija, kamēr serveris strādā (izveido `/data/heron-backup.db` un to pārbauda):

```bash
docker exec heron node packages/server/src/backup.ts
```

Bez Docker: `pnpm build`, tad `pnpm start`. Dati tad ir mapē `data`.

## Komandas

| Komanda | Ko dara |
|---|---|
| `pnpm dev` | vietne ar izmaiņām uzreiz; dati nāk no `pnpm start`, kam jāstrādā otrā logā |
| `pnpm start` | serveris ar uzbūvēto vietni un glabātuvi, http://127.0.0.1:8080 |
| `pnpm build` | tipu pārbaude, atskaņotāji un vietne (`packages/site/dist`) |
| `pnpm test` | vienību, fizikas un komponentu testi |
| `pnpm test:e2e` | eksportēto failu un vietnes pārbaude Chromium un Firefox bez tīkla (pirms tam `pnpm exec playwright install --with-deps chromium firefox`) |
| `pnpm test:e2e:docker` | tas pats Playwright Docker attēlā, ja datorā nav pārlūku bibliotēku |
| `pnpm lint` | koda stila pārbaude |
| `pnpm check:licences` | atkarību licenču pārbaude |

## Uzbūve

| Mape | Saturs |
|---|---|
| `packages/schema` | nodarbības formāts (Zod shēma, JSON Schema) |
| `packages/models` | interaktīvie modeļi un to fizikas kodols |
| `packages/player` | divi atskaņotāji: mācību un prezentācijas |
| `packages/ai` | AI adapteris (Gemini) un nodarbības melnraksta uzdevums |
| `packages/export` | komandrinda: nodarbības JSON → HTML faili |
| `packages/server` | vietnes serveris: pieteikšanās, konti, melnraksti, avoti, atsauksmes (Hono, SQLite) |
| `packages/site` | sākumlapa, redaktors, glabātuve, skolas zīmols, konts, atsauksmes |
| `examples` | paraugnodarbības |

## Līdzdalība

Kļūdas un ieteikumus raksti GitHub *Issues*. Kā palaist testus un ko ievērot kodā: [CONTRIBUTING.md](CONTRIBUTING.md).
Par drošības problēmām raksti privāti, kā aprakstīts [SECURITY.md](SECURITY.md).

## Licence

Kods: [EUPL-1.2](LICENSE). Mācību saturs pēc noklusējuma: CC BY-SA 4.0, katram materiālam norādīta tā metadatos.
Izmantoto atkarību licences: [docs/LICENCES.md](docs/LICENCES.md).

## Iedvesma

START, LBTU kursa materiāls: viens bezsaistes HTML fails ar uzdevumiem, teoriju, pašpārbaudēm un veidlapām.

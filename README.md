# Heron

Heron ir atvērtā koda rīks interaktīvu mācību materiālu veidošanai tehniskajām profesijām: mehatronikai,
pneimatikai, elektronikai, vadībai. Nodarbības kodols ir **interaktīvi modeļi**: skolotājs maina parametru,
un visi uzreiz redz rezultātu. Gatavu nodarbību eksportē kā **vienu HTML failu**, kas strādā bez interneta un servera.

Nosaukums dots par godu Hēronam no Aleksandrijas.

> Statuss: prototips ar sākumlapu un vienkāršu redaktoru. Specifikācijas: [0. posms](docs/SPEC-0-prototips.md),
> [0.1 eksporta mērķi](docs/SPEC-0.1-eksporta-merki.md).

## Kā palaist

Vajadzīgs [Node.js](https://nodejs.org) 24 vai jaunāks un [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Pārlūkā atver adresi, ko parāda `pnpm dev`. Sākumlapā ir gatavās nodarbības un poga jaunas nodarbības veidošanai.
Redaktorā maina tekstu, formulas, jautājumus un modeļa vērtības, blakus uzreiz redzams rezultāts.

Tekstu un formulas redaktorā veido vizuāli: ar rīkjoslu, tabulām un formulu pogām. Poga **Markdown** vai **LaTeX** parāda
pierakstu, ko var arī ielīmēt no citurienes. Formulu teksta vidū Markdown pierakstā liek starp dolāra zīmēm: `$K_p$`.

Melnraksti glabājas tikai tajā pārlūkā, kurā tie veidoti. Tos pārnes ar avota failu (JSON): redaktorā lejupielādē,
citā datorā atver sākumlapā. Attēlus redaktors vēl neprot pievienot; nodarbību ar attēliem eksportē ar komandrindu.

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

Sākumlapas poga **Skolas zīmols** atver logo, krāsu un fontu izvēli. Zīmolu saņem visi priekšskatījumi un lejupielādētie
faili, bet nodarbības avota failā tā nav, tāpēc to pašu nodarbību var izmantot cita skola. Ja skolas krāsa ir pārāk gaiša,
tekstam automātiski ņem tumšāku toni. Grafiku krāsas zīmols nemaina.

Zīmols glabājas pārlūkā. Uz citu datoru to pārnes ar zīmola failu, un to pašu failu saprot arī komandrinda:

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

Vietne ir statiski faili, datus tā serverī neglabā.

```bash
docker build -t heron:latest .
```

```bash
docker run --rm -p 8080:80 heron:latest
```

Pieteikšanās Heron pagaidām nav. Gatavo prezentāciju failos ir skolotāja piezīmes, tāpēc publiski pieejamu vietni
vajag aizsargāt, piemēram, ar Cloudflare Access.

## Komandas

| Komanda | Ko dara |
|---|---|
| `pnpm dev` | sākumlapa un redaktors pārlūkā, izmaiņas redzamas uzreiz |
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
| `packages/export` | komandrinda: nodarbības JSON → HTML faili |
| `packages/site` | sākumlapa un redaktors |
| `deploy` | nginx iestatījumi vietnei |
| `examples` | paraugnodarbības |

## Licence

Kods: [EUPL-1.2](LICENSE). Mācību saturs pēc noklusējuma: CC BY-SA 4.0, katram materiālam norādīta tā metadatos.
Izmantoto atkarību licences: [docs/LICENCES.md](docs/LICENCES.md).

## Iedvesma

START, LBTU kursa materiāls: viens bezsaistes HTML fails ar uzdevumiem, teoriju, pašpārbaudēm un veidlapām.

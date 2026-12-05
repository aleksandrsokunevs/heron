# Informācijas arhitektūra: Heron vietne

Pamatā ir [DESIGN_BRIEF.md](DESIGN_BRIEF.md). Šis dokuments paplašina esošo struktūru: Vite vairāku lapu vietne, katrai lapai savs Lit elements, adreses ir `.html` faili ar `?` un `#` parametriem. Jaunas maršrutēšanas nav.

## Vietnes karte

- **Nodarbības** `/` (`index.html`): mani melnraksti; tukšā stāvoklī iepazīstināšana un paraugi
  - Jauna nodarbība: dialogs šajā lapā (tukša vai no parauga)
  - Redaktors `edit.html?draft={id}`: darba režīms, pieder sadaļai Nodarbības
    - Par nodarbību: pirmais punkts lapu sarakstā (iestatījumi, tiesību metadati)
    - Lapa N: lapu sarakstā
    - Gatavs: dialogs redaktorā (pārbaude un trīs faili)
  - Priekšskats: mācību fails `preview-training.html?draft={id}` vai `?lesson={paraugs}`, atveras jaunā cilnē
  - Priekšskats: prezentācija `preview-presentation.html?draft={id}` vai `?lesson={paraugs}`
- **Modeļi** `models.html`: modeļu bāze
  - Modeļa redaktors `models.html#jauns` vai `#{id}`: atsevišķs skats, saraksts paslēpts
  - Pieprasīt modeli: dialogs šajā lapā
- **Avoti** `library.html`: avotu glabātuve
  - Avots `library.html#{id}`: atsevišķs skats, kā tagad
- **Konta izvēlne** (josla, labajā pusē)
  - Konts `account.html`
  - Atsauksmes `feedback.html` (lietotājam "Manas atsauksmes", administratoram "Saņemtās atsauksmes")
  - Skolas zīmols `brand.html` (tikai administratoram)
  - Iziet (`POST /api/logout`, kā tagad Konta lapā)
- **Ārpus joslas**
  - Pieteikšanās `login.html?to={adrese}`: bez joslas, tikai logo
  - Ieteikt uzlabojumu: dialogs `<heron-me>`, pieejams no jebkuras lapas

Dziļums nepārsniedz divus līmeņus: sadaļa → viens objekts (melnraksts, modelis, avots). Dialogi nav līmenis.

## Navigācijas modelis

- **Galvenā navigācija**: josla `<heron-bar>` visās lapās, izņemot redaktoru un pieteikšanos.
  - Kreisajā pusē logo (saite uz Nodarbībām), tad trīs sadaļas: **Nodarbības · Modeļi · Avoti**. Vairāk sadaļu nebūs: jauna sadaļa vispirms jāpamato ar biežumu.
  - Aktīvā sadaļa: `aria-current="page"` un bronzas apakšlīnija. Modeļa vai avota skatā sadaļa paliek aktīva.
- **Sekundārā navigācija**:
  - redaktorā lapu saraksts kreisajā pusē (Par nodarbību, 1., 2., …);
  - Modeļos un Avotos objekta skatā saite "‹ Modeļi" / "‹ Avoti" atgriež pie saraksta (`#` notīrīts);
  - Modeļu lapā sadaļām ir virsraksti (`h2`), bez cilnēm.
- **Lietotāja navigācija** (joslas labā puse):
  - poga "Ieteikt uzlabojumu" (atver dialogu);
  - konta poga ar vārdu un neizlasīto atsauksmju skaitu → izvēlne: Konts, Atsauksmes, Skolas zīmols (admin), Iziet.
- **Redaktora josla**: logo (uz Nodarbībām) · nodarbības nosaukums · saglabāšanas statuss · Atsaukt · **Gatavs** · konta poga. Sadaļu saišu nav. Uz Modeļiem redaktors ved tikai no bloku izvēlnes ("Pārvaldīt modeļus", jaunā cilnē, kā tagad).
- **Šauri ekrāni**: hamburgera izvēlnes nav. No 1024 px josla ietilpst ar pilniem nosaukumiem, šaurākā ekrānā tā pārnesas otrā rindā (bez sāniskas ritināšanas).

## Satura hierarhija

### Nodarbības (ar melnrakstiem)
1. Lapas galva: `h1` "Nodarbības", poga **Jauna nodarbība** (primary), "Atvērt avota failu". Tie ir divi biežākie sākumi.
2. Mani melnraksti, jaunākie augšā: nosaukums, labots {datums}, Atvērt (viss rindas laukums), Dzēst. Tas ir darbs, pie kura atgriežas.
3. Meklēšanas lauks virs saraksta, ja melnrakstu ir vairāk par 8.
4. Brīdinājums par vecajiem pārlūka melnrakstiem (ja ir): tikai tad, kad attiecas.
5. Piezīme zem saraksta: melnrakstus redzi tikai tu, nodošanai lieto avota failu.

### Nodarbības (tukšais stāvoklis: nav neviena melnraksta)
1. Silts teikums: kas ir Heron un ko tu iegūsi (divi faili, bez interneta).
2. **Jauna nodarbība** un paraugi tieši lapā (tās pašas kartītes kā dialogā), lai pirmais solis ir redzams.
3. "Izmēģini modeli": PID demo ar padomu, kā kustība.

### Jauna nodarbība (dialogs)
1. Tukša nodarbība: pirmā izvēle, īss paskaidrojums.
2. Paraugi: nosaukums, fakti (lapas, slaidi, jautājumi), poga "Sākt no šī". Sekundāri pie katra: Atvērt mācību failu, Atvērt prezentāciju, Lejupielādēt.
3. "Atvērt avota failu" kā trešais ceļš (failam no kolēģa).

### Redaktors
1. Forma izvēlētajai lapai (vai "Par nodarbību"): šeit paiet 80 % laika.
2. Lapu saraksts: kur esi nodarbībā, kurā lapā ir problēma.
3. Josla: statuss un "Gatavs", vienmēr redzami.
4. Priekšskats: palīgs, ko var paslēpt.

### Gatavs (dialogs)
1. Pārbaudes rezultāts: "Viss kārtībā" vai problēmu saraksts ar "Parādīt".
2. Mācību fails: skolēnam patstāvīgam darbam (lejupielādēt, atvērt).
3. Prezentācija: tev klasē.
4. Avota fails: lai labotu vēlāk vai iedotu kolēģim.

### Modeļi
1. Lapas galva: `h1` "Modeļu bāze", ievads, **Jauns modelis** (primary), "Importēt failu", "Pieprasīt modeli".
2. Mani modeļi: tas, ko skolotājs pats veido un lieto.
3. Kopīgotie modeļi (ja ir).
4. Iebūvētie modeļi pa jomām ar "Rādīt redaktorā".

### Modeļa redaktors (`#jauns`, `#{id}`)
1. "‹ Modeļi", nosaukums, Saglabāt (primary), Lejupielādēt, Aizvērt.
2. Fails (JSON) un pārbaudes stāvoklis ar problēmu sarakstu.
3. Priekšskats blakus.
4. AI palīgs: vēlme → uzdevums → atbilde (salokāms, atvērts jaunam modelim).

### Avoti
Struktūra paliek: pievienošana, meklēšana un filtri, saraksts, izvēlētā avota skats `#{id}`. Mainās tikai josla un lapas galva.

### Konts, Atsauksmes, Skolas zīmols
Josla + lapas galva (`h1`, ievads), saturs paliek.

## Lietotāja plūsmas

### Pirmā nodarbība (jauns skolotājs)
1. Pieteicas (`login.html` → Pocket ID) un nonāk Nodarbībās.
2. Redz tukšo stāvokli: kas ir Heron, paraugi, Jauna nodarbība.
3. Izvēlas:
   - paraugu → "Sākt no šī" → melnraksts no parauga → redaktors;
   - tukšu → redaktors ar "Par nodarbību" un vienu tukšu lapu.
4. Redaktorā labo tekstu, pievieno blokus ar "+", skatās priekšskatā.
5. Spiež **Gatavs**:
   - ja ir problēmas → "Parādīt" → redaktors atver lapu → labo → atkal Gatavs;
   - ja viss kārtībā → lejupielādē mācību failu un/vai prezentāciju.
6. Atgriežoties redz melnrakstu Nodarbību saraksta augšā.

### Atgriešanās pie darba
1. Atver vietni → Nodarbības → melnraksts saraksta augšā (vai meklē).
2. Klikšķis uz rindas → redaktors pēdējā stāvoklī.

### Bloka pievienošana
1. Redaktorā pie bloka vai lapas beigās "+".
2. Izvēlne: bloku veidi ar aprakstu, modeļi pa jomām un no bāzes, meklēšana.
   - Vajadzīgā modeļa nav izvēlnē → "Pārvaldīt modeļus" (Modeļi jaunā cilnē) → atzīmē vai izveido → atgriežas, izvēlne atjaunojas.
3. Bloks ievietots šajā vietā, fokuss tā pirmajā laukā.

### Sava modeļa izveide
1. Modeļi → Jauns modelis → `#jauns`.
2. Raksta vēlmi → kopē uzdevumu uz AI → ielīmē atbildi → pārbaude:
   - problēmas → labo JSON vai prasa AI vēlreiz;
   - viss iziet → Saglabāt → modelis "Mani modeļi" sarakstā un redaktora izvēlnē.
3. "‹ Modeļi" atgriež pie saraksta.

### Modelis, ko nevar aprakstīt failā
1. Modeļi → Pieprasīt modeli (dialogs) → apraksts → Sūtīt.
2. Pieprasījums ir atsauksme ar veidu "modelis"; atbilde parādās Atsauksmēs (skaits uz konta pogas).

### Administrators: atsauksmes
1. Konta pogā redz jauno skaitu → izvēlne → Atsauksmes → atbild un liek statusu.

## Nosaukumi

| Jēdziens | UI nosaukums | Piezīmes |
|---|---|---|
| Sadaļa ar melnrakstiem | Nodarbības | Joslā un `h1`. Nav "Sākums". |
| Lietotāja nodarbība serverī | melnraksts | "Mani melnraksti". Nodarbība ir arī gatavais saturs; "melnraksts" ir tas, ko labo. |
| Gatavās nodarbības no Heron | paraugs | Agrāk "Gatavās nodarbības". |
| Darba vide | redaktors | |
| Nodarbības daļa | lapa | Prezentācijā tā var būt vairāki slaidi; "slaids" tikai prezentācijas kontekstā. |
| Lapas sastāvdaļa | bloks | "Pievienot bloku". |
| Fails skolēnam | mācību fails | |
| Fails rādīšanai | prezentācija | |
| JSON nodarbības fails | avota fails | "Atvērt avota failu", "Lejupielādēt avota failu". |
| Sadaļa ar modeļiem | joslā Modeļi, `h1` Modeļu bāze | |
| Lietotāja modeļa fails | modeļa fails | `.heron-model.json` |
| Sadaļa ar failiem un attēliem | joslā Avoti, `h1` Avotu glabātuve | |
| Ziņa par Heron | atsauksme | Poga "Ieteikt uzlabojumu", lapa "Atsauksmes". |
| Pārbaude un lejupielāde | Gatavs | Poga un dialoga virsraksts "Nodarbība gatava?". |
| Nodarbības iestatījumi | Par nodarbību | Kā tagad. |

## Komponenšu atkārtota lietošana

| Komponente | Kur | Atšķirības |
|---|---|---|
| `<heron-bar>` | Nodarbības, Modeļi, Avoti, Konts, Atsauksmes, Skolas zīmols | Aktīvā sadaļa; konta lapās (Konts, Atsauksmes, Zīmols) neviena sadaļa nav aktīva. |
| Redaktora josla | Redaktors | Bez sadaļām, ar statusu, Atsaukt, Gatavs. |
| Konta poga un izvēlne (`<heron-me>`) | `<heron-bar>`, redaktora josla | Admin redz Skolas zīmolu un "Saņemtās atsauksmes". |
| Lapas galva (`h1` + ievads + darbības) | Visas lapas ar joslu | Darbību skaits: 0–3. |
| Objekta skats ar "‹ Atpakaļ" | Modeļa redaktors, avots | `#{id}` adrese, saraksts paslēpts. |
| Tukšais stāvoklis | Nodarbības, Mani modeļi, Avoti, Atsauksmes | Teksts + viena darbība. |
| Parauga kartīte | Nodarbību tukšais stāvoklis, Jauna nodarbība dialogs | Tā pati komponente. |
| `<dialog>` ar virsrakstu un pogām | Jauna nodarbība, Gatavs, Pieprasīt modeli, Ieteikt uzlabojumu, avota attēla izvēle | Vienādas atkāpes un pogu rinda labajā pusē. |
| Problēmu saraksts ar "Parādīt" | Gatavs dialogs, redaktora problēmu bloks | |
| Izvēlne (popover ar tastatūru) | Konta izvēlne, bloku izvēlne | Bloku izvēlnē ir meklēšana un grupas. |

## Satura pieaugums

- **Melnraksti**: aug ar katru skolotāju. Kārtoti pēc pēdējās labošanas, meklēšana pēc nosaukuma no 9 melnrakstiem. Lappušošanas nav (serveris jau atdod visus).
- **Mani un kopīgotie modeļi**: aug lēnāk. Kārtoti pēc nosaukuma, meklēšana no 9 modeļiem. Publisks katalogs (4. posms) būs jauns skats sadaļā Modeļi, nevis jauna sadaļa.
- **Iebūvētie modeļi**: fiksēts saraksts pa jomām.
- **Avoti**: jau ir meklēšana, veida, birkas un īpašnieka filtri.
- **Atsauksmes**: hronoloģiski, admin filtrē pēc statusa (kā tagad).
- **Paraugi**: daži; ja to būs vairāk par 6, dialogā pievieno filtru pēc jomas.

## Adrešu stratēģija

- Paliek esošie `.html` faili, nekas netiek pārdēvēts (grāmatzīmes, e2e un serveris nemainās).
- `?` identificē dokumentu, ko lapa ielādē: `edit.html?draft={id}`, `preview-*.html?draft={id}|lesson={id}`, `login.html?to={adrese}`.
- `#` ir skats tajā pašā lapā, ko var atvērt ar saiti un atgriezties ar "Atpakaļ": `library.html#{id}`, `models.html#jauns`, `models.html#{id}`. `hashchange` atjauno skatu, pārlūka "Atpakaļ" strādā.
- Dialogi (Jauna nodarbība, Gatavs, Pieprasīt modeli) adresi nemaina.
- Redaktora lapas izvēle adresē netiek glabāta (kā tagad).

# Dizaina pārskats: Heron vietne

Salīdzināts ar: `.design/vietne/DESIGN_BRIEF.md`
Filozofija: Dieter Rams (funkcionālisms)
Datums: 2026-12-05

Brief paredz **tikai datoru** (dizains 1280 px, jāstrādā no 1024 px) un **bez tumšā režīma**. Tāpēc ekrānuzņēmumi ir 1280×800 un 1024×768 platumā, telefona, planšetes un tumšā režīma nav. Visi ekrānuzņēmumi uzņemti ar īstiem kontiem (administrators), Playwright Chromium.

## Uzņemtie ekrānuzņēmumi

Mape: `.design/vietne/screenshots/`. Katrs ir divos platumos: `…-desktop-1280.png` (1280×800) un `…-desktop-1024.png` (1024×768).

| Ekrānuzņēmums | Ko rāda |
|---|---|
| `review-lessons-empty-*` | Nodarbības jaunam kontam: paraugi un PID modelis (visa lapa) |
| `review-new-lesson-dialog-*` | Dialogs "Jauna nodarbība" |
| `review-editor-*` | Redaktors: josla, lapu saraksts, forma, priekšskatījums |
| `review-block-menu-*` | Bloku izvēlne no "+" |
| `review-ready-dialog-*` | Dialogs "Gatavs" ar problēmām |
| `review-editor-account-menu-*` | Konta izvēlne redaktorā |
| `review-lessons-drafts-*` | Nodarbības ar melnrakstu |
| `review-account-menu-*` | Konta izvēlne vietnes joslā |
| `review-models-*` | Modeļu bāze (visa lapa) |
| `review-model-editor-*` | Modeļa redaktors `#jauns` |
| `review-library-empty-*` | Avoti, tukšs stāvoklis |
| `review-account-*`, `review-feedback-*`, `review-brand-*` | Konts, Atsauksmes, Skolas zīmols |
| `review-feedback-dialog-*` | Dialogs "Ieteikt uzlabojumu" |

## Kopsavilkums

Vietne tagad atbilst briefa idejai: trīs telpas ar pastāvīgu joslu, melnraksti pirmajā vietā, redaktors ar vienu pogu "Gatavs" un "+" starp blokiem. Izskats ir mierīgs un rasējumam līdzīgs: papīrs, grafīts un matlīnijas, bez ēnām un dekora. Lielākie atradumi ir trīs:
- redaktora josla 1024 px platumā pārlūst divās rindās;
- vairākos skatos ir vairāk par vienu galveno pogu, lai gan briefa 3. princips prasa vienu;
- lapu satura kreisā mala katrā sadaļā ir citā vietā.

## Jālabo (Must fix)

1. **Redaktora josla 1024 px platumā pārlūst divās rindās.**
   - "Ieteikt uzlabojumu" un konta poga aiziet otrajā rindā. Josla aizņem ~100 px un nospiež formu uz leju, lai gan brief prasa *kompaktu* redaktora joslu un vietu formai.
   - Skat. `review-editor-desktop-1024.png`, salīdzini ar `review-editor-desktop-1280.png`, kur josla ir pilna līdz malām.
   - _Labojums:_ redaktora joslā "Ieteikt uzlabojumu" pārcelt konta izvēlnē. Brief saka, ka redaktora joslā ir "konta izvēlne", par atsauksmju pogu tur nekas nav teikts. Vēl var samazināt atstarpes starp pogām. Pārbaudei pievienot e2e: joslas augstums 1024 px platumā ir viena rinda.

2. **Neaktīvo dzēšanas pogu iemesls ir tikai `title`.**
   - Brief (Pieejamība): "Neaktīvām pogām ir paskaidrojums tekstā blakus, ne tikai `title`". Jautājuma atbildes un kalkulatora lieluma dzēšanas pogām (✕) iemesls ir tikai `title` (`editor/block-forms.ts`, `editor/model-forms.ts`). Ekrāna lasītājs un tastatūra to nedabū.
   - _Labojums:_ ja ✕ ir neaktīvs, zem saraksta parādīt `small` ar iemeslu, kā to jau dara pievienošanas pogām. Vai arī `aria-describedby` uz to pašu tekstu.

## Būtu jālabo (Should fix)

1. **Vairāk par vienu galveno pogu vienā skatā.** Briefa 3. princips prasa "Katrā skatā ir viena galvenā poga". Pārkāpumi:
   - Nodarbības jaunam kontam: "Jauna nodarbība" un trīs "Sākt no šī" (`review-lessons-empty-desktop-1280.png`).
   - Dialogs "Jauna nodarbība": "Tukša nodarbība" un trīs "Sākt no šī".
   - Modeļu bāze bez saviem modeļiem: divas "Jauns modelis" pogas, lapas galvā un tukšajā stāvoklī (`review-models-desktop-1024.png`).
   - _Labojums:_ parauga kartītē "Sākt no šī" padarīt par sekundāru pogu ar stiprāku malu. Tukšajā stāvoklī, kur tā pati darbība jau ir lapas galvā, poga sekundāra vai teksta saite ("Sāc ar jaunu modeli augšā"). Kartīti var izcelt ar `:hover` matlīniju.

2. **Satura kreisā mala katrā sadaļā ir citur.** 1280 px platumā:
   - Nodarbībās `h1` sākas pie ~62 px (`.start`, 68rem);
   - Modeļos, Kontā un Atsauksmēs pie ~164 px (`.people`, 72rem un šaurāk);
   - Skolas zīmolā pie ~34 px.

   Pārslēdzoties starp sadaļām, virsraksts lec. Salīdzini `review-lessons-drafts-desktop-1280.png`, `review-account-desktop-1280.png` un `review-brand-desktop-1280.png`.
   - _Labojums:_ viens mainīgais `--page-width` (piem. 68rem) un viens konteiners `site.css` visām lapām ar joslu. Zīmola lapa var palikt divkolonnu, bet ar to pašu kreiso malu.

3. **Atsauksmēs zem tukšā stāvokļa paliek matlīnija.** Tukšais `ul.feedback` saglabā augšējo malu, jo Lit atstāj komentāru mezglus un `:empty` nenostrādā (`review-feedback-desktop-1024.png`).
   - _Labojums:_ ja sarakstā nekā nav, `ul` neattēlot vispār, vai likt tam `hidden`.

4. **Dialoga nosaukums nesakrīt ar pogu.** Poga ir "Ieteikt uzlabojumu", bet dialoga virsraksts ir "Atsauksme par Heron" (`review-feedback-dialog-desktop-1280.png`). IA nosaukumu tabula: poga "Ieteikt uzlabojumu", lapa "Atsauksmes".
   - _Labojums:_ virsrakstu mainīt uz "Ieteikt uzlabojumu", un tad dialoga nosaukums sakritīs ar pogu.

5. **Skolas zīmola lapā neaktīvām pogām nav iemesla.** "Lejupielādēt zīmola failu" un "Noņemt zīmolu" ir neaktīvas, kad zīmols nav iestatīts, bet blakus nav teikts kāpēc (`review-brand-desktop-1280.png`). Lapas saturs gan ir ārpus darba robežām.
   - _Labojums:_ viens `small` teikums "Zīmols vēl nav iestatīts: nav ko lejupielādēt vai noņemt."

6. **Nav `prefers-reduced-motion` noteikuma.** Vietne šobrīd neko neanimē, tāpēc lietotājam tas netraucē. Tomēr brief to prasa skaidri, un nākamā pāreja (piem. kartītes hover) to apietu.
   - _Labojums:_ `site.css` pievienot `@media (prefers-reduced-motion: reduce) { *, ::before, ::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; } }`.

## Var uzlabot (Could improve)

1. **Dublētie stili.**
   - `.search` (meklēšanas rinda) ir gandrīz vienādi `start/start.css` un `models/models.css`. To var pārcelt uz `site.css` kā kopīgu paraugu.
   - Pārklājuma krāsa `rgb(31 42 55 / 45%)` ir tikai `site.css` dialogos, bet attēla izvēlei agrāk bija sava. Tagad tā ir viena, un to būtu vērts saglabāt kā mainīgo `--backdrop`.
2. **Atstarpju skalai trūkst `--space-5`.** Būvējot divreiz nejauši izmantoju neesošo `--space-5`, un tas klusi deva nulli. Var pievienot `--space-5: 1.25rem` vai stylelint noteikumu pret nedefinētiem mainīgajiem.
3. **Konta lapas tabulā tukša kolonna "Darbības"** pašam administratoram (`review-account-desktop-1280.png`). To var paslēpt, ja nevienā rindā nav darbību.
4. **AI palīgs jaunam modelim ir zem ļoti garā JSON lauka.** Lai līdz tam nokļūtu, 1024 px platumā jāritina ~900 px (`review-model-editor-desktop-1024.png`). Jaunam modelim AI palīgs ir galvenais ceļš, tāpēc to var likt virs faila vai JSON lauku jaunam modelim rādīt īsāku (piem. 12 rindas).
5. **Parauga kartītes failu saites** (Atvērt / Lejupielādēt) ir pasvītrotas bronzā un četras katrā kartītē. Tas ir vizuāli skaļi blakus pogai. Mierīgāk būtu nepasvītrots `--accent` teksts ar pasvītrojumu pie hover.
6. **Lapu sarakstā problēmas lapa ir sarkanā krāsā** bez paskaidrojuma, ko sarkanais nozīmē (`review-editor-desktop-1280.png`). Var pievienot `title` vai mazu ✕ zīmi ar nosaukumu "Ir problēmas".

## Kas izdevās labi

- **Josla un orientācija.** Trīs sadaļas ar bronzas apakšlīniju un `aria-current` ir uzreiz saprotamas. Konta izvēlne ir tīra: vienāds solis, atdalītājs pirms "Iziet" un neizlasīto skaits (`review-account-menu-desktop-1280.png`).
- **Darbs pirms skatloga.** Atgriežoties pirmais ir "Mani melnraksti", viss pārējais ir dialogā. Jaunam kontam nākamais solis ir redzams bez ritināšanas 1280×800 (`review-lessons-empty-desktop-1280.png`).
- **Bloku izvēlne** ir labākais jaunais elements. Tā ir tieši vietā, kur bloks nonāks, ar vienas rindas aprakstu katram veidam, meklēšanu un modeļiem pa jomām, bez ikonām un dekora (`review-block-menu-desktop-1280.png`).
- **"Gatavs" dialogs** skaidri pasaka, kam katrs fails domāts un kāpēc to vēl nevar lejupielādēt. Problēmas ir saites, kas ved uz vietu (`review-ready-dialog-desktop-1280.png`).
- **Vienots dialogu paraugs.** Visi pieci dialogi ir vienādi: virsraksts, saturs, pogas labajā pusē, Esc un fokusa atgriešana.
- **Pieejamība ir pārbaudīta testos, ne tikai solīta.** E2e audits mēra kontrastu abos izskatos (Heron un skolas zīmols ar gaišu krāsu) visās lapās un dialogos. Pārbauda arī vienu `h1` un nosaukumus. Testi pārbauda arī tastatūras ceļus izvēlnēs un "+" redzamību pie fokusa.
- **Rams pa īstam.** Nav ēnu, gradientu vai ikonu rindu. Hierarhiju veido izmērs, svars un atstarpes. Siltums ir tekstā ("Vieglāk ir sākt no parauga…"), ne krāsā.

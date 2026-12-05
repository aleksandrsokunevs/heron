# Modeļa fails (`heron-model`, versija 1)

Modeļa fails apraksta interaktīvu modeli **bez koda**. Fails ir JSON. Heron pats aprēķina formulas un simulāciju, pārbauda vienības un palaiž faila testus. Modeli var lietot tikai tad, ja visi testi iziet. Tāpēc failu var droši dalīt: tas var tikai rēķināt, nevis palaist programmu.

Faila nosaukums: `<id>.heron-model.json`. Paraugi: [`examples/models/`](../examples/models/).

Modeļu bāzē (vietnē sadaļa "Modeļu bāze") failu var izveidot, importēt, lejupielādēt un kopīgot. Redaktors to ieliek nodarbībā kā bloku `"model": "custom"`. Nodarbība glabā savu faila kopiju, tāpēc eksportētais fails strādā bez servera un nemainās, ja modeli bāzē vēlāk labo.

## Uzbūve

```json
{
  "format": "heron-model",
  "version": 1,
  "id": "rc-uzlade",
  "title": "Kondensatora uzlāde",
  "area": "electronics",
  "summary": "Ko modelis rāda un ko skolēns no tā saprot.",
  "meta": { "authors": ["Vārds Uzvārds"], "license": "CC-BY-SA-4.0", "origin": "No kurienes formulas" },
  "params": [{ "name": "R", "label": "Pretestība", "unit": "kΩ", "value": 10, "min": 1, "max": 100, "step": 1 }],
  "values": [{ "name": "tau", "label": "Laika konstante", "unit": "s", "formula": "R * C" }],
  "simulation": {
    "time": { "unit": "s", "end": "5 * tau", "steps": 200 },
    "states": [{ "name": "u", "label": "Spriegums", "unit": "V", "initial": "0", "rate": "(U - u) / (R * C)" }],
    "curves": [{ "name": "i", "label": "Strāva", "unit": "mA", "formula": "(U - u) / R" }]
  },
  "view": [
    { "type": "chart", "lines": ["u", "U"] },
    { "type": "values", "show": ["tau"] }
  ],
  "tests": [{ "name": "τ = R·C", "params": { "R": 10 }, "expect": { "tau": 1 } }]
}
```

| Lauks | Nozīme |
|---|---|
| `id` | Mazie latīņu burti, cipari un `-`. |
| `area` | `control`, `pneumatics`, `electronics`, `mechanics` vai `common`. |
| `params` (1–8) | Slīdņi. `value` ir sākuma vērtība, `step` nav obligāts. |
| `values` (0–12) | Aprēķina no parametriem un iepriekšējām vērtībām. |
| `simulation.time` | `unit` (noklusējums `s`), `end` (formula vai skaitlis laika vienībā), `steps` (20–1000, noklusējums 200). |
| `simulation.states` (1–4) | Lielumi, kas mainās laikā: `initial` un `rate`. `rate` ir izmaiņas ātrums, tā vienība ir stāvokļa vienība sekundē. Integrē ar RK4. |
| `simulation.curves` (0–6) | Lielumi katrā brīdī no `t`, stāvokļiem un iepriekšējām līknēm. |
| `view` (1–4) | `chart`: līdz 2 laikā mainīgām līknēm un līdz 2 vienībām; parametri un vērtības ir horizontālas līnijas, otra vienība ir uz labās ass. `values`: parametri un vērtības. |
| `tests` (1–20) | `params` atšķiras no sākuma vērtībām. `at` ir laika brīdis, kas vajadzīgs stāvokļiem un līknēm. `expect` ir gaidītās vērtības to vienībās. `tolerance` ir relatīva, noklusējums 0,001. |

## Formulas

- `+ - * / ^`, iekavas, `pi` un funkcijas `sqrt sin cos tan exp ln log abs min max step`.
- `min(a; b)` un `max(a; b)` ierobežo. `step(x)` ir 0, kamēr x < 0, un 1 no tā brīža, kad x ≥ 0, piemēram, `step(t - t_on)`. Argumentus atdala ar `;` vai `,`.
- Nosaukumos ir burti un cipari, apakšraksts aiz `_` (`U_1`). Nosaukumi `tau`, `omega` u.c. tiek rādīti kā τ, ω. Rezervēti: `t`, `pi`, `model` un funkciju nosaukumi.
- Pie skaitļiem nedrīkst rakstīt vienības. Konstantes, piemēram, atmosfēras spiedienu, ieliek kā parametru vai vērtību. Formula bez nosaukumiem (`"0"`, `"9.81"`) nozīmē vērtību lieluma paša vienībā.
- Vienības pārrēķina Heron. Formulas vienībai jāsakrīt ar norādīto, citādi fails nav derīgs.
- Pieejamās vienības: m, g, t, s, min, h, A, K, °C, l, N, Pa, bar, J, W, V, Ω, S, F, H, C, T, Wb, Hz, rad, °, %, apgr ar priedēkļiem n µ m c d k M G un pakāpēm (`mm²`, `m/s`, `l/min`, `1/min`).
- Formulā var lietot tikai to, kas ir definēts agrāk:
  - vērtībās: parametrus un iepriekšējās vērtības;
  - `initial` un `end`: arī vērtības;
  - līknēs un `rate`: arī `t`, stāvokļus un līknes.

## Ko failā nevar aprakstīt

Loģiku ar stāvokļu mašīnām, tabulas, animētas shēmas un notikumu secības. Šādam modelim vietnē ir poga **"Pieprasīt modeli"**. Pieprasījums aizies administratoram kā atsauksme, un modeli var pievienot kā iebūvētu komponenti.

## AI palīgs

Modeļu bāze sagatavo uzdevumu jebkuram AI ar šo formātu, paraugu un prasību pēc testiem (`modelPrompt` failā `packages/models/src/custom/prompt.ts`). AI atbildi ielīmē atpakaļ, un Heron to pārbauda tāpat kā jebkuru failu.

## Formāta maiņa

Versija ir laukā `version`. Jauna versija nedrīkst sabojāt vecus failus: Heron lasa visas versijas, kas jebkad publicētas.

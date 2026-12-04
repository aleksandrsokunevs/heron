# Heron

Heron ir atvērtā koda rīks interaktīvu mācību materiālu veidošanai tehniskajām profesijām: mehatronikai,
pneimatikai, elektronikai, vadībai. Nodarbības kodols ir **interaktīvi modeļi**: skolotājs maina parametru,
un visi uzreiz redz rezultātu. Gatavu nodarbību eksportē kā **vienu HTML failu**, kas strādā bez interneta un servera.

Nosaukums dots par godu Hēronam no Aleksandrijas.

> Statuss: 0. posms (prototips). Skat. [specifikāciju](docs/SPEC-0-prototips.md).

## Kā palaist

Vajadzīgs [Node.js](https://nodejs.org) 24 vai jaunāks un [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm test
pnpm build
```

## Uzbūve

| Mape | Saturs |
|---|---|
| `packages/schema` | nodarbības formāts (Zod shēma, JSON Schema) |
| `packages/models` | interaktīvie modeļi un to fizikas kodols |
| `packages/player` | atskaņotājs: apmācības un prezentācijas režīms |
| `packages/export` | komandrinda: nodarbības JSON → viens HTML fails |
| `examples` | paraugnodarbības |

## Licence

Kods: [EUPL-1.2](LICENSE). Mācību saturs pēc noklusējuma: CC BY-SA 4.0, katram materiālam norādīta tā metadatos.
Izmantoto atkarību licences: [docs/LICENCES.md](docs/LICENCES.md).

## Iedvesma

START, LBTU kursa materiāls: viens bezsaistes HTML fails ar uzdevumiem, teoriju, pašpārbaudēm un veidlapām.

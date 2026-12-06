# Līdzdalība

Paldies, ka gribi palīdzēt. Heron top skolotājiem, tāpēc lietotāja saskarne un dokumentācija ir latviski, bet kods,
komentāri un commit ziņas ir angliski.

## Pirms sāc

Lielākām izmaiņām, piemēram, jaunam modelim vai bloka veidam, vispirms atver *Issue*. Tā var vienoties par pieeju,
pirms darbs ir izdarīts. Pieņemtie lēmumi un koda konvencijas ir [CLAUDE.md](CLAUDE.md). Šo failu lasa arī AI rīki.

## Darba vide

Vajag Node.js 24 vai jaunāku un pnpm.

```bash
pnpm install
pnpm build
```

Pirms pull request palaid:

```bash
pnpm test
pnpm lint
pnpm typecheck
pnpm build
```

Pārlūku testi (Chromium un Firefox, bez tīkla):

```bash
pnpm exec playwright install --with-deps chromium firefox
pnpm test:e2e
```

Ja datorā nav pārlūku bibliotēku, tos pašus testus palaid Docker: `pnpm test:e2e:docker`.

## Ko ievērot

- **Vispirms fails.** Eksportēta nodarbība ir viens HTML fails, kas strādā bez interneta. Atskaņotājā nav `fetch` uz
  internetu un ārēju CDN.
- **Modeļu fizika ir tīrās funkcijās** ar testiem, kuros ir zināmas vērtības. AI aizpilda tikai modeļa iestatījumus.
- **Jauna atkarība:** vispirms pārbaudi licenci. Der MIT, BSD, Apache-2.0, ISC, MPL-2.0, LGPL, GPL-3.0, AGPL-3.0 un
  EUPL, fontiem arī OFL-1.1. Pēc tam palaid `pnpm check:licences --write`.
- **UI teksts** ir `packages/site/src/messages.ts` un modeļu definīcijās, nevis izkaisīts kodā.
- **Jauns servera ceļš** ņem lietotāju no `c.var.user`, un tam vajag testu, ka cits lietotājs tam netiek klāt.
- Mazi, pārbaudāmi soļi: viens pull request, viena izmaiņa.

## Licence

Iesniedzot izmaiņas, tu piekrīti, ka kods tiek izplatīts ar [EUPL-1.2](LICENSE), bet mācību saturs (piemēram,
paraugnodarbības) ar CC BY-SA 4.0, ja failā nav norādīts citādi.

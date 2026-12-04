# Pirmā uzvedne Claude Code

Iekopē tukšā mapē `heron/` failus `CLAUDE.md` un `docs/SPEC-0-prototips.md`, palaid `git init`, tad atver Claude Code un iedod šo:

---

Izlasi CLAUDE.md un docs/SPEC-0-prototips.md. Mēs sākam Heron 0. posmu (prototipu).

Pirms rakstīt kodu, sagatavo īsu darba plānu pa soļiem (monorepo pamats → shēma → PID fizikas kodols ar testiem → PID komponents → atskaņotājs → eksports → paraugnodarbība → Playwright tests) un parādi to man. Pēc mana apstiprinājuma strādā soli pa solim: katra soļa beigās palaid `pnpm test` un `pnpm build`, un izveido commit.

Svarīgi:
- Sāc ar PID fizikas kodolu un tā testiem, pirms jebkādas UI.
- Pirms katras atkarības pievienošanas pārbaudi tās licenci (jābūt saderīgai ar EUPL-1.2) un ieraksti to docs/LICENCES.md.
- UI teksts latviski, kods un commit ziņas angliski.
- Ja kāds lēmums CLAUDE.md nav noteikts un tas ir grūti maināms vēlāk, jautā man.

# 0.1 — Eksporta mērķi: prezentācija un mācību fails

**Konteksts:** 0. posma prototips (`pid-ievads.html`) strādā, bet abi režīmi un skolotāja piezīmes
ir vienā failā. Skolotājam vajag divus atsevišķus eksportus no tās pašas nodarbības.

## Eksporta mērķi

```
heron export lesson.json --target training      -o pid-ievads.html             # mācību fails skolēnam
heron export lesson.json --target presentation  -o pid-ievads-prezentacija.html # prezentācija klasei
heron export lesson.json --target all           -o out/                         # abi faili vienā reizē
```

Noklusējums: `--target all`. Faila nosaukumi: `<slug>.html` un `<slug>-prezentacija.html`.

| | `training` (mācību fails) | `presentation` (prezentācija) |
|---|---|---|
| Kam | Skolēnam patstāvīgam darbam, Moodle, USB | Skolotājam stundā, projektors |
| Navigācija | Lapu saraksts, progress, "Iepriekšējā / Nākamā" | Slaidi pilnekrānā, bultiņas, atstarpe, PageUp/PageDown (pults) |
| Prezentācijas režīms | **Nav** iekļauts (ne kods, ne poga) | Vienīgais režīms |
| `teacherNote` | **Netiek iekļauts failā** (izņemts eksportējot, nevis paslēpts) | Redzams tikai prezentētāja skatā |
| Pašpārbaudes | Atbilde → pārbaude → skaidrojums; rezultāts saglabājas | Klases režīms: varianti redzami, pareizā atbilde un skaidrojums parādās pēc klikšķa "Rādīt atbildi"; nekas netiek saglabāts |
| Progress, localStorage | Jā, ar eksportu/importu | Tikai pēdējais slaids (lai pēc pārlādes var turpināt) |
| Modeļi | Pilni, slēgtie parametri ievēroti | Pilni, lieli slīdņi un fonti; skolotājs var atslēgt slēgtos parametrus (poga 🔓 prezentētāja skatā) |
| Drukāšana | Mācību materiāla izdruka | Slaidu izdruka (1 slaids lapā vai 4 lapā) |

## Prezentētāja skats (`presentation`)

- Taustiņš **S** vai poga atver otru logu ar prezentētāja skatu: pašreizējais un nākamais slaids,
  `teacherNote`, taimeris no prezentācijas sākuma, slaidu numurs.
- Abi logi sinhronizējas caur `BroadcastChannel` (strādā arī no `file://` Chromium pārlūkos; ja nav
  atbalstīts — `localStorage` `storage` notikums kā rezerves variants). Modeļa parametru maiņa
  galvenajā logā redzama arī prezentētāja skatā.
- Taustiņš **B** — melns ekrāns, **F** — pilnekrāns, **Esc** — slaidu pārskats (režģis).

## Satura shēmas papildinājums

Blokam un lapai neobligāts lauks `visibleIn`:

```ts
visibleIn?: ("training" | "presentation")[]   // noklusējums: abos
```

Piemēri: garš skaidrojošs teksts tikai mācību failā; īss slaida kopsavilkums vai jautājums klasei
tikai prezentācijā. `teacherNote` vienmēr ir tikai prezentētāja skatā (neatkarīgi no `visibleIn`).

Ja blokam nav vietas vienā slaidā, prezentācijā lapa automātiski netiek dalīta: autors dala pats,
bet eksports brīdina (latviski), ja slaida saturs pārsniedz ekrāna augstumu pie 1280×720.

## Būves prasības

- Viens atskaņotāja kods ar diviem ieejas punktiem; Vite build katram mērķim atsevišķi, lai
  `training` failā nebūtu prezentācijas koda un otrādi (tree-shaking).
- Eksportējot `training`, `teacherNote` un `visibleIn: ["presentation"]` bloki tiek izņemti no
  iebūvētā JSON, pirms tas nonāk failā.
- Abiem failiem kājenē tie paši tiesību metadati.

## Pieņemšanas kritēriji

- [x] `--target all` izveido divus failus; katrs strādā no `file://` bezsaistē (Playwright, bloķēts tīkls).
- [x] `training` failā nav teksta no neviena `teacherNote` (tests: meklē paraugteksta virkni faila saturā — 0 atrasts).
- [x] `training` failā nav prezentācijas režīma pogas un koda (tests: nav `presenter` atslēgvārdu/komponentu).
- [x] `presentation` failā prezentētāja skats atveras otrā logā un sinhronizē slaidu un modeļa parametrus.
- [x] `visibleIn` bloki parādās tikai attiecīgajā mērķī.
- [x] Klases jautājumā prezentācijā atbilde parādās tikai pēc "Rādīt atbildi".
- [x] Eksports brīdina par slaidu, kas neietilpst 1280×720.
- [x] `examples/pid-ievads.json` papildināts ar vismaz vienu `visibleIn` piemēru katram mērķim.
- [x] README atjaunināts ar abiem eksporta veidiem.

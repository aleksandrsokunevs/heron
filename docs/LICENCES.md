# Atkarību licences

Heron kods ir licencēts ar EUPL-1.2. Pirms katras atkarības pievienošanas tās licenci pārbauda un ieraksta šeit.
Pārbaude: `pnpm check:licences` (kļūda, ja parādās nepārbaudīta licence); saraksta atjaunošana: `pnpm check:licences --write`.

Pieņemamās licences ir uzskaitītas `CLAUDE.md`. Papildus izstrādes rīkos, kas nenonāk eksportētajā failā,
pieņemtas 0BSD, BlueOak-1.0.0, Python-2.0 (jaunākās versijās PSF-2.0) un CC-BY-4.0 (autora lēmums 2026-12-04).

## Tiešās atkarības

### Nonāk eksportētajā failā

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| lit | BSD-3-Clause | modeļu un atskaņotāja Web Components |
| katex (kods, CSS) | MIT | formulas |
| katex (fonti) | OFL-1.1 | formulu fonti; npm pakotne norāda MIT, bet fontu failos ir OFL-1.1 (autora lēmums 2026-12-04) |
| @fontsource/ibm-plex-sans, @fontsource/ibm-plex-mono | OFL-1.1 | Heron zīmola burti |
| markdown-it | MIT | teksta bloki. Tā atkarība argparse (Python-2.0) vajadzīga tikai komandrindai un failā nenonāk |
| sql.js | MIT | SQL bloks: SQLite WebAssembly formā. Failā nonāk tikai tad, ja nodarbībā ir SQL bloks. Iekšā esošais SQLite ir publiskajā domēnā (https://sqlite.org/copyright.html) |

Šo pakotņu licenču teksti tiek iekļauti katrā eksportētajā failā (sql.js licence un SQLite piezīme tikai failos ar SQL bloku).

### Nodarbības pārbaude un eksports (komandrinda, nenonāk eksportētajā failā)

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| zod | MIT | nodarbības shēma, pārbaude, JSON Schema |
| @types/sql.js | MIT | sql.js tipi (tikai izstrādei) |

### Sākumlapa un redaktors (`packages/site`, nenonāk eksportētajā failā)

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| @tiptap/core, @tiptap/pm, @tiptap/starter-kit, @tiptap/extension-heading, -image, -table | MIT | vizuālais teksta redaktors |
| prosemirror-markdown | MIT | teksta redaktora dokuments ↔ Markdown |
| mathlive | MIT | vizuālais formulu redaktors; izmanto KaTeX fontus |

### Avotu glabātuves priekšskatījumi (`packages/site`, nenonāk eksportētajā failā)

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| docx-preview | Apache-2.0 | Word dokumenti. Tās atkarība jszip (MIT) netiek uzstādīta, jo vajag pako ar Zlib licenci; aizstāta ar fflate (`src/library/jszip.ts`) |
| fflate | MIT | EPUB, PowerPoint un Word failu atpakošana |
| read-excel-file | MIT | Excel tabulas |

PDF rāda pats pārlūks.

### Serveris (`packages/server`, nenonāk eksportētajā failā)

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| hono, @hono/node-server | MIT | HTTP serveris |
| openid-client (ar jose un oauth4webapi) | MIT | pieteikšanās ar OpenID Connect |
| zod | MIT | pieprasījumu pārbaude |

Datubāze ir Node iebūvētais SQLite (`node:sqlite`).

### Zīmola fonti

Nonāk eksportētajā failā tikai tad, ja skola tos izvēlas lapā "Skolas zīmols". Autortiesību norāde ir zīmola datos,
OFL-1.1 teksts ir katrā failā.

| Pakotne | Licence |
|---|---|
| @fontsource/barlow, ibm-plex-sans, inter, montserrat, nunito, open-sans, roboto, source-serif-4 | OFL-1.1 |

### Izstrāde un būvēšana

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| typescript | Apache-2.0 | tipu pārbaude |
| vite | MIT | būvēšana un izstrādes serveris |
| vite-plugin-singlefile | MIT | atskaņotājs vienā HTML failā |
| @playwright/test | Apache-2.0 | eksportētā faila pārbaude pārlūkos |
| vitest | MIT | vienību testi |
| eslint, @eslint/js, typescript-eslint, eslint-config-prettier, globals | MIT | koda pārbaude |
| happy-dom | MIT | DOM vide komponentu testiem |
| prettier | MIT | koda formatēšana |
| @types/node | MIT | Node tipi |

## Visas uzstādītās pakotnes

<!-- generated:start -->

| Licence | Pakotnes |
|---|---|
| Apache-2.0 | @eslint/config-array, @eslint/config-helpers, @eslint/core, @eslint/object-schema, @eslint/plugin-kit, @humanfs/core, @humanfs/node, @humanfs/types, @humanwhocodes/module-importer, @humanwhocodes/retry, @playwright/test, detect-libc, docx-preview, eslint-visitor-keys, expect-type, playwright, playwright-core, typescript |
| BSD-2-Clause | entities, eslint-scope, espree, esrecurse, estraverse, esutils, uri-js |
| BSD-3-Clause | @lit-labs/ssr-dom-shim, @lit/reactive-element, esquery, lit, lit-element, lit-html, source-map-js |
| BlueOak-1.0.0 (tikai izstrādes rīkos) | @isaacs/nonrecursive-glob-match, graceful-fs, minimatch |
| ISC | flatted, glob-parent, isexe, picocolors, semver, which |
| MIT | @cacheable/memory, @cacheable/utils, @eslint-community/eslint-utils, @eslint-community/regexpp, @eslint/js, @hono/node-server, @jridgewell/resolve-uri, @jridgewell/sourcemap-codec, @jridgewell/trace-mapping, @keyv/bigmap, @keyv/serialize, @oxc-project/types, @rolldown/pluginutils, @tiptap/core, @tiptap/extension-blockquote, @tiptap/extension-bold, @tiptap/extension-bullet-list, @tiptap/extension-code, @tiptap/extension-code-block, @tiptap/extension-document, @tiptap/extension-dropcursor, @tiptap/extension-gapcursor, @tiptap/extension-hard-break, @tiptap/extension-heading, @tiptap/extension-horizontal-rule, @tiptap/extension-image, @tiptap/extension-italic, @tiptap/extension-link, @tiptap/extension-list, @tiptap/extension-list-item, @tiptap/extension-list-keymap, @tiptap/extension-ordered-list, @tiptap/extension-paragraph, @tiptap/extension-strike, @tiptap/extension-table, @tiptap/extension-text, @tiptap/extension-underline, @tiptap/extensions, @tiptap/pm, @tiptap/starter-kit, @types/chai, @types/deep-eql, @types/emscripten, @types/esrecurse, @types/estree, @types/json-schema, @types/node, @types/sql.js, @types/trusted-types, @types/whatwg-mimetype, @types/ws, @typescript-eslint/eslint-plugin, @typescript-eslint/parser, @typescript-eslint/project-service, @typescript-eslint/scope-manager, @typescript-eslint/tsconfig-utils, @typescript-eslint/type-utils, @typescript-eslint/types, @typescript-eslint/typescript-estree, @typescript-eslint/utils, @typescript-eslint/visitor-keys, @vitest/mocker, @vitest/spy, acorn, acorn-jsx, ajv, assertion-error, balanced-match, brace-expansion, buffer-image-size, cacheable, chai, commander, cross-spawn, debug, deep-is, es-module-lexer, escape-string-regexp, eslint, eslint-config-prettier, estree-walker, fast-deep-equal, fast-json-stable-stringify, fast-levenshtein, fdir, fflate, file-entry-cache, find-up, flat-cache, globals, happy-dom, hashery, hono, hookified, ignore, imurmurhash, is-extglob, is-glob, jose, json-schema-traverse, json-stable-stringify-without-jsonify, katex, keyv, levn, linkify-it, linkifyjs, locate-path, magic-string, markdown-it, mathlive, mdurl, ms, nanoid, natural-compare, node-int64, oauth4webapi, obug, openid-client, optionator, orderedmap, p-limit, p-locate, path-exists, path-key, picomatch, postcss, prelude-ls, prettier, prosemirror-changeset, prosemirror-commands, prosemirror-dropcursor, prosemirror-gapcursor, prosemirror-history, prosemirror-inputrules, prosemirror-keymap, prosemirror-markdown, prosemirror-model, prosemirror-schema-list, prosemirror-state, prosemirror-tables, prosemirror-transform, prosemirror-view, punycode, punycode.js, qified, read-excel-file, rolldown, rope-sequence, saxen, shebang-command, shebang-regex, sql.js, std-env, tinybench, tinyexec, tinyglobby, ts-api-utils, type-check, typescript-eslint, uc.micro, undici-types, unzipper-esm, vite, vite-plugin-singlefile, vitest, w3c-keyname, whatwg-mimetype, why-is-node-running, word-wrap, worker-f, ws, yocto-queue, zod |
| MPL-2.0 | lightningcss |
| OFL-1.1 (tikai fonti) | @fontsource/barlow, @fontsource/ibm-plex-mono, @fontsource/ibm-plex-sans, @fontsource/inter, @fontsource/montserrat, @fontsource/nunito, @fontsource/open-sans, @fontsource/roboto, @fontsource/source-serif-4 |
| PSF-2.0 (tikai izstrādes rīkos) | argparse |

<!-- generated:end -->

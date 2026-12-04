# Atkarību licences

Heron kods ir licencēts ar EUPL-1.2. Pirms katras atkarības pievienošanas tās licenci pārbauda un ieraksta šeit.
Pārbaude: `pnpm check:licences` (kļūda, ja parādās nepārbaudīta licence); saraksta atjaunošana: `pnpm check:licences --write`.

Pieņemamās licences ir uzskaitītas `CLAUDE.md`. Papildus izstrādes rīkos, kas nenonāk eksportētajā failā,
pieņemtas 0BSD, BlueOak-1.0.0, Python-2.0 un CC-BY-4.0 (autora lēmums 2026-12-04).

## Tiešās atkarības

### Nonāk eksportētajā failā

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| lit | BSD-3-Clause | modeļu un atskaņotāja Web Components |
| katex (kods, CSS) | MIT | formulas |
| katex (fonti) | OFL-1.1 | formulu fonti; npm pakotne norāda MIT, bet fontu failos ir OFL-1.1 (autora lēmums 2026-12-04) |
| markdown-it | MIT | teksta bloki. Tā atkarība argparse (Python-2.0) vajadzīga tikai komandrindai un failā nenonāk |

Šo pakotņu licenču teksti tiek iekļauti katrā eksportētajā failā.

### Nodarbības pārbaude un eksports (komandrinda, nenonāk eksportētajā failā)

| Pakotne | Licence | Kam vajadzīga |
|---|---|---|
| zod | MIT | nodarbības shēma, pārbaude, JSON Schema |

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
| Apache-2.0 | @eslint/config-array, @eslint/config-helpers, @eslint/core, @eslint/object-schema, @eslint/plugin-kit, @humanfs/core, @humanfs/node, @humanfs/types, @humanwhocodes/module-importer, @humanwhocodes/retry, @playwright/test, detect-libc, eslint-visitor-keys, expect-type, playwright, playwright-core, typescript |
| BSD-2-Clause | entities, eslint-scope, espree, esrecurse, estraverse, esutils, uri-js |
| BSD-3-Clause | esquery, source-map-js |
| BlueOak-1.0.0 (tikai izstrādes rīkos) | @isaacs/nonrecursive-glob-match, minimatch |
| ISC | flatted, glob-parent, isexe, picocolors, semver, which |
| MIT | @cacheable/memory, @cacheable/utils, @eslint-community/eslint-utils, @eslint-community/regexpp, @eslint/js, @jridgewell/resolve-uri, @jridgewell/sourcemap-codec, @jridgewell/trace-mapping, @keyv/bigmap, @keyv/serialize, @oxc-project/types, @rolldown/pluginutils, @types/chai, @types/deep-eql, @types/esrecurse, @types/estree, @types/json-schema, @types/node, @types/whatwg-mimetype, @types/ws, @typescript-eslint/eslint-plugin, @typescript-eslint/parser, @typescript-eslint/project-service, @typescript-eslint/scope-manager, @typescript-eslint/tsconfig-utils, @typescript-eslint/type-utils, @typescript-eslint/types, @typescript-eslint/typescript-estree, @typescript-eslint/utils, @typescript-eslint/visitor-keys, @vitest/mocker, @vitest/spy, acorn, acorn-jsx, ajv, assertion-error, balanced-match, brace-expansion, buffer-image-size, cacheable, chai, cross-spawn, debug, deep-is, es-module-lexer, escape-string-regexp, eslint, eslint-config-prettier, estree-walker, fast-deep-equal, fast-json-stable-stringify, fast-levenshtein, fdir, file-entry-cache, find-up, flat-cache, globals, happy-dom, hashery, hookified, ignore, imurmurhash, is-extglob, is-glob, json-schema-traverse, json-stable-stringify-without-jsonify, keyv, levn, locate-path, magic-string, ms, nanoid, natural-compare, obug, optionator, p-limit, p-locate, path-exists, path-key, picomatch, postcss, prelude-ls, prettier, punycode, qified, rolldown, shebang-command, shebang-regex, std-env, tinybench, tinyexec, tinyglobby, ts-api-utils, type-check, typescript-eslint, undici-types, vite, vitest, whatwg-mimetype, why-is-node-running, word-wrap, ws, yocto-queue |
| MPL-2.0 | lightningcss |

<!-- generated:end -->
